# X-Tracker

## Server configuration

Secrets are intentionally not stored in the repository. Configure these values through .NET user secrets, environment variables, or the hosting provider before starting the server:

```text
ConnectionStrings__DefaultConnection=<sql-server-connection-string>
Jwt__Key=<long-random-signing-key>
Authentication__Google__ClientId=<google-client-id>
Authentication__Google__ClientSecret=<google-client-secret>
GOLD_API_KEY=<optional-gold-api-history-key>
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

The dashboard reads India Bullion / IBJA benchmark gold and silver rates from Dharun's API, including daily history for both chart series. If that source is unavailable, it falls back to Hyderabad published rates and then live INR spot references. `GOLD_API_KEY` remains optional for the final spot-history fallback.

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

## Android and iOS

Capacitor uses the app identity `com.gowthamarya.xtracker`. The Android project is committed in `client/android`; the web bundle is copied into it by `npx cap sync android`.

Build and synchronize web assets:

```bash
cd client
npm ci
npm run cap:sync:android
```

For free device testing, install Android SDK Platform 36 and create an emulator in Android Studio → Device Manager (a Pixel image is fine). Start the emulator, then from the repository root run:

```bash
npm --prefix client run android:run
```

This builds the web app, syncs Capacitor, installs the debug app, and launches it on the running emulator or USB-connected Android device. The native development build uses the hosted API, so use a test account while exercising transactions. To debug native Java/Kotlin code, open `client/android` in Android Studio and use the `app` run configuration.

To build a debug APK from the repository root:

```bash
npm --prefix client run apk:debug
```

The APK is written to `client/android/app/build/outputs/apk/debug/app-debug.apk`.

Open or run from the command line:

```bash
npm run cap:open:android
npx cap run android
```

The native app uses `https://x-tracker.runasp.net/api`, while the website continues to use the same-host `/api` URL. Google sign-in uses the `com.gowthamarya.xtracker://oauth/callback` app link and the existing authenticated session cookie.

### Generate a signed Android APK locally

1. Install Android Studio, Android SDK Platform 36, and JDK 17.
2. Create or reuse a PKCS#12/JKS keystore. Keep the existing key for every update release.
3. Set these environment variables for the build:

```text
ANDROID_KEYSTORE_PATH=C:\path\to\xtracker-release.jks
ANDROID_KEYSTORE_PASSWORD=<keystore-password>
ANDROID_KEY_ALIAS=<key-alias>
ANDROID_KEY_PASSWORD=<key-password>
```

4. Build:

```bash
cd client
npm run cap:sync:android
cd android
./gradlew assembleRelease -PappVersionCode=1 -PappVersionName=1.0.0
```

The signed APK is written to `client/android/app/build/outputs/apk/release/app-release.apk`. Increase `appVersionCode` for every release and keep the same signing key.

### Android release API and hosting

The backend exposes:

```text
GET /api/app/releases/latest
GET /api/app/releases/check?versionCode=<number>
```

The release metadata is read from `wwwroot/releases/android/releases.json`. MonsterASP serves only the metadata from:

```text
https://x-tracker.runasp.net/releases/android/releases.json
```

The APK file is not hosted on the web site. Google Safe Browsing marks APK downloads from small sites as harmful. The deployment workflow uploads the signed APK to GitHub Releases and writes that URL into `releases.json`:

```text
https://github.com/GowthamArya/x-tracker/releases/download/v<version>/x-tracker-<version>.apk
```

The workflow uploads the metadata after the deploy. Delete any old `x-tracker-*.apk` files in `/wwwroot/wwwroot/releases/android/` on the host one time.

### GitHub Actions APK release

The existing `Deploy XTracker to MonsterASP` workflow:

