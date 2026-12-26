# RehabMirror

RehabMirror is a browser-based application that counts bodyweight squats from a side-view webcam feed. It displays joint positions, knee angle, movement phase and active time, then summarizes a free set or a planned workout.

The application processes video and pose landmarks locally in the browser. It requests no microphone access and uploads no video or landmarks. Guest results stay in memory. Signed-in participants can save private sets or submit an assigned set to a reviewer they have connected.

## Requirements

- Node.js 22.13 or later and npm
- A webcam and a browser with WebGL, Web Workers, OffscreenCanvas and ImageBitmap support
- Internet access for the initial dependency installation and model download

## Installation

From the repository root, run the following commands.

```sh
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Use HTTPS when accessing the application from another device so the browser can grant camera access.

The development and production build scripts prepare the MediaPipe runtime and download the Pose Landmarker Lite model from Google Cloud Storage. These files are generated in `public/mediapipe/` and reused on subsequent runs. The asset script checks the SHA-256 digest of both cached and downloaded model files against the pinned version. It retries failed downloads and stops the build if it cannot verify the model. Guest mode requires no API keys or database configuration.

## Optional participant accounts

Use a hosted Supabase project with the Data API enabled. Set the project origin and [publishable key](https://supabase.com/docs/guides/api/api-keys) in an untracked `.env.local` file at the repository root. Omit the `/rest/v1` suffix.

```dotenv
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_key
```

### Guided setup

1. Run `npm run supabase:setup` from the repository root. It checks that the public key works and displays the target project reference.
2. Create a short-lived [personal access token](https://supabase.com/dashboard/account/tokens) scoped to this project. Grant **Database** read only and **Migrations**, **Auth config** and **Project settings** read and write. See [Supabase token permissions](https://supabase.com/docs/guides/platform/personal-access-tokens). Paste the token only at the hidden terminal prompt. Keep it out of the application and environment files.
3. Review the project and proposed changes. Type `yes` and press Enter to apply. The setup uses the [migration API](https://supabase.com/docs/reference/api/v1-apply-a-migration) and [Auth configuration API](https://supabase.com/docs/reference/api/v1-update-auth-service-config). Auth changes affect every app on that project. The command leaves email subjects and templates untouched. RehabMirror accepts the built-in sign-in links and supports existing numeric code templates.
4. Revoke the temporary token after setup. The command checks the tables, row security, email settings and denial of guest table access. If a later step fails, rerun setup after correcting the issue. It skips matching tables and stops if it encounters a partial or conflicting schema.

### Manual setup

Alternatively, review existing tables in the Supabase SQL Editor and apply only the missing migrations in order. The [participant sessions migration](supabase/migrations/20261222102044_participant_sessions.sql) creates private history. The [reviewer assignments migration](supabase/migrations/20261224100949_reviewer_assignments.sql) adds connections and assigned sets. Apply the [session measurements migration](supabase/migrations/20261224113648_session_measurements.sql) to store rep details, then the [workout history migration](supabase/migrations/20261226103307_workout_history.sql) to group planned sets in private history. In Supabase Auth enable the email provider, sign-ups and email confirmation. Keep the default [email templates](https://supabase.com/docs/guides/auth/auth-email-templates). Under Authentication → URL Configuration, check that the Site URL matches the app origin and add `http://localhost:3000/api/account/callback` to the allowed redirects for local development. Add the corresponding HTTPS callback when deploying.

### Gmail SMTP and one-time codes

For a small pilot, use a dedicated Gmail account. Participants will see the sender address. This change applies to **all apps on the Supabase project**. Save a copy of any custom sign-in and confirmation templates you want to keep.

