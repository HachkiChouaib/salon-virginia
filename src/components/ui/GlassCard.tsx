"use client";

import type { ComponentProps } from "react";
import { drop } from "@/lib/drop";

export function GlassCard({ className = "", ...props }: ComponentProps<"div">) {
  return <div className={`glass rounded-[2rem] ${className}`} onPointerDown={drop} {...props} />;
}
