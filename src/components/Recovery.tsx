import Link from "next/link";
import Brand from "./Brand";

export default function Recovery({ retry }: { retry?: () => void }) {
  return (
    <main className="wrap info-page">
      <Brand />
      <h1>{retry ? "This page couldn’t load" : "Page not found"}</h1>
      <p>{retry ? "Try loading the page again. Unsaved results may be lost." : "Check the address or return to the tracker."}</p>
      <div className="flex flex-wrap items-center gap-5">
        {retry && <button className="start px-5" onClick={retry}>Try again</button>}
        <Link href="/" className="account-link">Back to home</Link>
        <Link href="/tracker" className="account-link">Open tracker</Link>
      </div>
    </main>
  );
}
