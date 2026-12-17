using System.Globalization;
using System.Net.Http.Headers;
using System.Text.Json;
using System.Text.Json.Serialization;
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
    private static readonly Uri DharunApi = new("https://api.dharun.dev/v1/bullion");
    private static readonly Uri SourcePage = new("https://www.goodreturns.in/gold-rates/hyderabad.html");
    private static readonly Uri SilverSourcePage = new("https://www.goodreturns.in/silver-rates/hyderabad.html");
    private static readonly Uri SpotApi = new("https://api.gold-api.com/price/");
    private const decimal GramsPerTroyOunce = 31.1034768m;
    private readonly IHttpClientFactory _clients;
    private readonly IMemoryCache _cache;
    private readonly ILogger<GoldRatesController> _logger;
    private readonly string? _goldApiKey;

    public GoldRatesController(IHttpClientFactory clients, IMemoryCache cache, ILogger<GoldRatesController> logger, IConfiguration configuration)
    {
        _clients = clients;
        _cache = cache;
        _logger = logger;
        _goldApiKey = configuration["GOLD_API_KEY"];
    }

    [HttpGet("hyderabad")]
    public async Task<ActionResult<HyderabadGoldRateDto>> GetHyderabadRates(CancellationToken cancellationToken)
    {
        var today = DateTime.UtcNow.AddMinutes(330).Date;
        var days = Enumerable.Range(0, 30).Select(offset => today.AddDays(-29 + offset)).ToArray();
        using var limit = new SemaphoreSlim(6);
        var requests = days.Select(async date =>
        {
            await limit.WaitAsync(cancellationToken);
            try
            {
                var goldTask = GetDayAsync(date, cancellationToken);
                var silverTask = GetHyderabadSilverPerGramAsync(date, cancellationToken);
                await Task.WhenAll(goldTask, silverTask);
                var gold = await goldTask;
                var silver = await silverTask;
                return gold is null ? null : gold with { PriceSilverPerGram = silver ?? gold.PriceSilverPerGram };
            }
            finally { limit.Release(); }
        });
        var rates = (await Task.WhenAll(requests)).Where(rate => rate is not null).Select(rate => rate!).ToList();
        var todayKey = today.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        var latest = rates.LastOrDefault(rate => rate.Date == todayKey) ?? rates.LastOrDefault();

        if (latest is null)
        {
            var dharunRates = await GetDharunRatesAsync(cancellationToken);
            if (dharunRates is not null)
            {
                return Ok(dharunRates);
            }
        }

        var useSpotForGold = latest is null;
        var hyderabadSilverPerGram = latest?.PriceSilverPerGram ?? await GetHyderabadSilverPerGramAsync(today, cancellationToken);
        var useSpotForSilver = !hyderabadSilverPerGram.HasValue;
        var spot = useSpotForGold || useSpotForSilver ? await GetSpotRatesAsync(cancellationToken) : null;
        if (latest is null && spot?.GoldPerTroyOunce is null)
        {
            return StatusCode(StatusCodes.Status503ServiceUnavailable, new { message = "Hyderabad metal rates are temporarily unavailable." });
        }

        var goldPerGram = latest is null
            ? spot!.GoldPerTroyOunce!.Value / GramsPerTroyOunce
            : latest.Price24K;
        var silverPerGram = hyderabadSilverPerGram ?? spot?.SilverPerTroyOunce / GramsPerTroyOunce;
        var hasRetailHistory = rates.Count > 0;
        var spotHistory = hasRetailHistory ? null : await GetSpotHistoryAsync(today, cancellationToken);

        return Ok(new HyderabadGoldRateDto
        {
            UpdatedAt = latest?.UpdatedAt ?? spot?.UpdatedAt ?? string.Empty,
            Price18K = latest?.Price18K ?? goldPerGram * 18m / 24m,
            Price22K = latest?.Price22K ?? goldPerGram * 22m / 24m,
            Price24K = goldPerGram,
            PriceSilverPerGram = silverPerGram ?? 0m,
            RateSource = useSpotForGold ? "LIVE SPOT REFERENCE" : "HYDERABAD · LIVE RETAIL",
            IsBenchmarkReference = false,
            IsSpotReference = useSpotForGold,
            SilverIsSpotReference = !hyderabadSilverPerGram.HasValue && silverPerGram.HasValue,
            HistoryIsSpotReference = !hasRetailHistory && spotHistory is not null,
            History = hasRetailHistory
                ? rates
                    .Select(rate => new HyderabadGoldRatePointDto
                    {
                        Date = rate.Date,
                        Price24K = rate.Price24K,
                        PriceSilverPerKg = (rate.PriceSilverPerGram ?? hyderabadSilverPerGram) is decimal s ? s * 1000m : null
                    })
                    .ToList()
                : (spotHistory ?? [])
        });
    }

    private async Task<HyderabadGoldRateDto?> GetDharunRatesAsync(CancellationToken cancellationToken)
    {
        return await _cache.GetOrCreateAsync("dharun:bullion:rates", async entry =>
        {
            entry.AbsoluteExpirationRelativeToNow = TimeSpan.FromMinutes(30);
            try
            {
                var client = _clients.CreateClient();
                var currentTask = GetJsonAsync<DharunBullionResponse>(client,
                    new Uri(DharunApi + "?utm_source=x-tracker"), cancellationToken);
                var goldHistoryTask = GetDharunHistoryAsync(client, "gold", cancellationToken);
                var silverHistoryTask = GetDharunHistoryAsync(client, "silver", cancellationToken);
                await Task.WhenAll(currentTask, goldHistoryTask, silverHistoryTask);

                var current = await currentTask;
                var goldHistory = await goldHistoryTask;
                var silverHistory = await silverHistoryTask;
                var currentRates = current?.Data?.Rates;
                var gold24 = FindDharunRate(currentRates, "gold", "999")?.PerGram;
                if (!gold24.HasValue) return null;

                var gold22 = FindDharunRate(currentRates, "gold", "916")?.PerGram ?? gold24.Value * 22m / 24m;
                var gold18 = FindDharunRate(currentRates, "gold", "750")?.PerGram ?? gold24.Value * 18m / 24m;
                var silver = FindDharunRate(currentRates, "silver", "999")?.PerGram;
                var history = MergeDharunHistory(goldHistory, silverHistory);
                var updatedAt = current?.Meta?.Source?.Retrieved
                    ?? current?.Data?.Date
                    ?? string.Empty;

                return new HyderabadGoldRateDto
                {
                    UpdatedAt = updatedAt,
                    Price18K = gold18,
                    Price22K = gold22,
                    Price24K = gold24.Value,
                    PriceSilverPerGram = silver ?? 0m,
                    RateSource = "IBJA BENCHMARK · INDIA",
                    IsBenchmarkReference = true,
                    IsSpotReference = false,
                    SilverIsSpotReference = false,
                    HistoryIsSpotReference = false,
                    History = history
                };
            }
            catch (Exception error) when (error is HttpRequestException or JsonException or InvalidOperationException)
            {
                _logger.LogWarning("Unable to load India Bullion benchmark rates: {Message}", error.Message);
                return null;
            }
        });
    }

    private async Task<DharunHistoryData?> GetDharunHistoryAsync(HttpClient client, string metal, CancellationToken cancellationToken)
    {
        var uri = new Uri(DharunApi + "/history?metal=" + metal + "&purity=999&days=30&utm_source=x-tracker");
        var response = await GetJsonAsync<DharunHistoryResponse>(client, uri, cancellationToken);
        return response?.Data;
    }

    private static async Task<T?> GetJsonAsync<T>(HttpClient client, Uri uri, CancellationToken cancellationToken)
    {
        using var response = await client.GetAsync(uri, cancellationToken);
        response.EnsureSuccessStatusCode();
        await using var stream = await response.Content.ReadAsStreamAsync(cancellationToken);
        return await JsonSerializer.DeserializeAsync<T>(stream, JsonOptions, cancellationToken);
    }

    private static DharunRate? FindDharunRate(IEnumerable<DharunRate>? rates, string metal, string purity)
    {
        return rates?.LastOrDefault(rate => string.Equals(rate.Metal, metal, StringComparison.OrdinalIgnoreCase)
            && rate.Purity == purity);
    }

    private static List<HyderabadGoldRatePointDto> MergeDharunHistory(DharunHistoryData? gold, DharunHistoryData? silver)
    {
        var goldByDate = ToDailyHistory(gold);
        var silverByDate = ToDailyHistory(silver);
        return goldByDate.Keys
            .Union(silverByDate.Keys, StringComparer.Ordinal)
            .OrderBy(date => date, StringComparer.Ordinal)
            .Select(date => new HyderabadGoldRatePointDto
            {
                Date = date,
                Price24K = goldByDate.TryGetValue(date, out var goldPrice) ? goldPrice : 0m,
                PriceSilverPerKg = silverByDate.TryGetValue(date, out var silverPrice) ? silverPrice * 1000m : null
            })
            .Where(point => point.Price24K > 0m || point.PriceSilverPerKg.HasValue)
            .ToList();
    }

    private static Dictionary<string, decimal> ToDailyHistory(DharunHistoryData? history)
    {
        return history?.Rates
            .Where(rate => !string.IsNullOrWhiteSpace(rate.Date) && rate.PerGram.HasValue)
            .GroupBy(rate => rate.Date!, StringComparer.Ordinal)
            .ToDictionary(
                group => group.Key,
                group => group.OrderBy(rate => string.Equals(rate.Session, "PM", StringComparison.OrdinalIgnoreCase) ? 1 : 0).Last().PerGram!.Value,
                StringComparer.Ordinal)
            ?? new Dictionary<string, decimal>(StringComparer.Ordinal);
    }

    private async Task<SpotRates?> GetSpotRatesAsync(CancellationToken cancellationToken)
    {
        return await _cache.GetOrCreateAsync("gold-api:inr-spot", async entry =>
        {
            entry.AbsoluteExpirationRelativeToNow = TimeSpan.FromSeconds(30);
            var goldTask = GetSpotMetalAsync("XAU", cancellationToken);
            var silverTask = GetSpotMetalAsync("XAG", cancellationToken);
            var gold = await goldTask;
            var silver = await silverTask;
            return gold is null && silver is null
                ? null
                : new SpotRates(gold?.Price, silver?.Price, gold?.UpdatedAt ?? silver?.UpdatedAt ?? string.Empty);
        });
    }

    private async Task<SpotMetal?> GetSpotMetalAsync(string symbol, CancellationToken cancellationToken)
    {
        try
        {
            using var response = await _clients.CreateClient().GetAsync(new Uri(SpotApi, symbol + "/INR"), cancellationToken);
            response.EnsureSuccessStatusCode();
            using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync(cancellationToken));
            var root = json.RootElement;
            return new SpotMetal(root.GetProperty("price").GetDecimal(), root.GetProperty("updatedAt").GetString() ?? string.Empty);
        }
        catch (Exception error) when (error is HttpRequestException or JsonException or KeyNotFoundException or InvalidOperationException)
        {
            _logger.LogWarning("Unable to load {Symbol} INR spot rate: {Message}", symbol, error.Message);
            return null;
        }
    }

    private async Task<List<HyderabadGoldRatePointDto>?> GetSpotHistoryAsync(DateTime today, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(_goldApiKey)) return null;

        return await _cache.GetOrCreateAsync("gold-api:inr-history:" + today.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture), async entry =>
        {
            entry.AbsoluteExpirationRelativeToNow = TimeSpan.FromHours(2);
            var start = new DateTimeOffset(DateTime.SpecifyKind(today.AddDays(-29), DateTimeKind.Utc)).ToUnixTimeSeconds();
            var end = new DateTimeOffset(DateTime.SpecifyKind(today.AddDays(1), DateTimeKind.Utc)).ToUnixTimeSeconds();
            var goldTask = GetMetalHistoryAsync("XAU", start, end, cancellationToken);
            var silverTask = GetMetalHistoryAsync("XAG", start, end, cancellationToken);
            var gold = await goldTask;
            var silver = await silverTask;
            if (gold is null && silver is null) return null;

            var goldDates = gold?.Keys.AsEnumerable() ?? Enumerable.Empty<string>();
            var silverDates = silver?.Keys.AsEnumerable() ?? Enumerable.Empty<string>();
            var dates = goldDates.Union(silverDates).OrderBy(date => date, StringComparer.Ordinal);
            return dates.Select(date => new HyderabadGoldRatePointDto
            {
                Date = date,
                Price24K = gold is not null && gold.TryGetValue(date, out var goldPrice) ? goldPrice / GramsPerTroyOunce : 0m,
                PriceSilverPerKg = silver is not null && silver.TryGetValue(date, out var silverPrice)
                    ? silverPrice * 1000m / GramsPerTroyOunce
                    : null
            }).Where(point => point.Price24K > 0m || point.PriceSilverPerKg.HasValue).ToList();
        });
    }

    private async Task<Dictionary<string, decimal>?> GetMetalHistoryAsync(string symbol, long start, long end, CancellationToken cancellationToken)
    {
        try
        {
            var uri = new Uri("https://api.gold-api.com/history?symbol=" + symbol
                + "&currency=INR&startTimestamp=" + start.ToString(CultureInfo.InvariantCulture)
                + "&endTimestamp=" + end.ToString(CultureInfo.InvariantCulture)
                + "&groupBy=day&aggregation=avg&orderBy=asc");
            using var request = new HttpRequestMessage(HttpMethod.Get, uri);
            request.Headers.Add("x-api-key", _goldApiKey);
            using var response = await _clients.CreateClient().SendAsync(request, cancellationToken);
            response.EnsureSuccessStatusCode();
            using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync(cancellationToken));
            var result = new Dictionary<string, decimal>(StringComparer.Ordinal);
            foreach (var item in json.RootElement.EnumerateArray())
            {
                var date = item.TryGetProperty("day", out var day) ? day.GetString()
                    : item.TryGetProperty("date", out var dateValue) ? dateValue.GetString()
                    : null;
                var price = item.TryGetProperty("avg_price", out var avg) ? avg
                    : item.TryGetProperty("max_price", out var max) ? max
                    : item.TryGetProperty("price", out var value) ? value
                    : default;
                if (!string.IsNullOrWhiteSpace(date) && price.ValueKind == JsonValueKind.Number)
                    result[date] = price.GetDecimal();
            }
            return result;
        }
        catch (Exception error) when (error is HttpRequestException or JsonException or KeyNotFoundException or InvalidOperationException)
        {
            _logger.LogWarning("Unable to load {Symbol} daily spot history: {Message}", symbol, error.Message);
            return null;
        }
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

    private async Task<decimal?> GetHyderabadSilverPerGramAsync(DateTime date, CancellationToken cancellationToken)
    {
        var keyDate = date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        return await _cache.GetOrCreateAsync("hyderabad-silver:" + keyDate, async entry =>
        {
            entry.AbsoluteExpirationRelativeToNow = date.Date == DateTime.UtcNow.AddMinutes(330).Date
                ? TimeSpan.FromMinutes(30)
                : TimeSpan.FromDays(30);
            try
            {
                var client = _clients.CreateClient();
                using var request = new HttpRequestMessage(HttpMethod.Get,
                    new Uri(SilverSourcePage + "?gr_db_dynamic_content=metal_past_price&date=" + keyDate));
                request.Headers.Referrer = SilverSourcePage;
                request.Headers.UserAgent.ParseAdd("Mozilla/5.0 (compatible; XTracker/1.0)");
                request.Headers.Add("X-Requested-With", "XMLHttpRequest");
                request.Headers.Add("X-OIGT-Header", "GITPL");
                using var response = await client.SendAsync(request, cancellationToken);
                response.EnsureSuccessStatusCode();
                using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync(cancellationToken));
                return ParseOptionalSilver(json.RootElement);
            }
            catch (Exception error) when (error is HttpRequestException or JsonException or FormatException)
            {
                _logger.LogWarning("Unable to load Hyderabad silver rate for {Date}: {Message}", keyDate, error.Message);
                return null;
            }
        });
    }

    private static decimal? ParseOptionalSilver(JsonElement root)
    {
        if (root.ValueKind != JsonValueKind.Object) return null;

        var preferredKeys = new[]
        {
            "silver_price_1KG",
            "silver_price_1kg",
            "silver_price",
            "silver_price_per_kg",
            "silver_price_1G",
            "silver_price_per_gm"
        };

        foreach (var key in preferredKeys)
        {
            foreach (var prop in root.EnumerateObject())
            {
                if (!string.Equals(prop.Name, key, StringComparison.OrdinalIgnoreCase)) continue;
                var element = prop.Value;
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

                var isPerGram = prop.Name.EndsWith("_1G", StringComparison.OrdinalIgnoreCase)
                    || prop.Name.Contains("_gm", StringComparison.OrdinalIgnoreCase);
                return isPerGram ? parsed : parsed / 1000m;
            }
        }
        return null;
    }

    private sealed record SpotMetal(decimal Price, string UpdatedAt);
    private sealed record SpotRates(decimal? GoldPerTroyOunce, decimal? SilverPerTroyOunce, string UpdatedAt);
    private sealed record RateDay(string Date, string UpdatedAt, decimal Price18K, decimal Price22K, decimal Price24K, decimal? PriceSilverPerGram);

    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web)
    {
        PropertyNameCaseInsensitive = true
    };

    private sealed class DharunBullionResponse
    {
        public DharunBullionData? Data { get; set; }
        public DharunMeta? Meta { get; set; }
    }

    private sealed class DharunHistoryResponse
    {
        public DharunHistoryData? Data { get; set; }
    }

    private sealed class DharunBullionData
    {
        public string? Date { get; set; }
        public List<DharunRate> Rates { get; set; } = [];
    }

    private sealed class DharunHistoryData
    {
        public string? Metal { get; set; }
        public string? Purity { get; set; }
        public List<DharunHistoryRate> Rates { get; set; } = [];
    }

    private sealed class DharunRate
    {
        public string? Metal { get; set; }
        public string? Purity { get; set; }
        public decimal? PerGram { get; set; }
    }

    private sealed class DharunHistoryRate
    {
        public string? Date { get; set; }
        public string? Session { get; set; }
        public decimal? PerGram { get; set; }
    }

    private sealed class DharunMeta
    {
        public DharunSource? Source { get; set; }
    }

    private sealed class DharunSource
    {
        public string? Retrieved { get; set; }
    }
}
