import Link from "next/link";

export default function Brand({ homeLink = true }: { homeLink?: boolean }) {
  const mark = <>
    <svg className="logo" aria-hidden="true" viewBox="0 0 40 36" fill="currentColor">
      <path d="M0 32 12 4h8L8 32zm12 0L24 4h8L20 32zm12 0 8-18 8 18h-8l-1-3-1 3z" />
    </svg>
    RehabMirror
  </>;
  return homeLink ? <Link href="/" className="brand">{mark}</Link> : <div className="brand">{mark}</div>;
}
