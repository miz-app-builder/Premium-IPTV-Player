import { useState, useCallback } from "react";

const STORAGE_KEY = "vision_skip_seconds";
const DEFAULT_SKIP = 10;
export const SKIP_OPTIONS = [5, 10, 15, 30, 60] as const;
export type SkipOption = (typeof SKIP_OPTIONS)[number];

export function useSkipDuration() {
  const [skipSeconds, setSkipSeconds] = useState<number>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      const parsed = stored ? parseInt(stored, 10) : DEFAULT_SKIP;
      return SKIP_OPTIONS.includes(parsed as SkipOption) ? parsed : DEFAULT_SKIP;
    } catch {
      return DEFAULT_SKIP;
    }
  });

  const updateSkipSeconds = useCallback((val: number) => {
    try { localStorage.setItem(STORAGE_KEY, String(val)); } catch {}
    setSkipSeconds(val);
  }, []);

  return { skipSeconds, updateSkipSeconds };
}
