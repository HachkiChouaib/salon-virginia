import { Journey } from "@/components/journey/Journey";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { MobileBar } from "@/components/layout/MobileBar";
import { About } from "@/components/sections/About";
import { Contact } from "@/components/sections/Contact";
import { Hero } from "@/components/sections/Hero";
import { Location } from "@/components/sections/Location";
import { Partners } from "@/components/sections/Partners";
import { Services } from "@/components/sections/Services";
import { dictionaries } from "@/i18n";
import type { Lang } from "@/i18n/languages";

export default async function Home({ params }: PageProps<"/[lang]">) {
  const lang = (await params).lang as Lang;
  const t = dictionaries[lang];
  return (
    <>
      <Header lang={lang} t={t.header} />
      <main>
        <Hero t={t} />
        <About t={t.about} />
        <Journey scene="hair" t={t.services.groups[0]} />
        <Journey scene="face" t={t.services.groups[1]} />
        <Journey scene="nails" t={t.services.groups[3]} />
        <Services t={t.services} />
        <Partners t={t.partners} />
        <Location lang={lang} t={t.location} />
        <Contact t={t.contact} />
      </main>
      <Footer t={t} />
      <MobileBar t={t.actions} />
    </>
  );
}
