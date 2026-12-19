# TubeStudio AI

TubeStudio AI is a workspace for YouTube creators. Connect a channel to review uploads and analytics, develop ideas and scripts, design thumbnails, render clips, and approve uploads to YouTube.

[Live app](https://fe-omega-three.vercel.app/) · [Interactive demo](https://fe-omega-three.vercel.app/demo) · [API health](https://tubestudio-ai.onrender.com/api/v1/health)

## Dashboard preview

[![TubeStudio demo dashboard with sample channel activity, recent uploads, and upcoming content](fe/app/preview.png)](https://fe-omega-three.vercel.app/demo)

The screenshot shows the interactive demo with sample metrics. Connected channel data appears in the signed-in workspace.

## Hosted setup

The repository deploys as two services. Vercel builds the Next.js app from `fe`. Render runs the NestJS API from `be` with Supabase PostgreSQL.

| Service | Settings |
| --- | --- |
| Vercel | Root directory `fe`, build `npm run build`, production `API_ORIGIN=https://tubestudio-ai.onrender.com`. Redeploy after changing the API origin. |
| Render | Root directory `be`, build `npm ci --include=dev && npm run generate && npm run build`, start `npm start`, health check `/api/v1/health`. |
| Supabase | Use the Session pooler connection string on port `5432` for `DATABASE_URL`. Run `npm run migrate` from `be` with that same hosted URL before the first deploy and whenever new migrations ship. |

On Render, set `NODE_ENV=production`, `HOST=0.0.0.0`, `WEB_ORIGIN=https://fe-omega-three.vercel.app` without a trailing slash, and `PYTHON_BIN=/usr/bin/python3`. Set `DATABASE_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `YOUTUBE_TOKEN_KEY`, and `AI_KEY_ENCRYPTION_SECRET` in Render's environment settings. Use two distinct, stable 64-character hex encryption keys. Use the installed FFmpeg with libx264 and AAC for clip rendering.

Add both hosted URLs under **Authorized redirect URIs** for the Google Web application client used by Render:

```text
https://fe-omega-three.vercel.app/api/v1/auth/google/callback
https://fe-omega-three.vercel.app/api/v1/youtube/callback
```

Check the [Render health endpoint](https://tubestudio-ai.onrender.com/api/v1/health) and the [Vercel API proxy](https://fe-omega-three.vercel.app/api/v1/health). Both should return `{"status":"ready"}` after the database migrations are applied.

## Run locally

Use Node.js 24 LTS or newer, npm and PostgreSQL. Start from this directory. Use a dedicated development database and keep the API on loopback.

In one PowerShell terminal

```powershell
cd be
npm ci
Copy-Item .env.example .env -NoClobber
# Set DATABASE_URL in .env for an empty database you own
npm run generate
npm run migrate
npm run dev
```

In another terminal

```powershell
cd fe
npm ci
npm run dev
```

Open http://localhost:3000. The Next.js server proxies /api/v1 to http://127.0.0.1:4000. To change addresses, set WEB_ORIGIN in be/.env and API_ORIGIN in fe/.env.local before building. Keep the browser URL identical to WEB_ORIGIN.

## Verification

- Both folders have npm run lint, npm run typecheck and npm run build. Run the frontend build before the first standalone type check to generate Next types.
- From be, npm test runs integration tests against DATABASE_URL, creates transient accounts and removes those accounts. Use a disposable test database.
- From fe, npm test runs an Edge smoke test against both running services at localhost:3000. It creates a unique studio-test account on each run. Use a disposable development database. Set BROWSER_CHANNEL to chrome to use Chrome.
- For production-style frontend testing, run npm run build then npm start. Backend npm start expects a compiled dist directory.

## Architecture

- fe uses Next App Router, strict TypeScript, reusable styled-components with server style collection, Radix Slot composition, local Geist and Framer Motion with reduced motion. Static marketing pages are prerendered. Authenticated pages fetch uncached profile data on the server. The prototype is isolated from account credentials.
- be uses a NestJS auth module, Prisma migrations, Zod input validation, scrypt and random opaque session tokens. Token digests are stored in PostgreSQL. Access expires after 15 minutes and refresh tokens rotate on use with a sliding 14-day lifetime. Cookie writes require a matching Origin. Set NODE_ENV=production behind HTTPS for secure cookies.
- /api/v1/auth exposes POST register, login, logout, refresh and GET/PATCH me. Profile updates derive ownership from the session. Email sign-in works without external credentials.

## Development sequence

1. Foundation and account workflow. Still pending before a public launch are verification and password reset email, live Google OAuth verification, account deletion, device controls, distributed limits, production monitoring and security review. The current limiter is process-local and shares the proxy IP.
2. Separate YouTube consent, encrypted credentials, disconnect and background channel synchronization.
3. Channel DNA and analytics with attributed evidence.
4. Personalized ideas, reproducible scores and feedback.

The interactive demo uses sample metrics. Live publishing in the connected workspace requires separate upload consent and explicit approval of each video.

## This Windows workspace

The prepared local instance uses PostgreSQL 19 on loopback port 55467. The generated password is stored only in ignored local configuration. If the local services stop, open three PowerShell terminals at the project root. Leave each process running.

1. Start PostgreSQL if it is stopped with `& 'C:\Program Files\PostgreSQL\19\bin\postgres.exe' -D .local/pg -p 55467 -h 127.0.0.1`.
2. Start Nest with `npm.cmd --prefix be run dev`.
3. Start Next with `npm.cmd --prefix fe run dev`.

The prepared local modules came from existing package installations because the npm registry was unreachable. Both lockfiles passed an offline npm ci dry run. A clean install from the registry has not been tested.

## Native page library

The frontend uses the Next.js App Router. The public prototype at /demo runs independently of the authenticated workspace.

- Public pages include /, /features, /pricing, /about, /contact, /help, /privacy, /cookies and /terms.
- Account pages include /register, /login, /onboarding, /settings, /connect and /subscription. /forgot-password, /reset-password and /verify-email explain the pending email integration. The contact tool only copies a support note.
- Start at /dashboard and select Show sample data to inspect the example channel. /channel, /videos, /analytics, /discover, /ideas and /competitors support exploration and planning.
- Use /scripts, /thumbnails, /video-studio, /calendar and /publishing for local editing. Browser storage holds one active draft per account per tab, including versions, saved ideas and the watchlist. Clear it in Settings. Shared-device users should clear drafts or close their tab when done. Export text and PNG files before closing. Video previews use temporary object URLs. Local approval never calls YouTube.

### Video workspace

Open **Videos** at `/videos` to search the selected channel's synced uploads. Select an upload to open `/videos/:videoId`.

- **Details** shows live metadata, visibility, audience setting, and caption availability. Published metadata and thumbnail edits open in YouTube Studio.
- **Insights** shows available lifetime counts and audience retention for the previous 28 completed days. Retention requires Analytics permission and enough data for YouTube to return a report. The existing **Analytics → Performance feedback** page also shows retention for TubeStudio uploads.
- **Editor** opens TubeStudio Video Studio for local trim and reframe jobs, or YouTube Studio to edit the published video.
- **Comments** shows up to 50 top-level comments when available. YouTube Studio handles moderation. Made-for-kids videos show a disabled-comments notice.

`GET /api/v1/studio/:channel/videos/:videoId?section=details|insights|comments` verifies the session, the selected connection, and the video's YouTube channel before returning data.

### Discover research

- **Recent public YouTube videos** searches the last 28 days by topic and optional two-letter country code. Results show source links, publication dates, and available view counts. Searches run on demand with the connected channel's authorization and use YouTube API quota. The endpoint is `GET /api/v1/studio/:channel/discovery?topic=toy+cars&region=IN`.
- **Google Trends** imports an English **Interest over time** CSV. Compare the latest 12 periods using the CSV's relative search-interest values.
- **Creator research** saves notes, audience questions, newsletters, RSS URLs, and licensed references for the selected channel in the current browser. Open saved links for manual review.

Choose **Use as idea topic** to pass a result, trend term, or source title to the idea generator.

### Components and motion

- fe/components/ui.tsx supplies reusable styled-components controls with Radix Slot composition, typography, navigation, panels and vector artwork.
- fe/components/studio/system.tsx supplies responsive grids, content cards, controls, production steps and motion transitions using Framer Motion with reduced-motion support.
- fe/components/Workspace.tsx keeps the authenticated shell mounted between studio routes. Open page search with Ctrl+K or Command+K.
- fe/test/studio.mjs exercises protected routing, page widths, script versions, thumbnail downloads and local publishing review. Run npm test from fe with both services running. Tests create disposable accounts.
## Continue with Google

The /register and /login pages share a Google OAuth button. For local setup create a Web application OAuth client in the Google Cloud console. Configure the consent screen and any required test users. Register this exact redirect URI on the web client

    http://localhost:3000/api/v1/auth/google/callback

Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in be/.env and restart the NestJS API. Keep WEB_ORIGIN equal to the browser origin without a trailing slash. In production use HTTPS and NODE_ENV=production. Google must redirect to the web origin because Next proxies the API. Never put the client secret in the frontend. For an existing checkout run npm run generate and npm run migrate in be with the API stopped before restarting.

The backend creates a short-lived HttpOnly state and PKCE cookie, exchanges the code server-side, and reads verified email and subject from Google UserInfo. It stores the subject and issues TubeStudio session cookies. Sign-in alone grants no YouTube access. Existing password accounts must use their original login method. Automatic linking by email is disabled. A new Google account starts at /onboarding and a returning account opens /dashboard.

The local tests simulate Google endpoints. To verify live access after configuration, start on /register, choose a Google identity, finish onboarding, sign out and repeat via /login with the same identity.

## Local pgAdmin on Windows

Open **Open TubeStudio pgAdmin.cmd** at the project root. This launches the installed pgAdmin 4 web interface using its own ignored profile under .local/admin. The launcher uses the dedicated PostgreSQL 19 cluster in .local/pg, starting it if necessary. It does not modify the system PostgreSQL instance on port 5432. Keep the launcher open while using pgAdmin.

On first use, set a pgAdmin master password if prompted. This is distinct from the PostgreSQL password. Expand TubeStudio > TubeStudio AI - Local > Databases > postgres > Schemas > public > Tables. The server role is tube on 127.0.0.1 port 55467.

The launcher creates a local libpq password file from be/.env and a temporary browser entry link. Keep .local private and do not share its contents. Run node scripts/local-pgadmin.cjs --check to verify the connection without launching the interface. For an existing pgAdmin desktop profile, scripts/pgadmin.json is a password-free server import.

## Connect YouTube locally

1. Enable YouTube Data API v3 and YouTube Analytics API in the same Google Cloud project. Configure the consent screen, read-only scopes and test users.
2. Add http://localhost:3000/api/v1/youtube/callback as an authorized redirect URI on the Web application OAuth client. Keep the separate sign-in URI. Use localhost consistently for cookies.
3. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in be/.env. For fresh installs generate YOUTUBE_TOKEN_KEY once with the following command. Keep this 64-character hex key private and stable. Changing it requires reconnecting channels.

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

4. With the API stopped, run npm run generate, npm run migrate and npm run dev from be. Start fe normally. Visit /connect, optionally include Analytics and approve read-only access. Testing-mode grants may need renewed consent.

POST /api/v1/youtube/connect starts a ten-minute session-owner and PKCE-bound flow. The callback stores an AES-256-GCM encrypted refresh token per authorized channel. GET /api/v1/youtube/channels returns summaries and sync status. POST /api/v1/youtube/sync accepts an internal channel row id in JSON. DELETE /api/v1/youtube/accounts/:id deletes the local connection and attempts Google revocation. Review remaining grants at https://myaccount.google.com/connections if revocation fails.

For local development the Nest process polls a PostgreSQL queue every three seconds. Each channel row holds one job with a two-minute lease and up to three attempts. Daily refresh replaces the latest 50 uploads and optional 28-day summary. The worker deletes stale connections after 29 days, including their saved media and publication history. Reports can be delayed or unavailable. The default consent is read-only. Upload access is optional and requires separate approval in Google.

Tests simulate Google's endpoints against a local PostgreSQL database. Before public deployment validate live consent, token revocation and channel switching, complete the Google review process as applicable and review retention, privacy and quota requirements.

## Phase 3 — Channel DNA and optional AI coaching

Use /channel after connecting YouTube. Account preferences seed the six editable fields. Saving creates a channel-specific profile and clears the last AI suggestion. With no uploads the first-video checklist works without a provider or Python. With uploads a local Python worker calculates median duration, repeated title terms and candidate formats from up to 50 uploads. Links show which titles matched. These are heuristic labels, not audience demographics or performance predictions.

### Local setup

- Stop the API first on Windows to release the Prisma engine. Run npm run generate, npm run migrate and npm run dev from be. Migration 0004_dna stores profile and suggestion JSON on the channel and adds one optional AiCredential per user.
- Set PYTHON_BIN in be/.env to a trusted Python 3.12+ executable. A standalone installation is recommended. No pip packages are needed. Nest invokes ai/channel.py in isolated mode using stdin and stdout instead of deploying a separate FastAPI service at this stage. Keep ai beside dist. Run python -B -m unittest discover -s ai from be to test adapter contracts offline.
- For new installations generate AI_KEY_ENCRYPTION_SECRET once using the same random generation command as above with a fresh independent 32-byte value. Never use a provider key here. Keep this server secret private and stable. Without it saved credentials cannot be decrypted.
- Settings → AI provider accepts OpenAI, Anthropic Claude or Google Gemini. Enter a model ID available to your provider account and that account's API key. Only one provider is active per TubeStudio user across all their channels. Saving replaces the current credential. Removing it deletes the local copy only. Revoke a compromised credential directly at the provider.
- Keys are encrypted with AES-256-GCM and account/provider binding. They are never returned by the API. The user enters the key in a password field, so use HTTPS outside loopback. No key is required for YouTube or local analysis.
- Review the six preferences and up to 20 titles on /channel before confirming a paid request. Titles can include private uploads. Only that context goes into the model prompt. Generation is manual, with no automatic retries. The latest validated suggestion is hidden when its source context changes. API authorization, quota, model compatibility and billing need live verification with each provider. No shared provider credential or fallback is used.

### API under /api/v1/intelligence

GET, PUT and DELETE /provider manage the signed-in user's provider. GET and PUT /:id/dna read and edit the owned channel profile. POST /:id/analyse requires confirmation, provider, model and the current context fingerprint. The id is the internal YouTubeChannel row UUID. The API requires the TubeStudio session and the configured origin on writes.

### Channel intelligence and evidence

Open /channel and use Refresh local insights to re-read the latest stored snapshot. For new data use Manage channel → Sync now first. Local analysis never makes a provider request. On channels without uploads, saving niche and audience unlocks a starter brief that can open in Script Studio.

- The latest upload date and median gap use UTC publication dates. At least three dates are required for cadence. Multiple uploads on one day can produce zero-day gaps.
- For each recurring title term or detected format, scan publication windows newest first. In the first 28-day window containing at least two matching videos and three others with dates and view counts, compare the two groups' median lifetime views. Zero counts are valid. Missing counts are excluded. Show up to four distinct matching sets and link both groups. This is exploratory and does not control for exposure time, audience or differences in format.
- Optional AI analysis uses only the reviewed preferences and up to 20 titles. With titles available it requests a possible theme, a follow-up question and references to those titles. The API rejects invalid source positions. This validates the references, not the interpretation. Only the local analysis sees view counts. The saved suggestion is tied to the input profile, titles and source IDs. Review any proposed interpretation before using it in a draft.

## Phases 4–6 — connected planning workspace

Apply migration 0005_studio and regenerate Prisma with the Nest process stopped on Windows. The same Python runtime and per-user key settings as Channel DNA are used. Restart the API after building. Sample mode stays separate from connected projects.

1. Connect a channel and open /ideas or /discover. Choose Short or Long-form and enter a topic. Discover also offers recent titles as starting points. Local generation uses English templates and avoids recent duplicate titles. A batch may contain fewer than three new ideas. AI generation requires confirmation and uses the selected account provider. It shares profile fields, direction, format, up to 20 recent titles and up to 30 previous same-format titles with positive feedback signals. No third-party trend feed is connected.
2. Each idea becomes a ContentProject. Edit, favourite, save, approve or reject it. Rejecting clears its production date. The creation-time opportunity score normalizes available points for estimated effort, keyword matches, novelty and prior title vocabulary overlap. It measures planning fit, not demand or expected views. Editable titles keep the original score.
3. Write script opens /scripts. Generate a local outline or confirm a provider request with the saved brief, profile and duration. Saving a version creates an immutable ScriptVersion and updates the project. Restoring text affects the editor until saved. The editor displays the newest 50 versions. Export TXT for an offline copy. Unsaved edits are tab-local. Choosing Delete project under Edit brief permanently removes the project, versions and date.
4. /calendar stores one production date per project with multiple projects per date. No publishing request is made.
5. /competitors accepts @handles or UC channel IDs. Reports are fetched on demand using the existing YouTube authorization and official Data API. Only the competitor ID is saved. Reports filter the most recent 20 upload playlist entries to explicitly public videos owned by that competitor. Terms repeated across at least two titles are compared with synced creator titles. A missing keyword is a research prompt, not evidence of demand. Refresh a report to retrieve current titles and public counts. No scraping or private competitor analytics.

Studio REST endpoints under /api/v1/studio/:channel use the internal connection UUID. GET the base path for the library. POST /ideas and /projects create records. PATCH or DELETE /projects/:pid requires the current revision. GET /projects/:pid/versions retrieves script history. POST /projects/:pid/script generates editable text. POST /competitors looks up and follows a channel. DELETE /competitors/:pid removes it. Operations check session and ownership on the backend. Projects belong to the user and the external channel identifier, so the same account can recover them on reconnection. Competitor records cascade on disconnect.

Run npm test in be and fe and python -B -m unittest discover -s ai in be. Use a dedicated test database. Provider and competitor tests simulate external responses. A live provider and YouTube authorization are required for live verification.

## Phases 7–11 — development media and publishing pipeline

Stop the Nest process before generating Prisma on Windows. From be run npm run generate, npm run migrate and npm run dev. Migration 0006_production adds optional upload consent, channel-owned assets, binary chunks and one publication per video asset. Start fe normally. Check GET /api/v1/health for database and schema readiness. Keep these development servers on loopback.

- /thumbnails supports AI concept text, art direction and color with the current account provider. The user confirms each provider request. Images are composed on a 1280 × 720 canvas. Background images stay in the browser until a flattened JPEG version is saved. PNG export is local. No image-generation API is called.
- /video-studio accepts MP4 or WebM in one MiB chunks. Keep that page open during transfer. The local PostgreSQL store limits each video to 256 MiB and checks one GiB per connection. File signatures are a preliminary filter only. Incomplete transfers expire after 24 hours while the worker runs. Finished files persist until removed or disconnected. Published assets are locked. Disconnect deletes local channel media and publication history. It cannot undo an upload to YouTube.
- Install a trusted FFmpeg build with libx264 and AAC support and set FFMPEG_BIN to its full path or put ffmpeg on PATH. Restart the API. Background jobs support start offset, clips up to 600 seconds, 16:9 letterboxing or 9:16 center crop and optional audio removal. Removing a queued or rendering file cancels the job. The worker uses temporary disk space. Do not deploy this local renderer for arbitrary public uploads without isolated workers and resource controls.
- /connect defaults to read access. To upload, add https://www.googleapis.com/auth/youtube.upload to the Google consent configuration. Select upload permission and any analytics permission you wish to retain, then reconnect and approve in Google. Authorization alone never submits a video.
- /publishing requires explicit approval of a file, title, audience, disclosure and privacy. A scheduled release uploads privately immediately and requests a future public release in UTC. A worker refreshes credentials, verifies the destination channel, stores the resumable URL encrypted, and sends up to four MiB per cycle. Approval is idempotent per asset. A retry reuses the original metadata and session. For ambiguous results or expired sessions, inspect YouTube Studio before further action. Never create a duplicate file to work around an uncertain result. Thumbnail failure does not retry the video. Validate actual visibility, thumbnail eligibility and processing in YouTube Studio.
- /analytics retrieves live processing state and lifetime statistics for recorded uploads on request. With Analytics permission it requests the previous 28 completed days. Channel average comparisons require matching dates. This is descriptive feedback, not an automatic change to the recommendation model.

### Release checks

.github/workflows/verify.yml runs clean installs, migrations, checks, builds, simulated upload tests, an FFmpeg integration exercise and browser tests with ephemeral PostgreSQL. Run npm test separately from be and fe and python -B -m unittest discover -s ai in be. Set TEST_FFMPEG=1 for the render integration test after installing FFmpeg. No test should upload to a real channel.

Production mode validates HTTPS WEB_ORIGIN, OAuth, database configuration and two distinct encryption keys. The API provides request identifiers, response headers and graceful shutdown hooks. The in-process worker polls PostgreSQL. Use one API instance during development. This configuration is not cleared for public deployment.

Before launch, move media to private object storage, implement malware checks and isolated rendering, add distributed quotas, verify concurrent job behavior and cleanup, deploy with managed secrets, configure alerts and backup restoration, load test large files, test OAuth and an explicitly approved private upload on a dedicated channel, and complete Google verification and policy review as applicable. No cloud deployment is performed by CI.

### Local FFmpeg and upload verification

From be, run npm run setup:ffmpeg to verify a real H.264/AAC encode and decode. The API prefers an explicit FFMPEG_BIN and then the project-local .local/ffmpeg/ffmpeg.exe on Windows, followed by PATH. On a new Windows x64 machine without FFmpeg, the setup script can extract the pinned imageio-ffmpeg 0.6.0 Windows wheel after SHA-256 verification. For offline installs run npm run setup:ffmpeg -- C:\path\to\imageio_ffmpeg-0.6.0-py3-none-win_amd64.whl. Do not commit the executable. Review upstream license and security updates before redistribution or public deployment.

Restart the API and open /video-studio. Look for FFmpeg ready. Choose a clip, start offset and duration. A vertical output is a 720 × 1280 center crop. Horizontal output uses a 1280 × 720 letterbox. The render worker tracks encoded time, checks for a decodable video frame and saves the resulting MP4 in the media library. To run the integration test on Windows, set $env:TEST_FFMPEG="1" in PowerShell before npm test in be.

In /publishing, Authorize YouTube uploads starts Google consent while requesting the channel's current Analytics permission. Choose the same YouTube channel. Return to /publishing and select Verify YouTube access. POST /api/v1/media/:owner/verify checks the grant and channel through Google without creating an upload. This cannot guarantee Google quota, channel eligibility, processing or final visibility. After review and confirmation, the worker checks the grant and target again before transfer. A second approval with changed metadata for the same asset returns HTTP 409.
