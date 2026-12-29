using Microsoft.AspNetCore.DataProtection;

namespace XTracker.Api.Services;

/// <summary>
/// Creates and reads the signed token in the unsubscribe link of an email.
/// The token carries the recipient address, so the link works without a login.
/// </summary>
public sealed class EmailUnsubscribeService
{
    private const string ProtectorPurpose = "xtracker.email.unsubscribe.v1";
    private readonly IDataProtector _protector;

    public EmailUnsubscribeService(IDataProtectionProvider provider)
    {
        _protector = provider.CreateProtector(ProtectorPurpose);
    }

    public string CreateToken(string email) =>
        _protector.Protect((email ?? string.Empty).Trim().ToLowerInvariant());

    public bool TryReadEmail(string? token, out string email)
    {
        email = string.Empty;
        if (string.IsNullOrWhiteSpace(token))
        {
            return false;
        }

        try
        {
            email = _protector.Unprotect(token).Trim().ToLowerInvariant();
            return email.Length > 0;
        }
        catch
        {
            return false;
        }
    }
}