1. Enable 2-Step Verification on the sending account and [create a Google App Password](https://myaccount.google.com/apppasswords) for RehabMirror. Check [Google’s eligibility requirements](https://support.google.com/accounts/answer/185833) if this option is missing.
2. Create a temporary [Supabase personal access token](https://supabase.com/dashboard/account/tokens) scoped to this project with **Auth config** and **Project settings** set to **Read and write**.
3. Run `npm run supabase:gmail`. Enter the token, Gmail address and 16-character App Password at the hidden terminal prompts. Keep both secrets out of chat, shell commands and environment files. Review the project and sender before typing `yes`.
4. Revoke the temporary Supabase token. Keep the Gmail App Password active. To rotate it, rerun the command with a new App Password and temporary token.

The command configures [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) at `smtp.gmail.com` on port 587. It replaces the **Magic Link** and **Confirm signup** subjects and templates with [numeric codes](https://supabase.com/docs/guides/auth/auth-email-passwordless). When switching from built-in mail at two messages per hour, it proposes the Supabase dashboard default of 30 per hour. It verifies the saved settings without sending an email. If the template update fails, check Supabase Auth before retrying. The SMTP change may already be active.

### Verify the hosted project

Run `npm run supabase:check` to repeat the read-only connection checks. With the default Supabase mail service, use the email address of a project team member. Configure [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) before inviting outside participants.

If `npm run supabase:setup` previously returned `PATCH /config/auth failed (HTTP 400)`, the database check already passed. Run `npm run supabase:check` first. Only rerun the guided setup if configuration is still needed.

Restart the development server if you changed `.env.local`. After Gmail setup, select **Sign up** with a new recipient and enter the latest code in the original tab. If you kept the default templates, open the latest email link in the same browser and profile that requested it. Confirm the tracker opens. Complete a set and choose **Save session**. Sign out, sign in again and check that the same result appears once under **History**. Verify with a second account that the first participant’s results remain private.

No service-role key is needed. The app uses the participant's access token in an HTTP-only cookie. Sign in again when the token expires. Supabase [row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security) limits access to the participant and, for explicitly submitted assignments, the linked reviewer.

## Usage

The [landing page](http://localhost:3000/) features a runner silhouette and a sample set of eight bodyweight squats. The tracker currently supports bodyweight squats. Select **Show tracking guide** to see the hip, knee and ankle positions used by the tracker. Open **Rep breakdown** to explore individual phase times without starting the camera. Choose [Sign up](http://localhost:3000/signup), [Sign in](http://localhost:3000/login) or **Try as guest**. The [tracker](http://localhost:3000/tracker) also works directly. Camera access begins only when you select **Start camera**.

### Free set

1. Place the camera at hip height on a stable surface. Select **Start camera** and allow video access. The preview shows framing cues without counting repetitions.
2. Select **Start session** and step into view. Face sideways with your head and feet in the frame. The timer starts when the tracker confirms that you are standing upright.
3. Complete a squat and return to standing. A brief confirmation appears for each completed repetition.
4. Use **Pause** to freeze counting and timing while keeping the preview on. Select **Resume** and stand upright again. A pause discards an unfinished repetition.
5. Select **Finish session** to turn off the camera and view the summary. Select **Save session** to keep the result in your account. If prompted, sign in by email and return to the original tab to confirm the save. **Exercise again** returns to camera setup.
6. Select **History** from setup or the summary. Expand a dated entry to review its measurements. Sign out from the history dialog on shared devices.

Read the [privacy notice](http://localhost:3000/privacy) for camera use, cookies and sharing details. In **History**, expand an entry and choose **Download results** to get a JSON file containing the selected session or workout. The file includes measurements and timestamps. Keep it private.

The tracker asks for confirmation before discarding unsaved results with **Exercise again** or **Back to dashboard**. It also requests a browser warning on reload or tab close during an active set or while results are unsaved. [Browser support for leaving-page warnings](https://developer.mozilla.org/en-US/docs/Web/API/Window/beforeunload_event) varies, especially on mobile. Save before leaving.

**Reset** pauses the session and asks for confirmation before discarding its results. Cancelling keeps the set paused. Switching to another tab also pauses an active set.

### Planned workouts

1. Choose **Plan workout** on the tracker before starting the camera. The preset is 3 sets of 10 reps with 60 seconds of rest. Choose 1–10 sets, 1–100 reps per set and 0–300 seconds of rest.
2. Select **Start camera**, check your framing and select **Start workout**. After a three-second countdown, stand upright in frame to start the active timer.
3. Each set ends automatically at the target. The camera stays on between sets. **Skip rest** advances to the next countdown. A zero-second rest starts that countdown immediately.
4. **Pause** and switching tabs freeze the current timer. Select **Resume** to continue. **Reset** discards only the current set. **Finish workout** keeps previously completed sets and any set that has already started.
5. At the final target the camera turns off automatically. Review total reps, active time, average time per rep, consistency and missed attempts. Expand a set to see individual repetitions.
6. Choose **Save workout** to add one **Squat workout** entry to private **History**. Expand the entry for a comparison and open any set to see its rep details. Free sets appear individually. Targets and rest settings remain on the original summary. Guest results remain in memory. Reviewer assignments keep their single-set workflow.

### Session measurements

| Measurement | Definition |
| --- | --- |
| Completed reps | Full squat cycles detected during active periods |
| Active time | Time after confirmed standing, excluding manual pauses and preparation for resuming |
| Average time per rep | Active time divided by completed reps, shown as a dash when no reps were completed |
| Tracking interruptions | Separate losses of leg tracking, including changes of tracked leg and gaps longer than 500 ms |
| Average confidence | Mean visibility score across active frames, including zero for a missing pose |

Temporary tracking loss leaves the clock running and discards the incomplete movement. Return to standing to resume counting. Unsaved summaries are cleared on restart or reload.

### Understanding the consistency score

After at least three completed reps, the summary shows a score out of 100. Each of the following percentages contributes one third of the score. The app rounds the final average to the nearest whole number.

| Component | Calculation |
| --- | --- |
| Depth consistency | Share of completed reps with a minimum knee angle within 10° of the set median |
| Pace consistency | Share of completed reps with a movement duration within 20% of the set median |
| Completion | Completed reps divided by completed reps plus detected misses |

A score of 90 or higher is labelled **Very consistent**, 75–89 is **Mostly consistent**, and lower scores are **Variable set**. These are experimental thresholds for comparing recorded movements. A high score does not establish that a movement is appropriate or safe.

To register a missed attempt, the tracker must see a bend reach 140° or less, last at least 300 ms and return to standing without completing the detection sequence. The summary distinguishes missed depth, insufficient detected hip travel and an unconfirmed bottom position. Pauses, lost tracking, confidence and a set stopped during a rep do not lower the score. Short sets still show available observations.

Expand **Rep breakdown** to compare movement times. The three segments show time in the detected descent, bottom and ascent phases, including confirmation delays. Standing rests contribute to average time per rep but stay out of the chart. Expand an individual row for joint angle range, estimated hip drop relative to standing leg length and visibility.

Analysis runs locally without an AI service. Saving includes numeric rep measurements and counts of incomplete attempts. History compares consecutive saved sets. Older sets retain their original totals. Sets above 500 reps retain totals only.

## Assignments and review

The [dashboard](http://localhost:3000/dashboard) is available from the tracker when the camera is off. A signed-in account can participate in one connection and review another. Reviewer access requires the participant to initiate the connection. Display names are chosen by the participant and do not verify professional credentials.

1. **Reviewer** — Open **Dashboard → Reviewer** and copy your reviewer ID. Give it directly to the participant. The ID is your account identifier. Never share a sign-in link, email code or access token.
2. **Participant** — Open **My assignments**. Enter both display names and the reviewer ID. Confirm the ID with the intended reviewer before choosing **Connect reviewer**.
3. **Reviewer** — Refresh the dashboard, select the participant, enter a target of 1 to 100 reps and choose **Assign set**. Each assignment represents one bodyweight squat set.
4. **Participant** — Select **Open set**, complete the exercise and choose **Save and share result**. The target is a reference. Submission records the actual count even when the participant stops early.
5. **Reviewer** — Refresh or return to the dashboard. Filter by participant and expand the submitted set to compare the actual count with the target and review the consistency score, feedback and individual rep measurements. Comparisons use only prior submissions on the same connection.

The personal activity chart shows the eight most recent saved entries. Each workout contributes one bar with total reps and active time across its sets. In the reviewer view it shows only submitted results for the selected connections. Switch between **Reps** and **Time** or select a bar for its date, count and active time. The completion ring covers assignments only. Filter the assignment list by status to find pending or submitted sets.

Each assignment accepts one saved summary. A session started from the regular tracker stays private. **Disconnect** removes the connection and its assignments, ends reviewer access and keeps the participant’s saved sessions in History.

## Implementation

RehabMirror uses Next.js, React, TypeScript and Tailwind CSS. The interface bundles the [Inter font](public/fonts/Inter-LICENSE.txt) and a labelled squat diagram. The landing page uses a [sprinter by Clker-Free-Vector-Images](https://pixabay.com/vectors/runner-athlete-sprint-race-black-311737/) and the account pages use [Sport by kropekk_pl](https://pixabay.com/vectors/sport-sporty-squat-squats-285773/). The app server caches both illustrations under the [Pixabay Content License](https://pixabay.com/service/license-summary/). If the artwork is unavailable, the landing page displays a monochrome running glyph and the account pages show the local squat diagram. A [Web Worker](public/pose-worker.js) runs MediaPipe Pose Landmarker on one frame at a time. The [tracking module](src/lib/pose/tracking.ts) selects a leg using the visibility of its hip, knee and ankle.

The [squat counter](src/lib/exercises/squat.ts) combines a smoothed [knee angle](src/lib/pose/geometry.ts) with vertical hip displacement to distinguish a completed squat from a partial bend. The counter requires a return to standing before it credits a repetition.

The [session controller](src/lib/sessions/squatSession.ts) manages readiness, active time, pauses and interruptions independently of the camera and interface. Its [result](src/lib/sessions/result.ts) includes timestamps, totals and optional versioned rep measurements. The [recorder](src/lib/analysis/record.ts) observes the counter transitions. The [scoring rules](src/lib/analysis/score.ts) and [feedback generator](src/lib/analysis/feedback.ts) produce the same analysis on the summary, history and assignment views.

## Limitations

The application supports one person in side view. Camera movement, occlusion and changes in viewing angle can affect the count. The confidence indicator describes joint visibility. RehabMirror does not assess exercise form or provide clinical guidance.

## Testing

Run the type checker, linter and tests from the repository root. Tests use simulated Supabase HTTP responses and an isolated PostgreSQL database through PGlite. No external project is required.

```sh
npm run verify
```

The type check generates Next.js route and stylesheet declarations first so a fresh checkout does not require a development server. The [release workflow](.github/workflows/verify.yml) runs on pushes and pull requests with Node.js 24. It installs from the lockfile, runs verification and a production build, starts a temporary local server, checks signed-out access and tracking assets, runs the browser walkthrough, and audits production dependencies. It does not need Supabase credentials.

With the application running, use a second terminal to run the Playwright browser test. It uses a simulated camera, controlled pose landmarks and simulated account responses. For a live integration check, save a session, reload, reopen it in History and verify that a second account cannot see the first account’s results.

```sh
npx playwright install chromium
npm run test:browser
```

The walkthrough also covers planning two sets, skipping rest, automatically finishing and saving the workout, connecting accounts, assigning a target, submitting a set, reviewing it and disconnecting. The browser test uses `http://localhost:3000` by default. Set `APP_URL` to test another address.

## Production build

```sh
npm run build
npm start
```

## Deployment on Vercel

1. Import the repository as a [Next.js project](https://vercel.com/docs/frameworks/full-stack/nextjs) with the repository root as the project directory. Use [Node.js 24.x](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions) to match CI and the default build command. The build needs outbound access for the MediaPipe model.
2. Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in the [production environment](https://vercel.com/docs/environment-variables) before building. Keep management tokens, service-role keys and database passwords out of the deployment. Apply migrations separately from the build. A partial or malformed configuration fails the production build. Omitting both settings enables guest mode only.
3. In Supabase Auth, set the Site URL to the production HTTPS origin and add its exact `/api/account/callback` URL to the [redirect allowlist](https://supabase.com/docs/guides/auth/redirect-urls). Retain the localhost callback if you still develop locally. Configure custom SMTP for users outside the Supabase team.
4. Check the canonical HTTPS origin with `npm run smoke -- https://your-deployment.example` after replacing the example URL. The check makes signed-out read-only requests. It verifies page responses, camera policy, account configuration, denied private API access, worker scripts, WebAssembly delivery and the pose model digest. It expects public access to the app and accounts enabled on remote sites. It cannot confirm email delivery or database writes.
5. Open the HTTPS site in separate browser profiles for the reviewer and participant. Verify the [assignment workflow](#assignments-and-review), camera permissions and saved metrics after a reload. Confirm that a private set stays out of the reviewer dashboard and that disconnecting revokes access.
6. Try a planned workout and a free set on a real camera. Confirm one workout entry with all sets after reload, a separate free set, and the expected JSON downloads. Test pause, a blocked camera, narrow screens and keyboard navigation.
7. Review the privacy notice against the hosting provider and email configuration before public launch. Check the release workflow and production logs before directing participants to the new version. If a release fails, restore the previous working deployment and verify the site again. Preserve saved sessions and review schema compatibility before changing any migrations.
