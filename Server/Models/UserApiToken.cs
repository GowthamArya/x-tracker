using System.ComponentModel.DataAnnotations;

namespace XTracker.Api.Models;

public class UserApiToken
{
    public long Id { get; set; }
    public int UserId { get; set; }

    [Required, MaxLength(64)]
    public string TokenHash { get; set; } = string.Empty;

    // [Required, MaxLength(32)]
    // public string Purpose { get; set; } = "shortcut";

    public DateTime ExpiresAt { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? RevokedAt { get; set; }

    public User User { get; set; } = null!;
}
