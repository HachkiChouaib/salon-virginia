/** Textes de référence. Les autres langues suivent exactement la même structure. */
export const fr = {
  meta: {
    title: "Virginia - Salon de Coiffure & Beauté Femme | Casablanca",
    description:
      "Salon de coiffure et de beauté dédié aux femmes. Services professionnels de coiffure, soins visage et onglerie à Casablanca - Haj Fateh.",
  },
  actions: { book: "Prendre rendez-vous", call: "Appeler" },
  header: {
    menu: "Menu",
    close: "Fermer",
    mainMenu: "Menu principal",
    mobileMenu: "Menu mobile",
    language: "Langue",
    darkMode: "Mode sombre",
    lightMode: "Mode clair",
    links: {
      services: "Services",
      partenaires: "Partenaires",
      localisation: "Localisation",
      contact: "Contact",
    },
  },
  hero: {
    title: "Sublimez votre beauté naturelle",
    tagline: "Virginia – Votre salon de coiffure et beauté à Casablanca",
    photoAlt: "Intérieur du salon Virginia : fauteuils et miroirs éclairés, tons roses",
  },
  about: {
    title: "À propos",
    text: "Virginia est un salon de coiffure et de beauté dédié aux femmes, offrant des soins professionnels dans un cadre élégant et chaleureux à Casablanca. Nous nous engageons à révéler la beauté unique de chaque cliente avec expertise et raffinement.",
  },
  services: {
    title: "Services",
    groups: [
      {
        title: "Coiffure & Cheveux",
        items: ["Brushing", "Coupe femme", "Coloration", "Lissage", "Protéine capillaire"],
      },
      {
        title: "Soins visage",
        items: ["Nettoyage de peau", "Soins hydratants", "Masques visage"],
      },
      {
        title: "Maquillage permanent",
        items: ["Microblading & Microshading sourcils", "Glaçage"],
      },
      {
        title: "Onglerie",
        items: ["Manucure", "Pédicure", "Pose vernis", "Vernis permanent"],
      },
    ],
  },
  partners: {
    title: "Nos Partenaires",
    text: "Nous travaillons avec les meilleures marques professionnelles",
    logos: "Logos des marques partenaires",
  },
  location: {
    title: "Localisation",
    text: "Venez nous rendre visite",
    addressLabel: "Adresse",
    address: "Casablanca – Haj Fateh, Maroc",
    hoursLabel: "Horaires",
    hours: "Lundi – Dimanche, 10h30 – 21h30",
    map: "Localisation Virginia",
  },
  contact: {
    title: "Contact",
    text: "Prenez rendez-vous dès maintenant",
    phoneLabel: "Téléphone",
    form: {
      name: "Nom",
      phone: "Téléphone",
      email: "Email (optionnel)",
      emailExample: "votre@email.com",
      message: "Message",
      send: "Envoyer le message",
      sending: "Envoi en cours...",
      success: "Merci pour votre message ! Nous vous contacterons bientôt.",
      error: "Une erreur est survenue. Veuillez réessayer ou",
      errorCall: "nous appeler directement",
    },
  },
  copyright: "© 2025 Virginia. Tous droits réservés.",
};

export type Dictionary = typeof fr;
