using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Google;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using XTracker.Api.Data;
using XTracker.Api.Models;
using XTracker.Api.Services;

namespace XTracker.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class AuthController : ControllerBase
{
    private readonly XTrackerDbContext _context;
    private readonly JwtService _jwtService;
    private readonly NativeAuthCodeStore _nativeAuthCodes;

    public AuthController(
        XTrackerDbContext context,
        JwtService jwtService,
        NativeAuthCodeStore nativeAuthCodes)
    {
        _context = context;
        _jwtService = jwtService;
        _nativeAuthCodes = nativeAuthCodes;
    }

    [HttpGet("google")]
    public IActionResult GoogleLogin()
    {
        var returnUrl = Request.Query["returnUrl"].ToString();

        // Do not start another Google OAuth flow when the browser already has
        // a valid X-Tracker session.
        if (User.Identity?.IsAuthenticated == true)
        {
            if (NativeAuthCodeStore.IsNativeCallback(returnUrl))
            {
                if (!int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId))
                {
                    return Unauthorized("The current session does not contain a valid user ID.");
                }

                return RedirectToNativeCallback(returnUrl, userId);
            }

            return Redirect(
                string.IsNullOrWhiteSpace(returnUrl)
                    ? "/tabs/dashboard"
                    : returnUrl
            );
        }

        var redirectUri = "/api/auth/google-callback";
        if (!string.IsNullOrWhiteSpace(returnUrl))
        {
            redirectUri = $"/api/auth/google-callback?returnUrl={System.Net.WebUtility.UrlEncode(returnUrl)}";
        }

        var properties = new AuthenticationProperties
        {
            RedirectUri = redirectUri
        };

