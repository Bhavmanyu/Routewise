"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils/cn";

const NAV_ITEMS = [
  { href: "/overview", label: "Overview" },
  { href: "/", label: "Maps" },
  { href: "/live", label: "Live Radar" },
  { href: "/impact", label: "Impact" },
  { href: "/cities", label: "Coverage" },
];

export function RouteWiseMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      className={cn("h-6 w-6 shrink-0", className)}
      aria-hidden="true"
    >
      <path
        d="M4 20.5C9.5 20.5 11.5 7.5 18 7.5H24"
        stroke="#FAFAFA"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <path
        d="M4 13.5C10 13.5 12.5 20.5 24 20.5"
        stroke="#10B981"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="4.5" cy="20.5" r="2.2" fill="#09090B" stroke="#FAFAFA" strokeWidth="1.6" />
      <circle cx="23.5" cy="7.5" r="2.4" fill="#34D399" />
    </svg>
  );
}

export function AppHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  // Full-bleed Google Maps workspaces handle navigation via the floating menu / slim rail
  if (pathname === "/" || pathname.startsWith("/plan") || pathname.startsWith("/live")) {
    return null;
  }

  return (
    <header className="sticky top-0 z-50 border-b border-white/[0.065] bg-[#09090B]/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="flex items-center gap-2.5 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-zinc-400"
        >
          <RouteWiseMark />
          <span className="text-[16px] font-semibold tracking-[-0.025em] text-zinc-50">
            RouteWise
          </span>
        </Link>

        {/* Center pill navigation with shared Framer Motion layoutId */}
        <nav
          className="hidden items-center gap-0.5 rounded-full border border-white/[0.07] bg-white/[0.03] p-1 lg:flex"
          aria-label="Primary"
        >
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative whitespace-nowrap rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors",
                  active ? "text-zinc-950" : "text-zinc-400 hover:text-zinc-100"
                )}
              >
                {active && (
                  <motion.span
                    layoutId="rw-header-active-pill"
                    transition={{ type: "spring", stiffness: 380, damping: 32 }}
                    className="absolute inset-0 -z-0 rounded-full bg-zinc-100"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-3 lg:flex">
          <Link
            href="/plan"
            className="group inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-white/15 bg-white/[0.04] px-4 py-1.5 text-[13px] font-medium text-zinc-100 transition hover:border-white/30 hover:bg-white/[0.09]"
          >
            Open planner
            <ArrowUpRight className="h-3.5 w-3.5 text-zinc-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-white" />
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/10 text-zinc-200 transition hover:bg-white/5 lg:hidden"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
        >
          {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden border-t border-white/[0.06] bg-[#0B0B0F] lg:hidden"
          >
            <nav className="flex flex-col gap-1 px-4 py-3" aria-label="Mobile">
              {NAV_ITEMS.map((item) => {
                const active =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className={cn(
                      "rounded-xl px-3.5 py-2.5 text-sm font-medium transition",
                      active
                        ? "bg-zinc-100 text-zinc-950"
                        : "text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-100"
                    )}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
