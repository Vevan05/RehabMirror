import "./globals.css";
import "./welcome.css";

export const metadata = {
  title: "RehabMirror | Webcam exercise tracker",
  description: "Use your webcam to count reps, compare your pace and review each set. Your video stays on your device.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
