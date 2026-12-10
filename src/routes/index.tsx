import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { QrCode, ScanLine, ShieldCheck, Sparkles, Waypoints } from "lucide-react";
import { BrandMark, BrandWordmark } from "@/components/brand-mark";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "MediNav AI – Intelligent Indoor Hospital Navigation" },
      {
        name: "description",
        content:
          "Scan a QR checkpoint and navigate the hospital with Intelligent Indoor Navigation, A* pathfinding, and an AI-Powered Hospital Assistant. No app install required.",
      },
      { property: "og:title", content: "MediNav AI – Intelligent Indoor Hospital Navigation and Assistance" },
      {
        property: "og:description",
        content: "QR checkpoint positioning, A* indoor routes and AI-Assisted Hospital Information for patients and visitors.",
      },
    ],
  }),
  component: Splash,
});

const BOOT_STEPS = [
  "Loading hospital directory",
  "Loading A* navigation graph",
  "Preparing QR checkpoints",
  "Initializing MediNav AI assistant",
];

function Splash() {
  const [step, setStep] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => setStep((s) => (s < BOOT_STEPS.length - 1 ? s + 1 : s)), 700);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-background">
      <div className="gradient-hero absolute inset-x-0 top-0 h-[62dvh] rounded-b-[3rem]" aria-hidden="true" />
      <div className="grid-blueprint absolute inset-x-0 top-0 h-[62dvh] rounded-b-[3rem] opacity-15" aria-hidden="true" />

      <div className="relative mx-auto flex w-full max-w-lg flex-1 flex-col gap-6 px-4 pb-8 pt-10 sm:px-6 sm:pb-10 sm:pt-16">
        <div className="animate-rise flex flex-col items-center text-center text-primary-foreground">
          <BrandMark className="size-16 rounded-[1.5rem] shadow-glow sm:size-20 sm:rounded-[1.75rem]" />
          <h1 className="mt-5 font-display text-3xl font-semibold tracking-tight sm:mt-6 sm:text-4xl">MediNav AI</h1>
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-primary-foreground/85">
            An Intelligent AI-Powered Indoor Hospital Navigation and Assistance System — built with QR checkpoints and A* routing.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2 text-[11px] font-medium">
            {[
              { icon: Sparkles, label: "AI Assistant" },
              { icon: Waypoints, label: "A* Routing" },
              { icon: ShieldCheck, label: "QR Checkpoints" },
            ].map(({ icon: Icon, label }) => (
              <span key={label} className="inline-flex items-center gap-1.5 rounded-full bg-surface/20 px-3 py-1.5 backdrop-blur">
                <Icon className="size-3.5" />
                {label}
              </span>
            ))}
          </div>
        </div>

        <div className="surface-card animate-rise mt-auto space-y-4 p-6">
          <div className="flex items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-primary-container text-primary-container-foreground">
              <QrCode className="size-5" />
            </span>
            <div className="min-w-0">
              <BrandWordmark />
              <p className="text-xs text-muted-foreground">Demo as:-Apollo Metro Institute of Medical Sciences</p>
            </div>
          </div>

          <div className="rounded-2xl bg-muted p-3">
            <p className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <ScanLine className="size-4 animate-blink text-primary" />
              {BOOT_STEPS[step]}…
            </p>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-border">
              <div
                className="gradient-hero h-full rounded-full transition-all duration-500"
                style={{ width: `${((step + 1) / BOOT_STEPS.length) * 100}%` }}
              />
            </div>
          </div>

          <div className="grid gap-2">
            <Button asChild size="lg" className="ripple h-13 rounded-2xl text-base">
              <Link to="/scan">
                <QrCode className="size-5" /> Scan hospital QR code
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg" className="ripple h-13 rounded-2xl text-base">
              <Link to="/auth">Continue without scanning</Link>
            </Button>
          </div>

          <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
            Installable PWA · works on any phone browser · no download required
          </p>
        </div>
      </div>
    </div>
  );
}
