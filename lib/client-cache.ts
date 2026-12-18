import type { WrappedData } from "@/types/wrapped";
import { currentYear, normalizeYear } from "@/types/wrapped";
import { buildDemoData, DEMO_USERNAME } from "@/lib/demo";
import { collectWrappedData, type CollectOptions } from "@/engine/github/collect";
import { getCachedWrapped, setCachedWrapped } from "@/engine/storage/db";

const memory = new Map<string, WrappedData>();
const demoByYear = new Map<number, WrappedData>();

function memoryKey(username: string, year: number): string {
  return `${username.toLowerCase()}:${year}`;
}

export function normalizeUsername(raw: string): string {
  return raw.trim().replace(/^@/, "");
}

export function isDemoUsername(raw: string): boolean {
  return normalizeUsername(raw).toLowerCase() === DEMO_USERNAME;
}

export function getDemoData(year = currentYear()): WrappedData {
  const y = normalizeYear(year);
  let data = demoByYear.get(y);
  if (!data) {
    data = buildDemoData(y);
    demoByYear.set(y, data);
  }
  return data;
}

export function recallData(username: string, year = currentYear()): WrappedData | null {
  const key = normalizeUsername(username).toLowerCase();
  const y = normalizeYear(year);
  if (key === DEMO_USERNAME) return getDemoData(y);
  return memory.get(memoryKey(key, y)) ?? null;
}

export function rememberData(data: WrappedData): void {
  memory.set(memoryKey(data.username, normalizeYear(data.year)), data);
}

export function forgetData(username: string, year = currentYear()): void {
  memory.delete(memoryKey(normalizeUsername(username), normalizeYear(year)));
}

export class CachedCollectError extends Error {
  cause?: unknown;
  constructor(message: string, cause?: unknown) {
    super(message);
    this.name = "CachedCollectError";
    this.cause = cause;
  }
}

/**
 * Full data pipeline: memory → IndexedDB (30 min TTL) → live GitHub collection.
 * Only `force` skips both caches. Demo usernames never hit the network.
 */
export async function collectCached(
  username: string,
  opts: CollectOptions & { force?: boolean } = {},
): Promise<{ data: WrappedData; source: "demo" | "cache" | "network" }> {
  const key = normalizeUsername(username).toLowerCase();
  const year = normalizeYear(opts.year ?? currentYear());
  const options = { ...opts, year };
  if (key === DEMO_USERNAME) {
    const data = getDemoData(year);
    rememberData(data);
    return { data, source: "demo" };
  }
  if (!opts.force) {
    const mem = memory.get(memoryKey(key, year));
    if (mem) return { data: mem, source: "cache" };
    const cached = await getCachedWrapped(key, year);
    if (cached) {
      memory.set(memoryKey(key, year), cached);
      return { data: cached, source: "cache" };
    }
  }
  const data = await collectWrappedData(username, options);
  memory.set(memoryKey(data.username, year), data);
  void setCachedWrapped(data);
  return { data, source: "network" };
}
