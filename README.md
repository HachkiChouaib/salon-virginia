# Virginia – Hair & Beauty Salon

A website for Virginia, a hair and beauty salon for women in Casablanca, Morocco.

**Live site:** https://salon-virginia.vercel.app

Most visitors come from Instagram on their phone, so the site is made for mobile first. The main part is a 3D scene: a client sits in the salon chair, and her hair changes as you scroll (haircut, blow-dry, colouring, straightening, protein treatment).

## Features

- 3D scene that follows the scroll, with hair that moves when the head turns
- 4 languages: French, Arabic (right to left), English and Spanish
- Light and dark mode, remembered for the next visit
- Services, partner brands, map, opening hours and contact form
- Buttons to call the salon or book in one tap
- Works on phones, tablets and computers
- Still images replace the 3D scene when the device cannot show it, or when the visitor asks for less motion

## Built with

- Next.js, React and TypeScript
- Tailwind CSS
- Three.js with React Three Fiber
- GSAP ScrollTrigger

## Run it on your computer

You need Node.js 22.18 or newer.

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

Other commands:

```bash
npm test        # check the texts, the form and the 3D hair
npm run lint    # check the code style
npm run build   # build the site for production
```

## Folders

```
public/            photos, logos, 3D model, still images
scripts/           script that builds the 3D model
src/
  app/             page, layout and global styles
  components/
    layout/        header, mobile bar, footer
    sections/      hero, about, services, partners, map, contact
    hair/          3D scene: model, hair, scissors, water drops
    ui/            buttons, cards, icons
  data/            phone number, links, logos
  i18n/            texts, one file per language
  lib/             contact form and 3D code
tests/             tests
```

## How the 3D hair works

1. A few curves, called guides, give each hairstyle its shape.
2. Up to 15,000 thin hairs follow these guides. Each one has its own length, colour and small movement.
3. The graphics card does the work, so the page stays smooth. Phones draw fewer hairs.
4. The scene loads only when the visitor gets close to it, and stops when it is off screen.

## Credits

- Base body: [MakeHuman](https://github.com/makehumancommunity/makehuman) (CC0 licence)
- Hair and skin lighting inspired by [Humanoit](https://github.com/azakhary/humanoit) by Avetis Zakharyan (MIT licence)

The names and logos of the salon and its partner brands belong to their owners.

## Author

Chouaib Hachki – [Portfolio](https://chouaib-hachki.vercel.app) · [GitHub](https://github.com/HachkiChouaib)
