"use client";

import { useRouter } from "next/navigation";
import { useRef } from "react";

export function AdminTitleTrigger({ label = "NETHERWORLD DOMAIN" }: { label?: string }) {
  const router = useRouter();
  const taps = useRef({ count: 0, lastTap: 0 });

  function handleTitleTap() {
    const now = Date.now();
    if (now - taps.current.lastTap > 900) taps.current.count = 0;
    taps.current.lastTap = now;
    taps.current.count += 1;

    if (taps.current.count >= 3) {
      taps.current.count = 0;
      router.push("/admin");
    }
  }

  return (
    <button
      className="workspace-brand workspace-brand-trigger"
      type="button"
      onClick={handleTitleTap}
      aria-label="Netherworld Domain"
    >
      {label}
    </button>
  );
}
