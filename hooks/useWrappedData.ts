"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { WrappedData } from "@/types/wrapped";
import { normalizeYear } from "@/types/wrapped";
import { GitHubApiError } from "@/engine/github/client";
import type { CollectProgress } from "@/engine/github/collect";
import { getToken } from "@/engine/storage/store";
import { collectCached } from "@/lib/client-cache";

export type DataStatus = "loading" | "ready" | "error";

export interface WrappedDataState {
  data: WrappedData | null;
  status: DataStatus;
  source: "demo" | "cache" | "network" | null;
  error: Error | null;
  progress: CollectProgress | null;
  reload: (force?: boolean) => void;
  setData: (data: WrappedData) => void;
}

function toError(err: unknown): Error {
  if (err instanceof Error) return err;
  return new Error(typeof err === "string" ? err : "Something went wrong while loading data.");
}

/**
 * Loads the WrappedData for a username: demo instantly, then memory /
 * IndexedDB cache, and finally a fresh client-side GitHub collection.
 */
export function useWrappedData(username: string, year: number, auto = true): WrappedDataState {
  const safeYear = normalizeYear(year);
  const [data, setDataState] = useState<WrappedData | null>(null);
  const [status, setStatus] = useState<DataStatus>("loading");
  const [source, setSource] = useState<WrappedDataState["source"]>(null);
  const [error, setError] = useState<Error | null>(null);
  const [progress, setProgress] = useState<CollectProgress | null>(null);
  const [tick, setTick] = useState(0);
  const forceRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  const reload = useCallback((force = true) => {
    forceRef.current = force;
    setTick((v) => v + 1);
  }, []);

  const setData = useCallback((next: WrappedData) => {
    setDataState(next);
    setStatus("ready");
    setError(null);
  }, []);

  useEffect(() => {
    if (!auto) return;
    const force = forceRef.current;
    forceRef.current = false;
    const ac = new AbortController();
    abortRef.current?.abort();
    abortRef.current = ac;
    let cancelled = false;

    setStatus("loading");
    setError(null);
    setProgress(null);

    (async () => {
      try {
        const res = await collectCached(username, {
          token: getToken(),
          year: safeYear,
          force,
          signal: ac.signal,
          onProgress: (p) => {
            if (!cancelled) setProgress(p);
          },
        });
        if (cancelled) return;
        setDataState(res.data);
        setSource(res.source);
        setStatus("ready");
      } catch (err) {
        if (cancelled || ac.signal.aborted) return;
        if (err instanceof GitHubApiError && err.kind === "aborted") return;
        setError(toError(err));
        setStatus("error");
      }
    })();

    return () => {
      cancelled = true;
      ac.abort();
    };
  }, [username, safeYear, auto, tick]);

  return { data, status, source, error, progress, reload, setData };
}
