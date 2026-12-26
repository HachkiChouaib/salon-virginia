import { salon } from "@/data/salon";
import { InstagramIcon } from "./icons";

/** Icône seule : le nom du compte reste lu par les lecteurs d'écran. */
export function InstagramLink({ className = "" }: { className?: string }) {
  return (
    <a
      href={salon.instagram}
      target="_blank"
      rel="noopener"
      aria-label={`Instagram ${salon.instagramName}`}
      className={`size-11 items-center justify-center rounded-full transition-colors hover:bg-rose-accent/40 ${className}`}
    >
      <InstagramIcon className="size-5.5" />
    </a>
  );
}
