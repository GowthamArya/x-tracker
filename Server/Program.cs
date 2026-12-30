using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Google;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.DataProtection.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using XTracker.Api.Data;
using XTracker.Api;
using XTracker.Api.Services;

var builder = WebApplication.CreateBuilder(args);

// Controllers
builder.Services.AddControllers();
builder.Services.AddHttpClient();
builder.Services.AddMemoryCache();
builder.Services.AddSingleton<AppCache>();
// Authentication cookies are encrypted with ASP.NET Core Data Protection
// keys. Store the key ring in SQL so IIS recycles, deployments, and multiple
// app instances continue to understand existing session cookies.
builder.Services
    .AddDataProtection()
    .SetApplicationName("XTracker")
    .PersistKeysToDbContext<XTrackerDbContext>();

// Authentication
builder.Services
    .AddAuthentication(options =>
    {
        options.DefaultAuthenticateScheme =
            "XTrackerAuth";

        options.DefaultSignInScheme =
            "XTrackerCookie";

        options.DefaultChallengeScheme =
             "XTrackerCookie";
    })
    .AddPolicyScheme("XTrackerAuth", "X-Tracker authentication", options =>
    {
        options.ForwardDefaultSelector = context =>
            context.Request.Headers.Authorization.ToString()
                .StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase)
                ? "XTrackerJwt"
                : "XTrackerCookie";
    })
    .AddCookie("XTrackerCookie", options =>
    {
        options.Cookie.Name = "XTracker.Auth";

        options.Cookie.HttpOnly = true;

        options.Cookie.Path = "/";

        options.Cookie.SecurePolicy =
            CookieSecurePolicy.Always;

        // Production serves the SPA and API from one HTTPS host, so Lax is
        // appropriate after Google redirects back. Local development uses an
        // HTTP client (localhost:8100) and HTTPS API (localhost:7043), which
        // browsers treat as cross-site; it therefore needs None for /auth/me.
        options.Cookie.SameSite = SameSiteMode.None;

        options.ExpireTimeSpan =
            TimeSpan.FromDays(30);

         options.SlidingExpiration = true;

        options.Events.OnRedirectToLogin = context =>
        {
            if (context.Request.Path.StartsWithSegments("/api"))
            {
                context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                return Task.CompletedTask;
            }

            context.Response.Redirect(context.RedirectUri);

            return Task.CompletedTask;
        };
    })
    .AddGoogle(options =>
    {
        options.ClientId =
            builder.Configuration[
                "Authentication:Google:ClientId"
            ]!;

        options.ClientSecret =
            builder.Configuration[
                "Authentication:Google:ClientSecret"
            ]!;
        options.Scope.Add("profile");
        options.Scope.Add("email");
        options.ClaimActions.MapJsonKey(
                "urn:google:picture",
                "picture",
                "url"
            );
        options.SaveTokens = true;
    })
    .AddScheme<AuthenticationSchemeOptions, ShortcutTokenAuthenticationHandler>(
        "ShortcutToken",
        _ => { })
    .AddScheme<AuthenticationSchemeOptions, XTrackerJwtAuthenticationHandler>(
        "XTrackerJwt",
        _ => { });

builder.Services.AddScoped<JwtService>();
builder.Services.AddSingleton<NativeAuthCodeStore>();

builder.Services.AddAuthorization();

// CORS
builder.Services.AddCors(options =>
{
    options.AddPolicy("XTrackerClient", policy =>
    {
        policy
            .WithOrigins(
                "http://localhost:8100",
                "http://localhost:4200",
                "http://localhost:4201",
                "https://localhost:4200",
                "https://localhost:4201",
                "http://localhost",
                "https://localhost",
                "capacitor://localhost"
            )
            .AllowAnyHeader()
            .AllowAnyMethod()
            .AllowCredentials();
    });
});

// Database
builder.Services.AddDbContext<XTrackerDbContext>(options =>
    options.UseSqlServer(
        builder.Configuration.GetConnectionString(
            "DefaultConnection"
        )
    )
);

// Additive services for iOS Shortcut ingestion and optional email notices.
// XTrackerCookie remains the default authenticate/sign-in/challenge scheme.
builder.Services.AddScoped<IEmailService, GmailEmailService>();
builder.Services.AddSingleton<EmailUnsubscribeService>();
builder.Services.AddScoped<EmailPreferenceService>();
builder.Services.AddSingleton<BackgroundEmailQueue>();
builder.Services.AddHostedService<ConfirmationEmailWorker>();

// The ingest endpoint is public with a bearer token. Limit each token or IP
// to 60 requests per minute so a looping Shortcut cannot flood the database.
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("shortcut", context =>
    {
        var key = context.Request.Headers.Authorization.ToString().Trim();
        if (string.IsNullOrWhiteSpace(key))
        {
            key = context.Connection.RemoteIpAddress?.ToString() ?? "unknown";
        }

        return RateLimitPartition.GetFixedWindowLimiter(key, _ => new FixedWindowRateLimiterOptions
        {
            Window = TimeSpan.FromMinutes(1),
            PermitLimit = 60,
            QueueLimit = 0
        });
    });
});

// Swagger
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();

var app = builder.Build();

app.UseMiddleware<RequestLoggingMiddleware>();

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();

    app.UseSwaggerUI(options =>
    {
        options.SwaggerEndpoint(
            "/swagger/v1/swagger.json",
            "XTracker API v1"
        );
    });
}

app.UseHttpsRedirection();

// Static files. The bundles have a hash in the file name, so they can stay in
// the browser cache for a year. The page shell, the service worker and the
// crawler files must be checked with the server on every visit.
app.UseStaticFiles(new StaticFileOptions
{
    OnPrepareResponse = context =>
    {
        var path = context.Context.Request.Path.Value ?? string.Empty;
        var headers = context.Context.Response.Headers;

        var mustRevalidate =
            path == "/"
            || path.EndsWith("index.html", StringComparison.OrdinalIgnoreCase)
            || path.EndsWith("ngsw-worker.js", StringComparison.OrdinalIgnoreCase)
            || path.EndsWith("ngsw.json", StringComparison.OrdinalIgnoreCase)
            || path.EndsWith("manifest.webmanifest", StringComparison.OrdinalIgnoreCase)
            || path.EndsWith("sitemap.xml", StringComparison.OrdinalIgnoreCase)
            || path.EndsWith("robots.txt", StringComparison.OrdinalIgnoreCase);

        if (mustRevalidate)
        {
            headers.CacheControl = "no-cache";
            return;
        }

        if (path.StartsWith("/assets/", StringComparison.OrdinalIgnoreCase))
        {
            headers.CacheControl = "public, max-age=604800";
            return;
        }

        headers.CacheControl = "public, max-age=31536000, immutable";
    }
});

app.UseCors("XTrackerClient");

app.UseAuthentication();

app.UseAuthorization();

app.UseRateLimiter();

app.MapControllers();

// Angular SPA fallback
app.MapFallbackToFile("index.html");

app.Run();
