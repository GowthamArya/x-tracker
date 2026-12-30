using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using XTracker.Api.Data;
using XTracker.Api.DTOs;
using XTracker.Api.Models;
using XTracker.Api.Services;

namespace XTracker.Api.Controllers;

[ApiController]
[Route("api/shortcut")]
public sealed class ShortcutController : BaseController
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);
    private readonly XTrackerDbContext _context;
    private readonly AppCache _cache;
    private readonly BackgroundEmailQueue _emailQueue;
    private readonly IConfiguration _configuration;
    private readonly ILogger<ShortcutController> _logger;

    public ShortcutController(
        XTrackerDbContext context,
        AppCache cache,
        BackgroundEmailQueue emailQueue,
        IConfiguration configuration,
        ILogger<ShortcutController> logger)
    {
        _context = context;
        _cache = cache;
        _emailQueue = emailQueue;
        _configuration = configuration;
        _logger = logger;
    }

    [HttpGet("rules")]
    [Authorize(AuthenticationSchemes = "XTrackerCookie,XTrackerJwt")]
    public async Task<ActionResult<ShortcutRulesDto>> GetRules()
    {
        var stored = await _context.UserShortcutRules
            .AsNoTracking()
            .Where(x => x.UserId == CurrentUserId)
            .Select(x => x.RulesJson)
            .FirstOrDefaultAsync();

        if (string.IsNullOrWhiteSpace(stored))
        {
            return Ok(ShortcutRuleEvaluator.CreateDefaults());
        }

        try
        {
            return Ok(DeserializeRules(stored));
        }
        catch (JsonException)
        {
            _logger.LogWarning("Invalid Shortcut rules JSON found for user {UserId}; defaults are being returned.", CurrentUserId);
            return Ok(ShortcutRuleEvaluator.CreateDefaults());
        }
    }

    [HttpPut("rules")]
    [Authorize(AuthenticationSchemes = "XTrackerCookie,XTrackerJwt")]
    public async Task<ActionResult<ShortcutRulesDto>> SaveRules(ShortcutRulesDto rules)
    {
        if (!ShortcutRuleEvaluator.TryNormalize(rules, out var error))
        {
            return BadRequest(new { message = error });
        }

        var userId = CurrentUserId;
        var row = await _context.UserShortcutRules.FindAsync(userId);
        if (row is null)
        {
            row = new UserShortcutRules { UserId = userId };
            _context.UserShortcutRules.Add(row);
        }

        row.RulesJson = JsonSerializer.Serialize(rules, JsonOptions);
        row.UpdatedAt = DateTime.UtcNow;
        await _context.SaveChangesAsync();
        return Ok(rules);
    }

    [HttpPost("token/refresh")]
    [Authorize(AuthenticationSchemes = "XTrackerCookie,XTrackerJwt")]
    public async Task<ActionResult<ShortcutTokenCreatedDto>> RefreshToken()
    {
        return Ok(await CreateTokenAsync(CurrentUserId, "shortcut"));
    }

    [HttpGet("token/status")]
    [AllowAnonymous]
    public async Task<ActionResult<ShortcutTokenStatusDto>> GetTokenStatus([FromQuery] string? purpose = "shortcut")
    {
        if (purpose is not ("shortcut" or "android-notification"))
        {
            return BadRequest(new { message = "Unsupported token purpose." });
        }

        var now = DateTime.UtcNow;
        var authorization = Request.Headers.Authorization.ToString();
        if (authorization.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            var suppliedToken = authorization[7..].Trim();
            var tokenHash = HashToken(suppliedToken);
            var token = await _context.UserApiTokens
                .AsNoTracking()
                .Where(x => x.TokenHash == tokenHash)
                .Select(x => new { x.ExpiresAt, x.RevokedAt })
                .FirstOrDefaultAsync();

            return Ok(new ShortcutTokenStatusDto
            {
                Valid = token is not null && token.RevokedAt is null && token.ExpiresAt > now,
                ExpiresAt = token?.ExpiresAt
            });
        }

        if (User.Identity?.IsAuthenticated != true)
        {
            return Unauthorized();
        }

        var latestToken = await _context.UserApiTokens
            .AsNoTracking()
            .Where(x => x.UserId == CurrentUserId && x.RevokedAt == null)// && x.Purpose == purpose
            .OrderByDescending(x => x.CreatedAt)
            .Select(x => new { x.ExpiresAt })
            .FirstOrDefaultAsync();

        return Ok(new ShortcutTokenStatusDto
        {
            Valid = latestToken is not null && latestToken.ExpiresAt > now,
            ExpiresAt = latestToken?.ExpiresAt
        });
    }

    [HttpPost("android/token/refresh")]
    [Authorize(AuthenticationSchemes = "XTrackerCookie,XTrackerJwt")]
    public async Task<ActionResult<ShortcutTokenCreatedDto>> RefreshAndroidToken()
    {
        return Ok(await CreateTokenAsync(CurrentUserId, "android-notification"));
    }

    [HttpPost("android/token/revoke")]
    [Authorize(AuthenticationSchemes = "XTrackerCookie,XTrackerJwt")]
    public async Task<IActionResult> RevokeAndroidToken()
    {
        var now = DateTime.UtcNow;
        var tokens = await _context.UserApiTokens
            .Where(x => x.UserId == CurrentUserId && x.RevokedAt == null)//&& x.Purpose == "android-notification"
            .ToListAsync();
        foreach (var token in tokens)
        {
            token.RevokedAt = now;
        }

        await _context.SaveChangesAsync();
        return NoContent();
    }

    [HttpGet("notifications")]
    [Authorize(AuthenticationSchemes = "XTrackerCookie,XTrackerJwt")]
    public async Task<ActionResult<ShortcutNotificationPreferencesDto>> GetNotificationPreferences()
    {
        var emailEnabled = await _context.UserNotificationPreferences
            .AsNoTracking()
            .Where(x => x.UserId == CurrentUserId)
            .Select(x => (bool?)x.EmailEnabled)
            .FirstOrDefaultAsync() ?? false;
        return Ok(new ShortcutNotificationPreferencesDto { EmailEnabled = emailEnabled });
    }

    [HttpPut("notifications")]
    [Authorize(AuthenticationSchemes = "XTrackerCookie,XTrackerJwt")]
    public async Task<ActionResult<ShortcutNotificationPreferencesDto>> SaveNotificationPreferences(
        ShortcutNotificationPreferencesDto preferences)
    {
        var userId = CurrentUserId;
        var row = await _context.UserNotificationPreferences.FindAsync(userId);
        if (row is null)
        {
            row = new UserNotificationPreferences { UserId = userId };
            _context.UserNotificationPreferences.Add(row);
        }

        row.EmailEnabled = preferences.EmailEnabled;
        row.UpdatedAt = DateTime.UtcNow;
        await _context.SaveChangesAsync();
        return Ok(preferences);
    }

    [HttpPost("ingest")]
    [EnableRateLimiting("shortcut")]
    [Authorize(AuthenticationSchemes = "XTrackerCookie,XTrackerJwt,ShortcutToken")]
    public async Task<ActionResult<ShortcutIngestResultDto>> Ingest(ShortcutIngestRequestDto request)
    {
        var source = string.IsNullOrWhiteSpace(request.Source)
            ? "other"
            : request.Source.Trim().ToLowerInvariant();
        var title = request.Title.Trim();
        var body = request.Body?.Trim() ?? string.Empty;
        var userId = CurrentUserId;

        // X-Tracker's own emails and non-payment messages are not transactions.
        var ignoreReason = ShortcutMessageFilter.IgnoreReason(title, body);
        if (ignoreReason is not null)
        {
            _logger.LogInformation(
                "Shortcut alert skipped for user {UserId}. Reason: {Reason}",
                userId,
                ignoreReason);
            return Accepted(Ignored(ignoreReason));
        }

        var storedRules = await _context.UserShortcutRules
            .AsNoTracking()
            .Where(x => x.UserId == userId)
            .Select(x => x.RulesJson)
            .FirstOrDefaultAsync();
        var rules = DeserializeRules(storedRules);

        if (!ShortcutRuleEvaluator.IsAccepted(rules, source, title, body))
        {
            return Accepted(Ignored("source-or-match-rules"));
        }

        var amount = request.Amount is > 0
            ? request.Amount.Value
            : ShortcutMessageFilter.ExtractAmount(title, body);
        if (amount is null or <= 0)
        {
            return Accepted(Ignored("amount-not-found"));
        }

        var indiaTimeZone = IndiaTimeZone();
        var arrival = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, indiaTimeZone);
        var timestamp = request.Timestamp.HasValue
            ? TimeZoneInfo.ConvertTime(request.Timestamp.Value, indiaTimeZone).DateTime
            : arrival;
        var type = InferType(title, body);
        var duplicate = await FindRecentDuplicate(userId, amount.Value, arrival);
        if (duplicate is not null)
        {
            return Ok(ToResult(duplicate, duplicate: true));
        }

        var account = await _context.Accounts
            .Where(x => x.UserId == userId && x.Name == "Shortcut imports")
            .OrderBy(x => x.CreatedAt)
            .FirstOrDefaultAsync();
        if (account is null)
        {
            account = new Account
            {
                UserId = userId,
                Name = "Shortcut imports",
                AccountType = "personal",
                CreatedAt = DateTime.UtcNow,
                UpdatedAt = DateTime.UtcNow
            };
            _context.Accounts.Add(account);
            await _context.SaveChangesAsync();
        }

        var category = await _context.Categories
            .Where(x => x.Type == type && (x.UserId == userId || x.UserId == 1) && x.Name == "Shortcut imports")
            .OrderBy(x => x.UserId == userId ? 0 : 1)
            .ThenBy(x => x.Name == "Other" ? 0 : 1)
            .FirstOrDefaultAsync();
        if (category is null)
        {
            category = new Category
            {
                UserId = userId,
                Name = "Shortcut imports",
                Type = type,
                CreatedAt = DateTime.UtcNow
            };
            _context.Categories.Add(category);
            await _context.SaveChangesAsync();
        }

        var transaction = new Transaction
        {
            UserId = userId,
            AccountId = account.Id,
            CategoryId = category.Id,
            Title = title,
            Type = type,
            Amount = amount.Value,
            TransactionDate = timestamp,
            Notes = $"Automatically tracked from {source} notification.",
            Source = source,
            ExternalId = CreateExternalId(source, title, amount.Value, timestamp),
            CreatedAt = arrival,
            UpdatedAt = arrival
        };
        _context.Transactions.Add(transaction);

        try
        {
            await _context.SaveChangesAsync();
        }
        catch (DbUpdateException)
        {
            _context.ChangeTracker.Clear();
            duplicate = await FindRecentDuplicate(userId, amount.Value, arrival);
            if (duplicate is null)
            {
                throw;
            }

            return Ok(ToResult(duplicate, duplicate: true));
        }

        _cache.InvalidateUser(userId);
        await QueueConfirmationIfEnabled(userId, transaction);
        var result = ToResult(transaction, duplicate: false);
        return Created($"/api/transactions/{transaction.Id}", result);
    }

    /// <summary>
    /// Finds an earlier transaction with the same amount that arrived shortly
    /// before this ingest. Source, type and title are ignored, so a mail alert
    /// and an SMS alert for one payment are saved only once. Timing uses the
    /// arrival time (CreatedAt), not the bank date, so an old payment with the
    /// same amount is never called a duplicate.
    /// </summary>
    private async Task<Transaction?> FindRecentDuplicate(int userId, decimal amount, DateTime arrival)
    {
        var window = DuplicateDetector.Window(_configuration);
        var from = arrival - window;
        return await _context.Transactions
            .Where(x => x.UserId == userId && x.Amount == amount &&
                x.CreatedAt >= from && x.CreatedAt <= arrival)
            .OrderByDescending(x => x.CreatedAt)
            .FirstOrDefaultAsync();
    }

    private static TimeZoneInfo IndiaTimeZone()
    {
        foreach (var id in new[] { "India Standard Time", "Asia/Kolkata", "Asia/Calcutta" })
        {
            try
            {
                return TimeZoneInfo.FindSystemTimeZoneById(id);
            }
            catch (TimeZoneNotFoundException)
            {
            }
            catch (InvalidTimeZoneException)
            {
            }
        }

        return TimeZoneInfo.CreateCustomTimeZone(
            "IST",
            TimeSpan.FromHours(5.5),
            "India Standard Time",
            "India Standard Time");
    }

    private async Task QueueConfirmationIfEnabled(int userId, Transaction transaction)
    {
        try
        {
            var emailEnabled = await _context.UserNotificationPreferences
                .AsNoTracking()
                .Where(x => x.UserId == userId)
                .Select(x => (bool?)x.EmailEnabled)
                .FirstOrDefaultAsync() ?? false;
            if (!emailEnabled)
            {
                return;
            }

            var email = await _context.Users
                .Where(x => x.Id == userId)
                .Select(x => x.Email)
                .FirstOrDefaultAsync();
            if (string.IsNullOrWhiteSpace(email))
            {
                return;
            }

            // SMTP can take many seconds. Send it after the response is ready.
            await _emailQueue.EnqueueAsync(new ConfirmationEmailJob(email, transaction));
        }
        catch (Exception exception)
        {
            _logger.LogWarning(exception, "Optional transaction email notification could not be queued for transaction {TransactionId}.", transaction.Id);
        }
    }

    private static ShortcutIngestResultDto Ignored(string reason) => new()
    {
        Accepted = false,
        Reason = reason,
        Message = reason switch
        {
            ShortcutMessageFilter.XTrackerEmailReason => "Ignored: X-Tracker email.",
            ShortcutMessageFilter.NonTransactionReason => "Ignored: not a payment message.",
            "source-or-match-rules" => "Ignored: blocked by your match rules.",
            "amount-not-found" => "Ignored: no amount found in the message.",
            _ => "Ignored."
        }
    };

    private static ShortcutRulesDto DeserializeRules(string? json)
    {
        if (string.IsNullOrWhiteSpace(json))
        {
            return ShortcutRuleEvaluator.CreateDefaults();
        }

        try
        {
            var rules = JsonSerializer.Deserialize<ShortcutRulesDto>(json, JsonOptions)
                ?? ShortcutRuleEvaluator.CreateDefaults();
            return rules.Sources is null || rules.Rules is null
                ? ShortcutRuleEvaluator.CreateDefaults()
                : rules;
        }
        catch (JsonException)
        {
            return ShortcutRuleEvaluator.CreateDefaults();
        }
    }

    private static string InferType(string title, string body)
    {
        var text = $"{title} {body}";
        return text.Contains("credited", StringComparison.OrdinalIgnoreCase) ||
               text.Contains("received", StringComparison.OrdinalIgnoreCase) ||
               text.Contains("deposited", StringComparison.OrdinalIgnoreCase) ||
               text.Contains("cashback", StringComparison.OrdinalIgnoreCase) ||
               text.Contains("refund", StringComparison.OrdinalIgnoreCase)
            ? "income"
            : "expense";
    }

    private static string CreateExternalId(string source, string title, decimal amount, DateTime timestamp)
    {
        var normalized = $"{source}|{title.Trim().ToUpperInvariant()}|{amount.ToString(CultureInfo.InvariantCulture)}|{timestamp.Ticks}";
        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(normalized)));
    }

    private static string HashToken(string token) => Convert.ToHexString(
        SHA256.HashData(Encoding.UTF8.GetBytes(token)));

    private async Task<ShortcutTokenCreatedDto> CreateTokenAsync(int userId, string purpose)
    {
        var now = DateTime.UtcNow;
        var currentTokens = await _context.UserApiTokens
            .Where(x => x.UserId == userId && x.RevokedAt == null) //&& x.Purpose == purpose 
            .ToListAsync();
        foreach (var currentToken in currentTokens)
        {
            currentToken.RevokedAt = now;
        }

        var token = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32))
            .TrimEnd('=')
            .Replace('+', '-')
            .Replace('/', '_');
        var expiresAt = now.AddDays(365);
        _context.UserApiTokens.Add(new UserApiToken
        {
            UserId = userId,
            TokenHash = HashToken(token),
            //Purpose = purpose,
            CreatedAt = now,
            ExpiresAt = expiresAt
        });
        await _context.SaveChangesAsync();
        return new ShortcutTokenCreatedDto { Token = token, ExpiresAt = expiresAt };
    }

    private static ShortcutIngestResultDto ToResult(Transaction transaction, bool duplicate) => new()
    {
        Accepted = true,
        Duplicate = duplicate,
        Id = transaction.Id,
        Title = transaction.Title,
        Type = transaction.Type,
        Amount = transaction.Amount,
        Source = transaction.Source,
        Timestamp = transaction.TransactionDate,
        Message = duplicate
            ? $"Duplicate skipped: ₹{transaction.Amount.ToString("N2", CultureInfo.InvariantCulture)} was already tracked in the last {DuplicateDetector.DefaultWindowMinutes} minutes."
            : $"Saved ₹{transaction.Amount.ToString("N2", CultureInfo.InvariantCulture)} from {transaction.Title} ({transaction.Source})"
    };
}
