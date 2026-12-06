"use client";

import { useEffect, useState } from "react";
import { Recommendations, TimeOfDay, Weather, recommendationsApi } from "@/lib/recommendations";

// Recommendations for a time of day and weather (both optional: "now" when left out).
// While a new choice loads, the previous answer stays on screen (loading is true).
export function useRecommendations(time?: TimeOfDay, weather?: Weather) {
  const key = `${time ?? "now"}|${weather ?? "now"}`;
  const [result, setResult] = useState<{ key: string; data: Recommendations | null; error: string | null }>({
    key: "",
    data: null,
    error: null,
  });

  useEffect(() => {
    let current = true;
    recommendationsApi
      .get({ time, weather })
      .then((data) => current && setResult({ key, data, error: null }))
      .catch((err: Error) => current && setResult((r) => ({ key, data: r.data, error: err.message })));
    return () => {
      current = false;
    };
  }, [key, time, weather]);

  return { data: result.data, error: result.error, loading: result.key !== key };
}
