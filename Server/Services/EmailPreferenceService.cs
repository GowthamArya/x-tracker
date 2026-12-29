using Microsoft.EntityFrameworkCore;
using XTracker.Api.Data;
using XTracker.Api.Models;

namespace XTracker.Api.Services;

/// <summary>
/// Reads and writes the existing email flag for an address
/// (UserNotificationPreferences.EmailEnabled).
/// </summary>
public sealed class EmailPreferenceService
{
    private readonly XTrackerDbContext _context;

    public EmailPreferenceService(XTrackerDbContext context)
    {
        _context = context;
    }

    /// <summary>
    /// False only when the address belongs to a user who turned email off.
    /// Guests and users with no preference row can still get trip email.
    /// </summary>
    public async Task<bool> CanSendAsync(string? email, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(email))
        {
            return false;
        }

        var normalized = email.Trim().ToLowerInvariant();
        var enabled = await (from user in _context.Users
                             join preference in _context.UserNotificationPreferences
                                 on user.Id equals preference.UserId into preferences
                             from preference in preferences.DefaultIfEmpty()
                             where user.Email.ToLower() == normalized
                             select (bool?)preference.EmailEnabled)
            .FirstOrDefaultAsync(cancellationToken);

        return enabled != false;
    }

    public async Task<bool> UnsubscribeAsync(string email, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(email))
        {
            return false;
        }

        var normalized = email.Trim().ToLowerInvariant();
        var userId = await _context.Users
            .Where(user => user.Email.ToLower() == normalized)
            .Select(user => (int?)user.Id)
            .FirstOrDefaultAsync(cancellationToken);

        if (userId is null)
        {
            return false;
        }

        var row = await _context.UserNotificationPreferences
            .FirstOrDefaultAsync(item => item.UserId == userId.Value, cancellationToken);
        if (row is null)
        {
            row = new UserNotificationPreferences { UserId = userId.Value };
            _context.UserNotificationPreferences.Add(row);
        }

        row.EmailEnabled = false;
        row.UpdatedAt = DateTime.UtcNow;
        await _context.SaveChangesAsync(cancellationToken);
        return true;
    }
}
