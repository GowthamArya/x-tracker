namespace XTracker.Api.DTOs;

public class DashboardCategoryDto
{
    public string Name { get; set; } = string.Empty;

    public decimal Amount { get; set; }

    public int Percentage { get; set; }
}

public class DashboardSummaryDto
{
    public List<TransactionDto> Recent { get; set; } = new();

    public decimal MonthIncome { get; set; }

    public decimal MonthExpenses { get; set; }

    public int MonthTransactionCount { get; set; }

    public string MonthLabel { get; set; } = string.Empty;

    public List<DashboardCategoryDto> TopCategories { get; set; } = new();
}
