import type { WrappedData } from "@/types/wrapped";
import { WRAPPED_SCHEMA_VERSION } from "@/types/wrapped";

const DB_NAME = "gittothepast";
const DB_VERSION = 1;
const STORE = "wrapped";
export const CACHE_TTL_MS = 30 * 60 * 1000;

interface CacheRecord {
  username: string;
  data: WrappedData;
  cachedAt: number;
}

function openDB(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION);
    } catch {
      resolve(null);
      return;
    }
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "username" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
    request.onblocked = () => resolve(null);
  });
}

/** Cache records are keyed by handle + year so each year keeps its own copy. */
export function wrappedCacheKey(username: string, year: number): string {
  return `${username.toLowerCase()}:${year}`;
}

export async function getCachedWrapped(
  username: string,
  year: number,
  maxAgeMs = CACHE_TTL_MS,
): Promise<WrappedData | null> {
  const db = await openDB();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, "readonly");
      const req = tx.objectStore(STORE).get(wrappedCacheKey(username, year));
      req.onsuccess = () => {
        const rec = req.result as CacheRecord | undefined;
        if (!rec) return resolve(null);
        if (Date.now() - rec.cachedAt > maxAgeMs) return resolve(null);
        // Old shapes (before new stats fields) must never render again.
        if (rec.data.schemaVersion !== WRAPPED_SCHEMA_VERSION) return resolve(null);
        resolve(rec.data);
      };
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
      tx.onabort = () => db.close();
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function setCachedWrapped(data: WrappedData): Promise<void> {
  if (data.isDemo) return;
  const db = await openDB();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, "readwrite");
      const record: CacheRecord = {
        username: wrappedCacheKey(data.username, data.year),
        data,
        cachedAt: Date.now(),
      };
      tx.objectStore(STORE).put(record);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
      tx.onabort = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function clearWrappedCache(): Promise<void> {
  const db = await openDB();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).clear();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

/** Quick, non-cryptographic fingerprint so the UI can say "cached copy". */
export function dataFingerprint(data: WrappedData): string {
  return `${data.username}:${data.generatedAt}:${data.source}`;
}
