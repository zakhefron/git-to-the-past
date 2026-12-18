"use client";

import { useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { isValidUsername } from "@/engine/github/collect";
import { isDemoUsername, normalizeUsername } from "@/lib/client-cache";
import { currentYear, normalizeYear, yearOptions } from "@/types/wrapped";

export function ArrowRight({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M4 12h15M13 6l6 6-6 6" />
    </svg>
  );
}

export function RewindForm({
  size = "hero",
  autoFocus = false,
}: {
  size?: "hero" | "compact";
  autoFocus?: boolean;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const errId = useId();
  const years = useMemo(() => yearOptions(), []);
  const [value, setValue] = useState("");
  const [year, setYear] = useState<number>(() => normalizeYear(years[0] ?? currentYear()));
  const [error, setError] = useState<string | null>(null);
  const [navigating, setNavigating] = useState(false);

  const go = (raw: string, storyYear = year) => {
    const clean = normalizeUsername(raw);
    if (!clean) {
      setError("Type a GitHub username first — or try the sample story.");
      inputRef.current?.focus();
      return;
    }
    if (!isValidUsername(clean)) {
      setError("That doesn't look like a GitHub username. Use letters, numbers and single hyphens.");
      return;
    }
    setError(null);
    setNavigating(true);
    const safeYear = normalizeYear(storyYear);
    const path = isDemoUsername(clean) ? "/wrapped/sample" : `/wrapped/${encodeURIComponent(clean)}`;
    // Straight to the full-screen story player. No intermediate settings page.
    router.push(`${path}?year=${safeYear}`);
  };

  const compact = size === "compact";

  return (
    <div className="w-full">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          go(value);
        }}
        className={`group relative flex w-full items-center gap-1.5 rounded-[1.7rem] border border-line bg-surface p-2 pl-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_24px_60px_-24px_rgba(0,0,0,0.8)] backdrop-blur-xl transition-all duration-300 focus-within:border-lime/50 focus-within:shadow-[var(--ring-glow-shadow)] sm:pl-3.5 ${
          compact ? "min-h-[3.9rem]" : "min-h-[4.4rem]"
        }`}
        role="search"
        aria-label="Generate your GitToThePast"
      >
        <span
          aria-hidden="true"
          className={`grid shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-[#FF7A1F] via-[#FF9147] to-[#FFC65C] font-[family-name:var(--font-display)] font-extrabold leading-none text-[#17120B] shadow-[0_0_24px_-6px_rgba(255,122,31,0.7)] ${
            compact ? "h-10 w-10 text-base" : "h-12 w-12 text-lg sm:h-14 sm:w-14 sm:text-xl"
          }`}
        >
          @
        </span>
        <input
          ref={inputRef}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            if (error) setError(null);
          }}
          autoFocus={autoFocus}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          inputMode="text"
          enterKeyHint="go"
          maxLength={39}
          placeholder="github username"
          aria-label="GitHub username"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errId : undefined}
          className={`field min-w-0 flex-1 bg-transparent px-2 font-semibold tracking-[-0.01em] sm:px-3 ${
            compact ? "text-[15px]" : "text-base sm:text-[1.12rem]"
          }`}
        />

        <button
          type="submit"
          disabled={navigating}
          className={`b-btn b-btn-flame shrink-0 rounded-2xl !px-4 font-bold sm:!px-6 ${
            compact ? "h-11 !text-[10.5px]" : "h-12 sm:h-[3.4rem] sm:!text-[12px]"
          }`}
        >
          {navigating ? (
            "Opening…"
          ) : (
            <>
              <span className="hidden sm:inline">Generate My Rewind</span>
              <span className="sm:hidden">Rewind me</span>
              <ArrowRight className="h-4 w-4 transition-transform duration-300 group-focus-within:translate-x-0.5" />
            </>
          )}
        </button>
      </form>

      {error && (
        <p
          id={errId}
          role="alert"
          className="mt-4 inline-block rounded-xl border border-coral/50 bg-coral/15 px-3.5 py-2 text-[13px] font-semibold leading-snug text-coral-ink"
        >
          {error}
        </p>
      )}

      <div className={`flex flex-wrap items-center gap-x-2.5 gap-y-2 ${compact ? "mt-4" : "mt-5"}`}>
        <span className="inline-flex items-center gap-1.5">
          <span className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-cream/45">Year</span>
          <label className="relative inline-flex h-8 items-center rounded-full border border-line bg-surface-soft transition-colors focus-within:border-lime/60 hover:border-lime/40">
            <select
              aria-label="Story year"
              value={year}
              onChange={(e) => {
                setYear(normalizeYear(e.target.value, currentYear()));
                if (error) setError(null);
              }}
              className="h-full cursor-pointer appearance-none rounded-full bg-transparent pl-3 pr-7 font-mono text-[11px] font-bold tabular-nums text-cream outline-none"
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            <svg viewBox="0 0 24 24" aria-hidden="true" className="pointer-events-none absolute right-2.5 h-3 w-3 text-cream/55" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </label>
        </span>
        <span aria-hidden="true" className="hidden h-4 w-px bg-line sm:block" />
        <span className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-cream/45">Try</span>
        {["sample", "torvalds", "sindresorhus"].map((name) => (
          <button
            key={name}
            type="button"
            onClick={() => {
              setValue(name);
              setError(null);
              go(name);
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-soft px-3 py-1.5 font-mono text-[11px] font-semibold text-cream/80 transition-all duration-200 hover:-translate-y-0.5 hover:border-lime/45 hover:bg-lime/10 hover:text-lime"
          >
            @{name}
            {name === "sample" ? <span className="text-[9px] uppercase tracking-[0.1em] text-cream/40">demo</span> : null}
          </button>
        ))}
      </div>
    </div>
  );
}
