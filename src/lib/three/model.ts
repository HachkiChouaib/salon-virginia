import { createHair } from "./hair";
import { loadMannequin } from "./mannequin";

async function build() {
  return { mannequin: await loadMannequin(), hair: createHair() };
}

let model: ReturnType<typeof build> | undefined;

/** Toutes les formes de la scène, préparées une seule fois. */
export const loadModel = () => (model ??= build());
