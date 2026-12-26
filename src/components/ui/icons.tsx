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

/** Lune en mode clair, soleil en mode sombre : l'une se couche pendant que l'autre se lève. */
export function ThemeIcon({ className = "size-5" }: { className?: string }) {
  const move =
    "origin-center transition-transform duration-500 ease-out motion-reduce:transition-none";
  return (
    <svg {...line} className={className}>
      <path
        d="M20.6 14.3A8.9 8.9 0 1 1 9.7 3.4a7.1 7.1 0 0 0 10.9 10.9Z"
        className={`${move} dark:scale-0 dark:rotate-90`}
      />
      <g className={`${move} scale-0 -rotate-90 dark:scale-100 dark:rotate-0`}>
        <circle cx="12" cy="12" r="4.25" />
        <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
      </g>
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
