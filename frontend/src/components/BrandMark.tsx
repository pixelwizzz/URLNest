/**
 * Shared URLNest geometric transit-node emblem used in the navigation rail and auth headers.
 */

/** Props accepted by BrandMark. */
interface BrandMarkProps {
  readonly size?: number;
}

/** Renders the URLNest geometric node emblem. */
export function BrandMark({ size = 26 }: BrandMarkProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="5" fill="var(--accent-fill)" />
      <path
        d="M6 22L14 10h4l8 12"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="16" cy="10" r="2.7" fill="#FFFFFF" />
    </svg>
  );
}
