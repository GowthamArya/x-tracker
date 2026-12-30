using System.Globalization;
using System.Text.RegularExpressions;

namespace XTracker.Api.Services;

/// <summary>
/// Drops Shortcut alerts that are not payments. Two groups are ignored:
/// X-Tracker's own emails, and messages with words that mark a non-payment
/// (loan, due, offer, EMI, OTP and similar).
/// </summary>
public static class ShortcutMessageFilter
{
    public const string XTrackerEmailReason = "xtracker-email";
    public const string NonTransactionReason = "non-transaction-message";

    private static readonly Regex XTrackerMarker = new(
        @"x[\s\-_]?tracker",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant,
        TimeSpan.FromMilliseconds(50));

    // Whole words only, so words like "dues" or "overdue" do not match.
    private static readonly Regex NonTransactionWords = new(
        @"\b(loans?|due|offers?|emis?|otp|reminders?|statements?|eligible|declined|failed|unsuccessful)\b",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant,
        TimeSpan.FromMilliseconds(50));

    private static readonly Regex AmountPattern = new(
        @"(?:₹|INR|Rs\.?|USD|\$)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)",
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

            if (NonTransactionWords.IsMatch(text))
            {
                return NonTransactionReason;
            }
        }
        catch (RegexMatchTimeoutException)
        {
            // A timeout must not block a real payment alert.
            return null;
        }

        return null;
    }

    /// <summary>Reads the first rupee or dollar amount from the title or body.</summary>
    public static decimal? ExtractAmount(string? title, string? body)
    {
        foreach (var text in new[] { title, body })
        {
            if (string.IsNullOrWhiteSpace(text))
            {
                continue;
            }

            try
            {
                var match = AmountPattern.Match(text);
                if (match.Success &&
                    decimal.TryParse(
                        match.Groups[1].Value.Replace(",", string.Empty),
                        NumberStyles.Number,
                        CultureInfo.InvariantCulture,
                        out var amount) &&
                    amount > 0)
                {
                    return amount;
                }
            }
            catch (RegexMatchTimeoutException)
            {
                // Try the next field.
            }
        }

        return null;
    }
}
