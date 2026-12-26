import Image from "next/image";
import { BookingLinks } from "@/components/ui/BookingLinks";
import { salon } from "@/data/salon";
import type { Dictionary } from "@/i18n";

export function Hero({ t }: { t: Dictionary }) {
  return (
    <section
      id="accueil"
      className="relative flex min-h-[max(36rem,100svh)] items-end overflow-hidden lg:items-center"
    >
      {/* Mobile : photo plein écran. Ordinateur : arche, comme les miroirs du salon. */}
      <div className="absolute inset-x-0 top-0 bottom-28 lg:inset-s-auto lg:inset-e-[max(1.25rem,calc(50%-37.75rem))] lg:bottom-0 lg:top-28 lg:w-[min(52vw,46rem)] lg:overflow-hidden lg:rounded-t-full lg:shadow-[0_0_0_10px_var(--color-surface),0_0_60px_18px_var(--color-rose-light)]">
        <Image
          src={salon.photo}
          alt={t.hero.photoAlt}
          fill
          preload
          sizes="(min-width: 1024px) 60vw, 100vh"
          className="object-cover object-[66%_50%] dark:brightness-65"
        />
        <div className="absolute inset-0 bg-linear-to-t from-page from-8% via-page/80 via-38% to-transparent to-66% lg:hidden" />
      </div>

      <div className="shell relative pb-[max(1.5rem,env(safe-area-inset-bottom))] lg:pt-24 lg:pb-0">
        <h1 className="max-w-[9em] text-hero">{t.hero.title}</h1>
        <p className="mt-4 max-w-[26ch] text-lg leading-snug lg:mt-6 lg:text-xl">
          {t.hero.tagline}
        </p>
        <div id="actions-accueil" className="mt-7 flex gap-2.5 lg:mt-9">
          <BookingLinks t={t.actions} className="max-lg:flex-auto max-lg:px-4" />
        </div>
      </div>
    </section>
  );
}
