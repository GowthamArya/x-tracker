using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using XTracker.Api.Data;
using XTracker.Api.DTOs;
using XTracker.Api.Models;
using XTracker.Api.Services;

namespace XTracker.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class TripsController : BaseController
{
    private readonly XTrackerDbContext _context;
    private readonly AppCache _cache;

    public TripsController(XTrackerDbContext context, AppCache cache)
    {
        _context = context;
        _cache = cache;
    }

    // GET: api/Trips/{id}/balances
    [HttpGet("{id:int}/balances")]
    public async Task<ActionResult<TripBalancesResponseDto>> GetBalances(int id)
    {
        var currentUserId = CurrentUserId;

        // Verify the user is a member of the trip
        var isMember = await _context.TripMembers.AnyAsync(m => m.TripId == id && m.UserId == currentUserId);
        if (!isMember)
        {
            return Forbid();
        }

        // Load members
        var members = await _context.TripMembers
            .Where(m => m.TripId == id)
            .Select(m => new { m.Id, m.Name, m.UserId })
            .ToListAsync();

        // Load expenses with participants for the trip
        var expenses = await _context.TripExpenses
            .Where(e => e.TripId == id)
            .Select(e => new
            {
                e.Id,
                e.Amount,
                e.Description,
                e.Notes,
                e.ExpenseDate,
                PaidById = e.PaidByTripMemberId,
                Participants = e.Participants.Select(p => new { p.TripMemberId, p.ShareAmount })
            })
            .ToListAsync();

        var result = new List<TripMemberBalanceDto>();

        // initialize map
        var map = members.ToDictionary(m => m.Id, m => new TripMemberBalanceDto
        {
            TripMemberId = m.Id,
            Name = m.Name,
            TotalPaid = 0m,
            TotalShare = 0m,
            Balance = 0m,
            IsCurrentUser = m.UserId == currentUserId
        });

        // Aggregate
        foreach (var e in expenses)
        {
            // add to payer
            if (map.TryGetValue(e.PaidById, out var payer))
            {
                payer.TotalPaid += e.Amount;
            }

            // sum explicit shares and count participants without share
            decimal explicitSum = 0m;
            int noShareCount = 0;
            foreach (var p in e.Participants)
            {
                if (p.ShareAmount.HasValue)
                {
                    explicitSum += p.ShareAmount.Value;
                }
                else
                {
                    noShareCount++;
                }
            }

            decimal remaining = e.Amount - explicitSum;
            decimal perPerson = noShareCount > 0 ? decimal.Round(remaining / noShareCount, 2) : 0m;

            // A settlement moves money between members. It is not spending,
            // so it stays out of the per-expense breakdown.
            var isSettlement =
                (e.Description?.StartsWith("Settlement:", StringComparison.OrdinalIgnoreCase) ?? false) ||
                (e.Notes?.Contains("Settlement", StringComparison.OrdinalIgnoreCase) ?? false);

            // assign shares
            foreach (var p in e.Participants)
            {
                var share = p.ShareAmount ?? perPerson;
                if (map.TryGetValue(p.TripMemberId, out var memberDto))
                {
                    memberDto.TotalShare += share;
                    if (!isSettlement)
                    {
                        memberDto.Items.Add(new TripMemberShareItemDto
                        {
                            ExpenseId = e.Id,
                            Description = e.Description ?? string.Empty,
                            ExpenseDate = e.ExpenseDate,
                            TotalAmount = e.Amount,
                            ShareAmount = share
                        });
                    }
                }
            }
        }

        // finalize balances
        foreach (var kv in map)
        {
            kv.Value.Balance = kv.Value.TotalPaid - kv.Value.TotalShare;
            kv.Value.Items = kv.Value.Items
                .OrderByDescending(item => item.ExpenseDate)
                .ThenByDescending(item => item.ExpenseId)
                .ToList();
            result.Add(kv.Value);
        }

        // sort by current user first, then by name
        result = result.OrderByDescending(r => r.IsCurrentUser).ThenBy(r => r.Name).ToList();

        // Compute simplified debts (Splitwise debt minimization algorithm)
        var debts = new List<TripDebtDto>();

        var debtorList = result
            .Where(b => b.Balance < -0.01m)
            .Select(b => new MutableDebtNode { MemberId = b.TripMemberId, Name = b.Name, Amount = -b.Balance, IsCurrentUser = b.IsCurrentUser })
            .OrderByDescending(d => d.Amount)
            .ToList();

        var creditorList = result
            .Where(b => b.Balance > 0.01m)
            .Select(b => new MutableDebtNode { MemberId = b.TripMemberId, Name = b.Name, Amount = b.Balance, IsCurrentUser = b.IsCurrentUser })
            .OrderByDescending(c => c.Amount)
            .ToList();

        int iIdx = 0, jIdx = 0;

        while (iIdx < debtorList.Count && jIdx < creditorList.Count)
        {
            var d = debtorList[iIdx];
            var c = creditorList[jIdx];

            var settleAmount = Math.Min(d.Amount, c.Amount);
            if (settleAmount > 0.01m)
            {
                debts.Add(new TripDebtDto
                {
                    FromTripMemberId = d.MemberId,
                    FromTripMemberName = d.Name,
                    ToTripMemberId = c.MemberId,
                    ToTripMemberName = c.Name,
                    Amount = decimal.Round(settleAmount, 2),
                    IsFromCurrentUser = d.IsCurrentUser,
                    IsToCurrentUser = c.IsCurrentUser
                });

                d.Amount -= settleAmount;
                c.Amount -= settleAmount;
            }

            if (d.Amount <= 0.01m) iIdx++;
            if (c.Amount <= 0.01m) jIdx++;
        }

        return Ok(new TripBalancesResponseDto
        {
            Balances = result,
            Debts = debts
        });
    }

