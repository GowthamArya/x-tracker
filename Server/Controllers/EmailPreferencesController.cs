using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using XTracker.Api.Services;

namespace XTracker.Api.Controllers;

[ApiController]
[Route("api/email")]
public sealed class EmailPreferencesController : ControllerBase
{
    private readonly EmailPreferenceService _preferences;
    private readonly EmailUnsubscribeService _unsubscribe;

    public EmailPreferencesController(
        EmailPreferenceService preferences,
        EmailUnsubscribeService unsubscribe)
    {
        _preferences = preferences;
        _unsubscribe = unsubscribe;
    }

    // GET: api/email/unsubscribe?token=...
    // The link in an email opens this endpoint. No login is needed.
    [HttpGet("unsubscribe")]
    [AllowAnonymous]
    public async Task<IActionResult> Unsubscribe([FromQuery] string? token, CancellationToken cancellationToken)
    {
        if (!_unsubscribe.TryReadEmail(token, out var email))
        {
            return Content(
                Page("This link is not valid", "Open your newest X-Tracker email and use its unsubscribe link."),
                "text/html");
        }

        var updated = await _preferences.UnsubscribeAsync(email, cancellationToken);
        if (!updated)
        {
            return Content(
                Page("Address not found", "This email address is not linked to an X-Tracker account."),
                "text/html");
        }

        return Content(
            Page("You are unsubscribed", $"{email} will not get X-Tracker emails again."),
            "text/html");
    }

    private static string Page(string heading, string message) => $"""
        <!doctype html>
        <html lang="en">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>{heading} · X-Tracker</title>
        </head>
        <body style="margin:0;display:flex;min-height:100vh;align-items:center;justify-content:center;background:#fdf6f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#20191a;">
          <main style="max-width:420px;margin:24px;padding:28px;background:#ffffff;border:1px solid #eadfe0;border-radius:18px;text-align:center;">
            <h1 style="margin:0 0 10px;font-size:22px;">{heading}</h1>
            <p style="margin:0;color:#6d5f62;font-size:14px;line-height:1.6;">{message}</p>
          </main>
        </body>
        </html>
        """;
}
