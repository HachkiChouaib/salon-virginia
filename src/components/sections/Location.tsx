import { salon } from "@/data/salon";
import type { Dictionary } from "@/i18n";
import type { Lang } from "@/i18n/languages";

export function Location({ lang, t }: { lang: Lang; t: Dictionary["location"] }) {
  const map = `${salon.mapUrl}&hl=${lang}`;
  return (
    <section
      id="localisation"
      className="shell grid gap-10 py-24 lg:grid-cols-[2fr_3fr] lg:items-center lg:gap-16 lg:py-36"
    >
      <div>
        <h2 className="text-title">{t.title}</h2>
        <p className="mt-4 text-lg">{t.text}</p>
        <dl className="mt-8 divide-y divide-line lg:mt-12">
          <div className="py-4">
            <dt className="text-sm text-muted">{t.addressLabel}</dt>
            <dd>
              <a href={map} target="_blank" rel="noopener" className="detail-link">
                {t.address}
              </a>
            </dd>
          </div>
          <div className="py-4">
            <dt className="text-sm text-muted">{t.hoursLabel}</dt>
            <dd className="flex min-h-11 items-center text-lg font-medium">{t.hours}</dd>
          </div>
        </dl>
      </div>
      <iframe
        src={`${map}&output=embed`}
        title={t.map}
        loading="lazy"
        allowFullScreen
        referrerPolicy="no-referrer-when-downgrade"
        className="h-88 w-full rounded-[2rem] border-8 border-surface bg-rose-light shadow-[0_0_50px_10px_var(--color-rose-light)] dark:brightness-75 lg:h-[32rem]"
      />
    </section>
  );
}
