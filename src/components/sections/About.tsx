import Image from "next/image";
import { salon } from "@/data/salon";
import type { Dictionary } from "@/i18n";

export function About({ t }: { t: Dictionary["about"] }) {
  return (
    <section
      id="a-propos"
      className="shell grid gap-6 pt-14 pb-24 lg:grid-cols-[2fr_3fr] lg:gap-16 lg:pt-16 lg:pb-40"
    >
      <Image
        src={salon.initials.src}
        alt={salon.initials.alt}
        width={860}
        height={564}
        sizes="8rem"
        className="mx-auto mb-6 h-14 w-auto lg:col-span-2 lg:mb-0 lg:h-18"
      />
      <h2 className="text-title">{t.title}</h2>
      <p className="max-w-[34em] text-lg leading-relaxed lg:text-2xl lg:leading-relaxed">
        {t.text}
      </p>
    </section>
  );
}
