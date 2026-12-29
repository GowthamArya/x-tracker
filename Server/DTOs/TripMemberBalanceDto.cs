namespace XTracker.Api.DTOs;

public class TripMemberBalanceDto
{
    public int TripMemberId { get; set; }
    public string Name { get; set; } = string.Empty;
    public decimal TotalPaid { get; set; }
    public decimal TotalShare { get; set; }
    public decimal Balance { get; set; }
    public bool IsCurrentUser { get; set; }

    /// <summary>The expenses that make up this member's share.</summary>
    public List<TripMemberShareItemDto> Items { get; set; } = new();
}

public class TripMemberShareItemDto
{
    public int ExpenseId { get; set; }
    public string Description { get; set; } = string.Empty;
    public DateTime ExpenseDate { get; set; }
    public decimal TotalAmount { get; set; }
    public decimal ShareAmount { get; set; }
}

public class TripDebtDto
{
    public int FromTripMemberId { get; set; }
    public string FromTripMemberName { get; set; } = string.Empty;
    public int ToTripMemberId { get; set; }
    public string ToTripMemberName { get; set; } = string.Empty;
    public decimal Amount { get; set; }
    public bool IsFromCurrentUser { get; set; }
    public bool IsToCurrentUser { get; set; }
}

public class TripBalancesResponseDto
{
    public List<TripMemberBalanceDto> Balances { get; set; } = new();
    public List<TripDebtDto> Debts { get; set; } = new();
}

