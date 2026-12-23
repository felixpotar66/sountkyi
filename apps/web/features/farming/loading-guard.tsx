"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** Show a recovery action before a failed lazy chunk leaves a page loading forever. */
const TIMEOUT_MS = 8_000;

export function LoadingGuard() {
  const router = useRouter();
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setTimedOut(true), TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, []);

  if (!timedOut) return null;

  return (
    <div className="app-loading__guard" role="alert">
      <p>Still loading? / ကြာနေပါသလား?</p>
      <div className="app-loading__guard-actions">
        <button type="button" onClick={() => router.refresh()}>
          Try again / ထပ်မံကြိုးစားမည်
        </button>
        <button type="button" onClick={() => window.location.reload()}>
          Reload page / ပြန်ဖွင့်မည်
        </button>
      </div>
    </div>
  );
}
