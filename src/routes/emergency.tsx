import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Ambulance, HeartPulse, PhoneCall, Siren, TriangleAlert, Volume2 } from "lucide-react";
import { FloorMap } from "@/components/floor-map";
import { Button } from "@/components/ui/button";
import { buildNavigationRoute, speak, useAppState } from "@/lib/app-state";
import { getUnavailableFacilityKeys } from "@/lib/hospital-data";

export const Route = createFileRoute("/emergency")({
  head: () => ({
    meta: [
      { title: "Emergency Navigation — MediNav AI" },
      {
        name: "description",
        content: "Priority routing to Casualty with triage alerting, step-free path selection and continuous voice guidance.",
      },
      { property: "og:title", content: "Emergency Navigation — MediNav AI" },
      { property: "og:description", content: "Fastest step-free route to Emergency, with the triage desk notified." },
    ],
  }),
  component: EmergencyScreen,
});

function EmergencyScreen() {
  const { currentLocation, hasVerifiedLocation, a11y, routePreferences, facilityStatus } = useAppState();
  const [seconds, setSeconds] = useState(0);

  const unavailableFacilities = useMemo(
    () => getUnavailableFacilityKeys(facilityStatus),
    [facilityStatus],
  );

  const emergencyRoute = useMemo(() => {
    if (!hasVerifiedLocation) return null;
    return buildNavigationRoute(
      currentLocation,
      { name: "Emergency / Casualty", floor: "G", room: "G-N-002", category: "emergency" },
      true,
      routePreferences,
      unavailableFacilities,
    );
  }, [hasVerifiedLocation, currentLocation, routePreferences, unavailableFacilities]);

  const distanceText = emergencyRoute
    ? `${emergencyRoute.totalDistanceM} m away`
    : hasVerifiedLocation
      ? "Cross-floor lift unavailable"
      : "Ground Floor, North Entrance (Room G-N-002)";

  const primaryGuidance = emergencyRoute?.steps[0]?.text
    ? emergencyRoute.steps.map((s) => s.text).slice(0, 2).join(" ")
    : "Proceed to the Ground Floor North Entrance (Room G-N-002) for immediate 24×7 Emergency triage.";

  useEffect(() => {
    speak(
      emergencyRoute
        ? `Emergency mode active. Emergency Casualty is ${emergencyRoute.totalDistanceM} metres away. ${primaryGuidance}`
        : `Emergency mode active. ${primaryGuidance}`,
      a11y.voiceGuidance,
    );
    const id = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [emergencyRoute, primaryGuidance, a11y.voiceGuidance]);

  return (
    <div className="min-h-dvh bg-destructive-container pb-10">
      <header className="bg-destructive px-4 py-3.5 text-destructive-foreground sm:px-5 sm:py-4">
        <div className="mx-auto flex max-w-3xl items-center gap-3">
          <Siren className="size-6 shrink-0 animate-pulse" />
          <div className="min-w-0">
            <h1 className="truncate font-display text-lg font-semibold">Emergency mode active</h1>
            <p className="truncate text-xs opacity-90">Priority casualty guidance · {seconds}s elapsed</p>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-3xl space-y-4 px-3.5 pt-4 sm:px-5 sm:pt-5">
        <section className="surface-card animate-rise border-destructive/30 p-4 sm:p-5">
          <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-destructive">
            <TriangleAlert className="size-5 shrink-0" /> Emergency / Casualty — {distanceText}
          </p>
          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
            {primaryGuidance}
          </p>
          <FloorMap
            floor="G"
            destination="Emergency"
            currentLocation={currentLocation}
            route={emergencyRoute}
            unavailableFacilities={unavailableFacilities}
            wheelchair
            className="mt-4 min-h-[250px] sm:min-h-[290px]"
          />
        </section>

        <div className="grid gap-2 sm:grid-cols-2">
          <Button asChild size="lg" variant="destructive" className="ripple h-auto min-h-13 rounded-2xl py-3 text-sm sm:min-h-14 sm:text-base">
            <a href="tel:108">
              <PhoneCall className="size-5 shrink-0" /> Call ambulance (108)
            </a>
          </Button>
          <Button
            size="lg"
            variant="outline"
            className="ripple h-auto min-h-13 rounded-2xl bg-surface py-3 text-sm sm:min-h-14 sm:text-base"
            onClick={() => speak(primaryGuidance, true)}
          >
            <Volume2 className="size-5 shrink-0" /> Repeat voice guidance
          </Button>
        </div>

        <section className="surface-card p-5">
          <h2 className="font-display text-sm font-semibold">Emergency Instructions</h2>
          <ul className="mt-3 space-y-3">
            {[
              { icon: HeartPulse, text: "Keep the patient still and seated if they feel faint." },
              { icon: Ambulance, text: "Ground Floor North Entrance (Room G-N-002) handles 24×7 immediate triage." },
              { icon: Siren, text: "Call 108 immediately if ambulance transport is needed." },
            ].map(({ icon: Icon, text }) => (
              <li key={text} className="flex gap-3 text-sm leading-relaxed text-muted-foreground">
                <Icon className="mt-0.5 size-4 shrink-0 text-destructive" />
                {text}
              </li>
            ))}
          </ul>
        </section>

        <Link to="/home" className="block py-2 text-center text-sm font-semibold text-destructive">
          Exit emergency mode
        </Link>
      </div>
    </div>
  );
}
