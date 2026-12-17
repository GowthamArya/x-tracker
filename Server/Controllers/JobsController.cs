using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using XTracker.Api.Data;
using XTracker.Api.Services;

namespace XTracker.Api.Controllers;

[ApiController]
[AllowAnonymous]
[Route("api/jobs")]
public sealed class JobsController : ControllerBase
{
    private readonly XTrackerDbContext _context;
    private readonly IEmailService _emailService;
    private readonly IConfiguration _configuration;

    public JobsController(
        XTrackerDbContext context,
        IEmailService emailService,
        IConfiguration configuration)
    {
        _context = context;
        _emailService = emailService;
        _configuration = configuration;
    }

    [HttpGet("shortcut-reminders")]
    [HttpPost("shortcut-reminders")]
    public async Task<IActionResult> SendShortcutReminders([FromQuery] string? key, CancellationToken cancellationToken)
    {
        var expectedKey = _configuration["Jobs:ShortcutReminderKey"];
        if (string.IsNullOrWhiteSpace(expectedKey))
        {
            return StatusCode(StatusCodes.Status503ServiceUnavailable, new { message = "Job key is not configured." });
        }

        var providedKey = Request.Headers["X-Job-Key"].FirstOrDefault()
            ?? (Request.Headers.Authorization.FirstOrDefault()?.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase) == true
                ? Request.Headers.Authorization.FirstOrDefault()![7..].Trim()
                : null)
            ?? key;

        if (string.IsNullOrWhiteSpace(providedKey) ||
            !CryptographicOperations.FixedTimeEquals(
                Encoding.UTF8.GetBytes(providedKey),
                Encoding.UTF8.GetBytes(expectedKey)))
        {
            return Unauthorized(new { message = "Invalid job key." });
        }

        var indiaTimeZone = TimeZoneInfo.FindSystemTimeZoneById("India Standard Time");
        var indiaToday = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, indiaTimeZone).Date;
        var dayStartUtc = TimeZoneInfo.ConvertTimeToUtc(indiaToday, indiaTimeZone);
        var dayEndUtc = TimeZoneInfo.ConvertTimeToUtc(indiaToday.AddDays(1), indiaTimeZone);

        var pending = await _context.Transactions
            .AsNoTracking()
            .Include(t => t.Category)
            .Include(t => t.User)
            .Where(t => t.Category != null &&
                        t.Category.Name.ToLower() == "shortcut imports" &&
                        //t.TransactionDate >= dayStartUtc &&
                        t.TransactionDate < dayEndUtc &&
                        t.User != null &&
                        !string.IsNullOrWhiteSpace(t.User.Email))
            .OrderByDescending(t => t.TransactionDate)
            .ThenByDescending(t => t.Id)
            .ToListAsync(cancellationToken);

        var byUser = pending.GroupBy(t => t.User!.Email.Trim(), StringComparer.OrdinalIgnoreCase).ToList();
        foreach (var group in byUser)
        {
            await _emailService.SendShortcutImportReminderAsync(group.Key, group.ToList(), cancellationToken);
        }

        return Ok(new
        {
            dateIst = indiaToday.ToString("yyyy-MM-dd"),
            usersNotified = byUser.Count,
            transactionsIncluded = pending.Count
        });
    }
}
