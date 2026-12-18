import type { RendererAssets } from "./types";

/**
 * Load the GitHub avatar into a drawable bitmap. Avatars are fetched with
 * CORS and converted to a blob so the canvas is never tainted (critical for
 * frame-by-frame video export). Any failure resolves to a null avatar and the
 * renderer falls back to a monogram.
 */
export async function loadAvatar(url: string | null | undefined): Promise<RendererAssets> {
  if (!url) return { avatar: null, ready: true };
  if (typeof window === "undefined") return { avatar: null, ready: true };

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 9000);
    const res = await fetch(url, { mode: "cors", signal: controller.signal, credentials: "omit" });
    window.clearTimeout(timer);
    if (!res.ok) return { avatar: null, ready: true };
    const blob = await res.blob();
    if (!blob.type.startsWith("image/")) return { avatar: null, ready: true };

    if (typeof createImageBitmap === "function") {
      try {
        const bitmap = await createImageBitmap(blob);
        return { avatar: bitmap, ready: true };
      } catch {
        // Fall through to <img> decoding (some browsers reject certain blobs).
      }
    }

    const objectUrl = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("avatar decode failed"));
        el.src = objectUrl;
      });
      return { avatar: img, ready: true };
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return { avatar: null, ready: true };
  }
}

export function disposeAvatar(assets: RendererAssets | null | undefined): void {
  const avatar = assets?.avatar;
  if (avatar && typeof ImageBitmap !== "undefined" && avatar instanceof ImageBitmap) {
    avatar.close();
  }
}

/**
 * Wait until the web fonts used by the renderer are available. Canvas text
 * drawn before fonts load would use fallback metrics and change layout during
 * export, so both preview and export call this first.
 */
export async function ensureFontsReady(): Promise<void> {
  if (typeof document === "undefined" || !("fonts" in document)) return;
  const loads = [
    "400 48px \"Anton\"",
    "400 48px \"Instrument Serif\"",
    "italic 400 48px \"Instrument Serif\"",
    "500 24px \"Inter Variable\"",
    "600 24px \"Inter Variable\"",
    "500 24px \"Figtree Variable\"",
    "600 28px \"Figtree Variable\"",
    "700 28px \"Figtree Variable\"",
    "700 28px \"Unbounded Variable\"",
    "800 48px \"Unbounded Variable\"",
    "900 48px \"Unbounded Variable\"",
    "500 18px \"JetBrains Mono Variable\"",
    "600 18px \"JetBrains Mono Variable\"",
    "700 18px \"JetBrains Mono Variable\"",
  ];
  try {
    await Promise.all(loads.map((font) => document.fonts.load(font, "GitToThePast 0123456789")));
    await document.fonts.ready;
  } catch {
    // Font loading failures fall back to system fonts; rendering still works.
  }
}
