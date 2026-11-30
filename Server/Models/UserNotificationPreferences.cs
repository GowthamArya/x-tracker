namespace XTracker.Api.Models;

public class UserNotificationPreferences
{
    public int UserId { get; set; }
    public bool EmailEnabled { get; set; }
    public DateTime UpdatedAt { get; set; }
    public User User { get; set; } = null!;
}
