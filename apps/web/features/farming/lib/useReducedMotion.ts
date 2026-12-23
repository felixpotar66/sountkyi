import { useEffect, useState } from "react";

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);
    update();
    if (typeof query.addEventListener === "function") {
      query.addEventListener("change", update);
    } else {
      query.addListener(update);
    }
    return () => {
      if (typeof query.removeEventListener === "function") {
        query.removeEventListener("change", update);
      } else {
        query.removeListener(update);
      }
    };
  }, []);
  return reduced;
}
