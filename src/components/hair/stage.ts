import type { RefObject } from "react";

/** Avancement continu de la section : 0 = Coupe femme … 4 = Protéine capillaire. */
export type StageRef = RefObject<number>;

/** Poids d'une étape : 1 quand on y est, 0 dès l'étape voisine. */
export const stageWeight = (stage: number, step: number) => Math.max(0, 1 - Math.abs(stage - step));

/** Mélange une valeur définie pour chacune des cinq étapes. */
export function stageMix(stage: number, values: number[]) {
  return values.reduce((sum, value, step) => sum + value * stageWeight(stage, step), 0);
}
