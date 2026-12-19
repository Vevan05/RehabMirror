import "./globals.css";

export const metadata = {
  title: "Bodyweight squat | RehabMirror",
  description: "Set up your webcam for side-view squat tracking on your device.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
