using System.Globalization;
using System.Net;
using System.Net.Mail;
using XTracker.Api.Models;

namespace XTracker.Api.Services;

public sealed class GmailEmailService : IEmailService
{
    private const string BrandPrimary = "#c86b6b";
    private const string BrandDark = "#a94a52";
    private const string BrandSurface = "#fdf6f6";
    private const string BrandTint = "#f7ecec";
    private const string BrandBorder = "#edd7d7";
    private const string TextPrimary = "#20191a";
    private const string TextMuted = "#6d5f62";
    private const string CardBorder = "#eadfe0";
    private const string SuccessBg = "#eaf7ef";
    private const string SuccessText = "#187442";
    private const string ExpenseText = "#b83b45";

    private readonly IConfiguration _configuration;
    private readonly ILogger<GmailEmailService> _logger;
    private readonly EmailPreferenceService _preferences;
    private readonly EmailUnsubscribeService _unsubscribeService;

    public GmailEmailService(
        IConfiguration configuration,
        ILogger<GmailEmailService> logger,
        EmailPreferenceService preferences,
        EmailUnsubscribeService unsubscribeService)
    {
        _configuration = configuration;
        _logger = logger;
        _preferences = preferences;
        _unsubscribeService = unsubscribeService;
    }

    private string BuildUnsubscribeUrl(string recipient) =>
        $"{GetPublicUrl()}/api/email/unsubscribe?token={Uri.EscapeDataString(_unsubscribeService.CreateToken(recipient))}";

    private string UnsubscribeLinkHtml(string recipient)
    {
        var url = WebUtility.HtmlEncode(BuildUnsubscribeUrl(recipient));
        return $"<a href=\"{url}\" style=\"color:{TextMuted};text-decoration:underline;\">Unsubscribe</a>";
    }

