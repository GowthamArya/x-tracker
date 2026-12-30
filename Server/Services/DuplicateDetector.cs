namespace XTracker.Api.Services;

/// <summary>
/// Decides when a new Shortcut ingest is a duplicate.
/// A new ingest is a duplicate only when the same user already has a
/// transaction with the same amount that arrived inside the short window.
/// Source, type and title are not compared, so an email alert and an SMS
/// alert for one payment are saved only once.
/// Change the window with Shortcut:DuplicateWindowMinutes in appsettings.
/// </summary>
public static class DuplicateDetector
{
    public const int DefaultWindowMinutes = 30;

    public static TimeSpan Window(IConfiguration? configuration)
    {
        var minutes = configuration?.GetValue<int?>("Shortcut:DuplicateWindowMinutes");
        var value = minutes is > 0 ? minutes.Value : DefaultWindowMinutes;
        return TimeSpan.FromMinutes(value);
    }

    public static bool AmountsMatch(decimal first, decimal second) => first == second;
}
