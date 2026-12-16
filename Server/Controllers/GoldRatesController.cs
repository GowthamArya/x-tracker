using System.Globalization;
using System.Net.Http.Headers;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Caching.Memory;
using XTracker.Api.DTOs;

namespace XTracker.Api.Controllers;

[ApiController]
[AllowAnonymous]
[Route("api/gold-rates")]
public sealed class GoldRatesController : ControllerBase
{
    private static readonly Uri SourcePage = new("https://www.goodreturns.in/gold-rates/hyderabad.html");
    private readonly IHttpClientFactory _clients;
    private readonly IMemoryCache _cache;
    private readonly ILogger<GoldRatesController> _logger;

    public GoldRatesController(IHttpClientFactory clients, IMemoryCache cache, ILogger<GoldRatesController> logger)
    {
        _clients = clients;
        _cache = cache;
        _logger = logger;
    }

    [HttpGet("hyderabad")]
    public async Task<ActionResult<HyderabadGoldRateDto>> GetHyderabadRates(CancellationToken cancellationToken)
    {
        var today = DateTime.UtcNow.AddMinutes(330).Date;
        var days = Enumerable.Range(0, 30).Select(offset => today.AddDays(-29 + offset)).ToArray();
        using var limit = new SemaphoreSlim(4);
        var requests = days.Select(async date =>
        {
            await limit.WaitAsync(cancellationToken);
            try { return await GetDayAsync(date, cancellationToken); }
            finally { limit.Release(); }
        });
        var rates = (await Task.WhenAll(requests)).Where(rate => rate is not null).Select(rate => rate!).ToList();
        var latest = rates.LastOrDefault(rate => rate.Date == today.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture))
            ?? rates.OrderByDescending(rate => rate.Date).FirstOrDefault();
        if (latest is null)
        {
            return StatusCode(StatusCodes.Status503ServiceUnavailable, new { message = "Hyderabad metal rates are temporarily unavailable." });
        }

        return Ok(new HyderabadGoldRateDto
        {
            UpdatedAt = latest.UpdatedAt,
            Price18K = latest.Price18K,
            Price22K = latest.Price22K,
            Price24K = latest.Price24K,
            PriceSilverPerGram = latest.PriceSilverPerGram ?? 0m,
            History = rates
                .Select(rate => new HyderabadGoldRatePointDto
                {
                    Date = rate.Date,
                    Price24K = rate.Price24K,
                    PriceSilverPerKg = rate.PriceSilverPerGram.HasValue ? rate.PriceSilverPerGram.Value * 1000 : null
                })
                .ToList()
        });
    }

    private async Task<RateDay?> GetDayAsync(DateTime date, CancellationToken cancellationToken)
    {
        var keyDate = date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        return await _cache.GetOrCreateAsync("hyderabad-gold:" + keyDate, async entry =>
        {
            entry.AbsoluteExpirationRelativeToNow = date.Date == DateTime.UtcNow.AddMinutes(330).Date
                ? TimeSpan.FromMinutes(30)
                : TimeSpan.FromDays(30);
            try
            {
                var client = _clients.CreateClient();
                using var request = new HttpRequestMessage(HttpMethod.Get,
                    new Uri(SourcePage + "?gr_db_dynamic_content=metal_past_price&date=" + keyDate));
                request.Headers.Referrer = SourcePage;
                request.Headers.UserAgent.ParseAdd("Mozilla/5.0 (compatible; XTracker/1.0)");
                request.Headers.Add("X-Requested-With", "XMLHttpRequest");
                request.Headers.Add("X-OIGT-Header", "GITPL");
                using var response = await client.SendAsync(request, cancellationToken);
                response.EnsureSuccessStatusCode();
                using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync(cancellationToken));
                var root = json.RootElement;
                return new RateDay(
                    keyDate,
                    root.GetProperty("current_date").GetString() ?? keyDate,
                    ParsePrice(root.GetProperty("gold_price_18K").GetString()),
                    ParsePrice(root.GetProperty("gold_price_22K").GetString()),
                    ParsePrice(root.GetProperty("gold_price_24K").GetString()),
                    ParseOptionalSilver(root));
            }
            catch (Exception error) when (error is HttpRequestException or JsonException or KeyNotFoundException or FormatException)
            {
                _logger.LogWarning("Unable to load Hyderabad gold rate for {Date}: {Message}", keyDate, error.Message);
                return null;
            }
        });
    }

    private static decimal ParsePrice(string? value)
    {
        var digits = Regex.Replace(value ?? string.Empty, "[^0-9.,]", string.Empty).Replace(",", string.Empty);
        return decimal.Parse(digits, NumberStyles.Number, CultureInfo.InvariantCulture);
    }

    private static decimal? ParseOptionalSilver(JsonElement root)
    {
        foreach (var key in new[] { "silver_price_1kg", "silver_price", "silver_price_per_kg", "silver_price_per_gm" })
        {
            if (!root.TryGetProperty(key, out var element)) continue;
            decimal parsed;
            if (element.ValueKind == JsonValueKind.Number)
                parsed = element.GetDecimal();
            else if (element.ValueKind == JsonValueKind.String)
            {
                var text = element.GetString();
                var digits = Regex.Replace(text ?? string.Empty, "[^0-9.,]", string.Empty).Replace(",", string.Empty);
                if (!decimal.TryParse(digits, NumberStyles.Number, CultureInfo.InvariantCulture, out parsed)) continue;
            }
            else continue;

            return key.Contains("_gm") ? parsed : parsed / 1000m;
        }
        return null;
    }

    private sealed record RateDay(string Date, string UpdatedAt, decimal Price18K, decimal Price22K, decimal Price24K, decimal? PriceSilverPerGram);
}
