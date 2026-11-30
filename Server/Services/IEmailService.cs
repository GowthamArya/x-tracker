using XTracker.Api.Models;

namespace XTracker.Api.Services;

public interface IEmailService
{
    Task SendTransactionConfirmationAsync(
        string recipient,
        Transaction transaction,
        CancellationToken cancellationToken = default);
}
