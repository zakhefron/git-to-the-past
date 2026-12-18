"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Brand, YearMark, Spark, ArrowUpRight } from "@/components/Brand";
import { ThemeToggle } from "@/components/ThemeToggle";
import { currentYear } from "@/types/wrapped";
import { ParticleField } from "./ParticleField";
import { HeroPreview } from "./HeroPreview";
import { TrendingDevelopers } from "./TrendingDevelopers";
import { RewindForm, ArrowRight } from "./RewindForm";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { SCENE_META } from "@/engine/scenes";
import { THEME_MAP } from "@/themes";

const NAV_LINKS = [
  { href: "#how", label: "How it works" },
  { href: "#chapters", label: "Chapters" },
  { href: "#trending", label: "Trending" },
  { href: "#themes", label: "The look" },
  { href: "#privacy", label: "Privacy" },
];

const look = THEME_MAP.wrapped;

const LOOK_WORDS: Record<string, string> = {
  journey: "YEAR",
  dna: "DNA",
  projects: "BUILT",
  impact: "IMPACT",
  personality: "TRAITS",
};

const MARQUEE_ITEMS = [
  "Every commit has a story",
  "Six chapters, one cut",
  "Wrapped look",
  "Five switchable scores",
  "1080×1920 story master",
  "MP4 & WebM export",
  "Nothing leaves your browser",
];

function sceneNotes(year: number): Record<string, string> {
  return {
    opening: `Your handle, your ${year}, cut to one glowing title card.`,
    journey: "Repos created, contributions or sampled commits, stars, languages — with the source printed right on screen.",
    dna: "The primary language on each public repo, ranked, and honest about what a share actually means.",
    projects: `A poster reel of what you created in ${year} — or a quiet, honest empty state if there's nothing to show.`,
    impact: "Stars and forks as current totals. Pull requests and issues only when we can verify them.",
    personality: "A rule-based archetype with its evidence and signal scores in plain sight, not hidden behind a vibe.",
  };
}

const PRIVACY_POINTS = [
  {
    title: "No servers in the loop",
    body: "Everything runs in this tab. GitHub requests go straight from your browser to api.github.com — there is no backend of ours in between.",
  },
  {
    title: "Your video is yours",
    body: "Every frame is drawn on a canvas and encoded with WebCodecs on your device. The MP4 or WebM is assembled in memory and saved directly — nothing is rendered remotely.",
  },
];

function LockIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" />
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
    </svg>
  );
}

function GithubIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M12 .6a11.4 11.4 0 0 0-3.6 22.2c.57.1.78-.25.78-.55v-2c-3.17.7-3.84-1.36-3.84-1.36-.52-1.32-1.27-1.67-1.27-1.67-1.04-.7.08-.69.08-.69 1.15.08 1.75 1.18 1.75 1.18 1.02 1.75 2.68 1.25 3.33.95.1-.74.4-1.25.72-1.53-2.53-.29-5.2-1.27-5.2-5.64 0-1.25.45-2.26 1.18-3.06-.12-.29-.51-1.45.11-3.02 0 0 .96-.3 3.14 1.17a10.9 10.9 0 0 1 5.72 0c2.18-1.48 3.14-1.17 3.14-1.17.62 1.57.23 2.73.11 3.02.74.8 1.18 1.81 1.18 3.06 0 4.38-2.67 5.35-5.22 5.63.41.36.78 1.06.78 2.13v3.15c0 .3.2.66.79.55A11.4 11.4 0 0 0 12 .6Z" />
    </svg>
  );
}

