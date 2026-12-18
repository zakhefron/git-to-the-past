"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { currentYear, normalizeYear, type WrappedData } from "@/types/wrapped";
import type { CollectProgress } from "@/engine/github/collect";
import { isValidUsername } from "@/engine/github/collect";
import { clearToken, getToken, setToken, tokenHint } from "@/engine/storage/store";
import { GitHubApiError } from "@/engine/github/client";
import { collectCached, isDemoUsername } from "@/lib/client-cache";
import { describeError, type FriendlyError } from "@/lib/errors";
import { Brand } from "@/components/Brand";
import { ThemeToggle } from "@/components/ThemeToggle";
import { formatDate, formatNumber, formatPercent } from "@/lib/format";
import { resolveHighlights } from "@/engine/analytics/highlights";
import { ARCHETYPES } from "@/engine/personality/classify";

type Phase = "idle" | "running" | "success" | "error";

interface LogLine extends CollectProgress {
  id: number;
}

// ---------------------------------------------------------------------------
// Local icons
// ---------------------------------------------------------------------------
function Arrow({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M4 12h15M13 6l6 6-6 6" />
    </svg>
  );
}
function CheckIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="m5 12.5 4.5 4.5L19 7" />
    </svg>
  );
}
function KeyIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <circle cx="8" cy="15" r="4" />
      <path d="m11 12 8.5-8.5M16 7l2.5 2.5M13.5 9.5 16 12" />
    </svg>
  );
}

