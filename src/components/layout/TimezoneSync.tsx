"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

export function TimezoneSync({ currentTimezone }: { currentTimezone: string }) {
  const router = useRouter();
  const syncedRef = useRef(false);

  useEffect(() => {
    if (syncedRef.current) return;
    syncedRef.current = true;

    let browserTz = "";
    try {
      browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      return;
    }

    if (!browserTz || browserTz === currentTimezone) {
      return;
    }

    fetch("/api/profile/timezone", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ timezone: browserTz }),
    })
      .then((res) => {
        if (res.ok) {
          router.refresh();
        }
      })
      .catch(() => {
        // Non-blocking sync failure; falls back to existing profile/UTC timezone
      });
  }, [currentTimezone, router]);

  return null;
}
