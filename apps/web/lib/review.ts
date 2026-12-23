"use client";

import { useEffect, useState } from "react";
import { readStorage, writeStorage } from "@/lib/storage";

const KEY = "reviews";

/** Local-only human-review flags for findings (demo human-in-the-loop). Stores reviewed finding ids. */
export function useReviews() {
  const [reviews, setReviews] = useState<Record<string, boolean>>({});
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setReviews(readStorage<Record<string, boolean>>(KEY, {}));
    setLoaded(true);
    const reset = () => setReviews({});
    window.addEventListener("sountkyi:reset", reset);
    return () => window.removeEventListener("sountkyi:reset", reset);
  }, []);

  const toggle = (findingId: string) => {
    setReviews((prev) => {
      const next = { ...prev };
      if (next[findingId]) delete next[findingId];
      else next[findingId] = true;
      writeStorage(KEY, next);
      return next;
    });
  };

  const countReviewed = (ids: string[]) => ids.filter((id) => reviews[id]).length;

  return { reviews, toggle, loaded, countReviewed };
}