export function Landing() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const reduced = useReducedMotion();
  const [scrolled, setScrolled] = useState(false);
  const year = currentYear();
  const notes = sceneNotes(year);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (reduced) return;
    const root = rootRef.current;
    if (!root) return;
    gsap.registerPlugin(ScrollTrigger);

    const ctx = gsap.context(() => {
      // Hero entrance.
      const tl = gsap.timeline({ defaults: { ease: "expo.out" } });
      tl.from("[data-hero-eyebrow]", { y: 18, opacity: 0, duration: 0.9 }, 0.05)
        .from("[data-hero-line]", { yPercent: 112, rotate: 1.2, duration: 1.15, stagger: 0.09 }, 0.12)
        .from("[data-hero-sub]", { y: 22, opacity: 0, duration: 0.95 }, 0.5)
        .from("[data-hero-form]", { y: 24, opacity: 0, duration: 1 }, 0.62)
        .from("[data-hero-note]", { y: 16, opacity: 0, duration: 0.8 }, 0.76)
        .from("[data-hero-stats] > *", { y: 16, opacity: 0, duration: 0.8, stagger: 0.07 }, 0.84)
        .from("[data-hero-preview]", { y: 46, opacity: 0, scale: 0.96, duration: 1.35 }, 0.3);

      // Scroll reveals.
      gsap.utils.toArray<HTMLElement>("[data-reveal]").forEach((el) => {
        gsap.fromTo(
          el,
          { y: 36, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 1,
            ease: "expo.out",
            scrollTrigger: { trigger: el, start: "top 88%", once: true },
          },
        );
      });
      gsap.utils.toArray<HTMLElement>("[data-reveal-row]").forEach((el, i) => {
        gsap.fromTo(
          el,
          { y: 26, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.9,
            delay: (i % 4) * 0.05,
            ease: "expo.out",
            scrollTrigger: { trigger: el, start: "top 90%", once: true },
          },
        );
      });
    }, root);

    return () => ctx.revert();
  }, [reduced]);

  return (
    <div ref={rootRef} className="relative overflow-x-clip text-cream">
      {/* ================================================================ NAV */}
      <header
        className={`fixed inset-x-0 top-0 z-50 transition-all duration-300 ${
          scrolled ? "border-b border-cream/10 bg-night/75 backdrop-blur-xl" : "border-b border-transparent"
        }`}
      >
        <div className="wrap flex h-[4.5rem] items-center justify-between gap-4">
          <Brand />
          <nav className="hidden items-center gap-7 md:flex" aria-label="Primary">
            {NAV_LINKS.map((l) => (
              <a
                key={l.href}
                href={l.href}
                className="link-underline font-mono text-[10.5px] font-bold uppercase tracking-[0.14em] text-cream/60 transition-colors hover:text-cream"
              >
                {l.label}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            <Link href="/wrapped/sample" className="b-btn b-btn-ink b-btn-sm hidden h-10 sm:inline-flex">
              Watch sample
              <ArrowUpRight className="h-3 w-3" />
            </Link>
            <a
              href="https://github.com/zakhefron/git-to-the-past"
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-line bg-surface-soft text-cream/80 transition-all duration-200 hover:border-lime/45 hover:text-lime sm:w-auto sm:gap-2 sm:px-4"
              aria-label="GitHub repository (opens in a new tab)"
            >
              <GithubIcon />
              <span className="hidden font-mono text-[10px] font-bold uppercase tracking-[0.12em] sm:inline">GitHub</span>
            </a>
          </div>
        </div>
      </header>

      {/* ================================================================ HERO */}
      <section className="relative isolate overflow-hidden pb-16 pt-28 sm:pt-32 lg:pb-24 lg:pt-32">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-30">
          <div className="aurora absolute inset-0" />
          <div className="grid-dark absolute inset-0 [mask-image:radial-gradient(ellipse_75%_65%_at_50%_35%,black,transparent_85%)]" />
          <div className="stars absolute inset-0 opacity-70" />
        </div>
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 -z-20 h-[62%]">
          <ParticleField className="opacity-70 [mask-image:linear-gradient(to_top,black_8%,rgba(0,0,0,0.4)_50%,transparent_94%)]" />
        </div>

        <div className="wrap relative">
          <div className="grid items-center gap-16 lg:grid-cols-[1.08fr_0.92fr] lg:gap-8 xl:gap-12">
            {/* Copy column */}
            <div className="relative">
              <h1 className="display select-none text-[clamp(2.85rem,5.1vw,4.7rem)] leading-[0.92] text-cream">
                <span className="block overflow-hidden pb-[0.05em]">
                  <span data-hero-line className="block">
                    Every commit
                  </span>
                </span>
                <span className="block overflow-hidden pb-[0.05em]">
                  <span data-hero-line className="block">
                    has a story.
                  </span>
                </span>
                <span className="-mb-2 mt-3 block overflow-hidden pb-4 sm:mt-4">
                  <span data-hero-line className="flex flex-wrap items-baseline gap-x-3 gap-y-2 sm:gap-x-4">
                    <span className="serif text-[1.04em] font-normal normal-case italic tracking-[-0.02em] text-cream/90">
                      Let&apos;s rewind
                    </span>
                    <span className="text-gradient text-glow text-[1.02em]">{year}.</span>
                  </span>
                </span>
              </h1>

              <p data-hero-sub className="mt-7 max-w-[35rem] text-[1.02rem] leading-relaxed text-cream/65 sm:text-[1.1rem]">
                Six short chapters pulled from your public GitHub work — the commits, the languages, the things you
                actually shipped — set to five switchable scores. Watch it full screen, then keep the MP4 or WebM, share
                the link, or embed the player. No account, no upload, no render queue.
              </p>

              <div data-hero-form className="mt-9 max-w-[37rem]">
                <RewindForm />
              </div>

              <p data-hero-note className="mt-6 flex max-w-[35rem] items-start gap-3 text-[13px] font-medium leading-relaxed text-cream/55">
                <span className="mt-px grid h-6 w-6 shrink-0 place-items-center rounded-full border border-lime/30 bg-lime/10 text-lime">
                  <LockIcon />
                </span>
                <span>
                  Your GitHub data is processed directly in your browser. Your video is generated on your device. Nothing
                  is uploaded to our servers.
                </span>
              </p>

              <div data-hero-stats className="mt-10 grid max-w-[39rem] grid-cols-2 gap-2.5 sm:grid-cols-4">
                {[
                  ["06", "chapters", "from-lime/20 to-lime/[0.04] text-lime border-lime/25"],
                  ["06", "Wrapped styles", "from-pink/25 to-pink/[0.04] text-pink/80 border-pink/35"],
                  ["30", "fps canvas", "from-coral/20 to-coral/[0.04] text-coral-ink border-coral/30"],
                  ["100%", "on-device", "from-mint/20 to-mint/[0.04] text-mint border-mint/25"],
                ].map(([n, l, tone]) => (
                  <div
                    key={l}
                    className={`rounded-2xl border bg-gradient-to-b px-3.5 py-3 backdrop-blur-md ${tone}`}
                  >
                    <p className="font-[family-name:var(--font-display)] text-[1.65rem] font-extrabold leading-none tracking-[-0.04em]">
                      {n}
                    </p>
                    <p className="mt-1.5 font-mono text-[9px] font-bold uppercase tracking-[0.14em] opacity-75">{l}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Preview column */}
            <div data-hero-preview className="relative isolate lg:pl-4">
              <HeroPreview />
              <div className="mt-9 flex flex-col items-center gap-3">
                <Link href="/wrapped/sample" className="b-btn b-btn-cream btn-lg h-12 rounded-full">
                  <span className="grid h-6 w-6 place-items-center rounded-full bg-ink text-lime">
                    <svg viewBox="0 0 24 24" className="ml-px h-3 w-3 fill-current" aria-hidden="true">
                      <path d="M7 4.5v15l12-7.5-12-7.5Z" />
                    </svg>
                  </span>
                  Watch the full sample story
                </Link>
                <p className="text-center font-mono text-[9.5px] font-bold uppercase tracking-[0.16em] text-cream/40">
                  Rendered live above — opens full screen like a story
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================ MARQUEE */}
      <section aria-hidden="true" className="relative overflow-hidden border-y border-cream/10 bg-gradient-to-r from-lime/[0.08] via-violet/[0.1] to-coral/[0.08] py-4">
        <div className="flex w-max animate-marquee items-center gap-8 whitespace-nowrap will-change-transform">
          {[0, 1].map((dup) => (
            <div key={dup} className="flex items-center gap-8">
              {MARQUEE_ITEMS.map((item) => (
                <span key={item} className="flex items-center gap-8">
                  <span className="font-[family-name:var(--font-display)] text-[1.1rem] font-extrabold uppercase tracking-[-0.02em] text-cream/85 sm:text-[1.25rem]">
                    {item}
                  </span>
                  <Spark className="h-3.5 w-3.5 shrink-0 text-lime" />
                </span>
              ))}
            </div>
          ))}
        </div>
      </section>

      {/* ================================================================ TRENDING */}
      <TrendingDevelopers />

      {/* ================================================================ HOW IT WORKS */}
      <section id="how" className="relative py-20 sm:py-28">
        <div aria-hidden="true" className="pointer-events-none absolute left-0 top-1/3 -z-10 h-96 w-96 rounded-full bg-violet/15 blur-[120px]" />
        <div className="wrap">
          <div className="grid gap-12 lg:grid-cols-[0.92fr_1.08fr] lg:gap-16 xl:gap-24">
            <div data-reveal className="max-w-xl">
              <h2 className="mt-6 font-[family-name:var(--font-display)] text-[clamp(2.2rem,4.3vw,3.8rem)] font-extrabold leading-[0.95] tracking-[-0.035em] text-cream">
                From public commits
                <br />
                <span className="serif font-normal normal-case italic tracking-[-0.02em] text-gradient">
                  to a full-screen story.
                </span>
              </h2>
              <p className="mt-6 max-w-md text-[15.5px] leading-relaxed text-cream/60">
                No sign-up, no queue, no render farm — and nothing to configure. Type a handle and GitToThePast reads what
                GitHub already says about your public work in {year}, then opens a story you can tap through and keep.
              </p>

              <div className="glass mt-9 rounded-3xl p-5 sm:p-6">
                <div className="mb-5 flex items-center justify-between gap-3">
                  <p className="font-mono text-[10.5px] font-bold uppercase tracking-[0.18em] text-cream/80">
                    The honesty ledger
                  </p>
                  <span className="chip chip-gold">Receipts</span>
                </div>
                <ul className="space-y-3.5 text-sm">
                  <li className="flex items-start gap-3">
                    <span className="chip chip-lime mt-0.5 shrink-0">Verified</span>
                    <span className="text-[13.5px] leading-snug text-cream/65">
                      Counted directly by GitHub — repo dates, stars, forks, languages.
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="chip chip-gold mt-0.5 shrink-0">Sampled</span>
                    <span className="text-[13.5px] leading-snug text-cream/65">
                      Read from a documented slice, labeled as sampled on screen.
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="chip mt-0.5 shrink-0">Unavailable</span>
                    <span className="text-[13.5px] leading-snug text-cream/65">
                      Shown as a dash and an explanation. Never guessed, never invented.
                    </span>
                  </li>
                </ul>
              </div>
            </div>

            <ol className="relative space-y-4">
              {[
                {
                  n: "01",
                  t: "Enter a handle",
                  d: "Type any public GitHub username. We skip the dashboard and open the full-screen story player straight away. Add a token later only if you want verified contribution totals and PR/issue counts.",
                  tag: "Opens full screen",
                  tone: "from-lime to-mint text-ink",
                },
                {
                  n: "02",
                  t: "We read the receipts",
                  d: `Public profile, owned repos, languages, stars and dates come straight from GitHub's REST API. Date filters keep it honest: January 1 – December 31, ${year}. Every number prints its source.`,
                  tag: "Shows its sources",
                  tone: "from-coral to-gold text-ink",
                },
                {
                  n: "03",
                  t: "Watch, tap, download",
                  d: "It autoplays with sound; tap the sides to skip a chapter. When it ends, save a real MP4 or WebM at 1080×1920, share the link, or embed the player on your own page. No editor, no setup.",
                  tag: "Yours to keep",
                  tone: "from-violet to-[#a99cff] text-white",
                },
              ].map((step) => (
                <li
                  key={step.n}
                  data-reveal
                  className="glass group relative flex flex-col gap-5 rounded-3xl p-5 transition-all duration-300 hover:-translate-y-1 hover:border-lime/30 sm:flex-row sm:items-start sm:p-6"
                >
                  <span
                    className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br font-[family-name:var(--font-display)] text-[1.35rem] font-extrabold leading-none tracking-[-0.04em] ${step.tone}`}
                  >
                    {step.n}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-[family-name:var(--font-display)] text-[1.2rem] font-extrabold leading-tight tracking-[-0.03em] text-cream">
                        {step.t}
                      </h3>
                      <span className="chip">{step.tag}</span>
                    </div>
                    <p className="mt-3 text-[14px] leading-relaxed text-cream/60">{step.d}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* ================================================================ CHAPTERS */}
      <section id="chapters" className="relative py-16 sm:py-24">
        <div className="wrap">
          <div data-reveal className="mb-10 flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
            <div>
              <h2 className="mt-6 font-[family-name:var(--font-display)] text-[clamp(2.2rem,4.3vw,3.8rem)] font-extrabold leading-[0.95] tracking-[-0.035em] text-cream">
                One year.{" "}
                <span className="serif font-normal normal-case italic tracking-[-0.02em] text-gradient">
                  Directed as a story.
                </span>
              </h2>
            </div>
            <p className="max-w-sm text-[15px] leading-relaxed text-cream/55">
              Every chapter gets its own Wrapped sheet, signature background motif and one clear focal idea, then a
              clean vertical push into the next. Timed, scored and cut before you get here.
            </p>
          </div>

          <div
            data-reveal
            className="glass-strong overflow-hidden rounded-[2rem] p-1.5 sm:p-2"
          >
            <div className="flex items-center justify-between gap-4 px-5 pb-3 pt-4 font-mono text-[9.5px] font-bold uppercase tracking-[0.18em] text-cream/40 sm:px-7">
              <span>Cut list — six chapters</span>
              <span className="hidden sm:inline">Default timing</span>
            </div>
            <div className="overflow-hidden rounded-[1.6rem] border border-line bg-abyss/70">
              {SCENE_META.map((scene) => {
                const sheet = look.screens[scene.id];
                return (
                  <div
                    key={scene.id}
                    data-reveal-row
                    className="group grid grid-cols-[2.8rem_1fr] items-start gap-x-4 gap-y-2 border-t border-line px-4 py-5 transition-colors duration-300 first:border-t-0 hover:bg-surface-soft sm:grid-cols-[4.2rem_1.05fr_1fr_auto] sm:items-center sm:gap-x-7 sm:px-7 sm:py-6"
                  >
                    <span
                      className="font-[family-name:var(--font-display)] pt-0.5 text-[1.5rem] font-extrabold leading-none tracking-[-0.04em] transition-colors duration-300 sm:text-[2rem]"
                      style={{ color: sheet.accent }}
                    >
                      {String(scene.index).padStart(2, "0")}
                    </span>
                    <div>
                      <h3 className="font-[family-name:var(--font-display)] text-[clamp(1.25rem,2.2vw,1.95rem)] font-extrabold leading-[1.02] tracking-[-0.03em] text-cream">
                        {scene.title}
                      </h3>
                      <p className="serif mt-1.5 text-[1.05rem] italic text-cream/60 sm:hidden">
                        {scene.description}
                      </p>
                    </div>
                    <p className="serif hidden text-[1.15rem] italic leading-snug text-cream/70 sm:block">
                      {scene.description}
                    </p>
                    <p className="col-start-2 text-[13px] leading-relaxed text-cream/45 sm:col-start-3 sm:max-w-[25rem]">
                      {notes[scene.id]}
                    </p>
                    <span className="mono hidden shrink-0 rounded-full border border-cream/15 px-2.5 py-1 text-[10px] font-bold text-cream/60 sm:inline-block">
                      {scene.defaultDuration.toFixed(1)}s
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================ THE LOOK */}
      <section id="themes" className="relative py-16 sm:py-24">
        <div aria-hidden="true" className="pointer-events-none absolute right-0 top-1/4 -z-10 h-[28rem] w-[28rem] rounded-full bg-violet/15 blur-[140px]" />
        <div className="wrap">
          <div data-reveal className="mb-10 max-w-2xl">
            <h2 className="mt-6 font-[family-name:var(--font-display)] text-[clamp(2.2rem,4.3vw,3.8rem)] font-extrabold leading-[0.95] tracking-[-0.035em] text-cream">
              Your{" "}
              <span className="serif font-normal normal-case italic tracking-[-0.02em] text-gradient">
                Journey
              </span>
            </h2>
            <p className="mt-5 max-w-2xl text-[15.5px] leading-relaxed text-cream/60">
              Every slide wears its own Wrapped style: pink rings, blue ribbons, a language diamond, card-pack posters,
              green stat stages and checkerboard traits — one clear idea per chapter. You can pick from five
              switchable scores. Nothing to configure — watch it, keep it.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {SCENE_META.map((meta, i) => {
              const sheet = look.screens[meta.id];
              const word = meta.id === "opening" ? String(year) : (LOOK_WORDS[meta.id] ?? meta.shortTitle.split(" ")[0]?.toUpperCase());
              return (
                <article
                  key={meta.id}
                  data-reveal-row
                  className="glass group relative flex flex-col rounded-[1.9rem] p-2.5 transition-all duration-300 hover:-translate-y-1.5 hover:border-cream/25"
                >
                  <div
                    className="relative aspect-[4/5] overflow-hidden rounded-[1.45rem] border border-cream/10"
                    style={{
                      background: `linear-gradient(155deg, ${sheet.bg} 0%, ${sheet.bg} 48%, ${sheet.bg2} 100%)`,
                      color: sheet.fg,
                    }}
                  >
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background: `radial-gradient(72% 58% at 82% 14%, ${sheet.glow}cc, transparent 70%), radial-gradient(50% 46% at 6% 92%, ${sheet.accent}26, transparent 72%)`,
                      }}
                    />
                    <div className="relative flex items-center justify-between px-4 pt-4 font-mono text-[8px] font-bold uppercase tracking-[0.16em]">
                      <span className="inline-flex items-center gap-1.5" style={{ color: sheet.fg }}>
                        <YearMark className="h-4 w-4 rounded-[5px]" glyphClassName="h-2.5 w-2.5" />
                        <span className="normal-case">GitToThePast</span>
                      </span>
                      <span style={{ color: sheet.fg, opacity: 0.6 }}>
                        0{meta.index} / 06
                      </span>
                    </div>
                    <div className="relative flex h-[calc(100%-2.3rem)] flex-col justify-between px-4 pb-4 pt-3">
                      <p
                        className="font-[family-name:var(--font-display)] text-[clamp(2rem,4.4vw,2.9rem)] font-extrabold leading-[0.86] tracking-[-0.05em]"
                        style={{ color: sheet.fg, textShadow: `0 0 36px ${sheet.glow}aa` }}
                      >
                        {word}
                      </p>
                      <div className="flex items-end justify-between gap-2">
                        <div>
                          <span
                            className="inline-block rounded-full px-2.5 py-1 font-mono text-[8px] font-bold uppercase tracking-[0.12em]"
                            style={{
                              background: `linear-gradient(135deg, ${sheet.accent}, ${sheet.accent2})`,
                              color: sheet.onAccent,
                            }}
                          >
                            {meta.shortTitle}
                          </span>
                          <p
                            className="mt-2 font-mono text-[8px] uppercase tracking-[0.14em]"
                            style={{ color: sheet.fg, opacity: 0.65 }}
                          >
                            {year} edition
                          </p>
                        </div>
                        <span
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl font-mono text-[10px] font-extrabold"
                          style={{
                            background: "rgba(5,6,15,0.32)",
                            color: sheet.fg,
                            boxShadow: `inset 0 0 0 1px ${sheet.fg}33`,
                          }}
                        >
                          {String(meta.index).padStart(2, "0")}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-1 flex-col px-2.5 pb-2.5 pt-4">
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="font-[family-name:var(--font-display)] text-[1.05rem] font-extrabold leading-tight tracking-[-0.03em] text-cream">
                        {meta.title}
                      </h3>
                      <span className="font-mono text-[9.5px] font-bold uppercase tracking-[0.12em] text-cream/40">
                        {meta.defaultDuration.toFixed(1)}s
                      </span>
                    </div>
                    <p className="mt-2.5 text-[12.5px] leading-relaxed text-cream/55">{notes[meta.id]}</p>
                    <div className="mt-4 flex items-center gap-1.5 border-t border-cream/10 pt-3.5" aria-hidden="true">
                      {[sheet.bg, sheet.glow, sheet.fg, sheet.accent, sheet.accent2].map((c, si) => (
                        <span
                          key={`${si}-${c}`}
                          className="h-2.5 w-2.5 rounded-full ring-1 ring-white/15"
                          style={{ background: c }}
                        />
                      ))}
                      <span className="ml-auto font-mono text-[9px] font-bold uppercase tracking-[0.14em] text-cream/35">
                        Ch. 0{i + 1}
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}

          </div>
        </div>
      </section>

      {/* ================================================================ PRIVACY */}
      <section id="privacy" className="relative overflow-hidden border-y border-cream/10 py-20 sm:py-28">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-20 bg-abyss" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
          <div className="aurora absolute inset-0 opacity-70" />
          <div className="grid-dark absolute inset-0 [mask-image:radial-gradient(ellipse_70%_70%_at_50%_50%,black,transparent_90%)]" />
        </div>
        <div className="wrap relative">
          <div data-reveal>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <span className="chip chip-lime px-3.5 py-2">No uploads · No render farm</span>
            </div>
            <p className="mt-9 max-w-5xl font-[family-name:var(--font-serif)] text-[clamp(1.9rem,4.3vw,3.8rem)] leading-[1.08] tracking-[-0.015em] text-cream">
              Your GitHub data is processed{" "}
              <span className="italic text-gradient">directly in your browser.</span> Your video is generated{" "}
              <span className="italic text-gradient">on your device.</span> Nothing is uploaded to our servers.
            </p>
          </div>

          <div className="mt-12 grid gap-4 border-t border-cream/10 pt-10 md:grid-cols-2">
            {PRIVACY_POINTS.map((p, i) => (
              <div
                key={p.title}
                data-reveal
                className="glass rounded-3xl p-5 transition-colors duration-300 hover:border-lime/30 sm:p-6"
              >
                <span className="grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-lime to-mint font-[family-name:var(--font-display)] text-[1rem] font-extrabold text-ink">
                  0{i + 1}
                </span>
                <h3 className="mt-5 text-[1.05rem] font-bold tracking-[-0.01em] text-cream">{p.title}</h3>
                <p className="mt-2.5 text-[13.5px] leading-relaxed text-cream/55">{p.body}</p>
              </div>
            ))}
          </div>

          <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-cream/10 pt-7 font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-cream/55">
            <span className="inline-flex items-center gap-2">
              <LockIcon className="h-4 w-4 text-lime" /> TLS straight to api.github.com
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-lime" /> No analytics scripts, no ad pixels
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-coral" /> Fictional demo data for @sample
            </span>
          </div>
        </div>
      </section>

      {/* ================================================================ FINAL CTA */}
      <section className="relative overflow-hidden py-16 sm:py-24">
        <div className="wrap">
          <div data-reveal className="glass-strong relative overflow-hidden rounded-[2.6rem] px-6 py-14 sm:px-10 sm:py-20">
            <div aria-hidden="true" className="pointer-events-none absolute inset-0">
              <div className="aurora absolute inset-0 opacity-90" />
              <div className="stars absolute inset-0 opacity-60" />
              <div className="absolute -left-24 -top-24 h-72 w-72 rounded-full bg-lime/15 blur-[100px]" />
              <div className="absolute -bottom-28 -right-16 h-80 w-80 rounded-full bg-coral/20 blur-[110px]" />
            </div>
            <div className="relative mx-auto max-w-4xl text-center">
              <h2 className="mt-7 font-[family-name:var(--font-display)] text-[clamp(2.4rem,6.6vw,5.7rem)] font-extrabold leading-[0.92] tracking-[-0.04em] text-cream">
                Your year deserves
                <br />
                <span className="serif font-normal normal-case italic tracking-[-0.02em] text-gradient text-glow">
                  a better story.
                </span>
              </h2>
              <p className="mx-auto mt-7 max-w-xl text-[15.5px] leading-relaxed text-cream/60">
                Type a GitHub handle and your {year} in public code opens full screen — six chapters, a switchable score
                and a file you can download, share or embed. Built entirely on your device.
              </p>
              <div className="mx-auto mt-9 max-w-[35rem] text-left">
                <RewindForm size="compact" />
              </div>
              <p className="mt-7 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-cream/45">
                Free · No account · No upload · Autoplays full screen · MP4 &amp; WebM
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================ FOOTER */}
      <footer className="border-t border-line bg-abyss">
        <div className="wrap flex flex-col gap-8 py-10 sm:flex-row sm:items-start sm:justify-between sm:py-12">
          <div>
            <Brand />
            <p className="mt-4 max-w-xs text-[13px] leading-relaxed text-cream/50">
              Every commit has a story. A full-screen, Wrapped-style recap of your year in code — scored and rendered
              right here in your browser.
            </p>
          </div>
          <div className="flex flex-col gap-4 sm:items-end">
            <div className="flex flex-wrap gap-x-6 gap-y-2 font-mono text-[10.5px] font-bold uppercase tracking-[0.12em] text-cream/55">
              <a href="#how" className="transition-colors hover:text-lime">How it works</a>
              <a href="#chapters" className="transition-colors hover:text-lime">Chapters</a>
              <a href="#trending" className="transition-colors hover:text-lime">Trending</a>
              <a href="#themes" className="transition-colors hover:text-lime">The look</a>
              <a href="#privacy" className="transition-colors hover:text-lime">Privacy</a>
              <Link href="/wrapped/sample" className="inline-flex items-center gap-1.5 text-lime hover:underline">
                Sample story <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <a
                href="https://github.com/zakhefron/git-to-the-past"
                target="_blank"
                rel="noreferrer noopener"
                className="transition-colors hover:text-lime"
              >
                GitHub
              </a>
            </div>
            <p className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-cream/30">
              Next.js · Canvas · WebCodecs · Mediabunny · GSAP · Three.js · Web Audio
            </p>
            <p className="max-w-md text-[11.5px] leading-relaxed text-cream/35 sm:text-right">
              GitToThePast isn&apos;t affiliated with or endorsed by GitHub, Inc. Public data stays public — we just direct it.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
