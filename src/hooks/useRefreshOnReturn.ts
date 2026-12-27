"use client";

import { useEffect, useEffectEvent, useRef } from "react";

/**
 * Runs `onReturn` when the user navigates back to a page that is still alive.
 *
 * With `cacheComponents`, Next.js hides visited pages with React `<Activity>`
 * instead of unmounting them, so `useState(initialData)` keeps the numbers from
 * the previous visit. Effects re-run when the page is shown again, which lets us
 * refetch without touching the first render (already fresh from the server).
 */
export function useRefreshOnReturn(onReturn: () => void): void {
  const hasShownRef = useRef(false);
  const handleReturn = useEffectEvent(onReturn);

  useEffect(() => {
    if (hasShownRef.current) {
      handleReturn();
    }
    hasShownRef.current = true;
  }, []);
}
