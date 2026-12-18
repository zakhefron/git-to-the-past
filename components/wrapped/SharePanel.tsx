"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type CopyKind = "link" | "embed" | null;

function ShareIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <circle cx="6" cy="12" r="2.6" />
      <circle cx="17.5" cy="5.5" r="2.6" />
      <circle cx="17.5" cy="18.5" r="2.6" />
      <path d="m8.4 10.9 6.8-4M8.4 13.1l6.8 4" />
    </svg>
  );
}
function LinkIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M10 13.5a4 4 0 0 0 5.7 0l2.8-2.8a4 4 0 0 0-5.7-5.7L11.5 6.3" />
      <path d="M14 10.5a4 4 0 0 0-5.7 0l-2.8 2.8a4 4 0 0 0 5.7 5.7l1.3-1.3" />
    </svg>
  );
}
function CodeIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="m8.5 7-5 5 5 5M15.5 7l5 5-5 5M13.5 4.5l-3 15" />
    </svg>
  );
}
function CheckIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="m4.5 12.5 5 5 10-11" />
    </svg>
  );
}

const SOCIALS = [
  { id: "x", label: "X", build: (url: string, text: string) => `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}` },
  { id: "facebook", label: "Facebook", build: (url: string) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}` },
  { id: "linkedin", label: "LinkedIn", build: (url: string) => `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}` },
  { id: "whatsapp", label: "WhatsApp", build: (url: string, text: string) => `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}` },
  { id: "reddit", label: "Reddit", build: (url: string, text: string) => `https://www.reddit.com/submit?url=${encodeURIComponent(url)}&title=${encodeURIComponent(text)}` },
] as const;

/**
 * Share and embed block. The story already lives at its own public URL, so a
 * link unfurls on social feeds; the iframe embeds the lightweight player in
 * any page. Everything is client-side — nothing is uploaded.
 */
