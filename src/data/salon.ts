/** Ce qui ne change pas d'une langue à l'autre. Les textes sont dans src/i18n. */
export const salon = {
  name: "Virginia",
  photo: "/elegant-modern-beauty-salon-interior-soft-pink-lig.jpg",
  /** Initiales des propriétaires, en lettres d'or. */
  initials: { src: "/initiales-h-l.webp", alt: "H L" },
  mapUrl: "https://www.google.com/maps?q=33.54236239282517,-7.6771295321911674&z=17",
  phone: "+212 782-927017",
  phoneHref: "tel:+212782927017",
  instagram: "https://www.instagram.com/salonvirginia25",
  instagramName: "@salonvirginia25",
};

/** Ancres du menu, dans l'ordre de la page. */
export const navigation = ["services", "partenaires", "localisation", "contact"] as const;

/**
 * Étapes des sections 3D : `item` désigne le service dans la liste de même nom (src/i18n),
 * `still` l'image montrée quand la 3D n'est pas possible.
 */
export const journeys = {
  /** Même ordre que les coiffures dans lib/three/hair.ts. */
  hair: [
    { item: 1, still: "/cheveux/coupe-femme.webp" },
    { item: 0, still: "/cheveux/brushing.webp" },
    { item: 2, still: "/cheveux/coloration.webp" },
    { item: 3, still: "/cheveux/lissage.webp" },
    { item: 4, still: "/cheveux/proteine-capillaire.webp" },
  ],
  face: [
    { item: 0, still: "/soins/nettoyage-de-peau.webp" },
    { item: 1, still: "/soins/soins-hydratants.webp" },
    { item: 2, still: "/soins/masques-visage.webp" },
  ],
  /** La pédicure reste dans la liste des services : une main ne peut pas la montrer. */
  nails: [
    { item: 0, still: "/ongles/manucure.webp" },
    { item: 2, still: "/ongles/pose-vernis.webp" },
    { item: 3, still: "/ongles/vernis-permanent.webp" },
  ],
};

export const partners = [
  { name: "Schwarzkopf", logo: "/schwarzkopf-logo.jpg" },
  { name: "L'Oréal Professionnel", logo: "/loreal-professionnel-logo.jpg" },
  { name: "Kérastase", logo: "/kerastase-logo.jpg" },
  { name: "Redken", logo: "/redken-logo.jpg" },
];
