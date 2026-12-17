using System.Globalization;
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
        var transactionUrl = WebUtility.HtmlEncode($"{publicUrl}/tabs/transactions/{transaction.Id}");
        var subject = $"X-Tracker: {transaction.Type} recorded";
        var title = WebUtility.HtmlEncode(transaction.Title);
        var type = WebUtility.HtmlEncode(transaction.Type);
        var sourceText = string.IsNullOrWhiteSpace(transaction.Source) ? "Web app" : transaction.Source;
        var source = WebUtility.HtmlEncode(sourceText);
        var amount = transaction.Amount.ToString("N2", CultureInfo.InvariantCulture);
        var timestamp = transaction.TransactionDate.ToString("dd MMM yyyy, HH:mm 'UTC'", CultureInfo.InvariantCulture);
        var text = $"""
            Your transaction was saved to X-Tracker.

            {transaction.Title}
            Amount: {amount}
            Type: {transaction.Type}
            Source: {sourceText}
            Date: {timestamp}

            View this transaction: {publicUrl}/tabs/transactions/{transaction.Id}
            """;
        var html = $$"""
            <!doctype html>
            <html lang="en">
            <head>
              <meta charset="utf-8">
              <meta name="viewport" content="width=device-width, initial-scale=1">
              <meta name="color-scheme" content="light">
              <title>Transaction saved · X-Tracker</title>
              <style>
                @media only screen and (max-width: 600px) {
                  .email-gutter { padding: 24px 12px !important; }
                  .email-card { padding: 24px 20px !important; }
                  .amount { font-size: 30px !important; }
                }
              </style>
            </head>
            <body style="margin:0;padding:0;background-color:#f3f6fb;font-family:Arial,Helvetica,sans-serif;color:#172033;">
              <div style="display:none;font-size:1px;color:#f3f6fb;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">
                Your transaction has been saved. Here’s a quick summary.
              </div>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f3f6fb;">
                <tr>
                  <td class="email-gutter" align="center" style="padding:42px 16px;">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;">
                      <tr>
                        <td style="padding:0 4px 18px;">
                          <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                            <tr>
                              <td width="38" height="38" align="center" valign="middle" style="width:38px;height:38px;border-radius:12px;background-color:#3157d5;color:#ffffff;font-size:19px;font-weight:bold;">X</td>
                              <td style="padding-left:11px;color:#172033;font-size:16px;font-weight:bold;letter-spacing:-.3px;">X-Tracker</td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                      <tr>
                        <td class="email-card" style="padding:32px;background-color:#ffffff;border:1px solid #e5eaf2;border-radius:18px;">
                          <div style="margin-bottom:20px;">
                            <span style="display:inline-block;padding:7px 10px;border-radius:20px;background-color:#eaf7ef;color:#187442;font-size:11px;font-weight:bold;letter-spacing:.5px;text-transform:uppercase;">&#10003;&nbsp; Saved successfully</span>
                          </div>
                          <h1 style="margin:0 0 8px;color:#172033;font-size:24px;line-height:1.3;letter-spacing:-.5px;">Transaction recorded</h1>
                          <p style="margin:0 0 24px;color:#687386;font-size:14px;line-height:1.6;">Your transaction is now in your X-Tracker account.</p>
                          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-bottom:22px;border:1px solid #e8edf5;border-radius:14px;background-color:#f8faff;">
                            <tr>
                              <td style="padding:20px 20px 8px;color:#687386;font-size:12px;">{{title}}</td>
                            </tr>
                            <tr>
                              <td class="amount" style="padding:0 20px 18px;color:#172033;font-size:34px;line-height:1.2;font-weight:bold;letter-spacing:-1px;">{{amount}}</td>
                            </tr>
                            <tr>
                              <td style="padding:14px 20px;border-top:1px solid #e8edf5;">
                                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                                  <tr>
                                    <td style="padding:4px 0;color:#7a8495;font-size:12px;">Type</td>
                                    <td align="right" style="padding:4px 0;color:#263248;font-size:12px;font-weight:bold;text-transform:capitalize;">{{type}}</td>
                                  </tr>
                                  <tr>
                                    <td style="padding:4px 0;color:#7a8495;font-size:12px;">Source</td>
                                    <td align="right" style="padding:4px 0;color:#263248;font-size:12px;">{{source}}</td>
                                  </tr>
                                  <tr>
                                    <td style="padding:4px 0;color:#7a8495;font-size:12px;">Date</td>
                                    <td align="right" style="padding:4px 0;color:#263248;font-size:12px;">{{timestamp}}</td>
                                  </tr>
                                </table>
                              </td>
                            </tr>
                          </table>
                          <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                            <tr>
                              <td align="center" style="border-radius:10px;background-color:#3157d5;">
                                <a href="{{transactionUrl}}" style="display:inline-block;padding:13px 18px;border:1px solid #3157d5;border-radius:10px;color:#ffffff;font-size:13px;font-weight:bold;text-decoration:none;">View transaction&nbsp; &#8594;</a>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                      <tr>
                        <td align="center" style="padding:20px 12px 0;color:#8a93a3;font-size:11px;line-height:1.6;">
                          This confirmation was sent because transaction email notifications are enabled in your X-Tracker settings.
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </body>
            </html>
            """;

        using var message = new MailMessage
        {
            From = new MailAddress(fromAddress, _configuration["Email:FromName"] ?? "X-Tracker"),
            Subject = subject,
            Body = text,
            IsBodyHtml = false
        };
        message.AlternateViews.Add(AlternateView.CreateAlternateViewFromString(text, null, "text/plain"));
        message.AlternateViews.Add(AlternateView.CreateAlternateViewFromString(html, null, "text/html"));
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

      public async Task SendTripExpenseNotificationAsync(
        string recipient,
        string tripName,
        string description,
        decimal amount,
        DateTime expenseDate,
        string paidByMemberName,
        IReadOnlyList<(string MemberName, decimal ShareAmount)> shares,
        CancellationToken cancellationToken = default)
      {
        if (!TryCreateSmtpClient(out var client, out var fromAddress)) return;
        using (client)
        {
          var safeTrip = WebUtility.HtmlEncode(tripName);
          var safeDescription = WebUtility.HtmlEncode(description);
          var safePayer = WebUtility.HtmlEncode(paidByMemberName);
          var safeShares = string.Join("", shares.Select(share =>
            $"<tr><td style=\"padding:6px 0\">{WebUtility.HtmlEncode(share.MemberName)}</td><td align=\"right\">{share.ShareAmount.ToString("N2", CultureInfo.InvariantCulture)}</td></tr>"));
          var shareText = string.Join(Environment.NewLine, shares.Select(share =>
            $"{share.MemberName}: {share.ShareAmount.ToString("N2", CultureInfo.InvariantCulture)}"));
          var amountText = amount.ToString("N2", CultureInfo.InvariantCulture);
          var subject = $"New expense in {tripName}: {description}";
          var text = $"A new expense was added to {tripName}.\n\n{description}\nTotal: ₹{amountText}\nPaid by: {paidByMemberName}\nDate: {expenseDate:dd MMM yyyy}\n\nTrip split:\n{shareText}";
          var html = $"""
            <!doctype html>
            <html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
            <body style="margin:0;background:#f5f6f8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;color:#20242c">
              <div style="max-width:600px;margin:0 auto;padding:32px 16px">
                <div style="background:#a95860;border-radius:18px 18px 0 0;padding:22px 28px;color:#fff">
                  <div style="font-size:13px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;opacity:.88">X-Tracker · Shared Trip</div>
                  <h1 style="margin:7px 0 0;font-size:24px;line-height:1.25">{safeTrip}</h1>
                </div>
                <div style="background:#fff;border:1px solid #ebecef;border-top:0;border-radius:0 0 18px 18px;padding:28px">
                  <div style="font-size:13px;color:#7a808a;text-transform:uppercase;letter-spacing:.08em;font-weight:700">Expense added</div>
                  <h2 style="margin:8px 0 18px;font-size:20px;line-height:1.35">{safeDescription}</h2>
                  <div style="background:#faf7f7;border:1px solid #f0dddd;border-radius:14px;padding:16px;margin-bottom:22px">
                    <div style="font-size:13px;color:#777c85">Total amount</div>
                    <div style="font-size:30px;font-weight:800;color:#a95860;margin-top:3px">₹{amountText}</div>
                    <div style="margin-top:12px;font-size:14px;color:#555b65">Paid by <strong style="color:#20242c">{safePayer}</strong> · {expenseDate:dd MMM yyyy}</div>
                  </div>
                  <div style="font-size:15px;font-weight:800;margin:0 0 8px">Trip split</div>
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:14px">
                    {safeShares}
                  </table>
                  <div style="margin-top:26px;padding-top:18px;border-top:1px solid #eceef2;text-align:center;color:#969aa3;font-size:12px">X-Tracker · Simple shared expenses</div>
                </div>
              </div>
            </body></html>
            """;
          try
          {
            using var message = new MailMessage
            {
              From = new MailAddress(fromAddress, _configuration["Email:FromName"] ?? "X-Tracker"),
              Subject = subject,
              Body = text,
              IsBodyHtml = false
            };
            message.AlternateViews.Add(AlternateView.CreateAlternateViewFromString(text, null, "text/plain"));
            message.AlternateViews.Add(AlternateView.CreateAlternateViewFromString(html, null, "text/html"));
            message.To.Add(new MailAddress(recipient));
            await client.SendMailAsync(message, cancellationToken);
          }
          catch (Exception exception)
          {
            _logger.LogWarning(exception, "Trip expense notification email could not be sent for {TripName}.", tripName);
          }
        }
      }

      public async Task SendShortcutImportReminderAsync(
          string recipient,
          IReadOnlyList<Transaction> transactions,
          CancellationToken cancellationToken = default)
      {
        if (transactions.Count == 0 || !TryCreateSmtpClient(out var client, out var fromAddress)) return;

        using (client)
        {
          var publicUrl = (_configuration["XTracker:PublicUrl"] ?? "https://x-tracker.runasp.net").TrimEnd('/');
          var reviewUrl = WebUtility.HtmlEncode($"{publicUrl}/tabs/transactions");
          var rows = string.Join(string.Empty, transactions.Select(t =>
          {
            var date = WebUtility.HtmlEncode(t.TransactionDate.ToString("dd MMM yyyy", CultureInfo.InvariantCulture));
            var title = WebUtility.HtmlEncode(t.Title);
            var type = WebUtility.HtmlEncode(t.Type);
            var amount = WebUtility.HtmlEncode($"₹{t.Amount.ToString("N2", CultureInfo.InvariantCulture)}");
            return $"""
                <tr>
                  <td style="padding:10px 12px;border-top:1px solid #e8edf5;color:#687386;font-size:12px;">{date}</td>
                  <td style="padding:10px 12px;border-top:1px solid #e8edf5;color:#172033;font-size:13px;font-weight:bold;">{title}</td>
                  <td style="padding:10px 12px;border-top:1px solid #e8edf5;color:#475569;font-size:12px;text-transform:capitalize;">{type}</td>
                  <td align="right" style="padding:10px 12px;border-top:1px solid #e8edf5;color:#172033;font-size:13px;font-weight:bold;">{amount}</td>
                </tr>
                """;
          }));

          var html = $$"""
              <!doctype html>
              <html lang="en">
              <head>
                <meta charset="utf-8">
                <meta name="viewport" content="width=device-width, initial-scale=1">
                <title>Transactions to review · X-Tracker</title>
              </head>
              <body style="margin:0;padding:0;background-color:#f3f6fb;font-family:Arial,Helvetica,sans-serif;color:#172033;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f3f6fb;">
                  <tr>
                    <td align="center" style="padding:36px 16px;">
                      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:580px;">
                        <tr>
                          <td style="padding:0 4px 18px;">
                            <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                              <tr>
                                <td width="38" height="38" align="center" valign="middle" style="width:38px;height:38px;border-radius:12px;background-color:#3157d5;color:#ffffff;font-size:19px;font-weight:bold;">X</td>
                                <td style="padding-left:11px;color:#172033;font-size:16px;font-weight:bold;letter-spacing:-0.3px;">X-Tracker</td>
                              </tr>
                            </table>
                          </td>
                        </tr>
                        <tr>
                          <td style="padding:32px;background-color:#ffffff;border:1px solid #e5eaf2;border-radius:18px;">
                            <div style="margin-bottom:18px;">
                              <span style="display:inline-block;padding:6px 10px;border-radius:20px;background-color:#eef2ff;color:#3157d5;font-size:11px;font-weight:bold;letter-spacing:0.5px;text-transform:uppercase;">Daily Review</span>
                            </div>
                            <h1 style="margin:0 0 8px;color:#172033;font-size:22px;line-height:1.3;letter-spacing:-0.4px;">Transactions to review today</h1>
                            <p style="margin:0 0 20px;color:#687386;font-size:14px;line-height:1.6;">These {{transactions.Count}} transaction(s) from today are still in the <strong>Shortcut imports</strong> category. Open X-Tracker to update their category or type.</p>
                            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;border:1px solid #e8edf5;border-radius:12px;background-color:#f8faff;">
                              <tr style="text-align:left;color:#7a8495;font-size:12px;">
                                <th style="padding:10px 12px;">Date</th>
                                <th style="padding:10px 12px;">Transaction</th>
                                <th style="padding:10px 12px;">Type</th>
                                <th align="right" style="padding:10px 12px;">Amount</th>
                              </tr>
                              {{rows}}
                            </table>
                            <div style="margin-top:24px;text-align:center;">
                              <a href="{{reviewUrl}}" style="display:inline-block;background-color:#3157d5;color:#ffffff;text-decoration:none;font-weight:bold;font-size:14px;padding:12px 26px;border-radius:999px;">Review in X-Tracker</a>
                            </div>
                          </td>
                        </tr>
                        <tr>
                          <td style="padding:18px 8px 0;text-align:center;font-size:12px;color:#7a8495;">
                            Sent by <a href="{{WebUtility.HtmlEncode(publicUrl)}}" style="color:#3157d5;text-decoration:none;font-weight:bold;">X-Tracker</a> · You can manage your transactions anytime.
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                </table>
              </body>
              </html>
              """;

          using var message = new MailMessage(fromAddress, recipient)
          {
            Subject = $"X-Tracker: {transactions.Count} transaction(s) need review",
            Body = html,
            IsBodyHtml = true
          };

          try
          {
            await client.SendMailAsync(message, cancellationToken);
          }
          catch (Exception exception)
          {
            _logger.LogWarning(exception, "Shortcut import reminder email could not be sent to {Recipient}.", recipient);
          }
        }
      }

      private bool TryCreateSmtpClient(out SmtpClient client, out string fromAddress)
      {
        var username = _configuration["Email:Username"];
        var appPassword = _configuration["Email:AppPassword"];
        fromAddress = _configuration["Email:FromAddress"] ?? username ?? string.Empty;
        var host = _configuration["Email:SmtpHost"] ?? "smtp.gmail.com";
        var port = int.TryParse(_configuration["Email:SmtpPort"], out var configuredPort) ? configuredPort : 587;
        if (string.IsNullOrWhiteSpace(username) || string.IsNullOrWhiteSpace(appPassword) || string.IsNullOrWhiteSpace(fromAddress))
        {
          _logger.LogWarning("Email was skipped because SMTP settings are incomplete.");
          client = null!;
          return false;
        }

        client = new SmtpClient(host, port)
        {
          UseDefaultCredentials = false,
          Credentials = new NetworkCredential(username, appPassword),
          EnableSsl = true,
          DeliveryMethod = SmtpDeliveryMethod.Network,
          Timeout = 15000
        };
        return true;
      }
}
