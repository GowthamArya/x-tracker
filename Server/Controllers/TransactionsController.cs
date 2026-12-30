using System.Globalization;
using System.Linq.Expressions;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using XTracker.Api.Data;
using XTracker.Api.DTOs;
using XTracker.Api.Models;
using XTracker.Api.Services;

namespace XTracker.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class TransactionsController : BaseController
{
    private static readonly Expression<Func<Transaction, TransactionDto>> Projection = x => new TransactionDto
    {
        Id = x.Id,
        UserId = x.UserId,
        AccountId = x.AccountId,
        CategoryId = x.CategoryId,
        Title = x.Title,
        Amount = x.Amount,
        Type = x.Type,
        TransactionDate = x.TransactionDate,
        Notes = x.Notes,
        Source = x.Source,
        AccountName = x.Account.Name,
        CategoryName = x.Category.Name,
        AddedByName = x.User.Name,
        AddedByPhotoUrl = x.User.PhotoUrl,
        IsJointAccount = x.Account.AccountType == "joint"
    };

    private readonly XTrackerDbContext _context;
    private readonly AppCache _cache;

    public TransactionsController(XTrackerDbContext context, AppCache cache)
    {
        _context = context;
        _cache = cache;
    }

    // GET: api/Transactions?from=&to=&type=&search=&categoryId=
    [HttpGet]
    public async Task<ActionResult<List<TransactionDto>>> GetTransactions(
        [FromQuery] DateTimeOffset? from,
        [FromQuery] DateTimeOffset? to,
        [FromQuery] string? type,
        [FromQuery] string? search,
        [FromQuery] int? categoryId,
        [FromQuery] string? categoryName,
        [FromQuery] int? accountId,
        [FromQuery] int? skip,
        [FromQuery] int? take)
    {
        if (from.HasValue && to.HasValue && to.Value < from.Value)
        {
            return BadRequest("The end date must be on or after the start date.");
        }

        var hasFilter =
            from.HasValue ||
            to.HasValue ||
            !string.IsNullOrWhiteSpace(type) ||
            !string.IsNullOrWhiteSpace(search) ||
            categoryId.HasValue ||
            !string.IsNullOrWhiteSpace(categoryName) ||
            accountId.HasValue;

        // No filter and no paging: serve the cached full list, as before.
        if (!hasFilter && !skip.HasValue && !take.HasValue)
        {
            var cached = await _cache.GetOrCreateAsync(_cache.Key(CurrentUserId, "transactions"), _ => AccessibleTransactions()
                .OrderByDescending(x => x.TransactionDate)
                .Select(Projection)
                .ToListAsync(), TimeSpan.FromSeconds(20));

            return Ok(cached);
        }

        var query = AccessibleTransactions();

        if (from.HasValue)
        {
            var start = from.Value.UtcDateTime;
            query = query.Where(x => x.TransactionDate >= start);
        }

        if (to.HasValue)
        {
            var end = to.Value.UtcDateTime;
            query = query.Where(x => x.TransactionDate <= end);
        }

        if (type is "income" or "expense")
        {
            query = query.Where(x => x.Type == type);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            query = query.Where(x =>
                x.Title.Contains(term) ||
                x.Category.Name.Contains(term) ||
                x.Account.Name.Contains(term) ||
                x.User.Name.Contains(term));
        }

        if (accountId.HasValue)
        {
            var account = accountId.Value;
            query = query.Where(x => x.AccountId == account);
        }

        if (categoryId.HasValue)
        {
            var id = categoryId.Value;
            query = query.Where(x => x.CategoryId == id);
        }
        else if (!string.IsNullOrWhiteSpace(categoryName))
        {
            var name = categoryName.Trim();
            query = query.Where(x => x.Category.Name == name);
        }

        var ordered = query
            .OrderByDescending(x => x.TransactionDate)
            .ThenByDescending(x => x.Id);

        IQueryable<Transaction> paged = ordered;

        if (skip is > 0)
        {
            paged = paged.Skip(skip.Value);
        }

        if (take is > 0)
        {
            paged = paged.Take(Math.Clamp(take.Value, 1, 500));
        }

        return Ok(await paged
            .Select(Projection)
            .ToListAsync());
    }

    // GET: api/Transactions/summary
    [HttpGet("summary")]
    public async Task<ActionResult<DashboardSummaryDto>> GetSummary()
    {
        var summary = await _cache.GetOrCreateAsync(_cache.Key(CurrentUserId, "dashboard-summary"), async _ =>
        {
            var now = DateTime.UtcNow;
            var monthStart = new DateTime(now.Year, now.Month, 1, 0, 0, 0, DateTimeKind.Utc);
            var monthEnd = monthStart.AddMonths(1);

            var monthQuery = AccessibleTransactions()
                .Where(x => x.TransactionDate >= monthStart && x.TransactionDate < monthEnd);

            var monthIncome = await monthQuery
                .Where(x => x.Type == "income")
                .SumAsync(x => (decimal?)x.Amount) ?? 0;

            var monthExpenses = await monthQuery
                .Where(x => x.Type == "expense")
                .SumAsync(x => (decimal?)x.Amount) ?? 0;

            var monthCount = await monthQuery.CountAsync();

            var categoryRows = await monthQuery
                .Where(x => x.Type == "expense")
                .GroupBy(x => x.Category.Name)
                .Select(g => new { Name = g.Key, Amount = g.Sum(x => x.Amount) })
                .OrderByDescending(x => x.Amount)
                .Take(5)
                .ToListAsync();

            var recent = await AccessibleTransactions()
                .OrderByDescending(x => x.TransactionDate)
                .ThenByDescending(x => x.Id)
                .Take(5)
                .Select(Projection)
                .ToListAsync();

            return new DashboardSummaryDto
            {
                Recent = recent,
                MonthIncome = monthIncome,
                MonthExpenses = monthExpenses,
                MonthTransactionCount = monthCount,
                MonthLabel = monthStart.ToString("MMMM yyyy", CultureInfo.InvariantCulture),
                TopCategories = categoryRows
                    .Select(row => new DashboardCategoryDto
                    {
                        Name = row.Name,
                        Amount = row.Amount,
                        Percentage = monthExpenses == 0 ? 0 : (int)decimal.Round(row.Amount * 100 / monthExpenses, 0)
                    })
                    .ToList()
            };
        }, TimeSpan.FromSeconds(20));

        return Ok(summary);
    }

