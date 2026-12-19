# RehabMirror

RehabMirror is a browser-based application that counts bodyweight squats from a side-view webcam feed. It displays the tracked joints, estimated knee angle, movement phase, repetition count and elapsed time.

The application processes video and pose landmarks locally in the browser. It requests no microphone access, uploads no video or landmarks, and stores no session history.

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

The development and production build scripts prepare the MediaPipe runtime and download the Pose Landmarker Lite model from Google Cloud Storage. These files are generated in `public/mediapipe/` and reused on subsequent runs. No API keys or database configuration are required.

## Usage

1. Position the camera at hip height on a stable surface. Stand sideways with your entire body in view.
2. Select **Start camera** and allow camera access.
3. Wait for **Standing**. The timer starts when the application confirms an upright position.
4. Perform a squat and return to standing. The counter increments after it detects a complete cycle.
5. Select **Reset** to clear the count and timer while keeping the camera active. Select **Stop camera** to end tracking and leave the final values on screen.

If tracking is interrupted, completed repetitions remain in the total and the unfinished repetition is discarded. Return to a visible standing position to resume counting. Elapsed time includes interruptions.

## Implementation

RehabMirror uses Next.js, React, TypeScript and Tailwind CSS. A [Web Worker](public/pose-worker.js) runs MediaPipe Pose Landmarker on one frame at a time. The [tracking module](src/lib/pose/tracking.ts) selects a leg using the visibility of its hip, knee and ankle.

The [squat counter](src/lib/exercises/squat.ts) combines a smoothed [knee angle](src/lib/pose/geometry.ts) with vertical hip displacement to distinguish a completed squat from a partial bend. The counter requires a return to standing before it credits a repetition.

## Limitations

The application supports one person in side view. Camera movement, occlusion and changes in viewing angle can affect the count. The confidence indicator describes joint visibility. RehabMirror does not assess exercise form or provide clinical guidance.

## Testing

Run the type checker, linter and unit tests from the repository root.

```sh
npm run typecheck
npm run lint
npm test
```

With the application running, use a second terminal to run the Playwright browser test. It uses a simulated camera and a controlled sequence of pose landmarks.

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
