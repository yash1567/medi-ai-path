import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowUp, CornerUpRight, Map, ScanEye, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { speak, useAppState } from "@/lib/app-state";

export const Route = createFileRoute("/ar")({
  head: () => ({
    meta: [
      { title: "AR Navigation — MediNav AI" },
      {
        name: "description",
        content: "WebXR augmented reality wayfinding that paints the route onto the corridor in front of you.",
      },
      { property: "og:title", content: "AR Navigation — MediNav AI" },
      { property: "og:description", content: "Three.js + WebXR AR arrows anchored by QR positioning and sensor fusion." },
    ],
  }),
  component: ArScreen,
});

function ArScreen() {
  const { destination, route, currentLocation, hasVerifiedLocation, a11y } = useAppState();
  const target = destination?.name ?? "None selected";
  const hasRoute = Boolean(destination && route);
  const distance = route ? route.totalDistanceM : 0;
  const etaMin = route ? route.estimatedMinutes : 0;
  const primaryInstruction = route?.steps[0]?.text;

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-foreground text-background">
      {/* Simulated AR passthrough overlay */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,oklch(0.42_0.05_255)_0%,oklch(0.18_0.03_264)_70%)]" aria-hidden="true" />
      <div className="grid-blueprint absolute inset-0 opacity-10" aria-hidden="true" />

      {/* AR route chevrons */}
      <div className="pointer-events-none absolute inset-x-0 top-1/2 flex -translate-y-1/2 flex-col items-center gap-5 sm:gap-6" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <ArrowUp
            key={i}
            className="size-12 text-secondary drop-shadow-[0_0_18px_oklch(0.71_0.13_214/0.6)] sm:size-16"
            style={{ opacity: 1 - i * 0.22, transform: `scale(${1 - i * 0.16})`, animation: `rise 1.6s ${i * 0.2}s infinite` }}
          />
        ))}
      </div>

      <div className="relative z-10 mx-auto flex w-full max-w-3xl flex-1 flex-col justify-between gap-4 px-4 py-5 sm:px-6 sm:py-6">
        <div className="space-y-3 sm:space-y-4">
          <header className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 rounded-full bg-background/15 px-3 py-1.5 text-[11px] font-semibold backdrop-blur sm:text-xs">
              <ScanEye className="size-4 shrink-0 text-secondary" /> AR Preview · Simulated Overlay
            </span>
            <span className="rounded-full bg-background/15 px-3 py-1.5 text-[11px] font-medium backdrop-blur sm:text-xs">
              {hasVerifiedLocation ? `Origin: ${currentLocation.anchorId}` : "Origin not set"}
            </span>
          </header>

          <div className="rounded-3xl bg-background/15 p-4 backdrop-blur-xl">
            <p className="flex items-start gap-2 text-sm font-semibold">
              <CornerUpRight className="mt-0.5 size-5 shrink-0 text-accent" />
              <span>
                {!hasVerifiedLocation
                  ? "Select starting location first"
                  : hasRoute
                    ? primaryInstruction || `Follow route to ${target}`
                    : destination
                      ? "No available route"
                      : "Select a destination"}
              </span>
            </p>
            <p className="mt-1 text-xs text-background/75">
              {!hasVerifiedLocation
                ? "Scan a QR anchor or set your starting point on the Navigation page."
                : hasRoute
                  ? `A* route from ${currentLocation.location} to ${target} (${distance} m total)`
                  : destination
                    ? `Cannot reach ${target} under current facility or accessibility restrictions.`
                    : "Select a destination on the map to begin AR wayfinding"}
            </p>
          </div>
        </div>

        <div className="space-y-3 pb-[env(safe-area-inset-bottom)]">
          <div className="rounded-3xl bg-background/15 p-3.5 backdrop-blur-xl sm:p-4">
            <div className="grid grid-cols-3 gap-2 text-center">
              {[
                { label: "Destination", value: target },
                { label: "Total Distance", value: hasRoute ? `${distance} m` : "--" },
                { label: "ETA", value: hasRoute ? `${etaMin} min` : "--" },
              ].map((s) => (
                <div key={s.label} className="min-w-0">
                  <p className="truncate font-display text-xs font-semibold sm:text-sm">{s.value}</p>
                  <p className="truncate text-[10px] text-background/70 sm:text-[11px]">{s.label}</p>
                </div>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
            <Button
              className="ripple h-12 rounded-2xl sm:h-13"
              onClick={() =>
                speak(
                  hasRoute && primaryInstruction
                    ? `${primaryInstruction}. Total distance ${distance} metres.`
                    : "No active route selected. Please select a starting location and destination on the map.",
                  a11y.voiceGuidance,
                )
              }
            >
              <Volume2 className="size-5" /> Voice guidance
            </Button>
            <Button asChild variant="secondary" className="ripple h-12 rounded-2xl sm:h-13">
              <Link to="/navigate">
                <Map className="size-5" /> Back to map
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
