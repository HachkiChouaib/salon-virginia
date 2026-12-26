import type { Metadata, Viewport } from "next";
import { El_Messiri, Montserrat, Playfair_Display, Tajawal } from "next/font/google";
import { salon } from "@/data/salon";
import { dictionaries } from "@/i18n";
import { langs, languages, type Lang } from "@/i18n/languages";
import { pageColors, themeScript } from "@/lib/theme";
import "../globals.css";

const playfair = Playfair_Display({ variable: "--font-playfair", subsets: ["latin"] });
const montserrat = Montserrat({ variable: "--font-montserrat", subsets: ["latin"] });
// Sans préchargement : seule la page en arabe télécharge ces deux polices.
const messiri = El_Messiri({ variable: "--font-messiri", subsets: ["arabic"], preload: false });
const tajawal = Tajawal({
  variable: "--font-tajawal",
  subsets: ["arabic"],
  weight: ["400", "500", "700"],
  preload: false,
});
const fonts = [playfair, montserrat, messiri, tajawal].map((font) => font.variable).join(" ");

export const dynamicParams = false;
export const generateStaticParams = () => langs.map((lang) => ({ lang }));

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const lang = (await params).lang as Lang;
  const { title, description } = dictionaries[lang].meta;
  return {
    // Adresse du site fournie par Vercel : rien à changer si le nom de domaine change.
    metadataBase: new URL(
      `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL ?? "localhost:3000"}`,
    ),
    title,
    description,
    alternates: {
      canonical: languages[lang].href,
      languages: Object.fromEntries(langs.map((code) => [code, languages[code].href])),
    },
    openGraph: {
      title,
      description,
      locale: languages[lang].locale,
      type: "website",
      images: [salon.photo],
    },
  };
}

export const viewport: Viewport = { themeColor: pageColors.light, viewportFit: "cover" };

export default async function RootLayout({ children, params }: LayoutProps<"/[lang]">) {
  const lang = (await params).lang as Lang;
  return (
    <html
      lang={lang}
      dir={languages[lang].dir}
      data-scroll-behavior="smooth"
      className={`${fonts} antialiased`}
      suppressHydrationWarning // La classe « dark » est posée avant React.
    >
      <body>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        {children}
      </body>
    </html>
  );
}
