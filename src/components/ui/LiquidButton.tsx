"use client";

import type { ComponentProps } from "react";
import { drop } from "@/lib/drop";

type Props = { tone?: "rose" | "clear" } & (
  ({ href: string } & ComponentProps<"a">) | ({ href?: undefined } & ComponentProps<"button">)
);

/** Bouton en verre. Avec `href` c'est un lien, sinon un vrai bouton. */
export function LiquidButton({ tone = "rose", className = "", ...props }: Props) {
  const classes = `glass ${tone === "rose" ? "glass-rose" : ""} inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 py-3 text-center text-[0.9375rem] leading-tight font-semibold whitespace-nowrap touch-manipulation select-none disabled:opacity-60 ${className}`;

  return props.href === undefined ? (
    <button className={classes} onPointerDown={drop} {...props} />
  ) : (
    <a className={classes} onPointerDown={drop} {...props} />
  );
}
