namespace XTracker.Api.Models;

public class UserShortcutRules
{
    public int UserId { get; set; }
    public string RulesJson { get; set; } = "{}";
    public DateTime UpdatedAt { get; set; }
    public User User { get; set; } = null!;
}
