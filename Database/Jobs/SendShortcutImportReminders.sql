/*
Run this script in SSMS with the X-Tracker application database selected.
Prerequisites:
  1. SQL Server Agent is running.
  2. Database Mail is configured and the profile below is available to SQL Agent.
  3. Users with transactions in the "Shortcut imports" category have a valid email.
The job checks every 15 minutes using SQL Server local time. The procedure sends
only during 9 PM India Standard Time, regardless of the SQL Server time zone.
*/
IF DB_NAME() IN (N'master', N'msdb', N'model', N'tempdb')
    THROW 51000, 'Select the X-Tracker application database before running this script.', 1;
GO

IF OBJECT_ID(N'dbo.ShortcutImportReminderRuns', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.ShortcutImportReminderRuns
    (
        RunDateIndia date NOT NULL CONSTRAINT PK_ShortcutImportReminderRuns PRIMARY KEY,
        SentAtUtc datetime2(0) NOT NULL
    );
END;
GO

CREATE OR ALTER PROCEDURE dbo.SendShortcutImportReminders
    @MailProfile sysname = N'XTrackerDatabaseMailProfile'
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @IndiaNow datetimeoffset = SYSUTCDATETIME() AT TIME ZONE N'UTC' AT TIME ZONE N'India Standard Time';
    DECLARE @IndiaDate date = CONVERT(date, @IndiaNow);
    DECLARE @LockResult int;
    DECLARE @UserId int;
    DECLARE @Recipient nvarchar(255);
    DECLARE @Rows nvarchar(max);
    DECLARE @Body nvarchar(max);

    IF DATEPART(hour, @IndiaNow) <> 21 OR DATEPART(minute, @IndiaNow) >= 15
        RETURN;

    EXEC @LockResult = sys.sp_getapplock
        @Resource = N'XTracker.ShortcutImportReminder',
        @LockMode = N'Exclusive',
        @LockOwner = N'Session',
        @LockTimeout = 0;

    IF @LockResult < 0
        RETURN;

    IF EXISTS (SELECT 1 FROM dbo.ShortcutImportReminderRuns WHERE RunDateIndia = @IndiaDate)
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
                ORDER BY t.TransactionDate DESC, t.Id DESC
                FOR XML PATH(N'tr')
            );

            IF NULLIF(@Rows, N'') IS NOT NULL
            BEGIN
                SET @Body = N'<html><body style="font-family:Arial,sans-serif;color:#172033">'
                    + N'<h2>Transactions to review</h2>'
                    + N'<p>These transactions are still in the Shortcut imports category. Open X-Tracker to update their category or type.</p>'
                    + N'<table cellpadding="8" cellspacing="0" border="1" style="border-collapse:collapse;border-color:#d9dee7">'
                    + N'<tr><th>Date</th><th>Transaction</th><th>Type</th><th>Amount</th></tr>'
                    + @Rows + N'</table></body></html>';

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

        INSERT INTO dbo.ShortcutImportReminderRuns (RunDateIndia, SentAtUtc)
        VALUES (@IndiaDate, SYSUTCDATETIME());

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
GO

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
        @description = N'Sends outstanding Shortcut imports at 9 PM India Standard Time.',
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