using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using XTracker.Api.Data;
using XTracker.Api.DTOs;
using XTracker.Api.Models;
using XTracker.Api.Services;

namespace XTracker.Api.Controllers;

[ApiController]
[Route("api/trips/{tripId:int}/[controller]")]
public class ExpensesController : BaseController
{
    private readonly XTrackerDbContext _context;
    private readonly AppCache _cache;
    private readonly IEmailService _emailService;

    public ExpensesController(XTrackerDbContext context, AppCache cache, IEmailService emailService)
    {
        _context = context;
        _cache = cache;
        _emailService = emailService;
    }

    // GET: api/trips/{tripId}/expenses
    [HttpGet]
    public async Task<ActionResult<List<TripExpenseDto>>> GetExpenses(int tripId)
    {
        var currentUserId = CurrentUserId;

        var isMember = await _context.TripMembers
            .AnyAsync(m => m.TripId == tripId && m.UserId == currentUserId);

        if (!isMember)
        {
            return Forbid();
        }

        var expenses = await _cache.GetOrCreateAsync(_cache.Key(currentUserId, "trip-expenses", tripId.ToString()), _ => _context.TripExpenses
            .AsNoTracking()
            .Where(e => e.TripId == tripId)
            .OrderByDescending(e => e.ExpenseDate)
            .ThenByDescending(e => e.Id)
            .Select(e => new TripExpenseDto
            {
                Id = e.Id,
                TripId = e.TripId,
                CategoryId = e.CategoryId,
                PaidByTripMemberId = e.PaidByTripMemberId,
                PaidByMemberName = e.PaidBy != null ? e.PaidBy.Name : string.Empty,
                AddedByUserId = e.AddedByUserId,
                Description = e.Description,
                Amount = e.Amount,
                ExpenseDate = e.ExpenseDate,
                Notes = e.Notes,
                CreatedAt = e.CreatedAt,
                IsSettlement = e.Description.StartsWith("Settlement:") || (e.Notes != null && e.Notes.Contains("Settlement")),
                Participants = e.Participants.Select(p => new TripExpenseParticipantDto
                {
                    TripMemberId = p.TripMemberId,
                    Name = p.TripMember != null ? p.TripMember.Name : string.Empty,
                    ShareAmount = p.ShareAmount ?? 0m
                }).ToList()
            })
            .ToListAsync(), TimeSpan.FromSeconds(20));

        return Ok(expenses);
    }

    // GET: api/trips/{tripId}/expenses/{id}
    [HttpGet("{id:int}")]
    public async Task<ActionResult<TripExpenseDto>> GetExpense(int tripId, int id)
    {
        var currentUserId = CurrentUserId;

        var isMember = await _context.TripMembers
            .AnyAsync(m => m.TripId == tripId && m.UserId == currentUserId);

        if (!isMember)
        {
            return Forbid();
        }

        var expense = await _context.TripExpenses
            .AsNoTracking()
            .Where(e => e.TripId == tripId && e.Id == id)
            .Select(e => new TripExpenseDto
            {
                Id = e.Id,
                TripId = e.TripId,
                CategoryId = e.CategoryId,
                PaidByTripMemberId = e.PaidByTripMemberId,
                PaidByMemberName = e.PaidBy != null ? e.PaidBy.Name : string.Empty,
                AddedByUserId = e.AddedByUserId,
                Description = e.Description,
                Amount = e.Amount,
                ExpenseDate = e.ExpenseDate,
                Notes = e.Notes,
                CreatedAt = e.CreatedAt,
                IsSettlement = e.Description.StartsWith("Settlement:") || (e.Notes != null && e.Notes.Contains("Settlement")),
                Participants = e.Participants.Select(p => new TripExpenseParticipantDto
                {
                    TripMemberId = p.TripMemberId,
                    Name = p.TripMember != null ? p.TripMember.Name : string.Empty,
                    ShareAmount = p.ShareAmount ?? 0m
                }).ToList()
            })
            .FirstOrDefaultAsync();

        if (expense is null)
        {
            return NotFound();
        }

        return Ok(expense);
    }

