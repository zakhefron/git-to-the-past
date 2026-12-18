"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Spark } from "@/components/Brand";

interface TrendingDeveloper {
  login: string;
  name: string;
  avatarUrl: string;
  popularRepo: { name: string; fullName: string; description: string } | null;
}

const SHOWN = 8;

/**
 * Trending developers, live from github.com/trending/developers through the
 * /api/trending/developers route (github.com has no CORS headers, so the
 * server does the reading). Each card opens that developer's year as a story.
 */
export function TrendingDevelopers() {
  const [developers, setDevelopers] = useState<TrendingDeveloper[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/trending/developers")
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<{ developers?: TrendingDeveloper[] }>;
      })
      .then((json) => {
        if (!cancelled) setDevelopers(Array.isArray(json.developers) ? json.developers : []);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (failed) return null;
  if (developers && developers.length === 0) return null;

  const list = developers?.slice(0, SHOWN) ?? [];
  const loading = developers === null;

  return (
    <section id="trending" className="relative py-16 sm:py-24">
      <div aria-hidden="true" className="pointer-events-none absolute left-1/4 top-0 -z-10 h-80 w-80 rounded-full bg-coral/10 blur-[130px]" />
      <div className="wrap">
        <div data-reveal className="mb-10 flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
          <div>
            <p className="kicker flex items-center gap-2 text-brand">
              <Spark className="h-3 w-3" /> Straight from GitHub
            </p>
            <h2 className="mt-5 font-[family-name:var(--font-display)] text-[clamp(2.2rem,4.3vw,3.8rem)] font-extrabold leading-[0.95] tracking-[-0.035em] text-cream">
              Trending{" "}
              <span className="serif font-normal normal-case italic tracking-[-0.02em] text-gradient">
                developers.
              </span>
            </h2>
          </div>
          <p className="max-w-sm text-[15px] leading-relaxed text-cream/55">
            The people GitHub is featuring right now. Pick one and their public year opens as a full-screen story.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {loading
            ? Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="glass flex h-[13.5rem] animate-pulse flex-col rounded-[1.6rem] p-4" aria-hidden="true">
                  <div className="flex items-center gap-3">
                    <span className="h-11 w-11 rounded-full bg-cream/10" />
                    <span className="flex-1 space-y-2">
                      <span className="block h-3 w-2/3 rounded bg-cream/10" />
                      <span className="block h-2.5 w-1/3 rounded bg-cream/10" />
                    </span>
                  </div>
                  <div className="mt-4 h-[4.6rem] rounded-xl bg-cream/[0.05]" />
                </div>
              ))
            : list.map((dev) => (
                <article
                  key={dev.login}
                  className="glass group flex flex-col rounded-[1.6rem] p-4 transition-all duration-300 hover:-translate-y-1 hover:border-lime/30"
                >
                  <div className="flex items-center gap-3">
                    {dev.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={dev.avatarUrl}
                        alt=""
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="h-11 w-11 shrink-0 rounded-full border border-cream/15 bg-surface-soft object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-cream/15 bg-surface-soft font-[family-name:var(--font-display)] text-[13px] font-extrabold uppercase text-cream/80">
                        {dev.login.slice(0, 1)}
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="truncate font-[family-name:var(--font-display)] text-[13.5px] font-extrabold leading-tight tracking-[-0.02em] text-cream">
                        {dev.name}
                      </p>
                      <p className="mt-1 truncate font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-cream/45">
                        @{dev.login}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 flex-1 rounded-xl border border-line bg-surface-soft px-3 py-2.5">
                    <p className="font-mono text-[8.5px] font-bold uppercase tracking-[0.16em] text-cream/35">
                      Popular repo
                    </p>
                    {dev.popularRepo ? (
                      <>
                        <p className="mt-1 truncate font-mono text-[11px] font-bold text-cream/85">
                          {dev.popularRepo.name}
                        </p>
                        {dev.popularRepo.description && (
                          <p className="mt-1.5 line-clamp-2 text-[11.5px] leading-relaxed text-cream/50">
                            {dev.popularRepo.description}
                          </p>
                        )}
                      </>
                    ) : (
                      <p className="mt-1 font-mono text-[11px] font-bold text-cream/45">—</p>
                    )}
                  </div>

                  <Link
                    href={`/wrapped/${encodeURIComponent(dev.login)}`}
                    className="mt-auto inline-flex items-center gap-1.5 pt-4 font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-lime transition-colors hover:text-cream"
                  >
                    Rewind their year <ArrowUpRight className="h-3 w-3" />
                  </Link>
                </article>
              ))}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <p className="font-mono text-[9.5px] font-bold uppercase tracking-[0.14em] text-cream/35">
            Live from github.com/trending/developers
          </p>
          <a
            href="https://github.com/trending/developers"
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-cream/60 underline decoration-white/25 underline-offset-4 transition hover:text-lime"
          >
            Full list on GitHub <ArrowUpRight className="h-3 w-3" />
          </a>
        </div>
      </div>
    </section>
  );
}