export function AnalyzeExperience({ username: rawUsername, year }: { username: string; year?: number }) {
  const username = decodeURIComponent(rawUsername);
  const safeYear = normalizeYear(year ?? currentYear());
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("idle");
  const [logs, setLogs] = useState<LogLine[]>([]);
  const [progress, setProgress] = useState(0);
  const [data, setData] = useState<WrappedData | null>(null);
  const [error, setError] = useState<FriendlyError | null>(null);
  const [token, setTokenState] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [tokenOpen, setTokenOpen] = useState(false);
  const [source, setSource] = useState<"network" | "cache" | "demo" | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const logIdRef = useRef(0);
  const logBoxRef = useRef<HTMLDivElement | null>(null);
  const tokenInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const saved = getToken();
    if (saved) {
      setTokenState(saved);
      setTokenOpen(true);
    }
  }, []);

  useEffect(() => {
    if (isDemoUsername(username)) {
      router.replace(`/wrapped/sample?year=${safeYear}`);
    }
  }, [router, safeYear, username]);

  useEffect(() => {
    logBoxRef.current?.scrollTo({ top: logBoxRef.current.scrollHeight, behavior: "smooth" });
  }, [logs]);

  const run = useCallback(
    async (useToken?: string) => {
      abortRef.current?.abort();
      const ac = new AbortController();
      abortRef.current = ac;
      setPhase("running");
      setError(null);
      setData(null);
      setLogs([]);
      setProgress(0.02);
      logIdRef.current = 0;

      const tok = (useToken ?? token).trim();
      if (tok) setToken(tok);

      try {
        const res = await collectCached(username, {
          token: tok || null,
          year: safeYear,
          force: true,
          signal: ac.signal,
          onProgress: (p) => {
            if (ac.signal.aborted) return;
            setProgress(p.progress);
            setLogs((prev) => {
              const line: LogLine = { ...p, id: logIdRef.current++ };
              return [...prev.slice(-40), line];
            });
          },
        });
        if (ac.signal.aborted) return;
        setData(res.data);
        setSource(res.source === "demo" ? "demo" : res.source);
        setProgress(1);
        setPhase("success");
        setLogs((prev) => [
          ...prev,
          {
            id: logIdRef.current++,
            step: "Story ready",
            detail: `6 chapters are ready to play for @${res.data.username} · ${res.data.year}`,
            progress: 1,
            kind: "success",
          },
        ]);
      } catch (err) {
        if (ac.signal.aborted) return;
        if (err instanceof GitHubApiError && err.kind === "aborted") return;
        setError(describeError(err));
        setPhase("error");
        if (err instanceof GitHubApiError && (err.kind === "rate-limit" || err.kind === "unauthorized")) {
          setTokenOpen(true);
          window.setTimeout(() => tokenInputRef.current?.focus(), 120);
        }
      }
    },
    [safeYear, token, username],
  );

  useEffect(() => {
    if (isDemoUsername(username)) return;
    if (!isValidUsername(username)) {
      setError({
        title: "That username doesn't look right",
        body: "GitHub usernames use letters, numbers and single hyphens (up to 39 characters).",
        hint: "Head back and try a valid handle.",
      });
      setPhase("error");
      return;
    }
    void run("");
    // Abort on unmount. React Strict Mode also runs this cleanup between its two
    // development mounts, so the second mount starts a fresh request instead of
    // leaving the page stuck on the aborted one.
    return () => {
      const ac = abortRef.current;
      abortRef.current = null;
      ac?.abort();
    };
    // Intentionally run once on mount with whatever token is already saved in this tab.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cancel = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setPhase("idle");
    setProgress(0);
  };

  const saveAndRun = (e: React.FormEvent) => {
    e.preventDefault();
    void run(token);
  };

  const removeToken = () => {
    clearToken();
    setTokenState("");
    setShowToken(false);
  };

  if (isDemoUsername(username)) {
    return (
      <main className="relative grid min-h-dvh place-items-center overflow-hidden bg-abyss px-6 text-cream">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="aurora absolute inset-0 opacity-80" />
          <div className="stars absolute inset-0 opacity-60" />
        </div>
        <div className="glass-strong relative w-full max-w-md rounded-[2rem] p-8 text-center">
          <Brand className="justify-center" />
          <p className="serif mt-7 text-3xl italic leading-tight text-cream">Opening the sample story…</p>
          <Link href={`/wrapped/sample?year=${safeYear}`} className="b-btn b-btn-acid mt-6">
            Open sample story <Arrow />
          </Link>
        </div>
      </main>
    );
  }

  const savedToken = getToken();
  const pct = Math.round(Math.min(1, progress) * 100);

  return (
    <main className="relative min-h-dvh overflow-hidden bg-abyss text-cream">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <div className="aurora absolute inset-0 opacity-70 [mask-image:linear-gradient(to_bottom,black_20%,transparent_85%)]" />
        <div className="grid-dark absolute inset-0 [mask-image:linear-gradient(to_bottom,black_20%,transparent_80%)]" />
        <div className="stars absolute inset-0 opacity-50" />
      </div>

      <header className="relative z-10 border-b border-line bg-abyss/70 backdrop-blur-xl">
        <div className="wrap flex h-[4.5rem] items-center justify-between gap-4">
          <Brand />
          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            <Link
              href="/"
              className="link-underline font-mono text-[10.5px] font-bold uppercase tracking-[0.14em] text-cream/55 transition-colors hover:text-lime"
            >
              ← Back to home
            </Link>
          </div>
        </div>
      </header>

      <section className="wrap relative z-10 pb-20 pt-10 sm:pt-14">
        <div className="mx-auto max-w-3xl">
          {/* Heading */}
          <div className="text-center">
            <span className="chip chip-coral">Now analyzing</span>
            <h1 className="mt-6 font-[family-name:var(--font-display)] text-[clamp(2.3rem,6vw,4.4rem)] font-extrabold leading-[0.92] tracking-[-0.035em] text-cream">
              Reading{" "}
              <span className="serif break-words font-normal normal-case italic tracking-[-0.02em] text-gradient">
                @{username}
              </span>
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-[15px] leading-relaxed text-cream/55">
              Public profile, owned repositories, stars, languages and dates — requested straight from GitHub to this tab.
              Nothing is sent to a server of ours.
            </p>
          </div>

          {/* Progress stage card */}
          <div className="glass-strong mt-10 overflow-hidden rounded-[1.9rem]">
            <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className={`grid h-10 w-10 shrink-0 place-items-center rounded-2xl border ${
                    phase === "success"
                      ? "border-lime/30 bg-lime/15 text-lime"
                      : phase === "error"
                        ? "border-coral/35 bg-coral/15 text-coral"
                        : "border-line bg-surface text-lime"
                  }`}
                >
                  {phase === "success" ? (
                    <CheckIcon className="h-4 w-4" />
                  ) : phase === "error" ? (
                    <span className="font-mono text-base font-bold leading-none">!</span>
                  ) : (
                    <span
                      className={`block h-2.5 w-2.5 rounded-full bg-lime ${
                        phase === "running" ? "animate-pulse shadow-[0_0_12px_2px_rgba(200,255,77,0.7)]" : ""
                      }`}
                    />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="text-[14px] font-bold text-cream">
                    {phase === "running" && "Collecting public signals"}
                    {phase === "idle" && "Paused"}
                    {phase === "success" && "Analysis complete"}
                    {phase === "error" && "Analysis stopped"}
                  </p>
                  <p className="mt-1 truncate font-mono text-[9.5px] font-bold uppercase tracking-[0.14em] text-cream/45">
                    {phase === "success" && data
                      ? `${data.source === "rest+graphql" ? "REST + GraphQL" : "GitHub REST"} · ${formatNumber(data.stats.publicRepos)} public repos scanned`
                      : "api.github.com · direct from your browser"}
                  </p>
                </div>
              </div>
              <span className="shrink-0 font-[family-name:var(--font-display)] text-[1.9rem] font-extrabold leading-none tracking-[-0.03em] tabular-nums text-cream">
                {pct}%
              </span>
            </div>

            {/* Progress bar */}
            <div className="h-2.5 w-full bg-surface">
              <div
                className={`h-full rounded-r-full transition-[width] duration-500 ease-out ${
                  phase === "error"
                    ? "bg-gradient-to-r from-coral to-pink"
                    : phase === "success"
                      ? "bg-gradient-to-r from-lime to-mint"
                      : "bg-gradient-to-r from-violet to-mint"
                }`}
                style={{ width: `${Math.max(phase === "running" ? 4 : 0, Math.min(100, progress * 100))}%` }}
              />
            </div>

            {/* Log console */}
            <div
              ref={logBoxRef}
              className="max-h-[16rem] min-h-[12rem] overflow-y-auto bg-abyss/80 px-5 py-5 font-mono text-[12.5px] leading-relaxed sm:px-6"
            >
              {logs.length === 0 && phase === "running" && (
                <p className="text-cream/40">Connecting to GitHub…</p>
              )}
              {logs.length === 0 && phase === "idle" && (
                <p className="text-cream/40">Waiting for you to start the analysis.</p>
              )}
              {logs.map((l) => (
                <div key={l.id} className="flex gap-3 py-[3px]">
                  <span
                    className={`mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full ${
                      l.kind === "success" ? "bg-lime" : l.kind === "warn" ? "bg-gold" : "bg-cream/30"
                    }`}
                  />
                  <p className="min-w-0 flex-1">
                    <span
                      className={
                        l.kind === "success"
                          ? "font-semibold text-lime"
                          : l.kind === "warn"
                            ? "text-gold"
                            : "text-cream/85"
                      }
                    >
                      {l.step}
                    </span>
                    {l.detail && <span className="text-cream/40"> — {l.detail}</span>}
                  </p>
                </div>
              ))}
              {phase === "running" && logs.length > 0 && (
                <p className="mt-1.5 text-cream/60">
                  <span className="text-lime">$</span> still reading
                  <span className="animate-blink text-lime">▍</span>
                </p>
              )}
            </div>

            {/* Running footer */}
            {phase === "running" && (
              <div className="flex items-center justify-between gap-3 border-t border-line bg-surface-soft px-5 py-3.5 sm:px-6">
                <span className="text-[12px] text-cream/45">
                  First run usually takes 5–20 seconds depending on public rate limits.
                </span>
                <button type="button" onClick={cancel} className="b-btn b-btn-sm h-9 shrink-0">
                  Cancel
                </button>
              </div>
            )}

            {/* Error panel */}
            {phase === "error" && error && (
              <div className="border-t border-coral/25 bg-coral/[0.07] px-5 py-6 sm:px-6">
                <span className="chip chip-coral">Analysis stopped</span>
                <h2 className="serif mt-3.5 text-[1.9rem] leading-tight text-cream">{error.title}</h2>
                <p className="mt-2 text-[14.5px] leading-relaxed text-cream/65">{error.body}</p>
                {error.hint && <p className="mt-2 text-[13px] leading-relaxed text-cream/45">{error.hint}</p>}
                <div className="mt-5 flex flex-wrap gap-2.5">
                  <button type="button" onClick={() => void run()} className="b-btn b-btn-acid h-10 px-5">
                    Try again
                  </button>
                  {!tokenOpen && (
                    <button
                      type="button"
                      onClick={() => {
                        setTokenOpen(true);
                        window.setTimeout(() => tokenInputRef.current?.focus(), 60);
                      }}
                      className="b-btn h-10 px-5"
                    >
                      Add a GitHub token
                    </button>
                  )}
                  <Link href={`/wrapped/sample?year=${safeYear}`} className="b-btn h-10 px-5">
                    Watch the sample instead
                  </Link>
                </div>
              </div>
            )}
          </div>

          {/* Success panel */}
          {phase === "success" && data && <SuccessPanel data={data} source={source} />}

          {/* Token + rerun panel */}
          {(phase !== "success" || tokenOpen) && (
            <div className="glass mt-6 overflow-hidden rounded-[1.9rem]">
              <button
                type="button"
                onClick={() => setTokenOpen((v) => !v)}
                aria-expanded={tokenOpen}
                className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left sm:px-6"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl border border-violet/35 bg-violet/15 text-violet-ink">
                    <KeyIcon />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[14px] font-bold text-cream">
                      Optional: add a GitHub token for verified contributions
                    </span>
                    <span className="mt-1 block font-mono text-[9.5px] font-bold uppercase tracking-[0.12em] text-cream/45">
                      {savedToken ? `Token active · ${tokenHint(savedToken)} · session only` : "Not required · stays in this tab"}
                    </span>
                  </span>
                </span>
                <span
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line bg-surface-soft font-mono text-base font-bold leading-none text-cream/80 transition-transform duration-200"
                  style={{ transform: tokenOpen ? "rotate(45deg)" : "none" }}
                  aria-hidden="true"
                >
                  +
                </span>
              </button>

              {tokenOpen && (
                <form onSubmit={saveAndRun} className="border-t border-line bg-surface-soft px-5 py-5 sm:px-6">
                  <p className="text-[13.5px] leading-relaxed text-cream/60">
                    A token lets GitToThePast ask GitHub&apos;s GraphQL API for your verified {safeYear} contribution calendar, total
                    contributions, pull requests, issues and reviews — and sample more commits. It is kept in{" "}
                    <span className="rounded-md bg-line px-1.5 py-0.5 font-mono text-[12px] font-semibold text-cream/85">
                      sessionStorage
                    </span>
                    , sent only to{" "}
                    <span className="rounded-md bg-line px-1.5 py-0.5 font-mono text-[12px] font-semibold text-cream/85">
                      api.github.com
                    </span>
                    , and cleared when this tab closes. A classic token with no extra scopes (or a fine-grained token with
                    public read-only access) works.
                  </p>
                  <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                    <div className="flex h-12 min-w-0 flex-1 items-center rounded-2xl border border-line bg-surface-soft px-3.5 transition focus-within:border-violet/60 focus-within:shadow-[0_0_0_1px_rgba(108,99,255,0.35)]">
                      <input
                        ref={tokenInputRef}
                        type={showToken ? "text" : "password"}
                        value={token}
                        onChange={(e) => setTokenState(e.target.value)}
                        placeholder={savedToken ? tokenHint(savedToken) : "ghp_… or github_pat_…"}
                        autoComplete="off"
                        spellCheck={false}
                        aria-label="GitHub token"
                        className="field min-w-0 flex-1 font-mono text-[13px]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowToken((v) => !v)}
                        className="ml-3 shrink-0 font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-cream/45 transition-colors hover:text-lime"
                      >
                        {showToken ? "Hide" : "Show"}
                      </button>
                    </div>
                    <button type="submit" className="b-btn b-btn-cobalt h-12 shrink-0 px-5">
                      {phase === "running"
                        ? "Running…"
                        : savedToken && token === savedToken
                          ? "Re-run verified analysis"
                          : "Analyze with token"}
                    </button>
                    {savedToken && (
                      <button type="button" onClick={removeToken} className="b-btn h-12 shrink-0 px-4">
                        Remove token
                      </button>
                    )}
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[12px] text-cream/45">
                    <a
                      href="https://github.com/settings/personal-access-tokens"
                      target="_blank"
                      rel="noreferrer noopener"
                      className="font-semibold text-violet-ink underline underline-offset-4 transition-colors hover:text-lime"
                    >
                      Create a fine-grained token ↗
                    </a>
                    <span>No scopes needed for public data; read-only is enough. We never store it on disk.</span>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      </section>
    </main>
  );
}

function SuccessPanel({ data, source }: { data: WrappedData; source: string | null }) {
  const s = data.stats;
  const archetype = ARCHETYPES[data.personality.archetype];
  const contributions = s.contributions ?? s.publicCalendar;
  const commitsSampled = s.commits.value != null && s.commits.confidence === "sampled";
  const topLang = s.languages[0];
  const highlights = resolveHighlights(data);

  const metrics: { label: string; value: string; note: string; tone: "verified" | "sampled" | "unavailable" }[] = [
    {
      label: "Public repositories",
      value: formatNumber(s.publicRepos),
      note: `${formatNumber(s.reposCreated)} created in ${data.year} · ${formatNumber(s.reposPushed)} pushed in ${data.year}`,
      tone: "verified",
    },
    contributions
      ? {
          label: `Contributions in ${data.year}`,
          value: formatNumber(contributions.total),
          note: `${contributions.source === "public" ? "Public calendar" : "Verified calendar"} · ${formatNumber(contributions.activeDays)} active days · longest streak ${formatNumber(contributions.longestStreak)}d`,
          tone: "verified",
        }
      : commitsSampled
        ? {
            label: `Public commits in ${data.year}`,
            value: formatNumber(s.commits.value ?? 0),
            note: `Sampled from recent commits in active repos · ${s.activity.label}`,
            tone: "sampled",
          }
        : {
            label: `Contributions in ${data.year}`,
            value: "—",
            note: "Unavailable without a token · monthly chart falls back to repo creation dates or stays empty",
            tone: "unavailable",
          },
    {
      label: "Stars · current total",
      value: formatNumber(s.stars),
      note: `Across public repos you own · forks ${formatNumber(s.forks)}`,
      tone: "verified",
    },
    {
      label: `Pull requests · ${data.year}`,
      value: s.prs.value == null ? "—" : formatNumber(s.prs.value),
      note: s.prs.value == null ? "Unavailable without a token" : s.prs.note ?? `Opened in ${data.year}`,
      tone: s.prs.value == null ? "unavailable" : "verified",
    },
    {
      label: `Issues · ${data.year}`,
      value: s.issues.value == null ? "—" : formatNumber(s.issues.value),
      note: s.issues.value == null ? "Unavailable without a token" : s.issues.note ?? `Opened in ${data.year}`,
      tone: s.issues.value == null ? "unavailable" : "verified",
    },
  ];

  const toneClass = {
    verified: "chip chip-lime",
    sampled: "chip chip-gold",
    unavailable: "chip",
  } as const;

  return (
    <div className="mt-6">
      {/* Ready card */}
      <div className="relative overflow-hidden rounded-[1.9rem] border border-lime/25 bg-gradient-to-br from-lime/[0.12] via-midnight to-violet/[0.12] p-6 shadow-[var(--glass-strong-shadow)] sm:p-8">
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-lime/20 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-20 -left-14 h-56 w-56 rounded-full bg-violet/30 blur-3xl" />
        <div className="relative">
          <span className="chip chip-lime">
            <CheckIcon className="h-3 w-3" /> Your story is ready
          </span>
          <div className="mt-5 flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
            <div className="min-w-0">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-cream/45">
                {data.profile.name ? `${data.profile.name} · ` : ""}@{data.username}
                {data.profile.location ? ` · ${data.profile.location}` : ""}
              </p>
              <h2 className="mt-3 font-[family-name:var(--font-display)] text-[clamp(1.9rem,4.4vw,3.1rem)] font-extrabold leading-[1.02] tracking-[-0.035em] text-cream">
                {data.profile.name ? `${data.profile.name.split(" ")[0]}, ` : ""}you&apos;re{" "}
                <span className="serif font-normal normal-case italic tracking-[-0.02em] text-gradient">
                  {archetype.name.replace(/^The\s+/i, "")}.
                </span>
              </h2>
              <p className="mt-4 max-w-lg text-[14.5px] leading-relaxed text-cream/65">{archetype.description}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {[
                  data.source === "rest+graphql" ? "REST + GraphQL" : "GitHub REST",
                  `${data.personality.confidence} confidence archetype`,
                  ...(topLang ? [`Top language · ${topLang.name} ${formatPercent(topLang.share)}`] : []),
                  ...(source === "cache" ? ["Cached copy"] : []),
                ].map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center rounded-full border border-line bg-surface-soft px-2.5 py-1 font-mono text-[9.5px] font-bold uppercase tracking-[0.1em] text-cream/65"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
            <div className="flex shrink-0 flex-col gap-2.5 sm:items-end">
              <Link
                href={`/wrapped/${encodeURIComponent(data.username)}?year=${data.year}`}
                className="b-btn b-btn-acid h-12 px-6 text-[12.5px]"
              >
                Play my story <Arrow className="h-4 w-4" />
              </Link>
              <Link href={`/wrapped/${encodeURIComponent(data.username)}?year=${data.year}#download`} className="b-btn h-11 px-5 text-[11px]">
                Download the video
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Honesty table */}
      <div className="glass mt-6 overflow-hidden rounded-[1.9rem]">
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
          <div>
            <span className="chip chip-gold">What we actually know</span>
            <p className="mt-3 text-[13.5px] leading-relaxed text-cream/60">
              Every number in your story comes from one of these rows — with its confidence printed on screen.
            </p>
          </div>
          <span className="hidden shrink-0 pt-1 font-mono text-[9.5px] font-bold uppercase tracking-[0.12em] text-cream/35 sm:block">
            Collected {formatDate(data.generatedAt, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
          </span>
        </div>
        <ul>
          {metrics.map((m) => (
            <li
              key={m.label}
              className="grid grid-cols-[1fr_auto] items-start gap-x-4 gap-y-1.5 border-t border-line-soft px-5 py-4 first:border-t-0 sm:grid-cols-[13rem_1fr_auto] sm:items-center sm:gap-x-6 sm:px-6"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className={`${toneClass[m.tone]} shrink-0`}>{m.tone}</span>
                <span className="text-[13.5px] font-semibold text-cream/90">{m.label}</span>
              </div>
              <p className="col-start-1 text-[12.5px] leading-relaxed text-cream/45 sm:col-start-2">{m.note}</p>
              <p className="col-start-2 row-start-1 text-right font-[family-name:var(--font-display)] text-[2rem] font-extrabold leading-none tracking-[-0.03em] text-cream sm:col-start-3 sm:row-start-auto">
                {m.value}
              </p>
            </li>
          ))}
        </ul>
      </div>

      {/* Story highlights */}
      <div className="glass mt-6 overflow-hidden rounded-[1.9rem]">
        <div className="border-b border-line px-5 py-4 sm:px-6">
          <span className="chip chip-lime">The story&apos;s highlights</span>
          <p className="mt-3 text-[13.5px] leading-relaxed text-cream/60">
            The same numbers the video narrates, each with its source. Rank and quote are rule-based readings of these
            numbers, not GitHub metrics.
          </p>
        </div>
        <div className="grid gap-3 p-5 sm:grid-cols-2 sm:p-6">
          {[highlights.totalCommits, highlights.longestStreak, highlights.bestMonth, highlights.bestDay, highlights.totalStars].map((h) => (
            <div key={h.label} className="rounded-2xl border border-line bg-surface-soft/60 px-4 py-3.5">
              <p className="font-mono text-[9px] font-bold uppercase tracking-[0.14em] text-cream/40">{h.label}</p>
              <p className="mt-1.5 font-[family-name:var(--font-display)] text-[1.55rem] font-extrabold leading-none tracking-[-0.03em] text-cream">
                {h.value}
                {h.unit ? <span className="ml-1.5 font-mono text-[10px] tracking-[0.1em] text-cream/45">{h.unit}</span> : null}
              </p>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-cream/45">{h.note}</p>
            </div>
          ))}
          <div className="rounded-2xl border border-lime/25 bg-lime/[0.07] px-4 py-3.5">
            <p className="font-mono text-[9px] font-bold uppercase tracking-[0.14em] text-lime/70">
              Rank · {highlights.rank.label} · tier {highlights.rank.tierNumber}/{highlights.rank.tierCount}
            </p>
            <p className="mt-1.5 font-[family-name:var(--font-display)] text-[1.55rem] font-extrabold leading-none tracking-[-0.03em] text-cream">
              {highlights.rank.score}
              <span className="ml-1 font-mono text-[10px] tracking-[0.1em] text-cream/45">/ 100</span>
            </p>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-cream/45">{highlights.rank.note}</p>
          </div>
        </div>
        <div className="border-t border-line px-5 py-5 sm:px-6">
          <p className="font-mono text-[9px] font-bold uppercase tracking-[0.16em] text-cream/40">The quote</p>
          <blockquote className="mt-2 max-w-2xl font-[family-name:var(--font-display)] text-[clamp(1.15rem,2.2vw,1.5rem)] font-extrabold leading-[1.15] tracking-[-0.02em] text-cream">
            {highlights.quote.text}
          </blockquote>
          <p className="mt-2 text-[12px] leading-relaxed text-cream/45">{highlights.quote.basis}</p>
        </div>
        {highlights.similarProfiles.length > 0 && (
          <div className="border-t border-line px-5 py-5 sm:px-6">
            <p className="font-mono text-[9px] font-bold uppercase tracking-[0.16em] text-cream/40">Profiles to explore</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {highlights.similarProfiles.map((p) => (
                <a
                  key={p.handle}
                  href={p.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="group inline-flex items-center gap-2 rounded-full border border-line bg-surface-soft px-3.5 py-2 transition hover:border-lime/45"
                >
                  <span className="font-mono text-[11px] font-bold text-cream/85 group-hover:text-lime">@{p.handle}</span>
                  <span className="font-mono text-[9px] uppercase tracking-[0.08em] text-cream/40">{p.match}</span>
                </a>
              ))}
            </div>
            <p className="mt-2.5 text-[11.5px] leading-relaxed text-cream/40">{highlights.similarNote}</p>
          </div>
        )}
      </div>

      {/* Caveats / notes */}
      {data.caveats.length > 0 && (
        <div className="mt-5 rounded-[1.5rem] border border-gold/25 bg-gold/[0.06] px-5 py-4 sm:px-6">
          <span className="chip chip-gold">Field notes &amp; limits</span>
          <ul className="mt-3 space-y-1.5">
            {data.caveats.map((c) => (
              <li key={c} className="flex gap-2.5 text-[13px] leading-relaxed text-cream/65">
                <span className="mt-[8px] h-1 w-1 shrink-0 rounded-full bg-gold" />
                <span>{c}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Per-scene nature */}
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div className="glass rounded-[1.4rem] px-5 py-4">
          <p className="font-mono text-[9.5px] font-bold uppercase tracking-[0.16em] text-cream/40">
            Activity source in chapter 2
          </p>
          <p className="mt-2 text-[13.5px] leading-relaxed text-cream/70">{s.activity.label}</p>
        </div>
        <div className="glass rounded-[1.4rem] px-5 py-4">
          <p className="font-mono text-[9.5px] font-bold uppercase tracking-[0.16em] text-cream/40">
            Selected achievement
          </p>
          <p className="mt-2 text-[13.5px] leading-relaxed text-cream/70">
            {data.achievements[0] ? `${data.achievements[0].label} — ${data.achievements[0].detail}` : "No achievement available yet."}
          </p>
        </div>
      </div>
    </div>
  );
}
