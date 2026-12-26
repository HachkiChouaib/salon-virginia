"use client";

import { useEffect, useState } from "react";
import { BookingLinks } from "@/components/ui/BookingLinks";
import type { Dictionary } from "@/i18n";

/** Prend le relais des boutons de l'accueil dès qu'ils sortent de l'écran. */
export function MobileBar({ t }: { t: Dictionary["actions"] }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const heroActions = document.getElementById("actions-accueil");
    if (!heroActions) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(!entry.isIntersecting), {
      rootMargin: "-96px 0px 0px", // Hauteur du menu : un bouton caché dessous ne compte plus.
    });
    observer.observe(heroActions);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      inert={!visible}
      className={`mobile-bar shell fixed inset-x-0 bottom-0 z-30 pb-[max(0.75rem,env(safe-area-inset-bottom))] transition-transform duration-300 ease-out motion-reduce:transition-none lg:hidden ${visible ? "" : "translate-y-full"}`}
    >
      <div className="glass flex gap-2 rounded-full p-1.5">
        <BookingLinks t={t} className="flex-auto px-4" />
      </div>
    </div>
  );
}
