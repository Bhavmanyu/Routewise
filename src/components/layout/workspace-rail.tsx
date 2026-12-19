"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Compass, Globe2, Home, Leaf, Radio } from "lucide-react";
import { RouteWiseMark } from "@/components/layout/app-header";
import { cn } from "@/lib/utils/cn";

const ITEMS = [
  { href: "/", label: "Maps", icon: Compass },
  { href: "/live", label: "Live", icon: Radio },
  { href: "/impact", label: "Impact", icon: Leaf },
  { href: "/cities", label: "Coverage", icon: Globe2 },
  { href: "/overview", label: "About", icon: Home },
];

export function WorkspaceRail() {
  const pathname = usePathname();

  return (
    <>
      {/* Desktop slim 64px docked Google-Maps-style left rail */}
      <nav
        aria-label="Workspace navigation"
        className="z-40 hidden h-full w-16 shrink-0 flex-col items-center border-r border-white/[0.08] bg-[#0B0B0E] py-4 lg:flex"
      >
        <Link
          href="/"
          title="RouteWise Home"
          className="mb-6 flex h-10 w-10 items-center justify-center rounded-xl transition hover:bg-white/[0.06]"
        >
          <RouteWiseMark className="h-6 w-6" />
        </Link>

        <div className="flex flex-col items-center gap-2">
          {ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                title={item.label}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex w-12 flex-col items-center gap-1 rounded-xl py-2 text-[10px] font-medium transition",
                  active
                    ? "bg-white/[0.1] text-white"
                    : "text-zinc-500 hover:bg-white/[0.05] hover:text-zinc-200"
                )}
              >
                <Icon className={cn("h-4 w-4", active && "text-emerald-400")} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Mobile compact bottom bar */}
      <nav
        aria-label="Mobile workspace navigation"
        className="fixed right-0 bottom-0 left-0 z-40 flex h-14 items-center justify-around border-t border-white/[0.08] bg-[#0B0B0E]/95 backdrop-blur-xl lg:hidden"
      >
        {ITEMS.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center gap-0.5 px-3 py-1 text-[10px] font-medium",
                active ? "text-emerald-400" : "text-zinc-500"
              )}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
