/** Grande mèche dessinée, reprise des visuels du salon. Elle donne au verre quelque chose à flouter. */
const strands = [
  { y: 0, width: 70, fill: "var(--color-rose-light)" },
  { y: 62, width: 34, fill: "var(--color-rose)" },
  { y: 104, width: 96, fill: "var(--color-rose-accent)" },
  { y: 196, width: 26, fill: "var(--color-rose-light)" },
  { y: 226, width: 74, fill: "var(--color-rose)" },
  { y: 306, width: 44, fill: "var(--color-rose-accent)" },
];

export function HairStrands({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 1200 640"
      preserveAspectRatio="xMidYMid slice"
      className={`pointer-events-none absolute ${className}`}
    >
      {strands.map(({ y, width, fill }) => (
        <path
          key={y}
          fill={fill}
          d={`M-60 ${y - 60}C240 ${y + 330} 700 ${y + 330} 1260 ${y * 0.3}C700 ${y + 330 + width} 240 ${y + 330 + width} -60 ${y - 60}Z`}
        />
      ))}
    </svg>
  );
}