    public async Task SendTransactionConfirmationAsync(
        string recipient,
        Transaction transaction,
        CancellationToken cancellationToken = default)
    {
        if (!await _preferences.CanSendAsync(recipient, cancellationToken))
        {
            _logger.LogInformation("Transaction confirmation email skipped because the recipient turned email off.");
            return;
        }

        if (!TryCreateSmtpClient(out var client, out var fromAddress))
        {
            return;
        }

        using (client)
        {
            var publicUrl = GetPublicUrl();
            var unsubscribeUrl = BuildUnsubscribeUrl(recipient);
            var rawTransactionUrl = $"{publicUrl}/tabs/transactions/{transaction.Id}";
            var transactionUrl = WebUtility.HtmlEncode(rawTransactionUrl);
            var safePublicUrl = WebUtility.HtmlEncode(publicUrl);

            var isIncome = string.Equals(transaction.Type, "income", StringComparison.OrdinalIgnoreCase);
            var sign = isIncome ? "+" : "−";
            var amountColor = isIncome ? SuccessText : ExpenseText;
            var badgeBg = isIncome ? SuccessBg : BrandTint;
            var badgeColor = isIncome ? SuccessText : BrandDark;
            var badgeLabel = isIncome ? "Income recorded" : "Expense recorded";

            var title = WebUtility.HtmlEncode(transaction.Title);
            var type = WebUtility.HtmlEncode(transaction.Type);
            var sourceText = string.IsNullOrWhiteSpace(transaction.Source) ? "Web app" : transaction.Source;
            var source = WebUtility.HtmlEncode(sourceText);
            var amount = transaction.Amount.ToString("N2", CultureInfo.InvariantCulture);
            var timestamp = transaction.TransactionDate.ToString("dd MMM yyyy, HH:mm 'UTC'", CultureInfo.InvariantCulture);
            var reference = $"TRX-{transaction.Id:D6}";
            var notesText = transaction.Notes?.Trim();
            var notesRow = string.IsNullOrWhiteSpace(notesText)
                ? string.Empty
                : $"""
                    <tr>
                      <td style="padding:5px 0;color:{TextMuted};font-size:12px;">Notes</td>
                      <td align="right" style="padding:5px 0;color:{TextPrimary};font-size:12px;font-weight:600;">{WebUtility.HtmlEncode(notesText)}</td>
                    </tr>
                    """;
            var subject = $"X-Tracker: {transaction.Title} · {sign}₹{amount}";

            var text = $"""
                Your transaction was saved to X-Tracker.

                {transaction.Title}
                Amount: {sign}₹{amount}
                Type: {transaction.Type}
                Reference: {reference}
                Source: {sourceText}
                Date: {timestamp}
                {(string.IsNullOrWhiteSpace(notesText) ? string.Empty : $"Notes: {notesText}")}

                View this transaction: {rawTransactionUrl}

                Unsubscribe: {unsubscribeUrl}
                """;

            var html = BuildLayout(
                preheader: $"{transaction.Title}: {sign}₹{amount} recorded in X-Tracker.",
                title: "X-Tracker",
                subtitle: "Transaction Confirmation",
                bodyHtml: $$"""
                    <div style="margin-bottom:18px;">
                      <span style="display:inline-block;padding:6px 11px;border-radius:999px;background-color:{{badgeBg}};color:{{badgeColor}};font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;">&#10003;&nbsp; {{badgeLabel}}</span>
                    </div>
                    <h1 style="margin:0 0 6px;color:{{TextPrimary}};font-size:23px;line-height:1.25;letter-spacing:-0.02em;">{{title}}</h1>
                    <p style="margin:0 0 22px;color:{{TextMuted}};font-size:14px;line-height:1.6;">This transaction is now saved in your X-Tracker account.</p>

                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-bottom:24px;border:1px solid {{BrandBorder}};border-radius:14px;background-color:{{BrandSurface}};">
                      <tr>
                        <td style="padding:18px 20px 6px;color:{{TextMuted}};font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:.05em;">Amount</td>
                      </tr>
                      <tr>
                        <td class="amount" style="padding:0 20px 18px;color:{{amountColor}};font-size:32px;line-height:1.15;font-weight:800;letter-spacing:-0.03em;font-variant-numeric:tabular-nums;">{{sign}}&#8377;{{amount}}</td>
                      </tr>
                      <tr>
                        <td style="padding:14px 20px;border-top:1px solid {{BrandBorder}};background-color:#ffffff;border-radius:0 0 14px 14px;">
                          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                            <tr>
                              <td style="padding:5px 0;color:{{TextMuted}};font-size:12px;">Type</td>
                              <td align="right" style="padding:5px 0;color:{{TextPrimary}};font-size:12px;font-weight:700;text-transform:capitalize;">{{type}}</td>
                            </tr>
                            <tr>
                              <td style="padding:5px 0;color:{{TextMuted}};font-size:12px;">Reference</td>
                              <td align="right" style="padding:5px 0;color:{{TextPrimary}};font-size:12px;font-weight:600;">{{reference}}</td>
                            </tr>
                            <tr>
                              <td style="padding:5px 0;color:{{TextMuted}};font-size:12px;">Source</td>
                              <td align="right" style="padding:5px 0;color:{{TextPrimary}};font-size:12px;font-weight:600;">{{source}}</td>
                            </tr>
                            <tr>
                              <td style="padding:5px 0;color:{{TextMuted}};font-size:12px;">Date</td>
                              <td align="right" style="padding:5px 0;color:{{TextPrimary}};font-size:12px;font-weight:600;">{{timestamp}}</td>
                            </tr>
                            {{notesRow}}
                          </table>
                        </td>
                      </tr>
                    </table>

                    <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                      <tr>
                        <td align="center" style="border-radius:11px;background-color:{{BrandPrimary}};">
                          <a href="{{transactionUrl}}" style="display:inline-block;padding:13px 20px;border:1px solid {{BrandDark}};border-radius:11px;color:#ffffff;font-size:13px;font-weight:700;text-decoration:none;">View transaction&nbsp; &#8594;</a>
                        </td>
                      </tr>
                    </table>
                    """,
                footerHtml: $"This confirmation was sent because transaction email notifications are enabled in <a href=\"{safePublicUrl}\" style=\"color:{BrandDark};text-decoration:none;font-weight:700;\">X-Tracker</a>. &middot; {UnsubscribeLinkHtml(recipient)}");

            try
            {
                using var message = CreateMessage(fromAddress, new List<string> { recipient }, subject, text, html);
                await client.SendMailAsync(message, cancellationToken);
            }
            catch (Exception exception)
            {
                _logger.LogWarning(
                    exception,
                    "Transaction confirmation email could not be sent for transaction {TransactionId}.",
                    transaction.Id);
            }
        }
    }

