using System.Text.RegularExpressions;

namespace XTracker.Api.Services;

/// <summary>
/// Drops Shortcut alerts that are not payments. Two groups are ignored:
/// X-Tracker's own emails, and reminder messages that contain the word "due".
/// </summary>
public static class ShortcutMessageFilter
{
    public const string XTrackerEmailReason = "xtracker-email";
    public const string ReminderDueReason = "reminder-due";

    private static readonly Regex XTrackerMarker = new(
        @"x[\s\-_]?tracker",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant,
        TimeSpan.FromMilliseconds(50));

    // Whole word only, so words like "dues" or "overdue" do not match.
    private static readonly Regex DueWord = new(
        @"\bdue\b",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant,
        TimeSpan.FromMilliseconds(50));

    /// <summary>
    /// Returns the ignore reason, or null when the message can become a transaction.
    /// </summary>
    public static string? IgnoreReason(string? title, string? body)
    {
        var text = $"{title} {body}";

        try
        {
            if (XTrackerMarker.IsMatch(text))
            {
                return XTrackerEmailReason;
            }

            if (DueWord.IsMatch(text))
            {
                return ReminderDueReason;
            }
        }
        catch (RegexMatchTimeoutException)
        {
            // A timeout must not block a real payment alert.
            return null;
        }

        return null;
    }
}
