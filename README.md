# RehabMirror

RehabMirror is a browser-based application that counts bodyweight squats from a side-view webcam feed. It displays joint positions, knee angle, movement phase and active time, then summarizes the completed session.

The application processes video and pose landmarks locally in the browser. It requests no microphone access and uploads no video or landmarks. Guest results stay in memory. Signed-in participants can choose to save individual summaries to a private history.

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

The development and production build scripts prepare the MediaPipe runtime and download the Pose Landmarker Lite model from Google Cloud Storage. These files are generated in `public/mediapipe/` and reused on subsequent runs. Guest mode requires no API keys or database configuration.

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

Alternatively, apply the [participant sessions migration](supabase/migrations/202612200001_participant_sessions.sql) once in the Supabase SQL Editor after reviewing existing tables. In Supabase Auth enable the email provider, sign-ups and email confirmation. Keep the default [email templates](https://supabase.com/docs/guides/auth/auth-email-templates). Under Authentication → URL Configuration, check that the Site URL matches the app origin and add `http://localhost:3000/api/account/callback` to the allowed redirects for local development. Add the corresponding HTTPS callback when deploying.

### Verify the hosted project

Run `npm run supabase:check` to repeat the read-only connection checks. Neither command sends an email. With the default Supabase mail service, use the email address of a project team member. Configure [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) before inviting outside participants.

If setup previously returned `PATCH /config/auth failed (HTTP 400)`, the database check already passed. Run `npm run supabase:check` first. Only rerun the guided setup if configuration is still needed.

Restart the development server if you changed `.env.local`. Select **Sign up** and open the latest email link in the same browser and profile that requested it. If your project sends numeric codes, enter the code in the original tab. Confirm the tracker opens. Complete a set and choose **Save session**. Sign out, sign in again and check that the same result appears once under **History**. Verify with a second account that the first participant’s results remain private.

No service-role key is needed. The app uses the participant's access token in an HTTP-only cookie. Sign in again when the token expires. Supabase [row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security) restricts each participant to their own results.

## Usage

The [landing page](http://localhost:3000/) includes an example set. Choose [Sign up](http://localhost:3000/signup), [Sign in](http://localhost:3000/login) or **Try as guest**. The [tracker](http://localhost:3000/tracker) also works directly. Camera access begins only when you select **Start camera**.

1. Place the camera at hip height on a stable surface. Select **Start camera** and allow video access. The preview shows framing cues without counting repetitions.
2. Select **Start session** and step into view. Face sideways with your head and feet in the frame. The timer starts when the tracker confirms that you are standing upright.
3. Complete a squat and return to standing. A brief confirmation appears for each completed repetition.
4. Use **Pause** to freeze counting and timing while keeping the preview on. Select **Resume** and stand upright again. A pause discards an unfinished repetition.
5. Select **Finish session** to turn off the camera and view the summary. Select **Save session** to keep the result in your account. If prompted, sign in by email and return to the original tab to confirm the save. **Exercise again** returns to camera setup.
6. Select **History** from setup or the summary. Expand a dated entry to review its measurements. Sign out from the history dialog on shared devices.

**Reset** pauses the session and asks for confirmation before discarding its results. Cancelling keeps the set paused. Switching to another tab also pauses an active set.

### Session measurements

| Measurement | Definition |
| --- | --- |
| Completed reps | Full squat cycles detected during active periods |
| Active time | Time after confirmed standing, excluding manual pauses and preparation for resuming |
| Average time per rep | Active time divided by completed reps, shown as a dash when no reps were completed |
| Tracking interruptions | Separate losses of leg tracking, including changes of tracked leg and gaps longer than 500 ms |
| Average confidence | Mean visibility score across active frames, including zero for a missing pose |

Temporary tracking loss leaves the clock running and discards the incomplete movement. Return to standing to resume counting. Unsaved summaries are cleared on restart or reload.

## Implementation

RehabMirror uses Next.js, React, TypeScript and Tailwind CSS. A [Web Worker](public/pose-worker.js) runs MediaPipe Pose Landmarker on one frame at a time. The [tracking module](src/lib/pose/tracking.ts) selects a leg using the visibility of its hip, knee and ankle.

The [squat counter](src/lib/exercises/squat.ts) combines a smoothed [knee angle](src/lib/pose/geometry.ts) with vertical hip displacement to distinguish a completed squat from a partial bend. The counter requires a return to standing before it credits a repetition.

The [session controller](src/lib/sessions/squatSession.ts) manages readiness, active time, pauses and interruptions independently of the camera and interface. Its [result](src/lib/sessions/result.ts) contains timestamps and aggregate measurements only.

## Limitations

The application supports one person in side view. Camera movement, occlusion and changes in viewing angle can affect the count. The confidence indicator describes joint visibility. RehabMirror does not assess exercise form or provide clinical guidance.

## Testing

Run the type checker, linter and tests from the repository root. Tests use simulated Supabase HTTP responses and an isolated PostgreSQL database through PGlite. No external project is required.

```sh
npm run typecheck
npm run lint
npm test
```

With the application running, use a second terminal to run the Playwright browser test. It uses a simulated camera, controlled pose landmarks and simulated account responses. For a live integration check, save a session, reload, reopen it in History and verify that a second account cannot see the first account’s results.

```sh
npx playwright install chromium
npm run test:browser
```

The browser test uses `http://localhost:3000` by default. Set `APP_URL` to test another address.

## Production build

```sh
npm run build
npm start
```
