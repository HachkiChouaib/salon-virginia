/** Le français est la langue par défaut : il reste à l'adresse « / ». */
export const languages = {
  fr: { name: "Français", href: "/", dir: "ltr", locale: "fr_MA" },
  ar: { name: "العربية", href: "/ar", dir: "rtl", locale: "ar_MA" },
  en: { name: "English", href: "/en", dir: "ltr", locale: "en_US" },
  es: { name: "Español", href: "/es", dir: "ltr", locale: "es_ES" },
} as const;

export type Lang = keyof typeof languages;
export const langs = Object.keys(languages) as Lang[];
