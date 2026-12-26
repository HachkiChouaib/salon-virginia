import { GlassCard } from "@/components/ui/GlassCard";
import { HairStrands } from "@/components/ui/HairStrands";
import type { Dictionary } from "@/i18n";

const layout = ["lg:col-span-5 lg:row-span-2", "lg:col-span-7", "lg:col-span-4", "lg:col-span-3"];

export function Services({ t }: { t: Dictionary["services"] }) {
  return (
    <section id="services" className="relative overflow-hidden bg-soft py-24 lg:py-36">
      <HairStrands className="inset-x-0 top-48 h-[52rem] w-full dark:opacity-40 lg:top-24 lg:h-[46rem]" />
      <div className="shell relative">
        <h2 className="text-title">{t.title}</h2>
        <div className="mt-10 grid gap-4 lg:mt-16 lg:grid-cols-12 lg:gap-5">
          {t.groups.map(({ title, items }, i) => (
            <GlassCard key={title} className={`p-6 lg:p-9 ${layout[i]}`}>
              <h3 className="text-card">{title}</h3>
              <ul className="mt-4 divide-y divide-line lg:mt-6">
                {items.map((item) => (
                  <li key={item} className="py-3 text-[1.0625rem] leading-snug">
                    {item}
                  </li>
                ))}
              </ul>
            </GlassCard>
          ))}
        </div>
      </div>
    </section>
  );
}
