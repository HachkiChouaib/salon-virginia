import { InstagramLink } from "@/components/ui/InstagramLink";
import { salon } from "@/data/salon";
import type { Dictionary } from "@/i18n";

export function Footer({ t }: { t: Dictionary }) {
  return (
    <footer className="bg-soft">
      <div className="shell flex flex-col gap-3 pt-14 pb-[calc(7rem+env(safe-area-inset-bottom))] lg:flex-row lg:items-center lg:justify-between lg:pb-14">
        <p className="font-brand text-4xl">{salon.name}</p>
        <p>{t.location.hours}</p>
        <p className="text-sm text-muted">{t.copyright}</p>
        <InstagramLink className="-ms-3 flex" />
      </div>
    </footer>
  );
}
