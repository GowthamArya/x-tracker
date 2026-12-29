namespace XTracker.Api.Services;

/// <summary>
/// Decides when two Shortcut ingests describe the same payment.
/// A new ingest is a duplicate only when the details match (source, type,
/// amount and title) and both ingests arrived inside one short window.
/// An amount that matches an older transaction is not a duplicate.
/// Change the window with Shortcut:DuplicateWindowMinutes in appsettings.
/// </summary>
public static class DuplicateDetector
{
    public const int DefaultWindowMinutes = 5;

    public static TimeSpan Window(IConfiguration? configuration)
    {
        var minutes = configuration?.GetValue<int?>("Shortcut:DuplicateWindowMinutes");
        var value = minutes is > 0 ? minutes.Value : DefaultWindowMinutes;
        return TimeSpan.FromMinutes(value);
    }

    public static string NormalizeTitle(string? title)
    {
        var words = (title ?? string.Empty).Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries);
        return string.Join(' ', words).ToLowerInvariant();
    }

    public static bool DetailsMatch(
        string? incomingTitle,
        decimal incomingAmount,
        string? candidateTitle,
        decimal candidateAmount) =>
        incomingAmount == candidateAmount &&
        NormalizeTitle(incomingTitle) == NormalizeTitle(candidateTitle);

    public static bool IsInsideWindow(DateTime earlierArrival, DateTime laterArrival, TimeSpan window) =>
        laterArrival >= earlierArrival && laterArrival - earlierArrival <= window;
}
