using System.Threading.Channels;
using XTracker.Api.Models;

namespace XTracker.Api.Services;

/// <summary>An email that is sent after the HTTP response has been returned.</summary>
public sealed record ConfirmationEmailJob(string Recipient, Transaction Transaction);

/// <summary>Small in-memory queue so SMTP delays do not block Shortcut requests.</summary>
public sealed class BackgroundEmailQueue
{
    private readonly Channel<ConfirmationEmailJob> _channel = Channel.CreateUnbounded<ConfirmationEmailJob>();

    public ValueTask EnqueueAsync(ConfirmationEmailJob job, CancellationToken cancellationToken = default) =>
        _channel.Writer.WriteAsync(job, cancellationToken);

    public IAsyncEnumerable<ConfirmationEmailJob> ReadAllAsync(CancellationToken cancellationToken) =>
        _channel.Reader.ReadAllAsync(cancellationToken);
}

/// <summary>Sends queued transaction confirmation emails one by one.</summary>
public sealed class ConfirmationEmailWorker : BackgroundService
{
    private readonly BackgroundEmailQueue _queue;
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly ILogger<ConfirmationEmailWorker> _logger;

    public ConfirmationEmailWorker(
        BackgroundEmailQueue queue,
        IServiceScopeFactory scopeFactory,
        ILogger<ConfirmationEmailWorker> logger)
    {
        _queue = queue;
        _scopeFactory = scopeFactory;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await foreach (var job in _queue.ReadAllAsync(stoppingToken))
        {
            try
            {
                using var scope = _scopeFactory.CreateScope();
                var emailService = scope.ServiceProvider.GetRequiredService<IEmailService>();
                await emailService.SendTransactionConfirmationAsync(
                    job.Recipient,
                    job.Transaction,
                    stoppingToken);
            }
            catch (Exception exception)
            {
                _logger.LogWarning(
                    exception,
                    "Optional transaction email notification failed for transaction {TransactionId}.",
                    job.Transaction.Id);
            }
        }
    }
}
