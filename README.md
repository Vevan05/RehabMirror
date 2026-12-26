# RehabMirror

[Live app](https://rehab-mirror.vercel.app/) · [Sample workout](https://rehab-mirror.vercel.app/#sample) · [Open tracker](https://rehab-mirror.vercel.app/tracker) · [Privacy](https://rehab-mirror.vercel.app/privacy) · [CI runs](https://github.com/Vevan05/RehabMirror/actions/workflows/verify.yml)

RehabMirror uses a webcam to count bodyweight squats in real time. It shows your knee angle and movement phase as you exercise, then identifies which reps changed in depth or pace. You can train as a guest, save workouts to a private history, or share assigned sets with a reviewer.

**100% of pose processing runs in the browser.** No video frames or pose landmarks are uploaded. The [test suite](tests) includes **147 automated tests across 16 files**, with a separate Playwright browser walkthrough.

## Usage

Explore the [eight-rep sample](https://rehab-mirror.vercel.app/#sample) without an account or camera. Open **Rep breakdown** and compare reps 7 and 8 with the first six. The last two took 2.1 and 1.9 seconds against a set median of 3.1 seconds, while depth stayed consistent.

To track your own set, place the camera at hip height and stand sideways with your head and feet in view. Open the [tracker](https://rehab-mirror.vercel.app/tracker), choose a mode and select **Start camera**.

| Mode | How it works |
| --- | --- |
| **Free set** | Select **Start session** and stand upright. Finish whenever you choose. Each saved set gets its own history entry. |
| **Planned workout** | Set a target of 1–100 reps for each of 1–10 sets, with 0–300 seconds of rest. Each set starts with a three-second countdown. The tracker ends the workout at the final target. |
| **Assigned set** | Open an assignment from the [dashboard](https://rehab-mirror.vercel.app/dashboard). Review your actual count against the target before choosing **Save and share result**. |

**Pause** freezes the clock and rep count. The camera stays on during pauses and rest intervals. **Reset** clears only the current set after confirmation. Finishing turns off the camera and opens the summary.

## Reading a workout summary

RehabMirror shows active time, completed reps, average time per rep, tracking interruptions and joint visibility. Expand a rep to inspect its descent, time at the bottom, ascent and knee angle range. Average time per rep includes standing rests within a set. The phase breakdown measures movement time only.

For sets of 3–500 completed reps, the [scoring algorithm](src/lib/analysis/score.ts) averages three equally weighted percentages and rounds the result to the nearest whole number.

| Measure | Calculation | [Sample set](src/components/SampleSet.tsx) |
| --- | --- | ---: |
| Depth consistency | Reps whose minimum knee angle falls within 10° of the set median | 8/8 |
| Pace consistency | Reps whose movement time falls within 20% of the set median | 6/8 |
| Completion | Completed reps divided by completed reps plus detected misses | 8/8 |

The sample scores **92/100**. The [feedback engine](src/lib/analysis/feedback.ts) identifies the two faster reps so you can see what changed. A tracking interruption discards the unfinished movement and leaves the consistency score unchanged. Free sets over 500 reps retain totals only.

The tracker supports one person performing bodyweight squats in side view. Camera movement, obscured joints and changes in viewing angle can affect the count. Confidence describes joint visibility. The consistency score does not establish exercise safety or provide a clinical assessment.

## History and sharing

- **Guest sessions** stay in the current tab. Sign in from the summary to save a result before leaving or reloading.
- **Personal history** groups all sets from a planned workout under one expandable entry. Compare sets, inspect individual reps or choose **Download results** to export the entry as JSON. The dashboard charts the eight most recent entries by reps or active time.
- **Reviewer access** starts when a participant connects using the reviewer's ID under **My assignments**. The reviewer can assign a target and see results the participant explicitly submits. Other workouts remain private. Disconnecting removes the assignments and ends reviewer access while preserving the participant's saved results.

## Architecture

RehabMirror uses Next.js, React, TypeScript and Tailwind CSS. MediaPipe runs in a Web Worker, and Supabase provides email authentication and PostgreSQL storage.

| Layer | Responsibility |
| --- | --- |
| [Camera](src/lib/camera.ts) and [pose worker](public/pose-worker.js) | Process one video frame at a time with MediaPipe Pose Landmarker Lite. Keeping one frame in flight prevents a backlog when inference slows. |
| [Pose tracking](src/lib/pose/tracking.ts) and [rep counter](src/lib/exercises/squat.ts) | Select a visible leg, smooth the knee angle and check hip displacement. Count a rep after a confirmed return to standing. |
| [Session](src/lib/sessions/squatSession.ts) and [workout](src/lib/sessions/workout.ts) | Track active time and interruptions separately from set targets, countdowns and rest intervals. |
| [Analysis](src/lib/analysis) | Derive rep timing, consistency and feedback locally. The summary, history and reviewer views use the same scoring rules. |
| [Next.js API routes](src/app/api) and [PostgreSQL](supabase/migrations) | Validate numeric results and timestamps, authenticate requests with HTTP-only cookies and enforce participant and reviewer access through row-level security. |

## Run locally

Use Node.js 22.13 or later and npm. CI uses Node.js 24. Camera tracking requires a webcam and a browser with WebGL, Web Workers, OffscreenCanvas and ImageBitmap support.

```sh
git clone https://github.com/Vevan05/RehabMirror.git
cd RehabMirror
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). **Guest mode needs no credentials.** Use HTTPS when accessing the tracker from another device.

The development and build commands [prepare MediaPipe](scripts/prepare-pose.mjs) automatically. The first run downloads the model from Google Cloud Storage. Subsequent runs reuse the cached model in `public/mediapipe/` after verifying its SHA-256 digest.

### Optional account setup

<details>
<summary><strong>Configure Supabase and initialize the database</strong></summary>

Create a Supabase project with the Data API enabled. Put the project origin and [publishable key](https://supabase.com/docs/guides/api/api-keys) in an untracked `.env.local` at the repository root.

```dotenv
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_key
```

Omit the `/rest/v1` suffix. Restart the development server after changing these values.

#### Guided setup

1. Run `npm run supabase:setup` and confirm the displayed project reference.
2. Create a temporary [project-scoped access token](https://supabase.com/dashboard/account/tokens) with **Database** read access and **Migrations**, **Auth config** and **Project settings** read/write access.
3. Enter the token at the hidden prompt. Review the proposed migrations and project-wide authentication changes before typing `yes`. The script skips matching migrations and stops on a conflicting schema.
4. Revoke the temporary token. Run `npm run supabase:check` to repeat the read-only connection and access checks.

#### Manual alternative

Apply only the missing migrations in the following order, then enable email authentication, sign-ups and email confirmation in Supabase Auth.

1. [Participant sessions](supabase/migrations/20261222102044_participant_sessions.sql)
2. [Reviewer assignments](supabase/migrations/20261224100949_reviewer_assignments.sql)
3. [Rep measurements](supabase/migrations/20261224113648_session_measurements.sql)
4. [Grouped workout history](supabase/migrations/20261226103307_workout_history.sql)

For either setup, add `http://localhost:3000/api/account/callback` to the [allowed redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls). For a local-only project, use `http://localhost:3000` as the Site URL. The app supports the default email links and numeric verification codes.

</details>

<details>
<summary><strong>Send one-time codes through Gmail SMTP</strong></summary>

The [Gmail setup script](scripts/gmail-smtp.mjs) updates the SMTP sender and the **Magic Link** and **Confirm signup** templates for every app on the Supabase project. Back up any custom templates first.

1. Enable two-step verification on a dedicated Gmail account and generate a [Google App Password](https://myaccount.google.com/apppasswords).
2. Create a temporary Supabase access token with **Auth config** and **Project settings** read/write access.
3. Run `npm run supabase:gmail`. Enter the token, Gmail address and 16-character App Password at the hidden prompts. Review the sender and proposed changes before confirming.
4. Revoke the temporary Supabase token. Keep the Gmail App Password active. Request a code through the app to verify delivery.

Keep both credentials out of source control and deployment environment variables. Other [custom SMTP providers](https://supabase.com/docs/guides/auth/auth-smtp) can be configured directly in Supabase.

</details>

## Testing and deployment

| Command | Purpose |
| --- | --- |
| `npm run verify` | Generate Next.js types, run TypeScript and ESLint, then run Vitest. |
| `npm test` | Run the automated suite with synthetic poses, mocked API responses and an isolated PostgreSQL database through PGlite. |
| `npm run build` | Prepare the tracking assets and create an optimized production build. |
| `npm start` | Serve the production build locally. |
| `npm run test:browser` | Exercise the running app with Playwright, a simulated webcam and mock accounts. |
| `npm run smoke -- https://rehab-mirror.vercel.app` | Check public pages, camera permissions policy, signed-out access and tracking assets without writing data. |

Install Chromium once with `npx playwright install chromium` before running the browser walkthrough. It targets `http://localhost:3000` by default. Set `APP_URL` to use another origin.

The [GitHub Actions workflow](.github/workflows/verify.yml) runs on pushes and pull requests. It verifies a clean install, builds and starts the production server, runs the smoke and browser checks, and audits production dependencies.

## Deployment on Vercel

1. Import the repository as a [Next.js project](https://vercel.com/docs/frameworks/full-stack/nextjs) with the repository root and default build command. The build needs outbound access for the model download.
2. Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in the production environment for account support. Apply database migrations separately. Omitting both settings enables guest mode.
3. Set the Supabase Site URL to the production HTTPS origin and allow its exact `/api/account/callback` URL. Keep the localhost callback for development.
4. Run the smoke check against your deployment URL. The remote check expects accounts to be enabled. Verify email delivery, camera access and saved history with a real account. Use a second account to confirm that only submitted sets appear in the reviewer dashboard.

## Credits

The interface uses [Inter](public/fonts/Inter-LICENSE.txt). The [runner by Clker-Free-Vector-Images](https://pixabay.com/vectors/runner-athlete-sprint-race-black-311737/) and [exercise illustration by kropekk_pl](https://pixabay.com/vectors/sport-sporty-squat-squats-285773/) are available under the [Pixabay Content License](https://pixabay.com/service/license-summary/).
