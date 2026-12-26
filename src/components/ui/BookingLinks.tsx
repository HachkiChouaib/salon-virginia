import { salon } from "@/data/salon";
import type { Dictionary } from "@/i18n";
import { LiquidButton } from "./LiquidButton";

type Props = { t: Dictionary["actions"]; className?: string };

/** Les deux actions du salon : réserver (formulaire) et appeler. */
export function BookingLinks({ t, className = "" }: Props) {
  return (
    <>
      <LiquidButton href="#contact" className={className}>
        {t.book}
      </LiquidButton>
      <LiquidButton href={salon.phoneHref} tone="clear" className={className}>
        {t.call}
      </LiquidButton>
    </>
  );
}