    private class MutableDebtNode
    {
        public int MemberId { get; set; }
        public string Name { get; set; } = string.Empty;
        public decimal Amount { get; set; }
        public bool IsCurrentUser { get; set; }
    }

    // GET: api/Trips/member-suggestions
    // App users from my other trips. Guests are left out. Each person appears once.
    [HttpGet("member-suggestions")]
    public async Task<ActionResult<List<MemberSuggestionDto>>> GetMemberSuggestions()
    {
        var currentUserId = CurrentUserId;
        var myTripIds = _context.TripMembers
            .Where(m => m.UserId == currentUserId)
            .Select(m => m.TripId);

        var members = await _context.TripMembers
            .AsNoTracking()
            .Where(m => myTripIds.Contains(m.TripId) && m.UserId != null && m.UserId != currentUserId)
            .Select(m => new MemberSuggestionDto
            {
                UserId = m.UserId,
                Name = m.Name,
                Email = m.Email,
                PhotoUrl = _context.Users
                    .Where(u => u.Id == m.UserId)
                    .Select(u => u.PhotoUrl)
                    .FirstOrDefault()
            })
            .ToListAsync();

        var seen = new HashSet<int>();
        var suggestions = new List<MemberSuggestionDto>();
        foreach (var member in members)
        {
            if (member.UserId.HasValue && seen.Add(member.UserId.Value))
            {
                suggestions.Add(member);
            }
        }

        return Ok(suggestions
            .OrderBy(member => member.Name, StringComparer.OrdinalIgnoreCase)
            .ToList());
    }

    // GET: api/Trips
    [HttpGet]
    public async Task<ActionResult<List<TripDto>>> GetTrips(CancellationToken ct = default)
    {
        var currentUserId = CurrentUserId;

        var tripEntities = await _cache.GetOrCreateAsync(
            _cache.Key(currentUserId, "trips"),
            async _ => await _context.Trips
                .AsNoTracking()
                .Where(t => t.Members.Any(m => m.UserId == currentUserId))
                .OrderByDescending(t => t.CreatedAt)
                .Include(t => t.Members)
                .Include(t => t.Expenses)
                    .ThenInclude(e => e.Participants)
                .ToListAsync(ct),
            TimeSpan.FromSeconds(15));

        var dtos = (tripEntities ?? [])
            .Select(t => ToTripDto(t, currentUserId))
            .ToList();

        return Ok(dtos);
    }

    private static bool IsSettlementExpense(TripExpense expense) =>
        (expense.Description?.StartsWith("Settlement:", StringComparison.OrdinalIgnoreCase) ?? false) ||
        (expense.Notes?.Contains("Settlement", StringComparison.OrdinalIgnoreCase) ?? false);

