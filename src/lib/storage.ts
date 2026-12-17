"use client";
import { useCallback, useEffect, useState } from "react";
import type { Job, Resume, TrackedJob } from "./types";

/**
 * Everything personal (resume, API key, tracker) lives only in this browser's
 * localStorage. Nothing is stored on the server.
 */
export const KEYS = {
  resume: "jobfit.resume",
  apiKey: "jobfit.apiKey",
  tracker: "jobfit.tracker",
  currentJob: "jobfit.currentJob",
  lastSearch: "jobfit.lastSearch",
  generated: "jobfit.generated", // map of jobId -> { analysis?, generated? }
} as const;

export function read<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function write<T>(key: string, value: T) {
  try {
    if (value === null || value === undefined) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(value));
    window.dispatchEvent(new CustomEvent("jobfit-storage", { detail: key }));
  } catch {
    /* storage full or blocked: the app still works for this session */
  }
}

/** React state mirrored to localStorage and synced across tabs/components. */
export function useStored<T>(key: string, fallback: T): [T, (v: T | ((prev: T) => T)) => void, boolean] {
  const [value, setValue] = useState<T>(fallback);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setValue(read(key, fallback));
    setLoaded(true);
    const onChange = (e: Event) => {
      const k = e instanceof StorageEvent ? e.key : (e as CustomEvent).detail;
      if (k === key) setValue(read(key, fallback));
    };
    window.addEventListener("storage", onChange);
    window.addEventListener("jobfit-storage", onChange);
    return () => {
      window.removeEventListener("storage", onChange);
      window.removeEventListener("jobfit-storage", onChange);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const set = useCallback(
    (v: T | ((prev: T) => T)) => {
      const next = typeof v === "function" ? (v as (p: T) => T)(read(key, fallback)) : v;
      write(key, next);
      setValue(next);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
  return [value, set, loaded];
}

export const useResume = () => useStored<Resume | null>(KEYS.resume, null);
export const useApiKey = () => useStored<string>(KEYS.apiKey, "");
export const useTracker = () => useStored<Record<string, TrackedJob>>(KEYS.tracker, {});

export function openJob(job: Job) {
  write(KEYS.currentJob, job);
}
