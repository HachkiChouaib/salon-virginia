import { ContactForm } from "@/components/sections/ContactForm";
import { InstagramIcon } from "@/components/ui/icons";
import { salon } from "@/data/salon";
import type { Dictionary } from "@/i18n";

export function Contact({ t }: { t: Dictionary["contact"] }) {
  return (
    <section
      id="contact"
      className="shell grid gap-10 pb-24 lg:grid-cols-[2fr_3fr] lg:gap-16 lg:pb-36"
    >
      <div>
        <h2 className="text-title">{t.title}</h2>
        <p className="mt-4 text-lg">{t.text}</p>
        <dl className="mt-8 divide-y divide-line lg:mt-12">
          <div className="py-4">
            <dt className="text-sm text-muted">{t.phoneLabel}</dt>
            <dd>
              <a href={salon.phoneHref} className="detail-link">
                <bdi dir="ltr">{salon.phone}</bdi>
              </a>
            </dd>
          </div>
          <div className="py-4">
            <dt className="text-sm text-muted">Instagram</dt>
            <dd>
              <a href={salon.instagram} target="_blank" rel="noopener" className="detail-link">
                <InstagramIcon className="size-6" />
                <bdi dir="ltr">{salon.instagramName}</bdi>
              </a>
            </dd>
          </div>
        </dl>
      </div>
      {/* Un simple div et non GlassCard : le formulaire ne doit pas bouger quand on touche un champ. */}
      <div className="glass rounded-[2rem] p-6 [--fill:0.55] lg:p-10">
        <ContactForm t={t.form} />
      </div>
    </section>
  );
}
