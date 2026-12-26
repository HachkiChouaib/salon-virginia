import type { PointerEvent } from "react";

/** Goutte d'eau : l'élément se déforme de quelques pixels et une onde rose part du doigt. */
export function drop({ currentTarget: el, clientX, clientY }: PointerEvent<HTMLElement>) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const { left, top, width, height } = el.getBoundingClientRect();
  const squash = (px: number) => `scale(${1 + px / width}, ${1 - px / height})`;
  el.animate(
    { transform: ["none", squash(5), squash(-3), squash(1), "none"] },
    { duration: 460, easing: "ease-out" },
  );

  const wave = document.createElement("span");
  wave.className = "drop-wave";
  wave.style.left = `${clientX - left}px`;
  wave.style.top = `${clientY - top}px`;
  el.append(wave);
  const reach = Math.min(Math.max(width, height), 320) / 20;
  wave.animate(
    { transform: ["scale(0)", `scale(${reach})`], opacity: [1, 0.85, 0] },
    { duration: 480, easing: "cubic-bezier(.2,.7,.3,1)" },
  ).onfinish = () => wave.remove();
}
