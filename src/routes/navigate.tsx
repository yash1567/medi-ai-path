import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import {
  Accessibility,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  CornerUpRight,
  Eye,
  FileText,
  FlaskConical,
  Footprints,
  Gauge,
  Info,
  Layers,
  MapPin,
  Mic,
  Navigation,
  Pause,
  Pill,
  Play,
  QrCode,
  Radio,
  RotateCcw,
  RotateCw,
  ScanEye,
  Search,
  ShieldCheck,
  Siren,
  Sparkles,
  Stethoscope,
  Users,
  Volume2,
  X,
  Zap,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { AppShell } from "@/components/app-shell";
import { FloorMap } from "@/components/floor-map";
import { AgenticBadge, SectionHeading } from "@/components/primitives";
import { Button } from "@/components/ui/button";
import {
  FLOORS,
  FLOOR_LAYOUT_STATUS,
  type FloorId,
  DEPARTMENTS,
  FACILITIES,
  DOCTORS,
  VERIFIED_START_LOCATIONS,
  getUnavailableFacilityKeys,
  getFloorRooms,
} from "@/lib/hospital-data";
import { hospitalGraph } from "@/lib/navigation/graph";
import {
  advanceDemoWalkerDistance,
  DEMO_POSITIONING_PROVIDER,
  DEMO_SPEED_OPTIONS,
  evaluateDemoProgress,
  getStepStartDistanceM,
  validateRouteGeometryForSimulation,
  type DemoSpeedMultiplier,
} from "@/lib/navigation/demo-walker";
import { speak, useAppState, type Destination, type RouteStep } from "@/lib/app-state";

export const Route = createFileRoute("/navigate")({
  head: () => ({
    meta: [
      { title: "Indoor Navigation — MediNav AI" },
      {
        name: "description",
        content:
          "Turn-by-turn indoor hospital wayfinding with A* routing, step-free accessibility, and live floor maps.",
      },
      { property: "og:title", content: "Indoor Hospital Navigation — MediNav AI" },
      {
        property: "og:description",
        content: "Reliable, step-free indoor routing for patients, visitors, and wheelchairs.",
      },
    ],
  }),
  component: NavigateScreen,
});

const FLOW_STEPS = ["Current Location", "Destination", "Route", "Guidance", "Arrival"];

const QUICK_SUGGESTIONS = [
  {
    name: "24×7 Pharmacy",
    floor: "G" as FloorId,
    category: "pharmacy" as const,
    description: "Prescription dispensing & medications",
    hours: "Open 24 hours",
    services: ["Prescription dispensing", "OTC medicines", "Insurance billing"],
    open: true,
  },
  {
    name: "MRI Centre",
    floor: "B1" as FloorId,
    room: "B1-MRI-01",
    category: "imaging" as const,
    description: "3T High-field Magnetic Resonance Imaging",
    hours: "8:00 AM – 8:00 PM",
    services: ["Brain MRI", "Spine MRI", "Cardiac MRI"],
    open: true,
  },
  {
    name: "Cardiology",
    floor: "1" as FloorId,
    room: "1-E-114",
    category: "department" as const,
    description: "Outpatient cardiac consultations & ECG",
    hours: "8:00 AM – 6:00 PM",
    open: true,
  },
  {
    name: "Diagnostic Laboratory",
    floor: "G" as FloorId,
    category: "laboratory" as const,
    description: "Blood test & rapid pathology sample collection",
    hours: "6:00 AM – 10:00 PM",
    services: ["Blood test", "Pathology", "Rapid results"],
    open: true,
  },
  {
    name: "X-Ray Department",
    floor: "B1" as FloorId,
    room: "B1-XR-04",
    category: "imaging" as const,
    description: "Digital radiography & bone scans",
    hours: "Open 24 hours",
    services: ["Chest X-Ray", "Dental X-Ray", "Bone X-Ray"],
    open: true,
  },
  {
    name: "Emergency / Casualty",
    floor: "G" as FloorId,
    room: "G-N-002",
    category: "emergency" as const,
    description: "24×7 Acute trauma & resuscitation",
    hours: "Open 24 hours",
    open: true,
  },
];

function NavigateScreen() {
  const {
    currentLocation,
    currentLocationNodeId,
    hasVerifiedLocation,
    setCurrentLocation,
    destination,
    destinationNodeId,
    destinationSeq,
    route,
    routeDiagnostics,
    navigationActive,
    navigationStatus,
    setDestination,
    startNavigation,
    pauseNavigation,
    resumeNavigation,
    cancelNavigation,
    stopNavigation,
    reachDestination,
    a11y,
    setA11y,
    routePreferences,
    setRoutePreferences,
    facilityStatus,
    setFacilityOperationalStatus,
    facilityChangeNotice,
    dismissFacilityChangeNotice,
  } = useAppState();

  const navigate = useNavigate();

  // Explicitly separated location, destination, route, and map-preview states
  const activeRoute = route;
  const currentFloorId: FloorId = currentLocation.floorId;
  const destinationFloorId: FloorId | null = activeRoute?.targetFloor ?? destination?.floor ?? null;
  const [displayedFloorId, setDisplayedFloorId] = useState<FloorId>(
    destinationFloorId ?? currentFloorId,
  );
  const [stepIndex, setStepIndex] = useState(0);
  const [traveledDistanceM, setTraveledDistanceM] = useState(0);
  const [demoSpeed, setDemoSpeed] = useState<DemoSpeedMultiplier>(1);
  const timerRef = useRef<number | null>(null);
  const lastTickMsRef = useRef<number | null>(null);
  const lastSpokenStepRef = useRef<number>(-1);
  const speedRef = useRef<DemoSpeedMultiplier>(demoSpeed);
  speedRef.current = demoSpeed;
  const [showWhyRoute, setShowWhyRoute] = useState(false);
  const [showRerouteAlert, setShowRerouteAlert] = useState(false);
  const [showOriginPicker, setShowOriginPicker] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  // Instant destination search across departments, facilities, and doctors
  const destinationSearchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: Array<{ id: string; title: string; subtitle: string; destination: Destination }> = [];

    for (const d of DEPARTMENTS) {
      if (d.name.toLowerCase().includes(q) || d.tags.some((t) => t.includes(q)) || d.wing.toLowerCase().includes(q)) {
        results.push({
          id: `dept-${d.id}`,
          title: d.name,
          subtitle: `Level ${d.floor} · ${d.wing}`,
          destination: {
            name: d.name,
            floor: d.floor,
            category: d.id === "emergency" ? "emergency" : "department",
            description: `${d.name} at ${d.wing}, Level ${d.floor}.`,
            open: d.open,
          },
        });
      }
    }
    for (const f of FACILITIES) {
      if (f.name.toLowerCase().includes(q) || f.type.toLowerCase().includes(q) || f.services.some((s) => s.toLowerCase().includes(q))) {
        results.push({
          id: `fac-${f.id}`,
          title: f.name,
          subtitle: `Level ${f.floor} · ${f.wing}`,
          destination: {
            name: f.name,
            floor: f.floor,
            category: f.type,
            description: `${f.name} offering ${f.services.join(", ")}.`,
            hours: f.hours,
            services: f.services,
            open: f.open,
          },
        });
      }
    }
    for (const doc of DOCTORS) {
      if (doc.name.toLowerCase().includes(q) || doc.speciality.toLowerCase().includes(q) || doc.room.toLowerCase().includes(q)) {
        results.push({
          id: `doc-${doc.id}`,
          title: doc.name,
          subtitle: `${doc.speciality} · Room ${doc.room} (Level ${doc.floor})`,
          destination: {
            name: doc.name,
            floor: doc.floor,
            room: doc.room,
            category: "doctor",
            doctorSpeciality: doc.speciality,
            description: `Consultant ${doc.speciality} in Room ${doc.room}, Level ${doc.floor}.`,
            open: doc.available,
          },
        });
      }
    }
    const seen = new Set<string>();
    return results.filter((item) => {
      if (seen.has(item.title)) return false;
      seen.add(item.title);
      return true;
    }).slice(0, 6);
  }, [searchQuery]);

  // Sync displayedFloorId automatically to route/destination floor on every destination
  // selection or route calculation (never leaves map stuck on an unrelated floor like Level 2).
  useEffect(() => {
    if (destination) {
      setDisplayedFloorId(activeRoute?.targetFloor ?? destination.floor);
      setStepIndex(0);
      setTraveledDistanceM(0);
      lastSpokenStepRef.current = -1;
    } else {
      setDisplayedFloorId(currentFloorId);
      setStepIndex(0);
      setTraveledDistanceM(0);
      lastSpokenStepRef.current = -1;
    }
  }, [destination, destinationSeq, activeRoute?.targetFloor, currentFloorId]);

  const steps: RouteStep[] = route && route.steps.length > 0 ? route.steps : [];
  const routeGeometry = useMemo(() => validateRouteGeometryForSimulation(activeRoute), [activeRoute]);
  const simSnapshot = useMemo(
    () =>
      evaluateDemoProgress(
        activeRoute,
        traveledDistanceM,
        navigationStatus === "arrived",
      ),
    [activeRoute, traveledDistanceM, navigationStatus],
  );

  const effectiveStepIndex =
    navigationActive && routeGeometry.valid ? simSnapshot.stepIndex : stepIndex;
  const currentStep = steps[effectiveStepIndex] ?? steps[0];
  const isLastStep = steps.length > 0 && effectiveStepIndex >= steps.length - 1;

  // Compute remaining distance directly from simulated position along actual A* route edges
  const totalDist = route ? route.totalDistanceM : 0;
  const remainingDist = useMemo(() => {
    if (!route || !destination) return 0;
    if (navigationStatus === "arrived") return 0;
    if (!navigationActive) return totalDist;
    if (routeGeometry.valid) return simSnapshot.remainingDistanceM;

    const edges = route.pathEdges ?? [];
    if (edges.length > 0 && edges.length === steps.length) {
      return Math.round(edges.slice(stepIndex).reduce((sum, e) => sum + e.distance, 0));
    }
    if (steps.length > 1) {
      const ratio = Math.max(0, (steps.length - 1 - stepIndex) / (steps.length - 1));
      return Math.round(totalDist * ratio);
    }
    return totalDist;
  }, [route, destination, navigationStatus, navigationActive, routeGeometry.valid, simSnapshot.remainingDistanceM, stepIndex, totalDist, steps.length]);

  const progressPercent = useMemo(() => {
    if (navigationStatus === "arrived") return 100;
    if (!navigationActive || steps.length === 0) return 0;
    if (routeGeometry.valid) return simSnapshot.progressPercent;
    if (totalDist > 0) {
      return Math.min(95, Math.round(((totalDist - remainingDist) / totalDist) * 100));
    }
    return Math.min(95, Math.round((stepIndex / Math.max(1, steps.length)) * 100));
  }, [navigationStatus, navigationActive, steps.length, routeGeometry.valid, simSnapshot.progressPercent, totalDist, remainingDist, stepIndex]);

  const etaMinutes = useMemo(() => {
    if (!destination || !route) return 0;
    if (navigationStatus === "arrived") return 0;
    if (!navigationActive) {
      return Math.max(1, route.estimatedMinutes || Math.round(totalDist / 55));
    }
    if (routeGeometry.valid) return simSnapshot.etaMinutes;
    return remainingDist <= 0 ? 0 : Math.max(1, Math.round(remainingDist / 55));
  }, [destination, route, navigationStatus, navigationActive, routeGeometry.valid, simSnapshot.etaMinutes, totalDist, remainingDist]);

  // Single-interval demo walking loop: guaranteed single timer, pauses/cleans up cleanly across re-renders
  useEffect(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }

    if (!navigationActive || navigationStatus !== "navigating" || !activeRoute || !routeGeometry.valid) {
      lastTickMsRef.current = null;
      return;
    }

    lastTickMsRef.current = performance.now();
    timerRef.current = window.setInterval(() => {
      const now = performance.now();
      const prevTime = lastTickMsRef.current ?? now;
      lastTickMsRef.current = now;
      const dtSec = Math.min(0.25, Math.max(0.01, (now - prevTime) / 1000));

      setTraveledDistanceM((prevDist) => {
        const { nextDistanceM, reachedEnd } = advanceDemoWalkerDistance(
          activeRoute,
          prevDist,
          dtSec,
          speedRef.current,
        );
        if (reachedEnd) {
          if (timerRef.current !== null) {
            window.clearInterval(timerRef.current);
            timerRef.current = null;
          }
          window.setTimeout(() => {
            reachDestination();
            if (destination) {
              speak(`You have arrived at ${destination.name}.`, a11y.voiceGuidance);
            }
          }, 0);
        }
        return nextDistanceM;
      });
    }, 100);

    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      lastTickMsRef.current = null;
    };
  }, [navigationActive, navigationStatus, activeRoute, routeGeometry.valid, reachDestination, destination, a11y.voiceGuidance]);

  // Synchronize displayed map floor and spoken instruction as demo walker crosses waypoints / lifts
  useEffect(() => {
    if (!navigationActive || navigationStatus !== "navigating" || !routeGeometry.valid) return;
    setStepIndex(simSnapshot.stepIndex);
    setDisplayedFloorId(simSnapshot.currentFloorId);

    if (simSnapshot.stepIndex !== lastSpokenStepRef.current) {
      lastSpokenStepRef.current = simSnapshot.stepIndex;
      const stepObj = steps[simSnapshot.stepIndex];
      if (stepObj?.text) {
        speak(stepObj.text, a11y.voiceGuidance);
      }
    }
  }, [
    navigationActive,
    navigationStatus,
    routeGeometry.valid,
    simSnapshot.stepIndex,
    simSnapshot.currentFloorId,
    steps,
    a11y.voiceGuidance,
  ]);

  const handleStartDemo = () => {
    if (!activeRoute || !destination) return;
    setTraveledDistanceM(0);
    setStepIndex(0);
    lastSpokenStepRef.current = 0;
    startNavigation();
    const startFloor = steps[0]?.floor ?? currentFloorId;
    setDisplayedFloorId(startFloor);
    if (steps[0]?.text) {
      speak(steps[0].text, a11y.voiceGuidance);
    }
  };

  const handlePauseResumeDemo = () => {
    if (!navigationActive) return;
    if (navigationStatus === "paused") {
      resumeNavigation();
    } else if (navigationStatus === "navigating") {
      pauseNavigation();
    }
  };

  const handleNextStep = () => {
    if (!navigationActive || steps.length === 0) return;
    if (a11y.haptics && typeof navigator !== "undefined" && navigator.vibrate) {
      navigator.vibrate(35);
    }
    if (effectiveStepIndex < steps.length - 1) {
      const nextIdx = effectiveStepIndex + 1;
      setStepIndex(nextIdx);
      setTraveledDistanceM(getStepStartDistanceM(activeRoute, nextIdx));
      lastSpokenStepRef.current = nextIdx;
      const nextStep = steps[nextIdx];
      if (nextStep) {
        setDisplayedFloorId(nextStep.floor);
        speak(nextStep.text, a11y.voiceGuidance);
      }
    } else {
      // Arrival occurs ONLY after final route waypoint is completed
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      reachDestination();
      if (destination) {
        speak(`You have arrived at ${destination.name}.`, a11y.voiceGuidance);
      }
    }
  };

  const handlePrevStep = () => {
    if (!navigationActive || effectiveStepIndex <= 0) return;
    if (a11y.haptics && typeof navigator !== "undefined" && navigator.vibrate) {
      navigator.vibrate(25);
    }
    const prevIdx = effectiveStepIndex - 1;
    setStepIndex(prevIdx);
    setTraveledDistanceM(getStepStartDistanceM(activeRoute, prevIdx));
    lastSpokenStepRef.current = prevIdx;
    const prevStep = steps[prevIdx];
    if (prevStep) {
      setDisplayedFloorId(prevStep.floor);
    }
  };

  const handleRestartDemo = () => {
    setTraveledDistanceM(0);
    setStepIndex(0);
    lastSpokenStepRef.current = 0;
    const startFloor = steps[0]?.floor ?? currentFloorId;
    setDisplayedFloorId(startFloor);
    resumeNavigation();
    if (steps[0]?.text) {
      speak(steps[0].text, a11y.voiceGuidance);
    }
  };

  const handleCancelDemo = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    cancelNavigation();
    setTraveledDistanceM(0);
    setStepIndex(0);
    lastSpokenStepRef.current = -1;
    if (destination) {
      setDisplayedFloorId(destinationFloorId ?? destination.floor);
    }
  };

  // Floor-specific room and spatial graph data for the currently displayed floor tab
  const selectedFloorInfo = FLOORS.find((f) => f.id === displayedFloorId);
  const selectedFloorRooms = useMemo(() => getFloorRooms(displayedFloorId), [displayedFloorId]);
  const selectedFloorNodes = hospitalGraph.getNodesByFloor(displayedFloorId);

  // Single-source-of-truth campus telemetry (synced with AppState & A* pathfinder)
  const unavailableFacilities = useMemo(
    () => getUnavailableFacilityKeys(facilityStatus),
    [facilityStatus],
  );
  const lift2 = facilityStatus.find((s) => s.facilityKey === "lift-2" || s.title === "Lift 2");
  const lift3 = facilityStatus.find((s) => s.facilityKey === "lift-3" || s.title === "Lift 3");
  const closedSections = facilityStatus
    .filter((s) => s.status === "closed" || s.status === "maintenance")
    .map((s) => s.title);

  return (
    <AppShell
      title={destination ? `Route to ${destination.name}` : "Indoor Navigation"}
      subtitle={`${currentLocation.hospital} · ${hasVerifiedLocation ? currentLocation.floor : "Starting location required"}`}
      action={
        <AgenticBadge
          label={
            navigationStatus === "navigating"
              ? "Demo Walking Active"
              : navigationStatus === "paused"
                ? "Demo Paused"
                : navigationStatus === "ready"
                  ? "Route Preview"
                  : navigationStatus === "arrived"
                    ? "Arrived"
                    : navigationStatus === "error"
                      ? "Route Unavailable"
                      : "Ready"
          }
        />
      }
    >
      <div className="space-y-5">
        {/* ── LOCATION BAR & STARTING LOCATION PICKER ── */}
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-2.5 shadow-sm text-xs space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`grid size-6 place-items-center rounded-full ${
                  hasVerifiedLocation ? "bg-blue-100 text-blue-700" : "bg-amber-100 text-amber-700"
                }`}
              >
                <MapPin className="size-3.5" />
              </span>
              <span className="text-slate-500">From:</span>
              {hasVerifiedLocation ? (
                <>
                  <strong className="text-slate-800">
                    {currentLocation.location} ({currentLocation.floor})
                  </strong>
                  <span className="font-mono text-[11px] text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded">
                    {currentLocation.anchorId}
                  </span>
                </>
              ) : (
                <strong className="text-amber-800">Starting Location Not Set</strong>
              )}
              <button
                type="button"
                onClick={() => setShowOriginPicker((v) => !v)}
                className="ml-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 hover:bg-blue-50"
              >
                {hasVerifiedLocation ? "Change" : "Select Starting Point"}
              </button>
            </div>

            {destination && (
              <div className="flex items-center gap-2">
                <span className="text-slate-400">→</span>
                <span className="text-slate-500">To:</span>
                <strong className="text-blue-700">{destination.name}</strong>
                <span className="text-slate-500 text-[11px]">Level {destination.floor}</span>
                <button
                  type="button"
                  onClick={stopNavigation}
                  className="ml-2 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  title="Clear destination"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            )}
          </div>

          {(!hasVerifiedLocation || showOriginPicker) && (
            <div className="border-t border-slate-100 pt-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <p className="text-[11px] font-semibold text-slate-600">
                  {hasVerifiedLocation
                    ? "Select a verified starting point:"
                    : "Select your starting location (or scan a hospital QR anchor) before navigating:"}
                </p>
                <Link
                  to="/scan"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:underline"
                >
                  <QrCode className="size-3" /> Scan QR Code
                </Link>
              </div>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {VERIFIED_START_LOCATIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setCurrentLocation({
                        hospital: "Apollo Metro Institute",
                        floor: opt.floor,
                        floorId: opt.floorId,
                        location: opt.location,
                        anchorId: opt.anchorId,
                        locationSource: "manual",
                      });
                      setShowOriginPicker(false);
                    }}
                    className={`flex items-center justify-between rounded-xl border px-3 py-1.5 text-left text-[11px] transition-colors ${
                      currentLocation.anchorId === opt.anchorId && hasVerifiedLocation
                        ? "border-blue-500 bg-blue-50 font-semibold text-blue-900"
                        : "border-slate-200 bg-slate-50/60 hover:border-blue-300 hover:bg-blue-50/40"
                    }`}
                  >
                    <span>{opt.label}</span>
                    <span className="font-mono text-[10px] text-slate-500">{opt.anchorId}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* ── FACILITY STATUS CHANGE NOTICE ── */}
        {facilityChangeNotice && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 shadow-sm"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="size-4 shrink-0 text-amber-700" />
              <span className="font-medium">{facilityChangeNotice}</span>
            </div>
            <button
              type="button"
              onClick={dismissFacilityChangeNotice}
              className="rounded-lg p-1 text-amber-700 hover:bg-amber-100"
              aria-label="Dismiss notice"
            >
              <X className="size-3.5" />
            </button>
          </div>
        )}

        {/* ── NAVIGATION FLOW STEPPER ── */}
        <div
          className="rounded-2xl border border-slate-200 bg-white px-2.5 py-2.5 shadow-sm sm:px-4 sm:py-3"
          role="group"
          aria-label="Navigation flow"
        >
          <ol className="grid grid-cols-5 items-start gap-1 sm:flex sm:items-center sm:gap-2">
            {FLOW_STEPS.map((label, i) => {
              const arrived = navigationStatus === "arrived";
              const isError = Boolean(destination && !route);
              const done = arrived
                ? i < 4
                : !destination
                  ? i === 0
                  : isError
                    ? i < 2
                    : navigationStatus === "navigating"
                      ? i < 3
                      : i < 2;
              const active = arrived
                ? i === 4
                : !destination
                  ? i === 1
                  : isError
                    ? i === 2
                    : navigationStatus === "navigating"
                      ? i === 3
                      : i === 2;
              return (
                <Fragment key={label}>
                  <li
                    className={`flex min-w-0 flex-col items-center gap-1 text-center sm:flex-row sm:gap-1.5 sm:text-left ${
                      done
                        ? "text-emerald-700"
                        : isError && active
                          ? "text-rose-700"
                          : active
                            ? "text-blue-700"
                            : "text-slate-400"
                    }`}
                  >
                    <span
                      className={`grid size-6 shrink-0 place-items-center rounded-full text-[10px] font-bold ${
                        done
                          ? "bg-emerald-100 text-emerald-700"
                          : isError && active
                            ? "bg-rose-600 text-white"
                            : active
                              ? "bg-blue-600 text-white"
                              : "bg-slate-100 text-slate-400"
                      }`}
                    >
                      {done ? <CheckCircle2 className="size-3.5" /> : i + 1}
                    </span>
                    <span className={`max-w-full truncate text-[10px] leading-tight sm:whitespace-nowrap sm:text-xs ${active ? "font-bold" : ""}`}>
                      {label}
                    </span>
                  </li>
                  {i < FLOW_STEPS.length - 1 && (
                    <span
                      aria-hidden="true"
                      className={`hidden h-px min-w-2 flex-1 sm:block ${done ? "bg-emerald-300" : "bg-slate-200"}`}
                    />
                  )}
                </Fragment>
              );
            })}
          </ol>
        </div>

        {/* ── 1. DESTINATION REACHED CELEBRATION STATE ── */}
        {navigationStatus === "arrived" && destination && (
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="rounded-3xl border-2 border-emerald-500/30 bg-gradient-to-br from-emerald-50 via-white to-emerald-50/30 p-6 text-center shadow-lg"
          >
            <div className="mx-auto grid size-16 place-items-center rounded-full bg-emerald-100 text-emerald-600 shadow-sm">
              <CheckCircle2 className="size-9" />
            </div>
            <span className="mt-3 inline-block rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
              Destination Reached
            </span>
            <h2 className="mt-2 font-display text-2xl font-bold text-slate-900">
              You Have Arrived!
            </h2>
            <p className="mt-1 text-sm font-semibold text-slate-700">
              Welcome to {destination.name} {destination.room ? `· Room ${destination.room}` : ""}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Level {destination.floor} · Journey completed successfully
            </p>

            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Button
                onClick={stopNavigation}
                className="rounded-xl bg-blue-600 text-xs font-semibold text-white shadow-sm hover:bg-blue-700"
              >
                Find Another Destination
              </Button>
              <Button
                asChild
                variant="outline"
                className="rounded-xl border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Link to="/home">Return to Home</Link>
              </Button>
            </div>
          </motion.div>
        )}

        {/* ── 2. STATE: NO DESTINATION SELECTED ── */}
        {!destination && (
          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-col items-center text-center max-w-md mx-auto">
              <span className="grid size-12 place-items-center rounded-2xl bg-blue-50 text-blue-600">
                <Compass className="size-6" />
              </span>
              <h2 className="mt-3 font-display text-lg font-bold text-slate-900 sm:text-xl">
                Please select your destination
              </h2>
              <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                {hasVerifiedLocation ? (
                  <>
                    Choose a hospital department, clinic, room, or service to compute turn-by-turn
                    indoor routing from your position at <strong>{currentLocation.location}</strong> ({currentLocation.floor}).
                  </>
                ) : (
                  <>Select your starting point above (or scan a QR anchor), then pick a destination to compute indoor routing.</>
                )}
              </p>

              {/* Inline Search Bar */}
              <div className="mt-4 w-full relative">
                <div className="flex items-center gap-2 rounded-2xl border-2 border-slate-200 bg-slate-50/70 px-4 py-2 transition-all focus-within:border-blue-600 focus-within:bg-white focus-within:ring-4 focus-within:ring-blue-100">
                  <Search className="size-4 shrink-0 text-blue-600" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search destination (e.g. Pharmacy, MRI, Cardiology, X-Ray)..."
                    className="min-w-0 flex-1 bg-transparent py-1 text-xs sm:text-sm font-medium text-slate-900 outline-none placeholder:text-slate-400"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      className="rounded-full p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-600"
                      aria-label="Clear search"
                    >
                      <X className="size-3.5" />
                    </button>
                  )}
                </div>

                {/* Instant autocomplete dropdown */}
                {searchQuery.trim().length > 0 && (
                  <div className="absolute inset-x-0 top-full z-30 mt-1 max-h-60 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl text-left">
                    {destinationSearchResults.length > 0 ? (
                      <ul className="space-y-1">
                        {destinationSearchResults.map((res) => (
                          <li key={res.id}>
                            <button
                              type="button"
                              onClick={() => {
                                setDestination(res.destination);
                                setSearchQuery("");
                              }}
                              className="flex w-full items-center justify-between rounded-xl p-2.5 text-left transition-colors hover:bg-blue-50"
                            >
                              <div>
                                <p className="text-xs font-bold text-slate-900">{res.title}</p>
                                <p className="text-[11px] text-slate-500">{res.subtitle}</p>
                              </div>
                              <span className="flex items-center gap-0.5 text-[11px] font-semibold text-blue-600">
                                Select <ChevronRight className="size-3" />
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="p-3 text-center text-xs text-slate-500">
                        No locations matching &ldquo;{searchQuery}&rdquo;. Try Pharmacy, MRI, Cardiology, or X-Ray.
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <Button
                  asChild
                  size="sm"
                  className="rounded-xl bg-blue-600 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <Link to="/departments">
                    <Search className="size-3.5" /> Browse All Departments
                  </Link>
                </Button>
                <Button
                  asChild
                  size="sm"
                  variant="outline"
                  className="rounded-xl border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Link to="/doctors">
                    <Stethoscope className="size-3.5" /> Doctor Directory
                  </Link>
                </Button>
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-slate-100">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-3">
                Quick Destination Suggestions
              </p>
              <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2 sm:grid-cols-3">
                {QUICK_SUGGESTIONS.map((item) => (
                  <button
                    key={item.name}
                    type="button"
                    onClick={() => setDestination(item)}
                    className="flex min-w-0 flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/50 p-3 text-left transition-all hover:border-blue-300 hover:bg-blue-50/50"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-bold text-xs text-slate-900">{item.name}</p>
                      <p className="text-[10px] text-slate-500 mt-0.5 line-clamp-1">
                        {item.description}
                      </p>
                    </div>
                    <span className="mt-2 text-[10px] font-semibold text-blue-600">
                      Level {item.floor} →
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Explicitly disabled Start Navigation button */}
            <div className="mt-6 pt-4 border-t border-slate-100 flex flex-col items-center">
              <Button
                size="lg"
                disabled
                className="h-11 w-full max-w-md rounded-2xl bg-slate-100 font-semibold text-xs text-slate-400 cursor-not-allowed border border-slate-200"
              >
                <Navigation className="size-4" /> Start Navigation (Select Destination First)
              </Button>
              <p className="mt-1.5 text-[11px] text-slate-400 text-center">
                Start Navigation remains disabled until a valid destination has been chosen.
              </p>
            </div>
          </section>
        )}

        {/* ── 3. STATE: DESTINATION SELECTED - PREVIEW & DESTINATION DETAILS ── */}
        {destination && navigationStatus !== "arrived" && (
          <section className="rounded-3xl border border-blue-100 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-blue-600 text-white shadow-sm">
                  {destination.category === "pharmacy" && <Pill className="size-6" />}
                  {destination.category === "doctor" && <Stethoscope className="size-6" />}
                  {destination.category === "laboratory" && <FlaskConical className="size-6" />}
                  {destination.category === "imaging" && <Radio className="size-6" />}
                  {destination.category === "emergency" && (
                    <Siren className="size-6 text-rose-200" />
                  )}
                  {(!destination.category || destination.category === "department") && (
                    <Building2 className="size-6" />
                  )}
                </span>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
                      {destination.category === "pharmacy" && "Hospital Pharmacy"}
                      {destination.category === "doctor" && "Doctor Consultation"}
                      {destination.category === "laboratory" && "Diagnostic Laboratory"}
                      {destination.category === "imaging" && "Diagnostic Imaging"}
                      {destination.category === "emergency" && "Emergency Care"}
                      {(!destination.category || destination.category === "department") &&
                        "Clinical Department"}
                    </span>
                    {destination.open !== undefined && (
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${destination.open ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-slate-100 text-slate-600"}`}
                      >
                        <span
                          className={`size-1.5 rounded-full ${destination.open ? "bg-emerald-500" : "bg-slate-400"}`}
                        />
                        {destination.open ? "Open Now" : "Closed"}
                      </span>
                    )}
                  </div>

                  <h2 className="mt-1 font-display text-xl font-bold text-slate-900 sm:text-2xl">
                    {destination.name}
                  </h2>

                  {destination.doctorSpeciality && (
                    <p className="text-xs font-semibold text-blue-700">
                      {destination.doctorSpeciality}
                    </p>
                  )}

                  <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">
                    {destination.description ??
                      `Located on Level ${destination.floor}${destination.room ? `, Room ${destination.room}` : ""}.`}
                  </p>

                  {/* Destination metadata chips */}
                  <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-semibold text-slate-700">
                      Level {destination.floor}
                    </span>
                    {destination.room && (
                      <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-semibold text-slate-700">
                        Room {destination.room}
                      </span>
                    )}
                    {destination.hours && (
                      <span className="rounded-lg bg-blue-50 px-2.5 py-1 font-semibold text-blue-700">
                        {destination.hours}
                      </span>
                    )}
                    {destination.services && destination.services.length > 0 && (
                      <span className="text-slate-500 text-[11px]">
                        Services: {destination.services.slice(0, 3).join(", ")}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Start / Cancel Navigation CTA */}
              <div className="flex flex-col sm:items-end gap-2">
                {!route ? (
                  <Button
                    size="lg"
                    disabled
                    className="h-12 rounded-2xl bg-slate-100 px-6 font-semibold text-slate-400 cursor-not-allowed border border-slate-200"
                  >
                    <Navigation className="size-4" /> Route Unavailable
                  </Button>
                ) : !navigationActive ? (
                  <Button
                    size="lg"
                    onClick={handleStartDemo}
                    className="h-12 rounded-2xl bg-blue-600 px-6 font-semibold text-white shadow-md shadow-blue-500/20 hover:bg-blue-700"
                  >
                    <Play className="size-4" /> Start Navigation
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleCancelDemo}
                    className="h-9 rounded-xl border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <X className="size-3.5" /> Cancel Navigation
                  </Button>
                )}
              </div>
            </div>
          </section>
        )}

        {/* ── 3A. STATE: STARTING LOCATION REQUIRED FOR SELECTED DESTINATION ── */}
        {destination && !hasVerifiedLocation && navigationStatus !== "arrived" && (
          <div className="rounded-3xl border border-amber-200 bg-amber-50/80 p-5 text-amber-950 shadow-sm" role="status">
            <div className="flex items-start gap-3.5">
              <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-amber-200 text-amber-900">
                <MapPin className="size-5" />
              </span>
              <div className="flex-1">
                <h3 className="font-display text-sm font-bold">Starting Location Required</h3>
                <p className="mt-1 text-xs text-amber-900/80 leading-relaxed">
                  Please scan a hospital QR code or select your current starting point above before computing a route to &ldquo;{destination.name}&rdquo;.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ── 3B. STATE: DESTINATION UNREACHABLE ERROR BANNER ── */}
        {hasVerifiedLocation && destination && !activeRoute && navigationStatus !== "arrived" && (
          <div className="rounded-3xl border border-rose-200 bg-rose-50/80 p-5 text-rose-900 shadow-sm" role="alert">
            <div className="flex items-start gap-3.5">
              <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-rose-200 text-rose-800">
                <AlertTriangle className="size-5" />
              </span>
              <div className="flex-1">
                <h3 className="font-display text-sm font-bold text-rose-900">
                  {routeDiagnostics?.reason === "missing_destination_node"
                    ? "Indoor Route Not Mapped Yet"
                    : routeDiagnostics?.reason === "unavailable_facility"
                      ? "Route Unavailable — Facility Under Maintenance"
                      : "Route Unavailable"}
                </h3>
                <p className="mt-1 text-xs text-rose-700 leading-relaxed">
                  {routeDiagnostics?.userMessage ??
                    "No active path could be calculated to this destination from your current location."}
                </p>
                <p className="mt-1 text-[11px] text-rose-600/90">
                  From {currentLocation.location} ({currentFloorId === "G" ? "Ground Floor" : `Level ${currentFloorId}`}
                  {currentLocationNodeId ? "" : " · unmapped"}) to &ldquo;{destination.name}&rdquo; (Level {destination.floor}
                  {destinationNodeId ? "" : " · unmapped in graph"})
                  {destination.open === false ? " · Currently listed as Closed" : ""}.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={stopNavigation}
                    className="h-8 rounded-xl border-rose-300 bg-white text-xs font-semibold text-rose-800 hover:bg-rose-100"
                  >
                    Clear Destination
                  </Button>
                  <Button
                    asChild
                    size="sm"
                    className="h-8 rounded-xl bg-rose-600 text-xs font-semibold text-white hover:bg-rose-700"
                  >
                    <Link to="/departments">Browse Mapped Departments</Link>
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── 4. LIVE FACILITY STATUS & REROUTE CONTROLS ── */}
        <AnimatePresence>
          {showRerouteAlert && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-900 shadow-sm space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-amber-200/70 text-amber-800">
                    <AlertTriangle className="size-4" />
                  </span>
                  <div className="text-xs">
                    <p className="font-bold">Live Facility Status &amp; Dynamic Routing</p>
                    <p className="opacity-90">
                      Lift 2: <strong>{lift2?.status ?? "operational"}</strong> · Lift 3:{" "}
                      <strong>{lift3?.status ?? "maintenance"}</strong>
                      {closedSections.length > 0 ? ` · Closed/Maint: ${closedSections.join(", ")}` : ""}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowRerouteAlert(false)}
                  className="rounded-lg p-1 text-amber-800 hover:bg-amber-100"
                  aria-label="Close facility panel"
                >
                  <X className="size-3.5" />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const next = lift2?.status === "operational" ? "maintenance" : "operational";
                    setFacilityOperationalStatus("lift-2", next);
                  }}
                  className="h-8 rounded-xl border-amber-300 bg-white text-xs font-semibold text-amber-900 hover:bg-amber-100"
                >
                  {lift2?.status === "operational"
                    ? "Simulate Lift 2 Maintenance"
                    : "Restore Lift 2 Operational"}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setShowRerouteAlert(false)}
                  className="h-8 text-xs font-semibold hover:bg-amber-100"
                >
                  Close
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── 4B & 5. DEMO NAVIGATION MODE (SIMULATED INDOOR MOVEMENT) ── */}
        {destination && navigationActive && currentStep && (
          <section
            aria-label="Demo Navigation Mode"
            className="rounded-3xl border-2 border-blue-600 bg-gradient-to-br from-blue-50/90 via-white to-slate-50 p-4 sm:p-5 shadow-md space-y-4"
          >
            {/* Honest Demo Mode Header */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-3 py-1 text-[11px] font-bold text-white shadow-sm">
                  <Navigation className="size-3" />{" "}
                  {navigationStatus === "paused"
                    ? "Demo Mode — Paused"
                    : `Demo Mode — Simulated Walking (${demoSpeed}×)`}
                </span>
                <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-blue-700">
                  Step {effectiveStepIndex + 1} of {steps.length}
                </span>
              </div>

              <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
                <span>{progressPercent}% Complete</span>
                <span className="text-slate-300">•</span>
                <span className="text-blue-700">{remainingDist} m left</span>
                <span className="text-slate-300">•</span>
                <span>~{etaMinutes} min</span>
              </div>
            </div>

            {/* Progress Bar */}
            <div className="space-y-1">
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-blue-600 transition-all duration-150"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <p className="text-[11px] text-slate-500">
                {DEMO_POSITIONING_PROVIDER.label}
                {routeGeometry.valid
                  ? ` · Traveled ${Math.round(simSnapshot.traveledDistanceM)} of ${totalDist} m.`
                  : ` · ${routeGeometry.reason}`}
              </p>
            </div>

            {/* Active Instruction Card */}
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-white p-3.5 shadow-sm">
              <div className="flex items-center gap-3 min-w-0">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-600 text-white shadow-sm">
                  <CornerUpRight className="size-5" />
                </span>
                <div className="min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600">
                    Current Instruction · Level {currentStep.floor}
                  </span>
                  <p className="text-sm font-bold text-slate-900">{currentStep.text}</p>
                </div>
              </div>
              <span className="shrink-0 rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700 border border-blue-100">
                {currentStep.dist}
              </span>
            </div>

            {/* Demo Playback, Speed & Step Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  onClick={handlePauseResumeDemo}
                  variant={navigationStatus === "paused" ? "default" : "outline"}
                  className={`h-9 rounded-xl text-xs font-semibold ${
                    navigationStatus === "paused"
                      ? "bg-blue-600 text-white hover:bg-blue-700"
                      : "border-slate-300 bg-white text-slate-800 hover:bg-slate-100"
                  }`}
                >
                  {navigationStatus === "paused" ? (
                    <>
                      <Play className="size-3.5" /> Resume
                    </>
                  ) : (
                    <>
                      <Pause className="size-3.5" /> Pause
                    </>
                  )}
                </Button>

                <div
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1"
                  role="group"
                  aria-label="Demo walking speed"
                >
                  <Gauge className="ml-1.5 size-3.5 text-slate-500" />
                  {DEMO_SPEED_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setDemoSpeed(opt.value)}
                      aria-pressed={demoSpeed === opt.value}
                      className={`rounded-lg px-2 py-1 text-[11px] font-bold transition-colors ${
                        demoSpeed === opt.value
                          ? "bg-blue-600 text-white"
                          : "text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <Button
                  size="sm"
                  variant="outline"
                  onClick={handlePrevStep}
                  disabled={effectiveStepIndex === 0}
                  className="h-9 rounded-xl border-slate-200 bg-white text-xs font-semibold text-slate-700"
                >
                  <ChevronLeft className="size-4" /> Prev Step
                </Button>
                <Button
                  size="sm"
                  onClick={handleNextStep}
                  className={`h-9 rounded-xl text-xs font-semibold text-white shadow-sm ${
                    isLastStep ? "bg-emerald-600 hover:bg-emerald-700" : "bg-blue-600 hover:bg-blue-700"
                  }`}
                >
                  {isLastStep ? (
                    <>
                      <CheckCircle2 className="size-4" /> Complete Final Step &amp; Arrive
                    </>
                  ) : (
                    <>
                      Next Step <ArrowRight className="size-4" />
                    </>
                  )}
                </Button>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={handleRestartDemo}
                  className="h-9 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  <RotateCcw className="size-3.5" /> Restart Demo
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={handleCancelDemo}
                  className="h-9 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50"
                >
                  <X className="size-3.5" /> Cancel Navigation
                </Button>
              </div>
            </div>
          </section>
        )}

        {/* ── 6. MAIN FLOOR MAP & LIVE STATS ── */}
        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          {/* Map Top Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-3 text-xs">
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1.5 font-bold text-slate-800">
                <Compass className="size-4 text-blue-600" />
                Heading 340° NNW
              </span>
              <span className="text-slate-300">•</span>
              <span className="flex items-center gap-1 font-medium text-emerald-700">
                <Users className="size-3.5" /> Corridors Clear
              </span>
            </div>

            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setShowRerouteAlert(!showRerouteAlert)}
                className="h-8 text-xs font-semibold text-slate-600 hover:text-slate-900"
              >
                <RotateCw className="size-3.5 text-blue-600" /> Reroute
              </Button>
            </div>
          </div>

          <FloorMap
            floor={displayedFloorId}
            destination={destination ? destination.name : undefined}
            destinationFloor={destinationFloorId ?? undefined}
            onSelectFloor={setDisplayedFloorId}
            route={activeRoute}
            currentLocation={currentLocation}
            activeNodeId={navigationActive ? currentStep?.nodeId : undefined}
            simulatedPosition={navigationActive && routeGeometry.valid ? simSnapshot.position : null}
            unavailableFacilities={unavailableFacilities}
            wheelchair={a11y.wheelchair}
            showRoute={Boolean(destination && activeRoute)}
            className="min-h-[260px] sm:min-h-[340px]"
          />

          {/* Metric Bar: ETA, Distance, Floor */}
          <div className="grid grid-cols-3 divide-x divide-slate-100 border-t border-slate-100 bg-white py-3 text-center">
            <div className="min-w-0 px-1.5 sm:px-3">
              <div className="flex items-center justify-center gap-1 text-blue-600">
                <Clock className="size-3.5 shrink-0" />
                <span className="truncate text-[9px] font-bold uppercase tracking-wider text-slate-400 sm:text-[10px]">
                  {navigationActive ? "Est. Left" : "ETA"}
                </span>
              </div>
              <p className="mt-0.5 font-display text-base font-bold text-slate-900 sm:text-lg">
                {destination ? `${etaMinutes} min` : "--"}
              </p>
              <p className="truncate text-[10px] text-slate-400">Walking pace</p>
            </div>

            <div className="min-w-0 px-1.5 sm:px-3">
              <div className="flex items-center justify-center gap-1 text-blue-600">
                <Footprints className="size-3.5 shrink-0" />
                <span className="truncate text-[9px] font-bold uppercase tracking-wider text-slate-400 sm:text-[10px]">
                  {navigationActive ? "Remaining" : "Distance"}
                </span>
              </div>
              <p className="mt-0.5 font-display text-base font-bold text-slate-900 sm:text-lg">
                {destination ? `${navigationActive ? remainingDist : totalDist} m` : "--"}
              </p>
              <p className="truncate text-[10px] text-slate-400">
                {destination
                  ? navigationStatus === "arrived"
                    ? "Arrived"
                    : navigationActive
                      ? navigationStatus === "paused"
                        ? `Paused · ${effectiveStepIndex + 1}/${steps.length}`
                        : `Step ${effectiveStepIndex + 1} of ${steps.length}`
                      : "Route Ready"
                  : `At ${currentLocation.location}`}
              </p>
            </div>

            <div className="min-w-0 px-1.5 sm:px-3">
              <div className="flex items-center justify-center gap-1 text-blue-600">
                <Layers className="size-3.5 shrink-0" />
                <span className="truncate text-[9px] font-bold uppercase tracking-wider text-slate-400 sm:text-[10px]">
                  Target Floor
                </span>
              </div>
              <p className="mt-0.5 font-display text-base font-bold text-slate-900 sm:text-lg">
                {destination ? `Level ${destinationFloorId ?? destination.floor}` : `Level ${currentFloorId}`}
              </p>
              <p className="truncate text-[10px] text-slate-400">
                {!destination
                  ? "Select dest."
                  : !activeRoute
                    ? "Unavailable"
                    : activeRoute.floorsTraversed && activeRoute.floorsTraversed.length > 1
                      ? "Via Lift 2"
                      : "Same level"}
              </p>
            </div>
          </div>

          {/* Route progress line */}
          {destination && navigationActive && (
            <div className="h-1.5 w-full bg-slate-100">
              <div
                className="h-full bg-blue-600 transition-all duration-500"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          )}
        </section>

        {/* ── 7. FLOOR LEVEL SWITCHER & FLOOR-FILTERED ROOM DIRECTORY ── */}
        <div className="space-y-3">
          {destination && destinationFloorId && displayedFloorId !== destinationFloorId && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs text-blue-900">
              <span>
                Previewing <strong>Level {displayedFloorId}</strong> · Active destination{" "}
                <strong>{destination.name}</strong> is on <strong>Level {destinationFloorId}</strong>.
              </span>
              <button
                type="button"
                onClick={() => setDisplayedFloorId(destinationFloorId)}
                className="rounded-xl bg-blue-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-blue-700"
              >
                Show Destination Floor (Level {destinationFloorId})
              </button>
            </div>
          )}

          <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Floor selector">
            {FLOORS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setDisplayedFloorId(f.id)}
                aria-pressed={displayedFloorId === f.id}
                className="shrink-0 rounded-2xl border border-slate-200 bg-white px-4 py-2 text-left text-xs font-semibold text-slate-600 shadow-sm transition-all aria-pressed:border-blue-600 aria-pressed:bg-blue-50 aria-pressed:text-blue-700"
              >
                <span className="block font-display text-sm font-bold">{f.short}</span>
                <span className="block max-w-[8rem] truncate text-[10px] opacity-80">
                  {f.label.split("—")[1]?.trim()}
                </span>
              </button>
            ))}
          </div>

          <section
            aria-label={`Rooms on Level ${displayedFloorId}`}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-700">
                  {selectedFloorInfo ? selectedFloorInfo.label : `Level ${displayedFloorId}`}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Showing {selectedFloorRooms.length} rooms strictly for Level {displayedFloorId}
                </p>
                {FLOOR_LAYOUT_STATUS[displayedFloorId] && (
                  <p className="mt-0.5 text-[10px] text-slate-500">
                    {FLOOR_LAYOUT_STATUS[displayedFloorId].detail}
                  </p>
                )}
              </div>
              {selectedFloorNodes.length > 0 ? (
                FLOOR_LAYOUT_STATUS[displayedFloorId]?.status === "demonstration" ? (
                  <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">
                    Demo Layout ({selectedFloorNodes.length} nodes · Partial)
                  </span>
                ) : (
                  <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                    A* Mapped ({selectedFloorNodes.length} nodes)
                  </span>
                )
              ) : (
                <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">
                  Floor map not configured
                </span>
              )}
            </div>

            {selectedFloorRooms.length > 0 ? (
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {selectedFloorRooms.map((room) => {
                  const mappedNode = room.spatialNodeId
                    ? hospitalGraph.getNode(room.spatialNodeId)
                    : undefined;
                  return (
                    <div
                      key={room.roomId}
                      className="rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900 truncate">{room.roomName}</span>
                        <span className="shrink-0 font-mono text-[10px] font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">
                          {room.roomId}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500 truncate">
                        {room.department} · {room.availabilityStatus}
                      </p>
                      <p className="mt-1 text-[10px] text-slate-400 font-mono truncate">
                        {mappedNode
                          ? `${mappedNode.isDemoLayout ? "Demo Node" : "Node"}: ${mappedNode.id} (${mappedNode.x}, ${mappedNode.y})`
                          : "Directory only — unmapped in A* graph"}
                      </p>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                Floor map not configured — no rooms registered on Level {displayedFloorId}.
              </p>
            )}
          </section>
        </div>

        {/* ── 8. EXPLAINABLE AI: "WHY THIS ROUTE?" (EXPANDABLE) ── */}
        {destination && (
          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <button
              type="button"
              onClick={() => setShowWhyRoute(!showWhyRoute)}
              className="flex w-full items-center justify-between text-left"
            >
              <div className="flex items-center gap-2.5">
                <span className="grid size-8 place-items-center rounded-xl bg-blue-50 text-blue-600">
                  <Sparkles className="size-4" />
                </span>
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900">Why this route?</h3>
                  <p className="text-xs text-slate-500">
                    Explainable AI routing breakdown from MediNav Graph Engine
                  </p>
                </div>
              </div>
              <ChevronDown
                className={`size-4 text-slate-400 transition-transform ${showWhyRoute ? "rotate-180" : ""}`}
              />
            </button>

            <AnimatePresence>
              {showWhyRoute && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="mt-4 pt-3 border-t border-slate-100 space-y-2 text-xs text-slate-700"
                >
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="size-4 text-emerald-600 shrink-0" />
                    <span>
                      <strong>Shorter distance:</strong> Optimal path computed across {totalDist}{" "}
                      metres via the open main corridors.
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="size-4 text-emerald-600 shrink-0" />
                    <span>
                      <strong>Step-free route:</strong>{" "}
                      {a11y.wheelchair
                        ? "Wheelchair mode is on — ramp and accessible-lift pathways are enforced."
                        : "This path uses corridor transitions that avoid restricted service stairs."}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="size-4 text-emerald-600 shrink-0" />
                    <span>
                      <strong>Lift &amp; ramp status:</strong>{" "}
                      {lift2?.status === "operational"
                        ? `Lift 2 is operational and wheelchair accessible${lift3?.status !== "operational" ? " (Lift 3 is under maintenance, so it is excluded)" : ""}.`
                        : "Lift 2 is currently under maintenance and excluded from A* routing."}
                      {routePreferences.preferRamps
                        ? " Ramp preference enabled (no inter-floor ramps exist in current demo graph)."
                        : ""}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="size-4 text-emerald-600 shrink-0" />
                    <span>
                      <strong>Corridor currently open:</strong> Main Atrium telemetry reports clear
                      transit
                      {closedSections.length > 0
                        ? ` (closed ${closedSections.join(", ")} sections were excluded from this route)`
                        : ""}
                      .
                    </span>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </section>
        )}

        {/* ── 9. ACCESSIBILITY OPTIONS ── */}
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2.5 mb-3">
            <span className="grid size-8 place-items-center rounded-xl bg-blue-50 text-blue-600">
              <Accessibility className="size-4" />
            </span>
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900">
                Route Accessibility Mode
              </h3>
              <p className="text-xs text-slate-500">
                Customize route guidance for mobility and visual needs
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 min-[380px]:grid-cols-3">
            <button
              type="button"
              onClick={() => {
                setA11y({ wheelchair: false, largeText: false });
              }}
              className={`rounded-xl border p-2.5 text-center text-xs font-semibold transition-all ${
                !a11y.wheelchair && !a11y.largeText
                  ? "border-blue-600 bg-blue-50 text-blue-700 shadow-sm"
                  : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
              }`}
            >
              Standard Route
            </button>
            <button
              type="button"
              onClick={() => {
                setA11y({ wheelchair: true });
              }}
              className={`rounded-xl border p-2.5 text-center text-xs font-semibold transition-all ${
                a11y.wheelchair
                  ? "border-blue-600 bg-blue-50 text-blue-700 shadow-sm"
                  : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
              }`}
            >
              Wheelchair
            </button>
            <button
              type="button"
              onClick={() => {
                setA11y({ largeText: !a11y.largeText });
              }}
              className={`rounded-xl border p-2.5 text-center text-xs font-semibold transition-all ${
                a11y.largeText
                  ? "border-blue-600 bg-blue-50 text-blue-700 shadow-sm"
                  : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
              }`}
            >
              Low Vision
            </button>
          </div>

          {/* Checkable Route Preference Options */}
          <div className="mt-3.5 pt-3 border-t border-slate-100 flex flex-wrap gap-4 text-xs font-medium text-slate-700">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={routePreferences.preferLifts}
                onChange={(e) => setRoutePreferences({ preferLifts: e.target.checked })}
                className="size-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span>Prefer lifts</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={routePreferences.preferRamps}
                onChange={(e) => setRoutePreferences({ preferRamps: e.target.checked })}
                className="size-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span>Prefer ramps</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={routePreferences.avoidStairs}
                onChange={(e) => setRoutePreferences({ avoidStairs: e.target.checked })}
                className="size-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span>Avoid stairs</span>
            </label>
          </div>
        </section>

        {/* ── 10. TURN-BY-TURN DIRECTIONS LIST ── */}
        {destination && steps.length > 0 && (
          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Step-by-Step Directions
                </h3>
                <p className="text-xs text-slate-500">
                  {steps.length} guidance steps to {destination.name}
                </p>
              </div>
              {navigationActive && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleNextStep}
                  className="rounded-full text-xs font-semibold"
                >
                  {isLastStep ? "Complete Final Step" : "Next Step"}{" "}
                  <ArrowRight className="ml-1 size-3.5" />
                </Button>
              )}
            </div>

            <ol className="space-y-2.5">
              {steps.map((st, idx) => {
                const isCurrent = idx === stepIndex && navigationActive;
                return (
                  <li
                    key={st.id}
                    className={`flex items-start gap-3 rounded-2xl p-3 transition-colors ${
                      isCurrent
                        ? "border-2 border-blue-600 bg-blue-50/70"
                        : "border border-slate-100 bg-slate-50/50"
                    }`}
                  >
                    <span
                      className={`grid size-7 shrink-0 place-items-center rounded-xl text-xs font-bold ${
                        isCurrent ? "bg-blue-600 text-white" : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
                        <p
                          className={`min-w-0 flex-1 text-xs font-semibold ${isCurrent ? "text-blue-900 font-bold" : "text-slate-800"}`}
                        >
                          {st.text}
                        </p>
                        <span className="shrink-0 text-[10px] font-bold text-slate-500">
                          {st.dist}
                        </span>
                      </div>
                      {isCurrent && (
                        <p className="mt-1 text-[11px] font-bold text-blue-600 flex items-center gap-1">
                          <span className="size-1.5 rounded-full bg-blue-600 animate-ping" />
                          Current instruction
                        </p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        )}

        {/* ── 11. TOOLBAR ACTIONS ── */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Button
            className="h-11 rounded-xl text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 shadow-sm"
            onClick={() =>
              speak(
                destination
                  ? (currentStep?.text ?? `Navigating to ${destination.name}`)
                  : `You are at ${currentLocation.location}, ${currentLocation.floor}.`,
                true,
              )
            }
          >
            <Volume2 className="size-4 text-blue-600" /> Voice Guidance
          </Button>

          <Button
            asChild
            variant="outline"
            className="h-11 rounded-xl text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 shadow-sm"
          >
            <Link to="/ar">
              <ScanEye className="size-4 text-blue-600" /> AR Wayfinding
            </Link>
          </Button>

          <Button
            asChild
            variant="outline"
            className="h-11 rounded-xl text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 shadow-sm"
          >
            <Link to="/scan">
              <QrCode className="size-4 text-blue-600" /> Scan Anchor
            </Link>
          </Button>

          <Button
            asChild
            variant="outline"
            className="h-11 rounded-xl text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 shadow-sm"
          >
            <Link to="/emergency">
              <Siren className="size-4 text-rose-600" /> Emergency
            </Link>
          </Button>
        </div>
      </div>
    </AppShell>
  );
}
