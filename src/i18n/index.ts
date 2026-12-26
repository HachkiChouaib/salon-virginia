import { ar } from "./ar";
import { en } from "./en";
import { es } from "./es";
import { fr, type Dictionary } from "./fr";
import type { Lang } from "./languages";

export const dictionaries: Record<Lang, Dictionary> = { fr, ar, en, es };
export type { Dictionary };