    public async Task SendTripExpenseNotificationAsync(
        List<string> recipients,
        string tripName,
        string description,
        decimal amount,
        DateTime expenseDate,
        string paidByMemberName,
        IReadOnlyList<(string MemberName, decimal ShareAmount)> shares,
        CancellationToken cancellationToken = default)
    {
        var allowed = new List<string>();
        foreach (var recipient in recipients.Distinct(StringComparer.OrdinalIgnoreCase))
        {
            if (await _preferences.CanSendAsync(recipient, cancellationToken))
            {
                _logger.LogInformation("Trip expense email skipped because the recipient turned email off.");
                allowed.Add(recipient);
            }
        }

        if (!TryCreateSmtpClient(out var client, out var fromAddress))
        {
            return;
        }

        using (client)
        {
            var publicUrl = GetPublicUrl();
            var safePublicUrl = WebUtility.HtmlEncode(publicUrl);
            var safeTrip = WebUtility.HtmlEncode(tripName);
            var safeDescription = WebUtility.HtmlEncode(description);
            var safePayer = WebUtility.HtmlEncode(paidByMemberName);
            var amountText = amount.ToString("N2", CultureInfo.InvariantCulture);
            var dateText = expenseDate.ToString("dd MMM yyyy", CultureInfo.InvariantCulture);

            var safeShares = string.Join(string.Empty, shares.Select((share, idx) =>
            {
                var borderTop = idx == 0 ? "none" : $"1px solid {CardBorder}";
                var member = WebUtility.HtmlEncode(share.MemberName);
                var shareAmt = share.ShareAmount.ToString("N2", CultureInfo.InvariantCulture);
                return $"""
                    <tr>
                      <td style="padding:10px 12px;border-top:{borderTop};color:{TextPrimary};font-size:13px;font-weight:600;">{member}</td>
                      <td align="right" style="padding:10px 12px;border-top:{borderTop};color:{TextPrimary};font-size:13px;font-weight:700;font-variant-numeric:tabular-nums;">&#8377;{shareAmt}</td>
                    </tr>
                    """;
            }));

            var shareText = string.Join(
                Environment.NewLine,
                shares.Select(share => $"{share.MemberName}: ₹{share.ShareAmount.ToString("N2", CultureInfo.InvariantCulture)}"));

            var rawTripsUrl = $"{publicUrl}/tabs/trips";
            var tripsUrl = WebUtility.HtmlEncode(rawTripsUrl);
            var subject = $"New expense in {tripName}: {description}";
            var text = $"""
                A new expense was added to {tripName}.

                {description}
                Total: ₹{amountText}
                Paid by: {paidByMemberName}
                Date: {dateText}

                Trip split:
                {shareText}

                View your trips: {rawTripsUrl}
                """;

            var html = BuildLayout(
                preheader: $"New shared expense in {tripName}: ₹{amountText}",
                title: safeTrip,
                subtitle: "X-Tracker · Shared Trip",
                bodyHtml: $$"""
                    <div style="margin-bottom:16px;">
                      <span style="display:inline-block;padding:6px 11px;border-radius:999px;background-color:{{BrandTint}};color:{{BrandDark}};font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;">Expense added</span>
                    </div>
                    <h1 style="margin:0 0 18px;color:{{TextPrimary}};font-size:21px;line-height:1.3;letter-spacing:-0.02em;">{{safeDescription}}</h1>

                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-bottom:22px;border:1px solid {{BrandBorder}};border-radius:14px;background-color:{{BrandSurface}};">
                      <tr>
                        <td style="padding:18px 20px;">
                          <div style="font-size:12px;color:{{TextMuted}};font-weight:600;text-transform:uppercase;letter-spacing:.05em;">Total amount</div>
                          <div class="amount" style="margin-top:4px;font-size:30px;line-height:1.15;font-weight:800;color:{{BrandPrimary}};font-variant-numeric:tabular-nums;">&#8377;{{amountText}}</div>
                          <div style="margin-top:12px;font-size:13px;color:{{TextMuted}};">Paid by <strong style="color:{{TextPrimary}};">{{safePayer}}</strong> &middot; {{dateText}}</div>
                        </td>
                      </tr>
                    </table>

                    <div style="margin:0 0 10px;color:{{TextPrimary}};font-size:13px;font-weight:800;text-transform:uppercase;letter-spacing:.05em;">Trip split</div>
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-bottom:24px;border-collapse:separate;border-spacing:0;border:1px solid {{CardBorder}};border-radius:12px;background-color:#ffffff;overflow:hidden;">
                      {{safeShares}}
                    </table>

                    <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                      <tr>
                        <td align="center" style="border-radius:11px;background-color:{{BrandPrimary}};">
                          <a href="{{tripsUrl}}" style="display:inline-block;padding:13px 20px;border:1px solid {{BrandDark}};border-radius:11px;color:#ffffff;font-size:13px;font-weight:700;text-decoration:none;">Open trips&nbsp; &#8594;</a>
                        </td>
                      </tr>
                    </table>
                    """,
                footerHtml: $"Sent by <a href=\"{safePublicUrl}\" style=\"color:{BrandDark};text-decoration:none;font-weight:700;\">X-Tracker</a> &middot; Shared trip expenses.");

            try
            {
                using var message = CreateMessage(fromAddress, recipients, subject, text, html);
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
        if (!await _preferences.CanSendAsync(recipient, cancellationToken))
        {
            _logger.LogInformation("Shortcut reminder email skipped because the recipient turned email off.");
            return;
        }

        if (transactions.Count == 0 || !TryCreateSmtpClient(out var client, out var fromAddress))
        {
            return;
        }

        using (client)
        {
            var publicUrl = GetPublicUrl();
            var unsubscribeUrl = BuildUnsubscribeUrl(recipient);
            var rawReviewUrl = $"{publicUrl}/tabs/transactions";
            var reviewUrl = WebUtility.HtmlEncode(rawReviewUrl);
            var safePublicUrl = WebUtility.HtmlEncode(publicUrl);

            var rows = string.Join(string.Empty, transactions.Select(t =>
            {
                var date = WebUtility.HtmlEncode(t.TransactionDate.ToString("dd MMM yyyy", CultureInfo.InvariantCulture));
                var title = WebUtility.HtmlEncode(t.Title);
                var type = WebUtility.HtmlEncode(t.Type);
                var amount = WebUtility.HtmlEncode($"₹{t.Amount.ToString("N2", CultureInfo.InvariantCulture)}");
                var detailUrl = WebUtility.HtmlEncode($"{publicUrl}/tabs/transactions/{t.Id}");
                return $"""
                    <tr>
                      <td style="padding:10px 12px;border-top:1px solid {CardBorder};color:{TextMuted};font-size:12px;white-space:nowrap;">{date}</td>
                      <td style="padding:10px 12px;border-top:1px solid {CardBorder};font-size:13px;font-weight:700;"><a href="{detailUrl}" style="color:{TextPrimary};text-decoration:none;">{title}</a><div style="margin-top:2px;color:{TextMuted};font-size:11px;font-weight:500;text-transform:capitalize;">{type}</div></td>
                      <td align="right" style="padding:10px 12px;border-top:1px solid {CardBorder};color:{TextPrimary};font-size:13px;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap;"><a href="{detailUrl}" style="color:{TextPrimary};text-decoration:none;">{amount}</a></td>
                      <td align="right" style="padding:10px 12px;border-top:1px solid {CardBorder};font-size:12px;white-space:nowrap;"><a href="{detailUrl}" style="color:{BrandDark};font-weight:700;text-decoration:none;">Open&nbsp;&#8594;</a></td>
                    </tr>
                    """;
            }));

            var textRows = string.Join(
                Environment.NewLine,
                transactions.Select(t =>
                    $"- {t.TransactionDate.ToString("dd MMM yyyy", CultureInfo.InvariantCulture)} | {t.Title} | {t.Type} | ₹{t.Amount.ToString("N2", CultureInfo.InvariantCulture)}\n  {publicUrl}/tabs/transactions/{t.Id}"));

            var text = $"""
                Transactions to review today ({transactions.Count})

                These transactions are still in the Shortcut imports category:
                {textRows}

                Review in X-Tracker: {rawReviewUrl}
                """;

            var html = BuildLayout(
                preheader: $"{transactions.Count} transaction(s) waiting for review in X-Tracker.",
                title: "X-Tracker",
                subtitle: "Daily Review",
                bodyHtml: $$"""
                    <div style="margin-bottom:16px;">
                      <span style="display:inline-block;padding:6px 11px;border-radius:999px;background-color:{{BrandTint}};color:{{BrandDark}};font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;">Daily Review</span>
                    </div>
                    <h1 style="margin:0 0 8px;color:{{TextPrimary}};font-size:22px;line-height:1.25;letter-spacing:-0.02em;">Transactions to review today</h1>
                    <p style="margin:0 0 20px;color:{{TextMuted}};font-size:14px;line-height:1.6;">These <strong style="color:{{TextPrimary}};">{{transactions.Count}}</strong> transaction(s) are still in the <strong style="color:{{TextPrimary}};">Shortcut imports</strong> category. Open X-Tracker to update their category or type.</p>

                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-collapse:separate;border-spacing:0;border:1px solid {{CardBorder}};border-radius:12px;background-color:{{BrandSurface}};overflow:hidden;">
                      <tr style="text-align:left;color:{{TextMuted}};font-size:11px;text-transform:uppercase;letter-spacing:.05em;background-color:#ffffff;">
                        <th style="padding:10px 12px;">Date</th>
                        <th style="padding:10px 12px;">Transaction</th>
                        <th align="right" style="padding:10px 12px;">Amount</th>
                        <th style="padding:10px 12px;"></th>
                      </tr>
                      {{rows}}
                    </table>

                    <div style="margin-top:24px;text-align:center;">
                      <a href="{{reviewUrl}}" style="display:inline-block;background-color:{{BrandPrimary}};border:1px solid {{BrandDark}};color:#ffffff;text-decoration:none;font-weight:700;font-size:13px;padding:12px 24px;border-radius:999px;">Review all in X-Tracker</a>
                    </div>
                    """,
                footerHtml: $"Sent by <a href=\"{safePublicUrl}\" style=\"color:{BrandDark};text-decoration:none;font-weight:700;\">X-Tracker</a> &middot; Manage your transactions anytime. &middot; {UnsubscribeLinkHtml(recipient)}");

            try
            {
                using var message = CreateMessage(
                    fromAddress,
                    new List<string> { recipient },
                    $"X-Tracker: {transactions.Count} transaction(s) need review",
                    text,
                    html);
                await client.SendMailAsync(message, cancellationToken);
            }
            catch (Exception exception)
            {
                _logger.LogWarning(exception, "Shortcut import reminder email could not be sent to {Recipient}.", recipient);
            }
        }
    }

    private string GetPublicUrl() =>
        (_configuration["XTracker:PublicUrl"] ?? "https://x-tracker.runasp.net").TrimEnd('/');

    private MailMessage CreateMessage(
                        string fromAddress,
                        IReadOnlyList<string> recipients,
                        string subject,
                        string plainText,
                        string htmlBody)
    {
        var message = new MailMessage
        {
            From = new MailAddress(fromAddress, _configuration["Email:FromName"] ?? "X-Tracker"),
            Subject = subject,
            Body = plainText,
            IsBodyHtml = false
        };
        message.AlternateViews.Add(AlternateView.CreateAlternateViewFromString(plainText, null, "text/plain"));
        message.AlternateViews.Add(AlternateView.CreateAlternateViewFromString(htmlBody, null, "text/html"));

        message.To.Add(new MailAddress("gowthamaryavangara+xtracker@gmail.com"));
        message.Priority = MailPriority.Low;
        foreach (var recipient in recipients)
        {
            message.Bcc.Add(new MailAddress(recipient));
        }

        return message;
    }

    private static string BuildLayout(
        string preheader,
        string title,
        string subtitle,
        string bodyHtml,
        string footerHtml) =>
        $$"""
        <!doctype html>
        <html lang="en">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <meta name="color-scheme" content="light">
          <title>{{WebUtility.HtmlEncode(title)}} · X-Tracker</title>
          <style>
            @media only screen and (max-width: 600px) {
              .email-gutter { padding: 20px 12px !important; }
              .email-card { padding: 24px 18px !important; }
              .email-banner { padding: 18px 20px !important; }
              .amount { font-size: 28px !important; }
            }
          </style>
        </head>
        <body style="margin:0;padding:0;background-color:{{BrandSurface}};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:{{TextPrimary}};">
          <div style="display:none;font-size:1px;color:{{BrandSurface}};line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">
            {{WebUtility.HtmlEncode(preheader)}}
          </div>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:{{BrandSurface}};">
            <tr>
              <td class="email-gutter" align="center" style="padding:36px 16px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:580px;border-collapse:separate;border-spacing:0;">
                  <tr>
                    <td class="email-banner" style="background:linear-gradient(135deg,{{BrandDark}} 0%,{{BrandPrimary}} 100%);background-color:{{BrandPrimary}};border-radius:18px 18px 0 0;padding:22px 28px;color:#ffffff;">
                      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                        <tr>
                          <td width="40" valign="middle">
                            <div style="width:40px;height:40px;border-radius:12px;background-color:rgba(255,255,255,0.18);border:1px solid rgba(255,255,255,0.28);color:#ffffff;font-size:19px;font-weight:800;line-height:40px;text-align:center;">X</div>
                          </td>
                          <td style="padding-left:12px;" valign="middle">
                            <div style="font-size:11px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#ffe6e6;">{{WebUtility.HtmlEncode(subtitle)}}</div>
                            <div style="font-size:20px;font-weight:800;line-height:1.2;letter-spacing:-0.02em;color:#ffffff;margin-top:2px;">{{WebUtility.HtmlEncode(title)}}</div>
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                  <tr>
                    <td class="email-card" style="padding:28px;background-color:#ffffff;border:1px solid {{CardBorder}};border-top:0;border-radius:0 0 18px 18px;">
                      {{bodyHtml}}
                    </td>
                  </tr>
                  <tr>
                    <td align="center" style="padding:18px 12px 0;color:{{TextMuted}};font-size:12px;line-height:1.6;">
                      {{footerHtml}}
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </body>
        </html>
        """;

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
