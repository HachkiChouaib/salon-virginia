"use client";

import { useEffect, useRef, useState } from "react";
import { GlobeIcon, ThemeIcon } from "@/components/ui/icons";
import { InstagramLink } from "@/components/ui/InstagramLink";
import { navigation, salon } from "@/data/salon";
import type { Dictionary } from "@/i18n";
import { langs, languages, type Lang } from "@/i18n/languages";
import { drop } from "@/lib/drop";
import { toggleTheme } from "@/lib/theme";

type Props = { lang: Lang; t: Dictionary["header"] };

const pill = "relative isolate min-h-11 items-center overflow-hidden rounded-full";
const panelClass = "glass mt-2 rounded-[2rem] p-3 [--fill:0.8]";

export function Header({ lang, t }: Props) {
  const header = useRef<HTMLElement>(null);
  const [panel, setPanel] = useState<"menu" | "languages" | null>(null);
  const toggle = (name: "menu" | "languages") => setPanel(panel === name ? null : name);

  useEffect(() => {
    if (!panel) return;
    const key = (event: KeyboardEvent) => event.key === "Escape" && setPanel(null);
    const outside = (event: PointerEvent) =>
      header.current?.contains(event.target as Node) || setPanel(null);
    addEventListener("keydown", key);
    addEventListener("pointerdown", outside);
    return () => {
      removeEventListener("keydown", key);
      removeEventListener("pointerdown", outside);
    };
  }, [panel]);

  const links = navigation.map((id) => (
    <li key={id}>
      <a
        href={`#${id}`}
        onClick={() => setPanel(null)}
        onPointerDown={drop}
        className={`${pill} flex px-5 font-medium max-lg:min-h-12 lg:px-4 lg:text-[0.9375rem]`}
      >
        {t.links[id]}
      </a>
    </li>
  ));

  // Le style choisit le bon texte : le serveur ne connaît pas le mode de la visiteuse.
  const themeName = (
    <>
      <span className="dark:hidden">{t.darkMode}</span>
      <span className="hidden dark:inline">{t.lightMode}</span>
    </>
  );

  return (
    <header
      ref={header}
      className="shell fixed inset-x-0 top-0 z-40 pt-[max(0.75rem,env(safe-area-inset-top))]"
    >
      <div className="glass flex items-center rounded-full py-1.5 ps-6 pe-1.5">
        <a href="#accueil" className="me-auto flex min-h-11 items-center font-brand text-2xl">
          {salon.name}
        </a>
        <nav aria-label={t.mainMenu} className="me-auto hidden lg:block">
          <ul className="flex">{links}</ul>
        </nav>
        <button
          type="button"
          onClick={toggleTheme}
          onPointerDown={drop}
          className={`${pill} hidden px-3 lg:flex`}
        >
          <ThemeIcon />
          <span className="sr-only">{themeName}</span>
        </button>
        <InstagramLink className="hidden lg:flex" />
        <button
          type="button"
          aria-expanded={panel === "languages"}
          aria-controls="langues"
          aria-label={`${t.language} (${lang.toUpperCase()})`}
          onClick={() => toggle("languages")}
          onPointerDown={drop}
          className={`${pill} group flex gap-1.5 px-3 text-sm font-semibold lg:me-2`}
        >
          <GlobeIcon />
          {lang.toUpperCase()}
        </button>
        <button
          type="button"
          aria-expanded={panel === "menu"}
          aria-controls="menu-mobile"
          onClick={() => toggle("menu")}
          onPointerDown={drop}
          className={`${pill} px-4 text-[0.9375rem] font-semibold lg:hidden`}
        >
          {/* Dans un span : React remplacerait sinon tout le contenu du bouton, onde comprise. */}
          <span>{panel === "menu" ? t.close : t.menu}</span>
        </button>
      </div>

      <nav
        id="menu-mobile"
        aria-label={t.mobileMenu}
        hidden={panel !== "menu"}
        className={`${panelClass} text-lg lg:hidden`}
      >
        <button
          type="button"
          onClick={toggleTheme}
          onPointerDown={drop}
          className={`${pill} flex min-h-12 w-full gap-3 px-5 font-medium`}
        >
          <ThemeIcon />
          {themeName}
        </button>
        <ul>{links}</ul>
        <InstagramLink className="ms-2 flex" />
      </nav>

      <nav
        id="langues"
        aria-label={t.language}
        hidden={panel !== "languages"}
        className={`${panelClass} lg:ms-auto lg:w-64`}
      >
        <ul>
          {langs.map((code) => {
            const { name, href, dir } = languages[code];
            return (
              <li key={code}>
                <a
                  href={href}
                  hrefLang={code}
                  lang={code}
                  dir={dir}
                  aria-current={code === lang ? "page" : undefined}
                  onPointerDown={drop}
                  className={`${pill} flex min-h-12 gap-3 px-2 text-lg aria-[current]:bg-surface/60 aria-[current]:font-semibold`}
                >
                  <span
                    aria-hidden
                    className="grid size-9 shrink-0 place-items-center rounded-full bg-rose-accent font-serif text-lg leading-none"
                  >
                    {code === "ar" ? "ع" : name.slice(0, 2)}
                  </span>
                  {name}
                </a>
              </li>
            );
          })}
        </ul>
      </nav>
    </header>
  );
}
