using System.Net;
using System.Net.Mail;
using Microsoft.Extensions.Configuration;
using XTracker.Api.Models;

namespace XTracker.Api.Services;

public sealed class GmailEmailService : IEmailService
{
    private readonly IConfiguration _configuration;
    private readonly ILogger<GmailEmailService> _logger;

    public GmailEmailService(IConfiguration configuration, ILogger<GmailEmailService> logger)
    {
        _configuration = configuration;
        _logger = logger;
    }

    public async Task SendTransactionConfirmationAsync(
        string recipient,
        Transaction transaction,
        CancellationToken cancellationToken = default)
    {
        var username = _configuration["Email:Username"];
        var appPassword = _configuration["Email:AppPassword"];
        var fromAddress = _configuration["Email:FromAddress"] ?? username;
        var host = _configuration["Email:SmtpHost"] ?? "smtp.gmail.com";
        var port = int.TryParse(_configuration["Email:SmtpPort"], out var configuredPort)
            ? configuredPort
            : 587;

        if (string.IsNullOrWhiteSpace(username) || string.IsNullOrWhiteSpace(appPassword) ||
            string.IsNullOrWhiteSpace(fromAddress))
        {
            _logger.LogWarning("Transaction confirmation email was skipped because SMTP settings are incomplete.");
            return;
        }

        var publicUrl = (_configuration["XTracker:PublicUrl"] ?? "https://x-tracker.runasp.net")
            .TrimEnd('/');
        var transactionsUrl = $"{publicUrl}/transactions";
        var subject = $"X-Tracker: {transaction.Type} recorded";
        var html = $"""
            <h2>Transaction recorded</h2>
            <p><strong>Title:</strong> {WebUtility.HtmlEncode(transaction.Title)}</p>
            <p><strong>Amount:</strong> {transaction.Amount:0.00}</p>
            <p><strong>Type:</strong> {WebUtility.HtmlEncode(transaction.Type)}</p>
            <p><strong>Source:</strong> {WebUtility.HtmlEncode(transaction.Source ?? "Web app")}</p>
            <p><strong>Timestamp:</strong> {transaction.TransactionDate:yyyy-MM-dd HH:mm:ss} UTC</p>
            <p><a href="{WebUtility.HtmlEncode(transactionsUrl)}">Open X-Tracker transactions</a></p>
            """;

        using var message = new MailMessage
        {
            From = new MailAddress(fromAddress, _configuration["Email:FromName"] ?? "X-Tracker"),
            Subject = subject,
            Body = html,
            IsBodyHtml = true
        };
        message.To.Add(new MailAddress(recipient));

        using var client = new SmtpClient(host, port)
        {
            UseDefaultCredentials = false,
            Credentials = new NetworkCredential(username, appPassword),
            EnableSsl = true,
            DeliveryMethod = SmtpDeliveryMethod.Network,
            Timeout = 15000
        };

        try
        {
            await client.SendMailAsync(message, cancellationToken);
        }
        catch (Exception exception)
        {
            _logger.LogWarning(exception, "Transaction confirmation email could not be sent for transaction {TransactionId}.", transaction.Id);
        }
    }
}