    // POST: api/trips/{tripId}/expenses
    [HttpPost]
    public async Task<ActionResult<TripExpenseDto>> CreateExpense(int tripId, TripExpenseRequestDto request)
    {
        var currentUserId = CurrentUserId;

        var member = await _context.TripMembers
            .FirstOrDefaultAsync(m => m.TripId == tripId && m.UserId == currentUserId);

        if (member is null)
        {
            return Forbid();
        }

        // Validate paid by is a trip member
        var paidByMember = await _context.TripMembers
            .FirstOrDefaultAsync(m => m.TripId == tripId && m.Id == request.PaidByTripMemberId);

        if (paidByMember is null)
        {
            return BadRequest("PaidByTripMemberId is not a member of the trip.");
        }

        var expense = new TripExpense
        {
            TripId = tripId,
            CategoryId = request.CategoryId,
            PaidByTripMemberId = request.PaidByTripMemberId,
            AddedByUserId = currentUserId, // ensure added by is server-side
            Description = request.Description.Trim(),
            Amount = request.Amount,
            ExpenseDate = request.ExpenseDate,
            Notes = request.Notes?.Trim(),
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

        _context.TripExpenses.Add(expense);

        // Save participants & custom shares
        if (request.ParticipantShares != null && request.ParticipantShares.Count > 0)
        {
            foreach (var ps in request.ParticipantShares)
            {
                var p = await _context.TripMembers.FirstOrDefaultAsync(tm => tm.TripId == tripId && tm.Id == ps.TripMemberId);

                if (p != null)
                {
                    _context.TripExpenseParticipants.Add(new TripExpenseParticipant
                    {
                        TripExpense = expense,
                        TripMemberId = p.Id,
                        ShareAmount = ps.ShareAmount
                    });
                }
            }
        }
        else
        {
            foreach (var participantId in request.ParticipantTripMemberIds.Distinct())
            {
                var p = await _context.TripMembers.FirstOrDefaultAsync(tm => tm.TripId == tripId && tm.Id == participantId);

                if (p != null)
                {
                    _context.TripExpenseParticipants.Add(new TripExpenseParticipant
                    {
                        TripExpense = expense,
                        TripMemberId = p.Id,
                        ShareAmount = null
                    });
                }
            }
        }

        await _context.SaveChangesAsync();

        _cache.InvalidateUser(currentUserId);
        await SendExpenseNotificationsAsync(tripId, expense.Id);

        return CreatedAtAction(nameof(GetExpenses), new { tripId = tripId }, new TripExpenseDto
        {
            Id = expense.Id,
            TripId = expense.TripId,
            CategoryId = expense.CategoryId,
            PaidByTripMemberId = expense.PaidByTripMemberId,
            PaidByMemberName = paidByMember.Name,
            AddedByUserId = expense.AddedByUserId,
            Description = expense.Description,
            Amount = expense.Amount,
            ExpenseDate = expense.ExpenseDate,
            Notes = expense.Notes,
            CreatedAt = expense.CreatedAt,
            IsSettlement = request.IsSettlement || expense.Description.StartsWith("Settlement:")
        });
    }

    // PUT: api/trips/{tripId}/expenses/{id}
    [HttpPut("{id:int}")]
    public async Task<ActionResult<TripExpenseDto>> UpdateExpense(int tripId, int id, TripExpenseRequestDto request)
    {
        var currentUserId = CurrentUserId;

        var member = await _context.TripMembers
            .FirstOrDefaultAsync(m => m.TripId == tripId && m.UserId == currentUserId);

        if (member is null)
        {
            return Forbid();
        }

        var expense = await _context.TripExpenses
            .Include(e => e.Participants)
            .FirstOrDefaultAsync(e => e.TripId == tripId && e.Id == id);

        if (expense is null)
        {
            return NotFound();
        }

        var paidByMember = await _context.TripMembers
            .FirstOrDefaultAsync(m => m.TripId == tripId && m.Id == request.PaidByTripMemberId);

        if (paidByMember is null)
        {
            return BadRequest("PaidByTripMemberId is not a member of the trip.");
        }

        expense.CategoryId = request.CategoryId;
        expense.PaidByTripMemberId = request.PaidByTripMemberId;
        // Keep AddedByUserId as original (do not change)
        expense.Description = request.Description.Trim();
        expense.Amount = request.Amount;
        expense.ExpenseDate = request.ExpenseDate;
        expense.Notes = request.Notes?.Trim();
        expense.UpdatedAt = DateTime.UtcNow;

        // Replace participants
        _context.TripExpenseParticipants.RemoveRange(expense.Participants);

        if (request.ParticipantShares != null && request.ParticipantShares.Count > 0)
        {
            foreach (var ps in request.ParticipantShares)
            {
                var p = await _context.TripMembers.FirstOrDefaultAsync(tm => tm.TripId == tripId && tm.Id == ps.TripMemberId);

                if (p != null)
                {
                    _context.TripExpenseParticipants.Add(new TripExpenseParticipant
                    {
                        TripExpenseId = expense.Id,
                        TripMemberId = p.Id,
                        ShareAmount = ps.ShareAmount
                    });
                }
            }
        }
        else
        {
            foreach (var participantId in request.ParticipantTripMemberIds.Distinct())
            {
                var p = await _context.TripMembers.FirstOrDefaultAsync(tm => tm.TripId == tripId && tm.Id == participantId);

                if (p != null)
                {
                    _context.TripExpenseParticipants.Add(new TripExpenseParticipant
                    {
                        TripExpenseId = expense.Id,
                        TripMemberId = p.Id,
                        ShareAmount = null
                    });
                }
            }
        }

        await _context.SaveChangesAsync();

        _cache.InvalidateUser(currentUserId);

        return Ok(new TripExpenseDto
        {
            Id = expense.Id,
            TripId = expense.TripId,
            CategoryId = expense.CategoryId,
            PaidByTripMemberId = expense.PaidByTripMemberId,
            PaidByMemberName = paidByMember.Name,
            AddedByUserId = expense.AddedByUserId,
            Description = expense.Description,
            Amount = expense.Amount,
            ExpenseDate = expense.ExpenseDate,
            Notes = expense.Notes,
            CreatedAt = expense.CreatedAt,
            IsSettlement = request.IsSettlement || expense.Description.StartsWith("Settlement:")
        });
    }

    // DELETE: api/trips/{tripId}/expenses/{id}
    [HttpDelete("{id:int}")]
    public async Task<IActionResult> DeleteExpense(int tripId, int id)
    {
        var currentUserId = CurrentUserId;

        var member = await _context.TripMembers
            .FirstOrDefaultAsync(m => m.TripId == tripId && m.UserId == currentUserId);

        if (member is null)
        {
            return Forbid();
        }

        var expense = await _context.TripExpenses.FirstOrDefaultAsync(e => e.TripId == tripId && e.Id == id);

        if (expense is null)
        {
            return NotFound();
        }

        _context.TripExpenses.Remove(expense);

        await _context.SaveChangesAsync();

        _cache.InvalidateUser(currentUserId);

        return NoContent();
    }

    private async Task SendExpenseNotificationsAsync(int tripId, int expenseId)
    {
        var expense = await _context.TripExpenses
            .AsNoTracking()
            .Where(item => item.Id == expenseId && item.TripId == tripId)
            .Select(item => new
            {
                TripName = item.Trip.Name,
                item.Description,
                item.Amount,
                item.ExpenseDate,
                PaidBy = item.PaidBy.Name,
                Participants = item.Participants.Select(participant => new
                {
                    participant.TripMember.Name,
                    participant.ShareAmount
                }).ToList()
            })
            .FirstOrDefaultAsync();
        if (expense is null) return;

        var shareAmounts = CalculateShares(expense.Amount, expense.Participants
            .Select(participant => (participant.Name, participant.ShareAmount)).ToList());
        var recipients = await (from member in _context.TripMembers
                                join user in _context.Users on member.UserId equals user.Id into memberUsers
                                from user in memberUsers.DefaultIfEmpty()
                                where member.TripId == tripId
                                select member.Email ?? user!.Email)
            .Where(email => email != null && email != string.Empty)
            .Distinct()
            .ToListAsync();

        if (recipients.Count > 0)
        {
            await _emailService.SendTripExpenseNotificationAsync(
                recipients.Select(email => email!).ToList(),
                expense.TripName, expense.Description, expense.Amount, expense.ExpenseDate,
                expense.PaidBy, shareAmounts);
        }
    }

    private static IReadOnlyList<(string MemberName, decimal ShareAmount)> CalculateShares(
        decimal total,
        IReadOnlyList<(string Name, decimal? Share)> participants)
    {
        if (participants.Count == 0) return Array.Empty<(string, decimal)>();
        var equalCount = participants.Count(participant => !participant.Share.HasValue);
        var remainingEqual = Math.Max(0m, total - participants.Sum(participant => participant.Share ?? 0m));
        var equalShare = equalCount == 0 ? 0m : Math.Floor(remainingEqual / equalCount * 100m) / 100m;
        var remainingEqualCount = equalCount;
        var shares = new List<(string MemberName, decimal ShareAmount)>();
        foreach (var (name, explicitShare) in participants)
        {
            var share = explicitShare ?? (remainingEqualCount == 1 ? remainingEqual : equalShare);
            if (!explicitShare.HasValue)
            {
                remainingEqual -= share;
                remainingEqualCount--;
            }
            shares.Add((name, share));
        }
        return shares;
    }
}
