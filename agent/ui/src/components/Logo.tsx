export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true" className="shrink-0 block">
      <rect width="64" height="64" rx="12" fill="var(--logo-bg)" />
      <rect x="11" y="9" width="11.5" height="46" fill="var(--logo-stem)" />
      <polygon points="38.5,9 53,9 22.5,39.5 22.5,25" fill="var(--accent)" />
      <polygon points="30,32 53,55 38.5,55 22.75,39.25" fill="var(--marigold)" />
      <circle cx="40.5" cy="32" r="4" fill="var(--coral)" />
    </svg>
  );
}
