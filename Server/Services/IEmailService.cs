using XTracker.Api.Models;

namespace XTracker.Api.Services;

public interface IEmailService
{
    Task SendTransactionConfirmationAsync(
        string recipient,
        Transaction transaction,
        CancellationToken cancellationToken = default);

    Task SendTripExpenseNotificationAsync(
        List<string> recipients,
        string tripName,
        string description,
        decimal amount,
        DateTime expenseDate,
        string paidByMemberName,
        IReadOnlyList<(string MemberName, decimal ShareAmount)> shares,
        CancellationToken cancellationToken = default);

    Task SendShortcutImportReminderAsync(
        string recipient,
        IReadOnlyList<Transaction> transactions,
        CancellationToken cancellationToken = default);
}
