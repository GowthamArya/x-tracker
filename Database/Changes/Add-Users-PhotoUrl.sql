-- Run this on the X-Tracker database before you deploy the API change.
-- It stores the Google profile picture of each user, so trip members can show it.

IF COL_LENGTH('dbo.Users', 'PhotoUrl') IS NULL
BEGIN
    ALTER TABLE dbo.Users
        ADD PhotoUrl NVARCHAR(500) NULL;
END
GO