    // GET: api/Transactions/1
    [HttpGet("{id:long}")]
    public async Task<ActionResult<TransactionDto>> GetTransaction(long id)
    {
        var transaction = await _context.Transactions
            .AsNoTracking()
            .Where(x => x.Id == id && (x.UserId == CurrentUserId || x.Account.UserId == CurrentUserId || x.Account.Members.Any(m => m.UserId == CurrentUserId)))
            .Select(Projection)
            .FirstOrDefaultAsync();

        if (transaction is null)
        {
            return NotFound();
        }

        return Ok(transaction);
    }

    // POST: api/Transactions
    [HttpPost]
    public async Task<ActionResult<TransactionDto>> CreateTransaction(
        TransactionRequestDto request)
    {
        if (!await CanAccessAccount(request.AccountId))
        {
            return Forbid();
        }

        var transaction = new Transaction
        {
            UserId = CurrentUserId,
            AccountId = request.AccountId,
            CategoryId = request.CategoryId,
            Title = request.Title.Trim(),
            Amount = request.Amount,
            Type = request.Type,
            TransactionDate = request.TransactionDate,
            Notes = request.Notes?.Trim(),
            Source = request.Source?.Trim(),
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

        _context.Transactions.Add(transaction);

        await _context.SaveChangesAsync();
        _cache.InvalidateUser(CurrentUserId);

        return CreatedAtAction(
            nameof(GetTransaction),
            new { id = transaction.Id },
            await GetTransactionDto(transaction.Id)
        );
    }

    // PUT: api/Transactions/1
    [HttpPut("{id:long}")]
    public async Task<ActionResult<TransactionDto>> UpdateTransaction(
        long id,
        TransactionRequestDto request)
    {
        var transaction = await _context.Transactions
            .FirstOrDefaultAsync(x => x.Id == id && (x.UserId == CurrentUserId || x.Account.UserId == CurrentUserId || x.Account.Members.Any(m => m.UserId == CurrentUserId)));

        if (transaction is null)
        {
            return NotFound();
        }

        if (!await CanAccessAccount(request.AccountId))
        {
            return Forbid();
        }
        
        transaction.UserId = CurrentUserId;
        transaction.AccountId = request.AccountId;
        transaction.CategoryId = request.CategoryId;
        transaction.Title = request.Title.Trim();
        transaction.Amount = request.Amount;
        transaction.Type = request.Type;
        transaction.TransactionDate = request.TransactionDate;
        transaction.Notes = request.Notes?.Trim();
        if (request.Source is not null)
        {
            transaction.Source = request.Source.Trim();
        }
        transaction.UpdatedAt = DateTime.UtcNow;

        await _context.SaveChangesAsync();
        _cache.InvalidateUser(CurrentUserId);

        return Ok(
            await GetTransactionDto(transaction.Id)
        );
    }

    // DELETE: api/Transactions/1
    [HttpDelete("{id:long}")]
    public async Task<IActionResult> DeleteTransaction(long id)
    {
        var transaction = await _context.Transactions
            .FirstOrDefaultAsync(x => x.Id == id && (x.UserId == CurrentUserId || x.Account.UserId == CurrentUserId || x.Account.Members.Any(m => m.UserId == CurrentUserId)));

        if (transaction is null)
        {
            return NotFound();
        }

        _context.Transactions.Remove(transaction);

        await _context.SaveChangesAsync();
        _cache.InvalidateUser(CurrentUserId);

        return NoContent();
    }

    private async Task<TransactionDto?> GetTransactionDto(
        long id)
    {
        return await _context.Transactions
            .AsNoTracking()
            .Where(x => x.Id == id && (x.UserId == CurrentUserId || x.Account.UserId == CurrentUserId || x.Account.Members.Any(m => m.UserId == CurrentUserId)))
            .Select(Projection)
            .FirstOrDefaultAsync();
    }

    private IQueryable<Transaction> AccessibleTransactions()
    {
        return _context.Transactions
            .AsNoTracking()
            .Where(x => x.UserId == CurrentUserId || x.Account.UserId == CurrentUserId || x.Account.Members.Any(m => m.UserId == CurrentUserId));
    }

    private Task<bool> CanAccessAccount(int accountId)
    {
        return _context.Accounts.AnyAsync(a => a.Id == accountId &&
            (a.UserId == CurrentUserId || a.Members.Any(m => m.UserId == CurrentUserId)));
    }
}
