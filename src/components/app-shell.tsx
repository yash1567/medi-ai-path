import { Link, useRouterState } from "@tanstack/react-router";
import {
  Bell,
  Compass,
  Home,
  MessagesSquare,
  Search,
  Siren,
  User,
  type LucideIcon,
} from "lucide-react";
import { motion } from "framer-motion";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { BrandMark } from "./brand-mark";

const NAV: { to: string; label: string; icon: LucideIcon }[] = [
  { to: "/home", label: "Home", icon: Home },
  { to: "/departments", label: "Search", icon: Search },
  { to: "/navigate", label: "Navigate", icon: Compass },
  { to: "/assistant", label: "Assistant", icon: MessagesSquare },
  { to: "/profile", label: "Profile", icon: User },
];

interface AppShellProps {
  title: string;
  subtitle?: string;
  children: ReactNode;
  /** Hide the sticky top bar for immersive screens (AR, emergency). */
  bare?: boolean;
  action?: ReactNode;
}

export function AppShell({ title, subtitle, children, bare, action }: AppShellProps) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <div className="min-h-dvh bg-background pb-28 text-foreground">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-2xl focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground shadow-glow"
      >
        Skip to content
      </a>

      {!bare && (
        <header className="sticky top-0 z-30 border-b border-border/60 bg-surface/90 backdrop-blur-xl">
          <div className="mx-auto grid max-w-5xl grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-3 py-2.5 sm:gap-3 sm:px-6 sm:py-3">
            <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
              <Link to="/home" className="shrink-0 transition-transform active:scale-95">
                <BrandMark className="size-9 shadow-elevation-2 sm:size-10" />
              </Link>
              <div className="min-w-0">
                <h1 className="truncate font-display text-sm font-bold tracking-tight sm:text-lg">{title}</h1>
                {subtitle && <p className="truncate text-[11px] text-muted-foreground sm:text-xs">{subtitle}</p>}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
              {action && <div className="hidden sm:inline-flex shrink-0">{action}</div>}
              <Button asChild variant="ghost" size="icon" className="size-9 rounded-full hover:bg-muted sm:size-10" aria-label="Notifications">
                <Link to="/notifications">
                  <span className="relative">
                    <Bell className="size-4 sm:size-5" />
                    <span className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-destructive ring-2 ring-surface animate-pulse sm:size-2.5" />
                  </span>
                </Link>
              </Button>
              <Button
                asChild
                variant="ghost"
                size="icon"
                className="size-9 rounded-full text-destructive hover:bg-destructive-container hover:text-destructive-container-foreground transition-colors sm:size-10"
                aria-label="Emergency navigation"
              >
                <Link to="/emergency">
                  <Siren className="size-4 sm:size-5" />
                </Link>
              </Button>
            </div>
          </div>
        </header>
      )}

      <main id="main" className="mx-auto max-w-5xl overflow-x-clip px-3 py-4 sm:px-6 sm:py-5">
        {children}
      </main>

      <nav
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border/60 bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl"
      >
        <ul className="mx-auto flex max-w-5xl items-stretch justify-between px-1.5 py-1 sm:px-6">
          {NAV.map(({ to, label, icon: Icon }) => {
            const active = pathname === to || (to !== "/home" && pathname.startsWith(`${to}/`));
            return (
              <li key={to} className="min-w-0 flex-1">
                <Link
                  to={to}
                  aria-current={active ? "page" : undefined}
                  className="relative flex flex-col items-center justify-center gap-0.5 px-0.5 py-1.5 text-[10px] font-medium text-muted-foreground transition-colors hover:text-foreground aria-[current=page]:text-primary sm:py-2 sm:text-[11px]"
                >
                  <span className="relative flex h-7 w-full max-w-12 items-center justify-center rounded-full sm:h-8 sm:max-w-16">
                    {active && (
                      <motion.span
                        layoutId="nav-active-pill"
                        className="absolute inset-0 rounded-full bg-primary-container"
                        transition={{ type: "spring", stiffness: 500, damping: 35 }}
                      />
                    )}
                    <Icon className={cn("relative z-10 size-5 transition-all duration-200 sm:size-[22px]", active && "text-primary")} />
                  </span>
                  <span className={cn("relative z-10 max-w-full truncate transition-colors", active && "font-bold text-primary")}>
                    {label}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