export function SharePanel({ username, year, isDemo }: { username: string; year: number; isDemo: boolean }) {
  const [origin, setOrigin] = useState("");
  const [copied, setCopied] = useState<CopyKind>(null);
  const [canShare, setCanShare] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    setOrigin(window.location.origin);
    setCanShare(typeof navigator !== "undefined" && typeof navigator.share === "function");
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const safeHandle = username.replace(/[^a-zA-Z0-9-]/g, "") || "sample";
  const storyPath = isDemo ? "/wrapped/sample" : `/wrapped/${encodeURIComponent(username)}`;
  const embedPath = isDemo ? "/embed/sample" : `/embed/${encodeURIComponent(username)}`;
  const storyUrl = `${origin}${storyPath}?year=${year}`;
  const embedUrl = `${origin}${embedPath}?year=${year}`;
  const embedCode = `<iframe src="${embedUrl}" title="@${safeHandle}'s ${year} GitToThePast story" width="360" height="640" style="max-width:100%;aspect-ratio:9/16;border:0;border-radius:20px" allow="autoplay; fullscreen" loading="lazy"></iframe>`;
  const shareText = `@${safeHandle}'s ${year} in code — six chapters, five switchable scores.`;

  const flash = useCallback((kind: CopyKind, message?: string) => {
    setCopied(kind);
    setNote(message ?? null);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setCopied(null);
      setNote(null);
    }, 2400);
  }, []);

  const copy = useCallback(
    async (text: string, kind: Exclude<CopyKind, null>) => {
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text);
        } else {
          const ta = document.createElement("textarea");
          ta.value = text;
          ta.setAttribute("readonly", "");
          ta.style.position = "fixed";
          ta.style.opacity = "0";
          document.body.appendChild(ta);
          ta.select();
          document.execCommand("copy");
          document.body.removeChild(ta);
        }
        flash(kind);
      } catch {
        setNote("Couldn't reach the clipboard — select the text and copy it manually.");
      }
    },
    [flash],
  );

  const nativeShare = useCallback(async () => {
    if (canShare) {
      try {
        await navigator.share({ title: `@${safeHandle}'s ${year} GitToThePast story`, text: shareText, url: storyUrl });
        return;
      } catch (err) {
        if ((err as DOMException | undefined)?.name === "AbortError") return;
      }
    }
    await copy(storyUrl, "link");
  }, [canShare, copy, safeHandle, shareText, storyUrl, year]);

  const linkCopied = copied === "link";
  const embedCopied = copied === "embed";

  return (
    <section
      aria-label="Share and embed this story"
      className="mt-4 rounded-[1.25rem] border border-white/10 bg-white/[0.035] p-3.5 sm:p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-[9px] font-bold uppercase tracking-[0.16em] text-[#FF9147]">Share or embed</p>
          <p className="mt-1 text-[13px] font-semibold leading-snug text-cream/90">
            Post the link straight to your feed, or drop the player into any page.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void nativeShare()}
          className="b-btn b-btn-flame h-9 shrink-0 px-4 text-[10.5px]"
        >
          {linkCopied ? <CheckIcon /> : <ShareIcon />}
          {linkCopied && !canShare ? "Link copied" : "Share story"}
        </button>
      </div>

      <div className="mt-3 grid gap-2.5 lg:grid-cols-2">
        {/* Story link + social intents */}
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-[9px] font-bold uppercase tracking-[0.14em] text-cream/45">
              <LinkIcon className="h-3 w-3" /> Story link
            </span>
            <button
              type="button"
              onClick={() => void copy(storyUrl, "link")}
              className="rounded-full border border-white/12 bg-white/[0.05] px-2.5 py-1 font-mono text-[9px] font-bold uppercase tracking-[0.1em] text-cream/80 transition hover:border-lime/45 hover:text-lime"
            >
              {linkCopied ? "Copied" : "Copy link"}
            </button>
          </div>
          <p className="mt-1.5 truncate font-mono text-[10.5px] leading-relaxed text-cream/70" title={storyUrl}>
            {storyUrl || "…"}
          </p>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {SOCIALS.map((s) => (
              <a
                key={s.id}
                href={s.build(storyUrl, shareText)}
                target="_blank"
                rel="noreferrer noopener"
                aria-label={`Share on ${s.label} (opens in a new tab)`}
                className="rounded-full border border-white/12 bg-white/[0.05] px-2.5 py-1 font-mono text-[9px] font-bold uppercase tracking-[0.08em] text-cream/75 transition hover:border-lime/45 hover:bg-lime/10 hover:text-lime"
              >
                {s.label}
              </a>
            ))}
          </div>
          <p className="mt-2 text-[10.5px] leading-relaxed text-cream/40">
            Social apps preview the link automatically. For a native video post, download the file and upload it there.
          </p>
        </div>

        {/* Embed snippet */}
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-[9px] font-bold uppercase tracking-[0.14em] text-cream/45">
              <CodeIcon className="h-3 w-3" /> Embed player
            </span>
            <button
              type="button"
              onClick={() => void copy(embedCode, "embed")}
              className="rounded-full border border-white/12 bg-white/[0.05] px-2.5 py-1 font-mono text-[9px] font-bold uppercase tracking-[0.1em] text-cream/80 transition hover:border-lime/45 hover:text-lime"
            >
              {embedCopied ? "Copied" : "Copy embed code"}
            </button>
          </div>
          <code className="mt-1.5 block max-h-[3.9rem] overflow-y-auto break-all rounded-lg bg-black/30 px-2.5 py-2 font-mono text-[9.5px] leading-relaxed text-cream/65">
            {embedCode}
          </code>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <a
              href={`${embedPath}?year=${year}`}
              target="_blank"
              rel="noreferrer noopener"
              className="font-mono text-[9.5px] font-bold uppercase tracking-[0.1em] text-cream/60 underline decoration-white/25 underline-offset-4 transition hover:text-lime"
            >
              Preview embedded player ↗
            </a>
            <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-cream/35">9:16 · autoplays muted</span>
          </div>
        </div>
      </div>

      {note && (
        <p role="status" className="mt-2.5 text-[11.5px] leading-relaxed text-cream/60">
          {note}
        </p>
      )}
      {copied && !note && (
        <p role="status" className="sr-only">
          {copied === "link" ? "Story link copied" : "Embed code copied"}
        </p>
      )}
    </section>
  );
}