        return Challenge(
            properties,
            GoogleDefaults.AuthenticationScheme
        );
    }

    [HttpGet("google-callback")]
    public async Task<IActionResult> GoogleCallback()
    {
        var result =
            await HttpContext.AuthenticateAsync(
                "XTrackerCookie"
            );

        if (!result.Succeeded ||
            result.Principal == null)
        {
            return Unauthorized();
        }

        var claims = result.Principal.Claims;

        var googleId =
            claims.FirstOrDefault(
                x => x.Type == ClaimTypes.NameIdentifier
            )?.Value;

        var email =
            claims.FirstOrDefault(
                x => x.Type == ClaimTypes.Email
            )?.Value;

        var name =
            claims.FirstOrDefault(
                x => x.Type == ClaimTypes.Name
            )?.Value;

        var photoUrl =
            claims.FirstOrDefault(x =>
                x.Type == "picture" ||
                x.Type == "urn:google:picture" ||
                x.Type == "http://schemas.google.com/claims/picture"
            )?.Value;

        if (string.IsNullOrWhiteSpace(googleId) ||
            string.IsNullOrWhiteSpace(email))
        {
            return Unauthorized(
                "Google account information is missing."
            );
        }

        var user = await _context.Users
            .FirstOrDefaultAsync(
                x => x.GoogleId == googleId
            );

        if (user == null)
        {
            user = new User
            {
                Name = name ?? email,
                Email = email,
                GoogleId = googleId,
                PhotoUrl = string.IsNullOrWhiteSpace(photoUrl) ? null : photoUrl,
                CreatedAt = DateTime.UtcNow
            };

            _context.Users.Add(user);

            await _context.SaveChangesAsync();
        }
        else if (!string.IsNullOrWhiteSpace(photoUrl) && user.PhotoUrl != photoUrl)
        {
            // Google can change the picture link. Keep the newest one.
            user.PhotoUrl = photoUrl;
            await _context.SaveChangesAsync();
        }

        // Create X-Tracker identity
        var xTrackerClaims = new List<Claim>
        {
            new(
                ClaimTypes.NameIdentifier,
                user.Id.ToString()
            ),

            new(
                ClaimTypes.Name,
                user.Name
            ),

            new(
                ClaimTypes.Email,
                user.Email
            ),

            new(
                "picture",
                photoUrl ?? string.Empty
            )
        };

        var identity = new ClaimsIdentity(
            xTrackerClaims,
            "XTrackerCookie"
        );

        var principal =
            new ClaimsPrincipal(identity);

        // Create X-Tracker authentication cookie
        await HttpContext.SignInAsync(
            "XTrackerCookie",
            principal,
            new AuthenticationProperties
            {
                IsPersistent = true,
                ExpiresUtc = DateTimeOffset.UtcNow.AddDays(30),
                AllowRefresh = true
            }
        );
        string? returnUrl = Request.Query["returnUrl"];
        if (!string.IsNullOrWhiteSpace(returnUrl))
        {
            if (NativeAuthCodeStore.IsNativeCallback(returnUrl))
            {
                return RedirectToNativeCallback(returnUrl, user.Id);
            }

            return Redirect(returnUrl);
        }
        string dashboardUrl = Environment.GetEnvironmentVariable("DASHBOARD_URL") ?? "/tabs/dashboard";
        return Redirect(dashboardUrl);
    }

    private IActionResult RedirectToNativeCallback(string returnUrl, int userId)
    {
        var code = _nativeAuthCodes.Create(userId);
        return Redirect($"{returnUrl}?code={Uri.EscapeDataString(code)}");
    }

    [HttpPost("exchange")]
    public async Task<IActionResult> ExchangeNativeCode([FromBody] NativeAuthExchangeRequest request)
    {
        if (!_nativeAuthCodes.TryConsume(request.Code, out var userId))
        {
            return Unauthorized();
        }

        var user = await _context.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(x => x.Id == userId);

        if (user is null)
        {
            return Unauthorized();
        }

        await SignInNativeCookie(user);
        return Ok(new { token = _jwtService.GenerateToken(user) });
    }

    [HttpPost("refresh")]
    public async Task<IActionResult> RefreshNativeSession()
    {
        var result = await HttpContext.AuthenticateAsync("XTrackerCookie");
        if (!result.Succeeded || result.Principal is null ||
            !int.TryParse(result.Principal.FindFirstValue(ClaimTypes.NameIdentifier), out var userId))
        {
            return Unauthorized();
        }

        var user = await _context.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(x => x.Id == userId);
        if (user is null)
        {
            return Unauthorized();
        }

        await SignInNativeCookie(user);
        return Ok(new { token = _jwtService.GenerateToken(user) });
    }

    private Task SignInNativeCookie(User user)
    {
        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new(ClaimTypes.Name, user.Name),
            new(ClaimTypes.Email, user.Email),
            new("picture", user.PhotoUrl ?? string.Empty)
        };
        var principal = new ClaimsPrincipal(new ClaimsIdentity(claims, "XTrackerCookie"));

        return HttpContext.SignInAsync(
            "XTrackerCookie",
            principal,
            new AuthenticationProperties
            {
                IsPersistent = true,
                ExpiresUtc = DateTimeOffset.UtcNow.AddDays(30),
                AllowRefresh = true
            });
    }

    [HttpGet("me")]
    public async Task<IActionResult> Me()
    {
        if (!int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId))
        {
            return Unauthorized();
        }

        var user = await _context.Users
            .AsNoTracking()
            .Where(x => x.Id == userId)
            .Select(x => new { x.Id, x.Name, x.Email, x.PhotoUrl })
            .FirstOrDefaultAsync();

        if (user is null)
        {
            return Unauthorized();
        }

        return Ok(new
        {
            user.Id,
            user.Name,
            user.Email,
            PhotoUrl = user.PhotoUrl ?? User.FindFirstValue("picture")
        });
    }

    [HttpPut("me")]
    public async Task<IActionResult> UpdateProfile([FromBody] UpdateProfileRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Name))
        {
            return BadRequest("Name cannot be empty.");
        }

        if (!int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId))
        {
            return Unauthorized();
        }

        var user = await _context.Users.FirstOrDefaultAsync(x => x.Id == userId);
        if (user is null)
        {
            return Unauthorized();
        }

        user.Name = request.Name.Trim();

        if (request.PhotoUrl is not null)
        {
            var photoUrl = request.PhotoUrl.Trim();
            if (photoUrl.Length == 0)
            {
                user.PhotoUrl = null;
            }
            else
            {
                var isBuiltInAsset = photoUrl.StartsWith("/assets/", StringComparison.OrdinalIgnoreCase)
                    && !photoUrl.Contains("..", StringComparison.Ordinal);
                if (photoUrl.Length > 500 ||
                    (!isBuiltInAsset &&
                        (!Uri.TryCreate(photoUrl, UriKind.Absolute, out var uri) ||
                            (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps))))
                {
                    return BadRequest("Enter a valid image URL that starts with http:// or https://.");
                }

                user.PhotoUrl = photoUrl;
            }
        }

        await _context.SaveChangesAsync();

        return Ok(new
        {
            user.Id,
            user.Name,
            user.Email,
            PhotoUrl = user.PhotoUrl ?? User.FindFirstValue("picture")
        });
    }

    [HttpPost("logout")]
    public async Task<IActionResult> Logout()
    {
        await HttpContext.SignOutAsync(
            "XTrackerCookie"
        );
        return Ok();
    }

    [HttpDelete("me")]
    public async Task<IActionResult> DeleteMe()
    {
        if (!User.Identity?.IsAuthenticated ?? true)
        {
            return Unauthorized();
        }

        var currentUserId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!int.TryParse(currentUserId, out var userId))
        {
            return Unauthorized();
        }

        await using var transaction = await _context.Database.BeginTransactionAsync();

        var accountIds = await _context.Accounts
            .Where(a => a.UserId == userId)
            .Select(a => a.Id)
            .ToListAsync();

        var categoryIds = await _context.Categories
            .Where(c => c.UserId == userId)
            .Select(c => c.Id)
            .ToListAsync();

        var sharedTripIds = await _context.TripMembers
            .Where(m => m.UserId == userId)
            .Select(m => m.TripId)
            .Distinct()
            .ToListAsync();

        var ownedTripIds = await _context.Trips
            .Where(t => t.CreatedByUserId == userId)
            .Select(t => t.Id)
            .ToListAsync();

        var userTripMemberIds = await _context.TripMembers
            .Where(m => m.UserId == userId)
            .Select(m => m.Id)
            .ToListAsync();

        var expenseIdsToDelete = await _context.TripExpenses
            .Where(e =>
                e.AddedByUserId == userId ||
                userTripMemberIds.Contains(e.PaidByTripMemberId) ||
                ownedTripIds.Contains(e.TripId))
            .Select(e => e.Id)
            .ToListAsync();

        if (expenseIdsToDelete.Count > 0)
        {
            await _context.TripExpenseParticipants
                .Where(p => expenseIdsToDelete.Contains(p.TripExpenseId))
                .ExecuteDeleteAsync();

            await _context.TripExpenses
                .Where(e => expenseIdsToDelete.Contains(e.Id))
                .ExecuteDeleteAsync();
        }

        if (sharedTripIds.Count > 0)
        {
            await _context.TripInvites
                .Where(i => sharedTripIds.Contains(i.TripId) && i.CreatedByUserId == userId)
                .ExecuteDeleteAsync();

            await _context.TripMembers
                .Where(m => sharedTripIds.Contains(m.TripId) && m.UserId == userId)
                .ExecuteDeleteAsync();
        }

        if (ownedTripIds.Count > 0)
        {
            await _context.TripInvites
                .Where(i => ownedTripIds.Contains(i.TripId))
                .ExecuteDeleteAsync();

            await _context.TripMembers
                .Where(m => ownedTripIds.Contains(m.TripId))
                .ExecuteDeleteAsync();

            await _context.Trips
                .Where(t => ownedTripIds.Contains(t.Id))
                .ExecuteDeleteAsync();
        }

        if (accountIds.Count > 0)
        {
            await _context.Transactions
                .Where(t => accountIds.Contains(t.AccountId))
                .ExecuteDeleteAsync();

            await _context.Accounts
                .Where(a => accountIds.Contains(a.Id))
                .ExecuteDeleteAsync();
        }

        if (categoryIds.Count > 0)
        {
            await _context.Categories
                .Where(c => categoryIds.Contains(c.Id))
                .ExecuteDeleteAsync();
        }

        await _context.Transactions
            .Where(t => t.UserId == userId)
            .ExecuteDeleteAsync();

        await _context.Users
            .Where(u => u.Id == userId)
            .ExecuteDeleteAsync();

        await transaction.CommitAsync();

        await HttpContext.SignOutAsync("XTrackerCookie");

        return NoContent();
    }
}

public sealed record NativeAuthExchangeRequest(string Code);

public sealed record UpdateProfileRequest(
    [System.ComponentModel.DataAnnotations.Required]
    [System.ComponentModel.DataAnnotations.StringLength(100, MinimumLength = 1)]
    string Name,
    [System.ComponentModel.DataAnnotations.StringLength(500)]
    string? PhotoUrl = null);