- Builds and deploys the Angular and ASP.NET Core application as before.
- Builds a signed APK when `client/**` or the workflow changes on `main`.
- Allows a controlled release through **Actions → Deploy XTracker to MonsterASP → Run workflow**.
- Reads the current release from the backend and increments `versionCode` by one.
- Builds with JDK 17 and Android SDK 36.
- Generates SHA-256 checksum and release metadata.
- Uploads the signed APK to GitHub Releases (tag `v<version>`) and keeps only `releases.json` on MonsterASP.

Configure these repository secrets:

```text
ANDROID_KEYSTORE_BASE64
ANDROID_KEYSTORE_PASSWORD
ANDROID_KEY_ALIAS
ANDROID_KEY_PASSWORD
```

`ANDROID_KEYSTORE_BASE64` is the base64-encoded existing release keystore. The existing `FTP_SERVER`, `FTP_USERNAME`, and `FTP_PASSWORD` secrets remain unchanged. Never commit the keystore or passwords.

For a manual release, enter the desired `version_name`, release notes, minimum supported version code, and mandatory-update flag. The workflow always derives the next monotonic `versionCode`; it does not use commit hashes.

If an APK upload fails, the prior metadata remains published and the previous APK remains available. Re-run the workflow after correcting the FTP or signing issue. If the APK upload succeeds but metadata upload fails, re-run the metadata publication or restore the prior metadata before retrying; do not overwrite the latest metadata with an incomplete release.

### Android update testing

1. Install the first signed APK on a device and sign in.
2. Publish a newer release with a larger `versionCode`.
3. Open the app; the dashboard shows release notes and **Update now** / **Later**.
4. Confirm that the package installer opens only after pressing **Update now**.
5. Verify that an incorrect checksum is rejected and that Android's "unknown app" permission is requested when required.
6. On Android Chrome, open the website and confirm **Install app** appears only when the PWA is not installed. A PWA or native app does not show the browser install prompt.

### iOS Shortcut testing

1. Open X-Tracker in Safari or an installed iOS PWA and sign in.
2. Open **More**. The Shortcut setup card appears only on iPhone/iPad.
3. Confirm that no token is generated until **Generate Shortcut token** is pressed.
4. Generate, copy, and paste the token into the shared Shortcut's `Authorization` header.
5. Reload **More** and confirm the existing token status is reused; the plain token is not displayed again.
6. Use **Regenerate token** only when a fresh token is required. Regeneration revokes the previous token.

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

### Android (MacroDroid) transaction capture

Android has no built-in Shortcuts app. Android users use an automation app such as MacroDroid, Tasker, or Automate instead. The automation app holds Android notification access; the X-Tracker APK does not declare a notification listener service and does not ask for notification access or SMS permissions.

1. Sign in and open `/shortcut-setup?platform=android` (or open `/shortcut-setup` on an Android device).
2. Install MacroDroid from Google Play and grant notification access to MacroDroid, not to X-Tracker.
3. Create a macro with a **Notification** trigger for the chosen apps. Use **Text Manipulation → Extract Text** with the regex `(?:₹|INR|Rs\.?)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)` and **Group 1**, saved to a local variable named `amount`. Then use **Replace All** on `{lv=amount}` with regex `,` and empty text to remove commas.
4. Tap **Generate token** on the setup page and copy it. The token expires after 90 days.
5. Add an **HTTP Request** action: `POST https://x-tracker.runasp.net/api/shortcut/ingest`, header `Authorization: Bearer <token>`, header `Content-Type: application/json`, and this JSON body:

```json
{
  "source": "other",
  "title": "{not_title}",
  "body": "{notification}",
  "amount": {lv=amount}
}
```

`source` must be one of `gmail`, `mail`, `bank`, `gpay`, `phonepe`, `paytm`, `sms`, or `other`. The endpoint, token check, rules, deduplication, and email notice are the same as the iPhone Shortcut flow.

## Verification

```bash
cd Server && dotnet build --no-restore
cd ../client && npx tsc -p tsconfig.app.json --noEmit
```

The Angular CLI production builder may require a workstation with sufficient native memory. The direct TypeScript command provides fast compiler diagnostics for CI.
