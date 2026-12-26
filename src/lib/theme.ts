/** Couleur de la barre du navigateur, la même que `--color-page` dans globals.css. */
export const pageColors = { light: "#fef7f5", dark: "#1d1413" };

/** Placé au début de la page : le mode choisi s'applique avant l'affichage, sans éclair blanc. */
export const themeScript = `try{if(localStorage.theme==="dark"){document.documentElement.classList.add("dark");document.querySelector('meta[name="theme-color"]').content="${pageColors.dark}"}}catch{}`;

export function toggleTheme() {
  const theme = document.documentElement.classList.toggle("dark") ? "dark" : "light";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", pageColors[theme]);
  try {
    localStorage.theme = theme;
  } catch {
    // Stockage bloqué par le navigateur : le choix ne vaut que pour cette page.
  }
}