    private static TripDto ToTripDto(Trip trip, int currentUserId)
    {
        var totalPaid = 0m;
        var yourShare = 0m;
        var currentMemberIds = trip.Members
            .Where(member => member.UserId == currentUserId)
            .Select(member => member.Id)
            .ToHashSet();

        var expenses = trip.Expenses.Where(e => !IsSettlementExpense(e)).ToList();

        foreach (var expense in expenses)
        {
            totalPaid += expense.Amount;

            var explicitShares = expense.Participants
                .Where(p => p.ShareAmount.HasValue)
                .Sum(p => p.ShareAmount!.Value);
            var equalShareCount = expense.Participants.Count(p => !p.ShareAmount.HasValue);
            var equalShare = equalShareCount > 0
                ? decimal.Round((expense.Amount - explicitShares) / equalShareCount, 2)
                : 0m;

            yourShare += expense.Participants
                .Where(p => currentMemberIds.Contains(p.TripMemberId))
                .Sum(p => p.ShareAmount ?? equalShare);
        }

        return new TripDto
        {
            Id = trip.Id,
            Name = trip.Name,
            Description = trip.Description,
            StartDate = trip.StartDate,
            EndDate = trip.EndDate,
            CreatedByUserId = trip.CreatedByUserId,
            CreatedAt = trip.CreatedAt,
            MemberCount = trip.Members.Count,
            ExpenseCount = expenses.Count,
            TotalPaid = totalPaid,
            YourShare = yourShare,
            IsActive = trip.IsActive,
            CoverImageUrl = trip.CoverImageUrl,
        };
    }

    private static bool TryNormalizeCoverUrl(string? raw, out string? value, out string? error)
    {
        value = null;
        error = null;
        var trimmed = raw?.Trim();
        if (string.IsNullOrEmpty(trimmed))
        {
            return true;
        }

        var isBuiltInAsset = trimmed.StartsWith("/assets/", StringComparison.OrdinalIgnoreCase)
            && !trimmed.Contains("..", StringComparison.Ordinal);
        if (trimmed.Length > 500 ||
            (!isBuiltInAsset &&
                (!Uri.TryCreate(trimmed, UriKind.Absolute, out var uri) ||
                    (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps))))
        {
            error = "Enter a valid image URL that starts with http:// or https://.";
            return false;
        }

        value = trimmed;
        return true;
    }

    // POST: api/Trips
    [HttpPost]
    public async Task<ActionResult<TripDto>> CreateTrip(TripCreateRequestDto request)
    {
        if (string.IsNullOrWhiteSpace(request.Name))
        {
            return BadRequest("Trip name is required.");
        }

        if (!TryNormalizeCoverUrl(request.CoverImageUrl, out var coverUrl, out var coverError))
        {
            return BadRequest(coverError);
        }

        var trip = new Trip
        {
            Name = request.Name.Trim(),
            Description = request.Description?.Trim(),
            StartDate = request.StartDate,
            EndDate = request.EndDate,
            CreatedByUserId = CurrentUserId,
            CreatedAt = DateTime.UtcNow,
            CoverImageUrl = coverUrl
        };

        _context.Trips.Add(trip);

        await _context.SaveChangesAsync();

        // Add creator as member (populate name from user record)
        var user = await _context.Users.FirstOrDefaultAsync(u => u.Id == CurrentUserId);

        var member = new TripMember
        {
            TripId = trip.Id,
            UserId = CurrentUserId,
            Name = user?.Name ?? string.Empty,
            Email = user?.Email,
            JoinedAt = DateTime.UtcNow,
            IsOwner = true
        };

        _context.TripMembers.Add(member);

        await _context.SaveChangesAsync();
        _cache.InvalidateUser(CurrentUserId);

        return CreatedAtAction(nameof(GetTrip), new { id = trip.Id }, new TripDto
        {
            Id = trip.Id,
            Name = trip.Name,
            Description = trip.Description,
            StartDate = trip.StartDate,
            EndDate = trip.EndDate,
            CreatedByUserId = trip.CreatedByUserId,
            CreatedAt = trip.CreatedAt,
            IsActive = trip.IsActive,
            CoverImageUrl = trip.CoverImageUrl,
            MemberCount = 1,
            ExpenseCount = 0
        });
    }

    // GET: api/Trips/1
    [HttpGet("{id:int}")]
    public async Task<ActionResult<TripDto>> GetTrip(int id)
    {
        var currentUserId = CurrentUserId;

        var trip = await _context.Trips
            .AsNoTracking()
            .Where(t => t.Id == id && t.Members.Any(m => m.UserId == currentUserId))
            .Include(t => t.Members)
            .Include(t => t.Expenses)
                .ThenInclude(e => e.Participants)
            .FirstOrDefaultAsync();

        if (trip is null)
        {
            return NotFound();
        }

        return Ok(ToTripDto(trip, currentUserId));
    }

