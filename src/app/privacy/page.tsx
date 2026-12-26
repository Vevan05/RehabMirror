import Link from "next/link";
import Brand from "../../components/Brand";

export const metadata = { title: "Privacy and data | RehabMirror" };

export default function Privacy() {
  return (
    <>
      <header><div className="wrap flex items-center justify-between">
        <Brand /><Link className="account-link" href="/tracker">Open tracker</Link>
      </div></header>
      <main className="wrap info-page">
        <h1>Privacy and data</h1>
        <p>RehabMirror uses your webcam to count squats. You can try it as a guest without giving us an email address.</p>
        <h2>Camera and movement</h2>
        <p>Camera access starts when you select Start camera. Your browser processes frames and joint positions locally.
          The app doesn’t record or upload them or request your microphone. The camera stays on during pauses and rests.
          Finish the session or stop the camera to turn it off.</p>
        <h2>Results you choose to save</h2>
        <p>Unsaved results stay in the current tab until you leave, restart or reload. Saving sends your account ID,
          exercise, timestamps, rep counts, timing, tracking quality and numeric movement measurements to Supabase.
          Measurements can include joint angles, estimated hip movement and missed attempts. A workout keeps its sets together.</p>
        <p>Saved results remain in your account after sign-out. In History, expand a session or workout and select
          Download results to keep a copy. Anyone with access to the downloaded file can read it.</p>
        <h2>Sharing with a reviewer</h2>
        <p>Connecting accounts stores your account IDs and the display names you enter. Check the reviewer ID directly
          with the intended person. The app doesn’t verify professional credentials. The reviewer can see assignments
          and results you explicitly submit to them. Your other sets stay private.</p>
        <p>Disconnecting removes the connection and its assignments. You keep your saved results and the reviewer
          loses access through the app. Disconnecting can’t remove copies they already made.</p>
        <h2>Sign-in and service providers</h2>
        <p>Supabase and the configured email provider process your email address to deliver sign-in codes.
          The app uses HTTP-only cookies for verification and sign-in. Sign out on shared devices.
          The hosting provider handles web requests and may keep technical logs, such as IP addresses and request times.</p>
        <h2>Understanding feedback</h2>
        <p>Scores describe consistency across recorded movements. They don’t assess injury, diagnose conditions or determine whether an exercise is safe for you.</p>
        <Link href="/" className="account-link">Back to home</Link>
      </main>
    </>
  );
}
