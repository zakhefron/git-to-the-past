import Link from "next/link";
import { currentYear } from "@/types/wrapped";

/**
 * The GitToThePast monogram: "GTTP" — an orange "G" and pale-grey "TTP" sitting on a
 * charcoal tile. engine/rendering/yearMark.ts draws the same two letters on
 * canvas, so the site logo, the video watermark and the closing card match.
 */
/**
 * The GitToThePast monogram: "GTTP" set in the same Unbounded display face as
 * the wordmark, one cap height for every letter, spread across the tile.
 */
export function YearGlyph({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={className}>
      <text
        x="32"
        y="32"
        textAnchor="middle"
        dominantBaseline="central"
        fontFamily="'Unbounded Variable', Unbounded, system-ui, sans-serif"
        fontWeight="800"
        fontSize="19.5"
        letterSpacing="-0.03em"
      >
        <tspan fill="#FF7A1F">G</tspan>
        <tspan fill="#D9DDE4">TTP</tspan>
      </text>
    </svg>
  );
}

/** Rounded charcoal tile holding the GTTP monogram. */
export function YearMark({ className = "h-9 w-9", glyphClassName = "h-[70%] w-[70%]" }: { className?: string; glyphClassName?: string }) {
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-[clamp(6px,28%,12px)] bg-[#262A33] shadow-[inset_0_0_0_1px_rgba(217,221,228,0.16),0_8px_22px_-12px_rgba(255,122,31,0.65)] ${className}`}
    >
      <YearGlyph className={glyphClassName} />
    </span>
  );
}

export function Brand({
  href = "/",
  compact = false,
  className = "",
}: {
  href?: string;
  compact?: boolean;
  className?: string;
}) {
  const year = currentYear();
  return (
    <Link
      href={href}
      className={`group inline-flex shrink-0 items-center gap-2.5 text-cream ${className}`}
      aria-label="GitToThePast home"
    >
      <YearMark className="h-9 w-9 transition-transform duration-300 group-hover:-rotate-6" />
      <span className="flex items-baseline gap-1.5">
        <span className="font-[family-name:var(--font-display)] text-[1.02rem] font-extrabold leading-none tracking-[-0.035em] text-cream">
          Git<span className="text-brand">ToThePast</span>
        </span>
        {!compact && (
          <span className="font-mono text-[9px] font-bold uppercase tracking-[0.2em] text-cream/45">
            {year}
          </span>
        )}
      </span>
    </Link>
  );
}

/** A chunky 4-point spark used as a graphic separator. */
export function Spark({ className = "h-3 w-3" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="currentColor">
      <path d="M12 0c.9 7.2 4.8 11.1 12 12-7.2.9-11.1 4.8-12 12-.9-7.2-4.8-11.1-12-12C7.2 11.1 11.1 7.2 12 0Z" />
    </svg>
  );
}

/** Arrow used for links and CTAs. */
export function ArrowUpRight({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M6 18 18 6M8 6h10v10" />
    </svg>
  );
}
