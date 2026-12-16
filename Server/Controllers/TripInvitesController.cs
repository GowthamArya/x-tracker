using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;
using XTracker.Api.Data;
using XTracker.Api.DTOs;
using XTracker.Api.Models;

namespace XTracker.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class TripInvitesController : BaseController
{
    private readonly XTrackerDbContext _context;

    public TripInvitesController(XTrackerDbContext context)
    {
        _context = context;
    }

    // POST: api/TripInvites/{tripId}
    [HttpPost("{tripId:int}")]
    public async Task<ActionResult<TripInviteDto>> CreateInvite(int tripId)
    {
        var currentUserId = CurrentUserId;

        var isMember = await _context.TripMembers
            .AnyAsync(m => m.TripId == tripId && m.UserId == currentUserId);

        if (!isMember)
        {
            return Forbid();
        }

        var now = DateTime.UtcNow;
        var existingInvite = await _context.TripInvites
            .Where(i => i.TripId == tripId && i.IsActive && (!i.ExpiresAt.HasValue || i.ExpiresAt > now))
            .OrderByDescending(i => i.CreatedAt)
            .FirstOrDefaultAsync();

        if (existingInvite is not null)
        {
            return Ok(await ToDto(existingInvite));
        }

        var invite = new TripInvite
        {
            TripId = tripId,
            Token = Guid.NewGuid().ToString("N"),
            CreatedByUserId = currentUserId,
            CreatedAt = now,
            IsActive = true,
            ExpiresAt = now.AddDays(30)
        };

        _context.TripInvites.Add(invite);

        await _context.SaveChangesAsync();

        return CreatedAtAction(nameof(GetInvite), new { token = invite.Token }, await ToDto(invite));
    }

    // GET: api/TripInvites/trip/{tripId}
    // Authenticated members can retrieve the current active link without creating another token.
    [HttpGet("trip/{tripId:int}")]
    public async Task<ActionResult<TripInviteDto>> GetInviteForTrip(int tripId)
    {
        var isMember = await _context.TripMembers
            .AnyAsync(m => m.TripId == tripId && m.UserId == CurrentUserId);

        if (!isMember)
        {
            return Forbid();
        }

        var invite = await _context.TripInvites
            .Where(i => i.TripId == tripId && i.IsActive && (!i.ExpiresAt.HasValue || i.ExpiresAt > DateTime.UtcNow))
            .OrderByDescending(i => i.CreatedAt)
            .FirstOrDefaultAsync();

        return invite is null ? NotFound() : Ok(await ToDto(invite));
    }

    // GET: api/TripInvites/{token}
    [AllowAnonymous]
    [HttpGet("{token}")]
    public async Task<ActionResult<TripInviteDto>> GetInvite(string token)
    {
        int? currentUserId = int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var parsedUserId)
            ? parsedUserId
            : null;

        var invite = await _context.TripInvites
            .AsNoTracking()
            .Where(i => i.Token == token && i.IsActive && (!i.ExpiresAt.HasValue || i.ExpiresAt > DateTime.UtcNow))
            .Select(i => new TripInviteDto
            {
                Id = i.Id,
                TripId = i.TripId,
                Token = i.Token,
                CreatedAt = i.CreatedAt,
                ExpiresAt = i.ExpiresAt,
                IsActive = i.IsActive,
                TripName = i.Trip != null ? i.Trip.Name : null,
                IsCurrentUserMember = currentUserId.HasValue && _context.TripMembers
                    .Any(m => m.TripId == i.TripId && m.UserId == currentUserId.Value)
            })
            .FirstOrDefaultAsync();

        if (invite is null)
        {
            return NotFound();
        }

        if (currentUserId.HasValue)
        {
            invite.GuestOptions = await _context.TripMembers
                .AsNoTracking()
                .Where(m => m.TripId == invite.TripId && m.UserId == null)
                .Select(m => new TripInviteGuestDto { Id = m.Id, Name = m.Name, Email = m.Email })
                .ToListAsync();
        }

