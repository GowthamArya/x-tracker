-- Run this on the X-Tracker database to remove the old Gmail import tables.
-- Gmail transaction imports were removed from the app.

IF OBJECT_ID('dbo.GmailImportedEmails', 'U') IS NOT NULL
BEGIN
    DROP TABLE dbo.GmailImportedEmails;
END
IF OBJECT_ID('dbo.GmailConnections', 'U') IS NOT NULL
BEGIN
    DROP TABLE dbo.GmailConnections;
END
GO
