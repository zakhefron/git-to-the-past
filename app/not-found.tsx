import Link from "next/link";
import { Brand } from "@/components/Brand";
import { ThemeToggle } from "@/components/ThemeToggle";

export default function NotFound() {
  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden bg-abyss px-6 py-20 text-cream">
      <div className="absolute right-5 top-5 z-10">
        <ThemeToggle />
      </div>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="aurora absolute inset-0 opacity-80" />
        <div className="grid-dark absolute inset-0 [mask-image:radial-gradient(ellipse_70%_70%_at_50%_50%,black,transparent_90%)]" />
        <div className="stars absolute inset-0 opacity-60" />
      </div>
      <div className="glass-strong relative w-full max-w-lg rounded-[2.2rem] p-8 text-center sm:p-10">
        <Brand className="justify-center" />
        <p className="text-gradient text-glow mt-8 font-[family-name:var(--font-display)] text-[5rem] font-extrabold leading-[0.82] tracking-[-0.05em]">
          404.
        </p>
        <p className="serif mt-3 text-[1.7rem] italic leading-tight text-cream">
          This page isn't part of the story.
        </p>
        <p className="mx-auto mt-3 max-w-sm text-[14px] leading-relaxed text-cream/55">
          The link may be old, or the handle has a typo in it. Either way, your year in code is still one tap away.
        </p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-2.5">
          <Link href="/" className="b-btn b-btn-acid h-11 px-5">
            Back to the start
          </Link>
          <Link href="/wrapped/sample" className="b-btn h-11 px-5">
            Watch the sample
          </Link>
        </div>
      </div>
    </main>
  );
}