        return Ok(invite);
    }

    private async Task<TripInviteDto> ToDto(TripInvite invite)
    {
        var tripName = await _context.Trips
            .Where(t => t.Id == invite.TripId)
            .Select(t => t.Name)
            .FirstOrDefaultAsync();

        return new TripInviteDto
        {
            Id = invite.Id,
            TripId = invite.TripId,
            Token = invite.Token,
            CreatedAt = invite.CreatedAt,
            ExpiresAt = invite.ExpiresAt,
            IsActive = invite.IsActive,
            TripName = tripName
        };
    }

    // POST: api/TripInvites/{token}/join
    [HttpPost("{token}/join")]
    public async Task<IActionResult> JoinInvite(string token, [FromBody] TripInviteJoinRequestDto? request)
    {
        var invite = await _context.TripInvites
            .FirstOrDefaultAsync(i => i.Token == token && i.IsActive);

        if (invite is null)
        {
            return NotFound();
        }

        if (invite.ExpiresAt.HasValue && invite.ExpiresAt.Value < DateTime.UtcNow)
        {
            return BadRequest("Invite has expired.");
        }

        var currentUserId = CurrentUserId;

        // Prevent duplicate membership: if TripMember exists for this user, return OK
        var existing = await _context.TripMembers
            .FirstOrDefaultAsync(m => m.TripId == invite.TripId && m.UserId == currentUserId);

        if (existing != null)
        {
            return Ok();
        }

        var user = await _context.Users.FirstOrDefaultAsync(u => u.Id == currentUserId);

        if (request?.GuestMemberId.HasValue == true)
        {
            var selectedGuest = await _context.TripMembers.FirstOrDefaultAsync(m =>
                m.Id == request.GuestMemberId.Value && m.TripId == invite.TripId && m.UserId == null);

            if (selectedGuest is null)
                return BadRequest("The selected guest member is no longer available.");

            selectedGuest.UserId = currentUserId;
            selectedGuest.Name = user?.Name ?? selectedGuest.Name;
            selectedGuest.Email = user?.Email ?? selectedGuest.Email;
            selectedGuest.JoinedAt = DateTime.UtcNow;
            await _context.SaveChangesAsync();
            return Ok();
        }

        // If there's an unlinked TripMember with the same email, link it instead of creating a duplicate
        if (user != null)
        {
            var unlinked = await _context.TripMembers
                .FirstOrDefaultAsync(m => m.TripId == invite.TripId && m.UserId == null && m.Email != null && m.Email == user.Email);

            if (unlinked != null)
            {
                unlinked.UserId = currentUserId;
                unlinked.Name = user.Name ?? unlinked.Name;
                await _context.SaveChangesAsync();
                return Ok();
            }
        }

        var member = new TripMember
        {
            TripId = invite.TripId,
            UserId = currentUserId,
            Name = user?.Name ?? string.Empty,
            Email = user?.Email,
            JoinedAt = DateTime.UtcNow,
            IsOwner = false
        };

        _context.TripMembers.Add(member);

        await _context.SaveChangesAsync();

        return Ok();
    }

    // POST: api/TripInvites/{token}/revoke
    [HttpPost("{token}/revoke")]
    public async Task<IActionResult> RevokeInvite(string token)
    {
        var invite = await _context.TripInvites
            .FirstOrDefaultAsync(i => i.Token == token && i.IsActive);

        if (invite is null)
        {
            return NotFound();
        }

        var currentUserId = CurrentUserId;

        var isMember = await _context.TripMembers
            .AnyAsync(m => m.TripId == invite.TripId && m.UserId == currentUserId && m.IsOwner);

        if (!isMember)
        {
            return Forbid();
        }

        invite.IsActive = false;
        await _context.SaveChangesAsync();

        return NoContent();
    }
}
