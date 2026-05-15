import { useEffect, useRef } from "react";
import { useLocation } from "wouter";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
const INTERVAL_MS = 60_000;
const MIN_SECONDS = 5;

async function sendHeartbeat(page: string, secondsActive: number) {
  if (secondsActive < MIN_SECONDS) return;
  try {
    await fetch(`${BASE}/api/time/heartbeat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ page, secondsActive }),
    });
  } catch {
    // fire-and-forget — never crash on heartbeat failure
  }
}

export function useSessionTracker() {
  const [location] = useLocation();
  const locationRef = useRef(location);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const secondsAccRef = useRef(0);
  const hiddenRef = useRef(false);
  const activeTickRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Accumulate active seconds every second (paused when tab is hidden)
  useEffect(() => {
    const tick = () => {
      if (!hiddenRef.current) secondsAccRef.current += 1;
    };
    activeTickRef.current = setInterval(tick, 1000);
    return () => { if (activeTickRef.current) clearInterval(activeTickRef.current); };
  }, []);

  // Pause tracking when tab is hidden
  useEffect(() => {
    const onVisibility = () => { hiddenRef.current = document.hidden; };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  // Send heartbeat on interval, flush on page change, flush on unmount
  useEffect(() => {
    const flush = (page: string) => {
      const secs = Math.round(secondsAccRef.current);
      secondsAccRef.current = 0;
      if (secs >= MIN_SECONDS) sendHeartbeat(page, secs);
    };

    // Flush when page changes
    if (locationRef.current !== location) {
      flush(locationRef.current);
      locationRef.current = location;
    }

    // Periodic heartbeat
    if (tickRef.current) clearInterval(tickRef.current);
    tickRef.current = setInterval(() => flush(locationRef.current), INTERVAL_MS);

    return () => {
      if (tickRef.current) clearInterval(tickRef.current);
    };
  }, [location]);

  // Flush on tab close / nav away
  useEffect(() => {
    const onUnload = () => {
      const secs = Math.round(secondsAccRef.current);
      if (secs >= MIN_SECONDS) {
        navigator.sendBeacon(
          `${BASE}/api/time/heartbeat`,
          JSON.stringify({ page: locationRef.current, secondsActive: secs })
        );
      }
    };
    window.addEventListener("beforeunload", onUnload);
    return () => window.removeEventListener("beforeunload", onUnload);
  }, []);
}
