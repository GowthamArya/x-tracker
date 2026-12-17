/*
Run this script in SSMS with the X-Tracker application database selected.
Prerequisites:
  1. SQL Server Agent is running.
  2. Database Mail is configured and the profile below is available to SQL Agent.
  3. Users with transactions in the "Shortcut imports" category have a valid email.
The job checks every 15 minutes using SQL Server local time. The procedure sends
twice daily at 10:00 AM and 10:00 PM India Standard Time, regardless of the SQL Server time zone.
*/
IF DB_NAME() IN (N'master', N'msdb', N'model', N'tempdb')
    THROW 51000, 'Select the X-Tracker application database before running this script.', 1;
GO

-- ============================================================================
-- PART 1: Create or update tracking table
-- ============================================================================
IF OBJECT_ID(N'dbo.ShortcutImportReminderRuns', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.ShortcutImportReminderRuns
    (
        RunDateIndia date NOT NULL,
        RunSlot char(2) NOT NULL CONSTRAINT DF_ShortcutImportReminderRuns_Slot DEFAULT ('AM'),
        SentAtUtc datetime2(0) NOT NULL,
        CONSTRAINT PK_ShortcutImportReminderRuns PRIMARY KEY (RunDateIndia, RunSlot)
    );
END
ELSE IF COL_LENGTH(N'dbo.ShortcutImportReminderRuns', N'RunSlot') IS NULL
BEGIN
    ALTER TABLE dbo.ShortcutImportReminderRuns DROP CONSTRAINT PK_ShortcutImportReminderRuns;
    ALTER TABLE dbo.ShortcutImportReminderRuns ADD RunSlot char(2) NOT NULL CONSTRAINT DF_ShortcutImportReminderRuns_Slot DEFAULT ('PM');
    ALTER TABLE dbo.ShortcutImportReminderRuns ADD CONSTRAINT PK_ShortcutImportReminderRuns PRIMARY KEY (RunDateIndia, RunSlot);
END;
-- ============================================================================
-- PART 2: Create or alter stored procedure (run this block alone)
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.SendShortcutImportReminders
    @MailProfile sysname = N'XTrackerDatabaseMailProfile'
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @IndiaNow datetimeoffset = SYSUTCDATETIME() AT TIME ZONE N'UTC' AT TIME ZONE N'India Standard Time';
    DECLARE @IndiaDate date = CONVERT(date, @IndiaNow);
    DECLARE @RunSlot char(2) = CASE WHEN DATEPART(hour, @IndiaNow) < 12 THEN 'AM' ELSE 'PM' END;
    DECLARE @LockResult int;
    DECLARE @UserId int;
    DECLARE @Recipient nvarchar(255);
    DECLARE @Rows nvarchar(max);
    DECLARE @Body nvarchar(max);

    EXEC @LockResult = sys.sp_getapplock
        @Resource = N'XTracker.ShortcutImportReminder',
        @LockMode = N'Exclusive',
        @LockOwner = N'Session',
        @LockTimeout = 0;

    IF @LockResult < 0
        RETURN;

    IF EXISTS (SELECT 1 FROM dbo.ShortcutImportReminderRuns WHERE RunDateIndia = @IndiaDate AND RunSlot = @RunSlot)
    BEGIN
        EXEC sys.sp_releaseapplock
            @Resource = N'XTracker.ShortcutImportReminder',
            @LockOwner = N'Session';
        RETURN;
    END;

    BEGIN TRY
        DECLARE recipients CURSOR LOCAL FAST_FORWARD FOR
            SELECT DISTINCT u.Id, u.Email
            FROM dbo.Users AS u
            INNER JOIN dbo.Transactions AS t ON t.UserId = u.Id
            INNER JOIN dbo.Categories AS c ON c.Id = t.CategoryId
            WHERE c.Name = N'Shortcut imports'
              AND CONVERT(date, (t.TransactionDate AT TIME ZONE N'UTC') AT TIME ZONE N'India Standard Time') = @IndiaDate
              AND NULLIF(LTRIM(RTRIM(u.Email)), N'') IS NOT NULL;

        OPEN recipients;
        FETCH NEXT FROM recipients INTO @UserId, @Recipient;

        WHILE @@FETCH_STATUS = 0
        BEGIN
            SELECT @Rows = (
                SELECT
                    td = CONVERT(nvarchar(20), t.TransactionDate, 106), N'',
                    td = t.Title, N'',
                    td = t.Type, N'',
                    td = N'₹' + CONVERT(nvarchar(40), CONVERT(money, t.Amount), 1), N''
                FROM dbo.Transactions AS t
                INNER JOIN dbo.Categories AS c ON c.Id = t.CategoryId
                WHERE t.UserId = @UserId
                  AND c.Name = N'Shortcut imports'
                  AND CONVERT(date, (t.TransactionDate AT TIME ZONE N'UTC') AT TIME ZONE N'India Standard Time') = @IndiaDate
                ORDER BY t.TransactionDate DESC, t.Id DESC
                FOR XML PATH(N'tr')
            );

            IF NULLIF(@Rows, N'') IS NOT NULL
            BEGIN
                SET @Body = N'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>'
                    + N'<body style="margin:0;padding:0;background-color:#f3f6fb;font-family:Arial,Helvetica,sans-serif;color:#172033;">'
                    + N'<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f3f6fb;"><tr><td align="center" style="padding:36px 16px;">'
                    + N'<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:580px;">'
                    + N'<tr><td style="padding:0 4px 18px;"><table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr>'
                    + N'<td width="38" height="38" align="center" valign="middle" style="width:38px;height:38px;border-radius:12px;background-color:#3157d5;color:#ffffff;font-size:19px;font-weight:bold;">X</td>'
                    + N'<td style="padding-left:11px;color:#172033;font-size:16px;font-weight:bold;letter-spacing:-0.3px;">X-Tracker</td>'
                    + N'</tr></table></td></tr>'
                    + N'<tr><td style="padding:32px;background-color:#ffffff;border:1px solid #e5eaf2;border-radius:18px;">'
                    + N'<div style="margin-bottom:18px;"><span style="display:inline-block;padding:6px 10px;border-radius:20px;background-color:#eef2ff;color:#3157d5;font-size:11px;font-weight:bold;letter-spacing:0.5px;text-transform:uppercase;">Daily Review · ' + @RunSlot + N' IST</span></div>'
                    + N'<h1 style="margin:0 0 8px;color:#172033;font-size:22px;line-height:1.3;letter-spacing:-0.4px;">Transactions to review today</h1>'
                    + N'<p style="margin:0 0 20px;color:#687386;font-size:14px;line-height:1.6;">These transactions from today are still in the <strong>Shortcut imports</strong> category. Open X-Tracker to update their category or type.</p>'
                    + N'<table role="presentation" width="100%" cellpadding="10" cellspacing="0" style="border-collapse:collapse;border:1px solid #e8edf5;border-radius:12px;font-size:13px;background-color:#f8faff;">'
                    + N'<tr style="text-align:left;color:#7a8495;border-bottom:1px solid #e8edf5;"><th>Date</th><th>Transaction</th><th>Type</th><th>Amount</th></tr>'
                    + @Rows + N'</table>'
                    + N'<div style="margin-top:24px;text-align:center;">'
                    + N'<a href="https://x-tracker.runasp.net/tabs/transactions" style="display:inline-block;background-color:#3157d5;color:#ffffff;text-decoration:none;font-weight:bold;font-size:14px;padding:12px 26px;border-radius:999px;">Review in X-Tracker</a>'
                    + N'</div></td></tr>'
                    + N'<tr><td style="padding:18px 8px 0;text-align:center;font-size:12px;color:#7a8495;">'
                    + N'Sent by <a href="https://x-tracker.runasp.net" style="color:#3157d5;text-decoration:none;font-weight:bold;">X-Tracker</a> · You can manage your transactions anytime.'
                    + N'</td></tr></table></td></tr></table></body></html>';

                EXEC msdb.dbo.sp_send_dbmail
                    @profile_name = @MailProfile,
                    @recipients = @Recipient,
                    @subject = N'X-Tracker: transactions need review',
                    @body = @Body,
                    @body_format = N'HTML';
            END;

            FETCH NEXT FROM recipients INTO @UserId, @Recipient;
        END;

        CLOSE recipients;
        DEALLOCATE recipients;

        INSERT INTO dbo.ShortcutImportReminderRuns (RunDateIndia, RunSlot, SentAtUtc)
        VALUES (@IndiaDate, @RunSlot, SYSUTCDATETIME());

        EXEC sys.sp_releaseapplock
            @Resource = N'XTracker.ShortcutImportReminder',
            @LockOwner = N'Session';
    END TRY
    BEGIN CATCH
        IF CURSOR_STATUS(N'local', N'recipients') >= 0
            CLOSE recipients;
        IF CURSOR_STATUS(N'local', N'recipients') > -3
            DEALLOCATE recipients;

        EXEC sys.sp_releaseapplock
            @Resource = N'XTracker.ShortcutImportReminder',
            @LockOwner = N'Session';
        THROW;
    END CATCH;
END;
-- ============================================================================
-- PART 3: SQL Server Agent Job (skip on SQL Server Express / Free plan)
-- ============================================================================
DECLARE @DatabaseName sysname = DB_NAME();
DECLARE @JobName sysname = N'X-Tracker Shortcut Import Reminders';
DECLARE @ScheduleName sysname = N'X-Tracker reminder check every 15 minutes';
DECLARE @JobId uniqueidentifier;
DECLARE @ScheduleId int;

SELECT @JobId = job_id
FROM msdb.dbo.sysjobs
WHERE name = @JobName;

IF @JobId IS NULL
BEGIN
    EXEC msdb.dbo.sp_add_job
        @job_name = @JobName,
        @enabled = 1,
        @description = N'Sends outstanding Shortcut imports at 10 AM and 10 PM India Standard Time.',
        @job_id = @JobId OUTPUT;
END
ELSE
BEGIN
    EXEC msdb.dbo.sp_update_job
        @job_id = @JobId,
        @enabled = 1,
        @description = N'Sends outstanding Shortcut imports at 9 PM India Standard Time.';
END;

IF EXISTS (SELECT 1 FROM msdb.dbo.sysjobsteps WHERE job_id = @JobId AND step_id = 1)
BEGIN
    EXEC msdb.dbo.sp_update_jobstep
        @job_id = @JobId,
        @step_id = 1,
        @step_name = N'Send pending transaction reminders',
        @subsystem = N'TSQL',
        @database_name = @DatabaseName,
        @command = N'EXEC dbo.SendShortcutImportReminders;',
        @on_success_action = 1,
        @on_fail_action = 2;
END
ELSE
BEGIN
    EXEC msdb.dbo.sp_add_jobstep
        @job_id = @JobId,
        @step_name = N'Send pending transaction reminders',
        @subsystem = N'TSQL',
        @database_name = @DatabaseName,
        @command = N'EXEC dbo.SendShortcutImportReminders;',
        @on_success_action = 1,
        @on_fail_action = 2;
END;

SELECT @ScheduleId = schedule_id
FROM msdb.dbo.sysschedules
WHERE name = @ScheduleName;

IF @ScheduleId IS NULL
BEGIN
    EXEC msdb.dbo.sp_add_schedule
        @schedule_name = @ScheduleName,
        @enabled = 1,
        @freq_type = 4,
        @freq_interval = 1,
        @freq_subday_type = 4,
        @freq_subday_interval = 15,
        @active_start_time = 0,
        @active_end_time = 235959,
        @schedule_id = @ScheduleId OUTPUT;
END
ELSE
BEGIN
    EXEC msdb.dbo.sp_update_schedule
        @schedule_id = @ScheduleId,
        @enabled = 1,
        @freq_type = 4,
        @freq_interval = 1,
        @freq_subday_type = 4,
        @freq_subday_interval = 15,
        @active_start_time = 0,
        @active_end_time = 235959;
END;

IF NOT EXISTS (SELECT 1 FROM msdb.dbo.sysjobschedules WHERE job_id = @JobId AND schedule_id = @ScheduleId)
BEGIN
    EXEC msdb.dbo.sp_attach_schedule
        @job_id = @JobId,
        @schedule_id = @ScheduleId;
END;

IF NOT EXISTS (SELECT 1 FROM msdb.dbo.sysjobservers WHERE job_id = @JobId)
BEGIN
    EXEC msdb.dbo.sp_add_jobserver
        @job_id = @JobId,
        @server_name = N'(LOCAL)';
END
GO