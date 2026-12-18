/**
 * Git commit-graph loader. Branch rails with commits landing one after another
 * — used everywhere the video or its data is still being prepared.
 */
export function GitGraphLoader({
  label,
  detail,
  progress,
  compact = false,
  tone = "theme",
  className = "",
}: {
  label?: string;
  detail?: string;
  /** 0..1 when a real progress value is available. */
  progress?: number;
  compact?: boolean;
  /** "theme" follows the page colours; "dark" is for the video stage. */
  tone?: "theme" | "dark";
  className?: string;
}) {
  const pct = typeof progress === "number" ? Math.max(0, Math.min(1, progress)) : null;
  const nodes: Array<{ x: number; y: number; hot?: boolean; delay: number }> = [
    { x: 20, y: 52, delay: 0 },
    { x: 74, y: 52, delay: 0.24 },
    { x: 88, y: 24, hot: true, delay: 0.46 },
    { x: 126, y: 24, hot: true, delay: 0.68 },
    { x: 112, y: 80, delay: 0.5 },
    { x: 148, y: 80, delay: 0.72 },
    { x: 128, y: 52, delay: 0.92 },
    { x: 182, y: 52, delay: 1.16 },
    { x: 222, y: 52, hot: true, delay: 1.38 },
  ];

  return (
    <div
      role="status"
      aria-live="polite"
      className={`git-loader ${tone === "dark" ? "git-loader--dark" : ""} ${className}`}
    >
      <svg
        viewBox="0 0 240 104"
        aria-hidden="true"
        className={`git-loader__graph ${compact ? "h-[58px] w-[134px]" : "h-[92px] w-[212px]"}`}
      >
        {/* Rails */}
        <g className="gg-track">
          <path d="M20 52H222" />
          <path d="M44 52C60 52 60 24 88 24H128C152 24 154 52 182 52" />
          <path d="M92 52C106 52 108 80 128 80H148C162 80 166 52 182 52" />
        </g>
        {/* Moving commits along each rail */}
        <g className="gg-flow">
          <path d="M20 52H222" />
          <path d="M44 52C60 52 60 24 88 24H128C152 24 154 52 182 52" />
          <path d="M92 52C106 52 108 80 128 80H148C162 80 166 52 182 52" />
        </g>
        {/* Commit nodes */}
        {nodes.map((n, i) => (
          <g key={i} style={{ animationDelay: `${n.delay}s` }} className={`gg-node ${n.hot ? "gg-node--hot" : ""}`}>
            {n.hot && <circle cx={n.x} cy={n.y} r="9.5" className="gg-halo" />}
            <circle cx={n.x} cy={n.y} r="5" />
          </g>
        ))}
        {/* Branch labels */}
        <g className="gg-label">
          <text x="86" y="12">feature</text>
          <text x="150" y="100">fix</text>
        </g>
      </svg>

      {(label || detail) && (
        <div className={compact ? "mt-2 text-center" : "mt-3 text-center"}>
          {label && (
            <p
              className={`font-mono font-bold uppercase text-cream/85 ${
                compact ? "text-[8.5px] tracking-[0.16em]" : "text-[10px] tracking-[0.18em]"
              }`}
            >
              {label}
            </p>
          )}
          {detail && (
            <p className={`mx-auto mt-1.5 max-w-sm leading-relaxed text-cream/50 ${compact ? "text-[10.5px]" : "text-[12.5px]"}`}>
              {detail}
            </p>
          )}
        </div>
      )}

      {pct !== null && (
        <div className="mt-4 w-full">
          <div className="h-1.5 overflow-hidden rounded-full bg-cream/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#FF7A1F] to-[#FFB46B] transition-[width] duration-500 ease-out"
              style={{ width: `${Math.max(6, Math.round(pct * 100))}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
