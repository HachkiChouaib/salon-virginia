import Image from "next/image";
import { partners } from "@/data/salon";
import type { Dictionary } from "@/i18n";

function Row({ copy = false }: { copy?: boolean }) {
  return (
    <ul
      aria-hidden={copy || undefined}
      className={`flex shrink-0 gap-4 pe-4 motion-reduce:grid motion-reduce:w-full motion-reduce:grid-cols-2 motion-reduce:lg:grid-cols-4 ${copy ? "motion-reduce:hidden" : ""}`}
    >
      {partners.map(({ name, logo }) => (
        <li
          key={name}
          className="w-64 overflow-hidden rounded-2xl border-2 border-rose motion-reduce:w-auto lg:w-80"
        >
          {/* Recadré sur le logo, sans déformation ni changement de couleur. */}
          <Image
            src={logo}
            alt={copy ? "" : name}
            width={640}
            height={400}
            sizes="20rem"
            loading="eager"
            className="aspect-8/5 object-cover"
          />
        </li>
      ))}
    </ul>
  );
}

export function Partners({ t }: { t: Dictionary["partners"] }) {
  return (
    <section
      id="partenaires"
      className="overflow-hidden bg-linear-to-b from-soft via-rose-light to-page py-24 lg:py-36"
    >
      <div className="shell">
        <h2 className="text-title">{t.title}</h2>
        <p className="mt-4 max-w-[30ch] text-lg leading-snug">{t.text}</p>
      </div>
      {/* Deux séries par moitié : la bande reste pleine sur grand écran. Pause au survol, au toucher ou au focus.
          En arabe elle part du bord droit et défile dans l'autre sens. */}
      <div
        tabIndex={0}
        role="group"
        aria-label={t.logos}
        className="mt-10 flex w-max animate-marquee rtl:[--marquee-end:50%] hover:[animation-play-state:paused] focus:[animation-play-state:paused] motion-reduce:w-full motion-reduce:animate-none motion-reduce:ps-4 lg:mt-14"
      >
        <Row />
        <Row copy />
        <Row copy />
        <Row copy />
      </div>
    </section>
  );
}
