/** The mark: three nodes, one link checked. Monochrome so it works anywhere. */
export function LogoMark({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M6 17 L12 6.5 L18 17" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="12" cy="6.5" r="2.6" fill="currentColor" />
      <circle cx="6" cy="17" r="2.6" fill="currentColor" />
      <circle cx="18" cy="17" r="2.6" fill="var(--background)" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

export const TAGLINE = "Academic peer review";

/**
 * The wordmark. "inline" puts the subtitle beside the name (site header),
 * "stacked" puts it underneath (dashboard sidebar); "none" shows the name only.
 */
export function Logo({ href = "/", tagline = "none" }: { href?: string; tagline?: "none" | "inline" | "stacked" }) {
  return (
    <a href={href} className="inline-flex items-center gap-2 font-semibold tracking-tight" aria-label={`Fair Reviewer, ${TAGLINE.toLowerCase()}`}>
      <LogoMark />
      {tagline === "stacked" ? (
        <span className="flex flex-col leading-tight">
          <span>Fair Reviewer</span>
          <span className="text-[11px] font-normal tracking-normal text-muted-foreground">{TAGLINE}</span>
        </span>
      ) : (
        <span className="flex items-baseline gap-2">
          <span>Fair Reviewer</span>
          {tagline === "inline" && (
            <span className="hidden border-l pl-2 text-[13px] font-normal tracking-normal text-muted-foreground sm:inline">{TAGLINE}</span>
          )}
        </span>
      )}
    </a>
  );
}
