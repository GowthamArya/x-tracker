using System.ComponentModel.DataAnnotations;

namespace XTracker.Api.DTOs;

public sealed class ShortcutRulesDto
{
    public List<string> Sources { get; set; } = new();
    public List<ShortcutMatchRuleDto> Rules { get; set; } = new();
}

public sealed class ShortcutMatchRuleDto
{
    public string Field { get; set; } = "body";
    public string Operator { get; set; } = "contains";
    public string Value { get; set; } = string.Empty;
}

public sealed class ShortcutIngestRequestDto
{
    [Required, MaxLength(100)]
    public string Source { get; set; } = string.Empty;

    [Required, MaxLength(200)]
    public string Title { get; set; } = string.Empty;

    [MaxLength(5000)]
    public string? Body { get; set; }

    // Optional. When it is missing or 0, the server reads the amount from title/body.
    [Range(typeof(decimal), "0", "9999999999999999")]
    public decimal? Amount { get; set; }

    public DateTimeOffset? Timestamp { get; set; }
}

public sealed class ShortcutIngestResultDto
{
    public bool Accepted { get; set; }
    public bool Duplicate { get; set; }
    public string? Reason { get; set; }
    public long? Id { get; set; }
    public string? Title { get; set; }
    public string? Type { get; set; }
    public decimal? Amount { get; set; }
    public string? Source { get; set; }
    public DateTime? Timestamp { get; set; }
    /// <summary>Short text the phone can show in its notification.</summary>
    public string? Message { get; set; }
}

public sealed class ShortcutTokenStatusDto
{
    public bool Valid { get; set; }
    public DateTime? ExpiresAt { get; set; }
}

public sealed class ShortcutTokenCreatedDto
{
    public string Token { get; set; } = string.Empty;
    public DateTime ExpiresAt { get; set; }
}

public sealed class ShortcutNotificationPreferencesDto
{
    public bool EmailEnabled { get; set; }
}
