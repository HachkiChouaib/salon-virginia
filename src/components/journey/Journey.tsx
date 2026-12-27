"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import dynamic from "next/dynamic";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { journeys } from "@/data/salon";
import type { Dictionary } from "@/i18n";
import { CanvasBoundary } from "./CanvasBoundary";

gsap.registerPlugin(ScrollTrigger, useGSAP);

/** Une scène 3D par métier, téléchargée seulement quand sa section approche. */
const scenes = {
  hair: dynamic(() => import("../hair/HairCanvas"), { ssr: false }),
  face: dynamic(() => import("../face/FaceCanvas"), { ssr: false }),
  nails: dynamic(() => import("../nails/NailsCanvas"), { ssr: false }),
};

function canRender3D() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  return Boolean(document.createElement("canvas").getContext("webgl2"));
}

type Props = { scene: keyof typeof scenes; t: Dictionary["services"]["groups"][number] };

/** Section fixe pendant le scroll : le modèle 3D change à chaque étape. */
export function Journey({ scene, t }: Props) {
  const Scene = scenes[scene];
  const steps = journeys[scene];
  const names = steps.map(({ item }) => t.items[item]);
  const section = useRef<HTMLElement>(null);
  const stage = useRef(0);
  const [step, setStep] = useState(0);
  const [canvas, setCanvas] = useState<"waiting" | "loading" | "ready" | "off">("waiting");
  const [onScreen, setOnScreen] = useState(false);

  useGSAP(() => {
    const timeline = gsap.timeline({
      defaults: { duration: 1, ease: "power2.inOut" },
      scrollTrigger: {
        trigger: section.current,
        start: "top top",
        end: "bottom bottom",
        scrub: 0.5,
      },
      onUpdate: () => setStep(Math.round(stage.current)),
    });
    // Chaque étape reste un moment avant de se transformer.
    timeline.to({}, { duration: 0.5 });
    for (let i = 1; i < steps.length; i++)
      timeline.to(stage, { current: i }).to({}, { duration: 0.6 });
  });

  // La 3D se charge une fois la page affichée et la section proche, s'arrête hors écran,
  // et rend sa mémoire dès qu'on s'éloigne : une seule scène vit à la fois sur un téléphone.
  useEffect(() => {
    if (!section.current) return;
    const near = new IntersectionObserver(
      ([entry]) => {
        setCanvas((now) => {
          if (now === "off") return now;
          if (!entry.isIntersecting) return "waiting";
          return now === "waiting" ? (canRender3D() ? "loading" : "off") : now;
        });
      },
      { rootMargin: "100% 0px" },
    );
    const visible = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting));
    const element = section.current;
    const start = () => near.observe(element);
    if (document.readyState === "complete") start();
    else addEventListener("load", start, { once: true });
    visible.observe(element);
    return () => {
      removeEventListener("load", start);
      near.disconnect();
      visible.disconnect();
    };
  }, []);

  return (
    <section ref={section} aria-label={t.title} className="relative" style={{ height: `${steps.length * 104}svh` }}>
      <div className="sticky top-0 h-svh">
        <div aria-hidden className="absolute inset-x-0 top-0 h-lvh overflow-hidden">
          <div className="absolute bottom-[-6%] left-1/2 aspect-square w-[128%] -translate-x-1/2 rounded-full bg-radial from-rose-accent to-rose-light to-70% landscape:bottom-[-18%] landscape:left-[70%] landscape:h-[104%] landscape:w-auto rtl:landscape:left-[30%]" />
          {/* Image fixe en attendant la 3D ; toutes les images si la 3D est impossible ou non souhaitée. */}
          {steps.map(
            ({ still }, i) =>
              canvas !== "ready" &&
              (i === step || canvas === "off") && (
                <Image
                  key={still}
                  src={still}
                  alt=""
                  width={885}
                  height={1410}
                  sizes="(min-width: 1024px) 60vh, 100vw"
                  className={`absolute bottom-0 left-1/2 max-h-[calc((100lvh-235px)*1.175)] w-full -translate-x-1/2 object-contain object-bottom transition-opacity duration-500 motion-reduce:transition-none landscape:left-[70%] landscape:h-full landscape:max-h-none landscape:w-auto landscape:mask-x-from-85% rtl:landscape:left-[30%] ${i === step ? "" : "opacity-0"}`}
                />
              ),
          )}
          {(canvas === "loading" || canvas === "ready") && (
            <div className={`absolute inset-0 ${canvas === "ready" ? "" : "opacity-0"}`}>
              <CanvasBoundary onError={() => setCanvas("off")}>
                <Scene
                  stage={stage}
                  active={onScreen || canvas === "loading"}
                  onReady={() => setCanvas("ready")}
                  onLost={() => setCanvas("off")}
                />
              </CanvasBoundary>
            </div>
          )}
        </div>

        <div className="shell relative flex h-full flex-col pt-[max(6rem,calc(env(safe-area-inset-top)+5.5rem))] landscape:justify-center landscape:pt-0">
          <ul className="grid">
            {names.map((name, i) => (
              <li
                key={name}
                aria-current={i === step ? "step" : undefined}
                className={`col-start-1 row-start-1 font-serif text-[clamp(1.9rem,min(9vw,14svh),4.25rem)] leading-[1.05] font-medium tracking-tight transition rtl:leading-tight rtl:tracking-normal duration-300 ease-out motion-reduce:transition-none landscape:max-w-[45%] landscape:self-end lg:max-w-[6em] lg:text-hero ${
                  i === step ? "" : `opacity-0 ${i < step ? "-translate-y-6" : "translate-y-6"}`
                }`}
              >
                {name}
              </li>
            ))}
          </ul>
          <div aria-hidden className="mt-4 flex gap-1.5 lg:mt-8">
            {names.map((name, i) => (
              <span
                key={name}
                className={`h-1.5 rounded-full transition-all duration-300 ${i === step ? "w-6 bg-ink" : "w-1.5 bg-rose"}`}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
