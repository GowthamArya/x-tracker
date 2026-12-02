# X-Tracker

## Server configuration

Secrets are intentionally not stored in the repository. Configure these values through .NET user secrets, environment variables, or the hosting provider before starting the server:

```text
ConnectionStrings__DefaultConnection=<sql-server-connection-string>
Jwt__Key=<long-random-signing-key>
Authentication__Google__ClientId=<google-client-id>
Authentication__Google__ClientSecret=<google-client-secret>
```

Apply database migrations before serving the app:

```text
dotnet ef database update --project Server/server.csproj
```
# X-Tracker

X-Tracker is a cross-platform expense app for personal finances and shared trips. The web client is built with Ionic Angular and the API is built with ASP.NET Core and Entity Framework Core.

## Project layout

```text
client/   Ionic Angular web and Capacitor client
Server/   ASP.NET Core API and EF Core migrations
```

## Requirements

- Node.js 20.19+ or 22.12+
- npm
- .NET SDK 10+
- Xcode 16+ for iOS builds
- Android Studio and an Android SDK for Android builds

Global Angular and Ionic CLIs are optional. The project uses local CLI packages through npm scripts and npx.

## Configure the API

Development uses `client/src/environments/environment.ts` and expects the API at:

```text
https://localhost:7043/api
```

Production uses `/api` from `client/src/environments/environment.prod.ts`. Deploy the client behind the same host or configure a reverse proxy to forward `/api` to ASP.NET.

## Public home, routing, and SEO

- `/` is the public X-Tracker home page. `/login` remains available only to signed-out visitors.
- The application area is under `/tabs` (including `/tabs/dashboard`) and is protected by the Angular authentication guard. `/dashboard` redirects to the protected dashboard route.
- Unknown client routes render the X-Tracker 404 page. IIS rewrites only requests that are not real files, while ASP.NET Core serves static files before its SPA fallback.
- The public-home metadata, canonical URL, Open Graph/Twitter metadata, and JSON-LD use `https://x-tracker.runasp.net/`.
- `client/src/robots.txt` and `client/src/sitemap.xml` are copied to the web root by the Angular build. The sitemap intentionally contains only the public home page.

## Run locally

Start the API in one terminal:

```bash
cd Server
dotnet restore
dotnet run
```

Start the Ionic client in another:

```bash
cd client
npm ci
npm start
```

Open http://localhost:8100. If the local HTTPS certificate is not trusted:

```bash
dotnet dev-certs https --trust
```

To test on an iPhone, do not use `localhost`: it means the iPhone itself. Serve the client from an HTTPS URL reachable by the phone (a deployed URL or HTTPS tunnel), and configure Google OAuth with that URL. The sign-in flow returns to the exact browser URL that initiated it.

## Web commands

```bash
cd client
npm start
npm run build
npm run build:development
npm run lint
npm test -- --watch=false --browsers=ChromeHeadless
```

The production build is written to `client/www` and is an installable PWA. It needs HTTPS in production (or `localhost` while developing) for the offline service worker to run.

## Install the PWA

Deploy the contents of `client/www` behind HTTPS, with `/api` routed to the ASP.NET API. Then open the site in a browser:

- **iPhone / iPad:** Safari → Share → **Add to Home Screen**.
- **Android:** Chrome → menu → **Install app** (or **Add to Home screen**).
- **Desktop:** Chrome or Edge → Install icon in the address bar.

The first visit downloads the app shell. Later visits can open the interface without a network connection; actions and account data still require the API, and are never stored in the service-worker cache. API routes are excluded from PWA navigation handling, which is required for OAuth sign-in redirects. Deploy every update with the generated `ngsw.json` file so installed apps receive the new version.

Google sign-in requires the public **HTTPS** app URL to be configured in Google Cloud OAuth. The web client and `/api` must use the same host so the secure `XTracker.Auth` session cookie is sent to `/api/auth/me` after Google redirects back. The Google callback (`/signin-google`) and all `/api` routes intentionally bypass the PWA service worker.

## iOS and Android

Capacitor is configured with the app identity `com.xtracker.app`. Native platform folders are generated locally because Xcode and Android Studio add machine-specific files.

Install the native packages once:

```bash
cd client
npm install @capacitor/ios@8.5.0 @capacitor/android@8.5.0
```

Create the native projects once:

```bash
npx cap add ios
npx cap add android
```

Build and synchronize web assets:

```bash
npm run cap:sync
```

Open or run the native projects:

```bash
npm run cap:open:ios
npm run cap:open:android
npx cap run ios
npx cap run android
```

After changing Angular code, run `npm run cap:sync` before testing in Xcode or Android Studio.

## Production checklist

1. Configure the production API URL or reverse proxy `/api`.
2. Configure Google OAuth callback URLs for the deployed web and mobile flows.
3. Run EF migrations against the production database.
4. Verify mobile viewport, dark mode, invite links, and offline-safe loading states.
5. Build and test both native projects from clean environments before release.

