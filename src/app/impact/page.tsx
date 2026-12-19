import { AppFooter } from "@/components/layout/app-footer";
import { ImpactStudio } from "@/components/impact/impact-studio";

export default function ImpactPage() {
  return (
    <div className="bg-[#09090B]">
      <div className="mx-auto max-w-[1440px] px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
        <header className="mb-14 max-w-2xl">
          <p className="font-mono text-[11px] tracking-[0.14em] text-zinc-500 uppercase">
            Environmental Modeling
          </p>
          <h1 className="mt-3 text-4xl font-medium tracking-[-0.035em] text-zinc-50 sm:text-5xl">
            Impact measured,{" "}
            <span className="font-[family-name:var(--font-serif)] italic text-zinc-300">
              never overstated.
            </span>
          </h1>
          <p className="mt-4 text-base leading-relaxed text-zinc-400">
            Explore counterfactual car-trip equivalence, occupancy sensitivity,
            and every underlying emissions factor on one consistent accounting
            boundary.
          </p>
        </header>

        <ImpactStudio />
      </div>
      <AppFooter />
    </div>
  );
}
