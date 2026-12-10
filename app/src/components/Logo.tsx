export function Logo({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id="logo-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#818cf8" />
          <stop offset="1" stopColor="#34d399" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="#111a30" stroke="rgba(255,255,255,0.08)" />
      <path d="M18 44 L32 20 L46 44 Z" fill="none" stroke="url(#logo-g)" strokeWidth="3.5" strokeLinejoin="round" />
      <circle cx="32" cy="20" r="6" fill="#818cf8" />
      <circle cx="18" cy="44" r="6" fill="#34d399" />
      <circle cx="46" cy="44" r="6" fill="#f472b6" />
    </svg>
  );
}
