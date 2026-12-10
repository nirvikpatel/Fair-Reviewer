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

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <a href={href} className="inline-flex items-center gap-2 font-semibold tracking-tight">
      <LogoMark />
      <span>Fair Reviewer</span>
    </a>
  );
}