## Gmail transaction imports (test users)

The Gmail importer is intentionally separate from Google sign-in. One x-tracker user can connect multiple Gmail mailboxes; each mailbox is stored as a separate connection. During testing, keep the Google OAuth app in **Testing** status and add each mailbox under **Test users**.

Configure the existing Google OAuth client with the Gmail callback URL. Local development uses:

```text
https://localhost:7043/api/gmail/callback
```

The server reads the existing `Authentication:Google:ClientId` and `Authentication:Google:ClientSecret` settings. A production deployment should set `Authentication:Google:GmailCallbackUrl` to its public HTTPS callback URL. Apply the `AddGmailImportSupport` EF migration before using Gmail connections.

The initial version uses **Connect Gmail** and **Sync** from Settings. Messages are deduplicated by Gmail message ID and stored for review before becoming x-tracker transactions.

## iOS Shortcut transaction capture

The authenticated setup page is available at `https://x-tracker.runasp.net/shortcut-setup`. It stores source selections and match rules per user, lets you issue a 90-day Shortcut token, and can send an optional email after a transaction is saved. Regenerating a token revokes the previous token. The plain token is shown once; copy it directly into the Shortcut's `Authorization` header.

### Gmail SMTP settings on MonsterASP.NET

Create a Google App Password for the Gmail account used to send X-Tracker notices, then add these environment variables to the MonsterASP.NET application configuration. Do not commit SMTP credentials to `appsettings.json` or source control.

```text
Email__Username=<gmail-sender-address>
Email__AppPassword=<google-app-password>
Email__FromAddress=<gmail-sender-address>
Email__FromName=X-Tracker
Email__SmtpHost=smtp.gmail.com
Email__SmtpPort=587
XTracker__PublicUrl=https://x-tracker.runasp.net
```

Email notices default to off for each user. Turn them on in `/shortcut-setup`; missing SMTP settings and send failures are logged and do not undo an ingested transaction.

### Build the iPhone Shortcut

1. Sign in and open `/shortcut-setup`. Choose the notification sources and save your match rules.
2. Tap **Generate token** and copy it. The token expires after 90 days; use **Generate new token** before expiry and replace the value in the Shortcut. Creating a new token revokes the prior one.
3. In Shortcuts, create a personal automation with the **Notification** trigger, choose an app, and add a title or message filter. Add **Get Contents of URL** and set:
   - URL: `https://x-tracker.runasp.net/api/shortcut/ingest`
   - Method: `POST`
   - Request Body: `JSON`
   - Header `Authorization`: `Bearer <your-generated-token>`
   - Header `Content-Type`: `application/json`
4. Before the POST, make a **GET** to `https://x-tracker.runasp.net/api/shortcut/token/status` with the same `Authorization: Bearer <your-generated-token>` header. Get the `valid` field from its JSON response. If it is false, use **Show Notification** with `X-Tracker token expired — open the app to regenerate`, then stop the Shortcut. This check returns `200` with `valid: false`, so Shortcuts can branch cleanly.
5. Send a JSON body with the notification data. Use the notification title/message variables and a number for `amount`:

```json
{
  "source": "gmail",
  "title": "Payment of ₹500 debited",
  "body": "Your account was debited by ₹500",
  "amount": 500,
  "timestamp": "2026-11-30T12:34:00Z"
}
```

The API returns `201` for a newly saved transaction, `200` with `duplicate: true` for a matching transaction inside five minutes, `202` when rules filter an alert, and `401` with the message `X-Tracker token expired — open the app to regenerate` for an expired or revoked token. If a token expires between the status check and POST, Shortcuts reports the request failure; open `/shortcut-setup` and regenerate.

To show a one-tap **Get Shortcut** button, first build and share the generic reusable Shortcut from Apple's Shortcuts app, then copy its actual iCloud share link. Set `shortcutICloudUrl` in `client/src/environments/environment.prod.ts` to that full link and rebuild/redeploy the Angular app. The URL must be a real link such as `https://www.icloud.com/shortcuts/<shortcut-id>`; the generic `https://www.icloud.com/shortcuts/` page cannot import anything. Keep each user's bearer token out of the shared Shortcut; users should paste their own token after adding it. An iCloud share link adds the regular Shortcut, but the user must create a personal notification automation on their iPhone and add a **Run Shortcut** action. For details, see [Apple's shortcut sharing guide](https://support.apple.com/en-gb/guide/shortcuts/apdf01f8c054/ios).

Apply the `AddShortcutAutomationSupport` EF migration before deploying this flow.

## Verification

```bash
cd Server && dotnet build --no-restore
cd ../client && npx tsc -p tsconfig.app.json --noEmit
```

The Angular CLI production builder may require a workstation with sufficient native memory. The direct TypeScript command provides fast compiler diagnostics for CI.
