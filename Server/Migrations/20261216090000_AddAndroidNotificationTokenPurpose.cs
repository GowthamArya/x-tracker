using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using XTracker.Api.Data;

#nullable disable

namespace XTracker.Api.Migrations
{
    [DbContext(typeof(XTrackerDbContext))]
    [Migration("20261216090000_AddAndroidNotificationTokenPurpose")]
    public partial class AddAndroidNotificationTokenPurpose : Migration
    {
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "Purpose",
                table: "UserApiTokens",
                type: "nvarchar(32)",
                maxLength: 32,
                nullable: false,
                defaultValue: "shortcut");
        }

        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "Purpose",
                table: "UserApiTokens");
        }
    }
}