import "./globals.css";
import "./welcome.css";

export const metadata = {
  title: "RehabMirror | Webcam squat tracker",
  description: "Count squats with your webcam, see your knee angle and review your sets. Video stays on your device.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
