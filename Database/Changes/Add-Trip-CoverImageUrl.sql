-- Run this on the X-Tracker database before you deploy the API change.
-- It stores the optional cover image URL of each trip.

IF COL_LENGTH('dbo.Trips', 'CoverImageUrl') IS NULL
BEGIN
    ALTER TABLE dbo.Trips
        ADD CoverImageUrl NVARCHAR(500) NULL;
END
GO
