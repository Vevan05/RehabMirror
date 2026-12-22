import { Activity } from "lucide-react";
import Link from "next/link";

export default function Brand({ homeLink = true }: { homeLink?: boolean }) {
  const mark = <><span className="logo"><Activity size={25} strokeWidth={2.7} /></span>RehabMirror</>;
  const style = "brand flex items-center gap-2.5";
  return homeLink ? <Link href="/" className={style}>{mark}</Link> : <div className={style}>{mark}</div>;
}
