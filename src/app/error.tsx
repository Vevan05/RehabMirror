"use client";

import Recovery from "../components/Recovery";

export default function PageError({ retry }: { error: unknown; retry: () => void }) {
  return <Recovery retry={retry} />;
}