    // DELETE: api/Trips/{id}
    [HttpDelete("{id:int}")]
    public async Task<IActionResult> DeleteTrip(int id)
    {
        var trip = await _context.Trips.FirstOrDefaultAsync(t => t.Id == id);

        if (trip is null)
        {
            return NotFound();
        }

        var isOwner = await _context.TripMembers.AnyAsync(m => m.TripId == id && m.UserId == CurrentUserId && m.IsOwner);
        if (!isOwner)
        {
            return Forbid();
        }

        // Remove dependants explicitly because expense/member relationships intentionally use NoAction.
        var participants = await _context.TripExpenseParticipants
            .Where(p => p.TripExpense.TripId == id)
            .ToListAsync();
        var expenses = await _context.TripExpenses.Where(e => e.TripId == id).ToListAsync();
        var invites = await _context.TripInvites.Where(i => i.TripId == id).ToListAsync();
        var members = await _context.TripMembers.Where(m => m.TripId == id).ToListAsync();
        _context.TripExpenseParticipants.RemoveRange(participants);
        _context.TripExpenses.RemoveRange(expenses);
        _context.TripInvites.RemoveRange(invites);
        _context.TripMembers.RemoveRange(members);
        _context.Trips.Remove(trip);
        await _context.SaveChangesAsync();
        foreach (var memberId in members.Where(m => m.UserId.HasValue).Select(m => m.UserId!.Value).Distinct())
        {
            _cache.InvalidateUser(memberId);
        }
        return NoContent();
    }

    // PUT: api/Trips/{id}/cover
    [HttpPut("{id:int}/cover")]
    public async Task<ActionResult<TripDto>> UpdateCover(int id, [FromBody] TripCoverRequestDto request)
    {
        var trip = await _context.Trips
            .Include(t => t.Members)
            .Include(t => t.Expenses)
                .ThenInclude(e => e.Participants)
            .FirstOrDefaultAsync(t => t.Id == id);

        if (trip is null) return NotFound();

        var isMember = trip.Members.Any(m => m.UserId == CurrentUserId);
        if (!isMember) return Forbid();

        if (!TryNormalizeCoverUrl(request.CoverImageUrl, out var coverUrl, out var coverError))
        {
            return BadRequest(coverError);
        }

        trip.CoverImageUrl = coverUrl;
        await _context.SaveChangesAsync();

        foreach (var memberId in trip.Members.Where(m => m.UserId.HasValue).Select(m => m.UserId!.Value).Distinct())
        {
            _cache.InvalidateUser(memberId);
        }

        return Ok(ToTripDto(trip, CurrentUserId));
    }

    // PATCH/POST/PUT: api/Trips/{id}/status
    [HttpPatch("{id:int}/status")]
    [HttpPost("{id:int}/status")]
    [HttpPut("{id:int}/status")]
    public async Task<ActionResult<TripDto>> UpdateStatus(int id, [FromBody] TripStatusRequestDto request)
    {
        var trip = await _context.Trips
            .Include(t => t.Members)
            .Include(t => t.Expenses)
                .ThenInclude(e => e.Participants)
            .FirstOrDefaultAsync(t => t.Id == id);

        if (trip is null) return NotFound();

        var isMember = trip.Members.Any(m => m.UserId == CurrentUserId);
        if (!isMember) return Forbid();

        var isOwner = trip.CreatedByUserId == CurrentUserId ||
                      trip.Members.Any(m => m.UserId == CurrentUserId && m.IsOwner);
        if (!isOwner) return Forbid();

        trip.IsActive = request.IsActive;
        await _context.SaveChangesAsync();
        var memberIds = trip.Members
            .Where(m => m.UserId.HasValue)
            .Select(m => m.UserId!.Value)
            .Distinct()
            .ToList();
        foreach (var memberId in memberIds) _cache.InvalidateUser(memberId);

        return Ok(ToTripDto(trip, CurrentUserId));
    }

    private static List<decimal> GetSettlementBalances(Trip trip)
    {
        var balances = trip.Members.ToDictionary(member => member.Id, _ => 0m);
        foreach (var expense in trip.Expenses.Where(expense =>
                     !expense.Description.StartsWith("Settlement:") &&
                     !(expense.Notes?.Contains("Settlement") ?? false)))
        {
            balances[expense.PaidByTripMemberId] += expense.Amount;
            var explicitSum = expense.Participants.Where(p => p.ShareAmount.HasValue).Sum(p => p.ShareAmount!.Value);
            var noShareCount = expense.Participants.Count(p => !p.ShareAmount.HasValue);
            var remaining = expense.Amount - explicitSum;
            var perPerson = noShareCount > 0 ? decimal.Round(remaining / noShareCount, 2) : 0m;
            foreach (var participant in expense.Participants)
            {
                balances[participant.TripMemberId] -= participant.ShareAmount ?? perPerson;
            }
        }
        return balances.Values.ToList();
    }
}
