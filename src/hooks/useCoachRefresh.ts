import { useEffect, useRef } from "react";

/** How often an open coach screen reloads on its own. */
export const COACH_REFRESH_INTERVAL_MS = 5 * 60_000;
/** Coming back to the tab reloads only when the data is at least this old. */
export const COACH_REFRESH_MIN_AGE_MS = 60_000;

/** True when returning to the tab should trigger a reload. */
export function shouldRefreshOnReturn(lastRunAt: number, now: number, minAgeMs = COACH_REFRESH_MIN_AGE_MS): boolean {
  return now - lastRunAt >= minAgeMs;
}

/**
 * Loads coach data on mount, right after any change made in the app (`coach-data-changed` and `events`),
 * when the coach comes back to a tab whose data is older than a minute, and every 5 minutes while the tab is visible.
 * A hidden tab never reloads: polling every minute kept the database busy with nobody looking.
 */
export function useCoachRefresh(load: () => unknown, events: string[] = []) {
  const loadRef = useRef(load);
  loadRef.current = load;
  const eventsKey = events.join(",");

  useEffect(() => {
    let lastRunAt = 0;
    const run = () => { lastRunAt = Date.now(); void loadRef.current(); };
    const onReturn = () => {
      if (document.visibilityState === "visible" && shouldRefreshOnReturn(lastRunAt, Date.now())) run();
    };
    run();
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") run(); }, COACH_REFRESH_INTERVAL_MS);
    const immediate = ["coach-data-changed", ...(eventsKey ? eventsKey.split(",") : [])];
    window.addEventListener("focus", onReturn);
    document.addEventListener("visibilitychange", onReturn);
    immediate.forEach((e) => window.addEventListener(e, run));
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onReturn);
      document.removeEventListener("visibilitychange", onReturn);
      immediate.forEach((e) => window.removeEventListener(e, run));
    };
  }, [eventsKey]);
}
