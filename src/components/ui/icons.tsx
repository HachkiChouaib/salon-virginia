const line = {
  "aria-hidden": true,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.75,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

/** Globe dont les méridiens tournent quand le bouton qui le contient est ouvert. */
export function GlobeIcon({ className = "size-5" }: { className?: string }) {
  const meridian = "origin-center transition-transform duration-500 ease-out";
  return (
    <svg {...line} className={className}>
      <circle cx="12" cy="12" r="9.25" />
      <path d="M3.6 8.75h16.8M3.6 15.25h16.8" />
      <ellipse
        cx="12"
        cy="12"
        rx="4.25"
        ry="9.25"
        vectorEffect="non-scaling-stroke"
        className={`${meridian} group-aria-expanded:scale-x-[-1.6]`}
      />
    </svg>
  );
}

export function InstagramIcon({ className = "size-5" }: { className?: string }) {
  return (
    <svg {...line} className={className}>
      <rect x="2.75" y="2.75" width="18.5" height="18.5" rx="5.5" />
      <circle cx="12" cy="12" r="4.25" />
      <circle cx="17.25" cy="6.75" r="0.6" fill="currentColor" />
    </svg>
  );
}
