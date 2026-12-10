import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  Compass,
  FileText,
  FlaskConical,
  Footprints,
  Heart,
  History,
  Info,
  Layers,
  MapPin,
  MessagesSquare,
  Mic,
  Navigation,
  Pill,
  QrCode,
  Radio,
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
import { SectionHeading, StatusBadge } from "@/components/primitives";
import { Button } from "@/components/ui/button";
import {
  DEPARTMENTS,
  DOCTORS,
  FACILITIES,
  HISTORY,
  VERIFIED_START_LOCATIONS,
  type FloorId,
} from "@/lib/hospital-data";
import { speak, useAppState, type Destination } from "@/lib/app-state";

export const Route = createFileRoute("/home")({
  head: () => ({
    meta: [
      { title: "MediNav AI — Hospital Indoor Navigation & Assistant" },
      {
        name: "description",
        content:
          "Smart indoor navigation, live hospital positioning, verified wayfinding, and AI assistance.",
      },
      { property: "og:title", content: "MediNav AI — Hospital Navigation" },
      {
        property: "og:description",
        content: "Search destinations, get turn-by-turn indoor routing, and hospital intelligence.",
      },
    ],
  }),
  component: HomeScreen,
});

// Quick Access Buttons
const QUICK_ACCESS_ITEMS = [
  {
    id: "pharmacy",
    label: "Pharmacy",
    subtitle: "24×7 Dispensary · Level G",
    icon: Pill,
    emoji: "💊",
    badge: "Open 24h",
    tone: "emerald",
    destination: {
      name: "24×7 Pharmacy",
      floor: "G" as FloorId,
      category: "pharmacy" as const,
      description:
        "In-house pharmacy with prescription dispensing, OTC medicines and insurance billing.",
      hours: "Open 24 hours",
      services: ["Prescription dispensing", "OTC medicines", "Insurance billing"],
      open: true,
    },
  },
  {
    id: "doctors",
    label: "Doctors",
    subtitle: "Find consultants & OPD rooms",
    icon: Stethoscope,
    emoji: "🩺",
    badge: `${DOCTORS.filter((d) => d.available).length} On Duty`,
    tone: "blue",
    linkTo: "/doctors",
  },
  {
    id: "laboratory",
    label: "Laboratory",
    subtitle: "Blood test & pathology · Level G",
    icon: FlaskConical,
    emoji: "🧪",
    badge: "Walk-in",
    tone: "cyan",
    destination: {
      name: "Diagnostic Laboratory",
      floor: "G" as FloorId,
      category: "laboratory" as const,
      description: "Blood test, pathology, sample collection and fast-track test reports.",
      hours: "6:00 AM – 10:00 PM",
      services: ["Blood test", "Pathology", "Urine analysis", "Rapid results"],
      open: true,
    },
  },
  {
    id: "xray",
    label: "X-Ray",
    subtitle: "Digital radiography · Level B1",
    icon: Radio,
    emoji: "🩻",
    badge: "No wait",
    tone: "indigo",
    destination: {
      name: "X-Ray Department",
      floor: "B1" as FloorId,
      room: "B1-XR-04",
      category: "imaging" as const,
      description: "Full-body digital X-ray, chest imaging, dental and orthopaedic scans.",
      hours: "Open 24 hours",
      services: ["Chest X-Ray", "Dental X-Ray", "Bone X-Ray", "Fluoroscopy"],
      open: true,
    },
  },
  {
    id: "mri",
    label: "MRI Centre",
    subtitle: "3T MRI scan · Level B1",
    icon: Compass,
    emoji: "🧲",
    badge: "Available",
    tone: "purple",
    destination: {
      name: "MRI Centre",
      floor: "B1" as FloorId,
      room: "B1-MRI-01",
      category: "imaging" as const,
      description: "High-field 3T Magnetic Resonance Imaging with quiet scan technology.",
      hours: "8:00 AM – 8:00 PM",
      services: ["Brain MRI", "Spine MRI", "Cardiac MRI", "Joint MRI"],
      open: true,
    },
  },
  {
    id: "emergency",
    label: "Emergency",
    subtitle: "Casualty & Trauma · Level G",
    icon: Siren,
    emoji: "🚨",
    badge: "Immediate",
    tone: "rose",
    destination: {
      name: "Emergency / Casualty",
      floor: "G" as FloorId,
      room: "G-N-002",
      category: "emergency" as const,
      description: "24×7 Acute trauma, resuscitation and triage emergency entrance.",
      hours: "Open 24 hours",
      services: ["Trauma care", "Ambulance bay", "Resuscitation", "Immediate Triage"],
      open: true,
    },
  },
];

const QUICK_ACCESS_TONES: Record<string, string> = {
  emerald: "bg-emerald-100 text-emerald-700",
  blue: "bg-blue-100 text-blue-700",
  cyan: "bg-cyan-100 text-cyan-700",
  indigo: "bg-indigo-100 text-indigo-700",
  purple: "bg-purple-100 text-purple-700",
  rose: "bg-rose-100 text-rose-700",
};

// AI Assistant suggested prompts
const AI_PROMPTS = [
  { id: "doctor", text: "Find my doctor", icon: Stethoscope },
  { id: "pharmacy", text: "Find the nearest pharmacy", icon: Pill },
  { id: "mri", text: "How do I reach MRI?", icon: Compass },
  { id: "appointment", text: "Show my appointment", icon: Calendar },
];

function HomeScreen() {
  const {
    a11y,
    currentLocation,
    hasVerifiedLocation,
    setCurrentLocation,
    facilityStatus,
    appointment,
    setDestination,
  } = useAppState();
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [aiHint, setAiHint] = useState<string | null>(null);
  const [showStartPicker, setShowStartPicker] = useState(false);
  const appointmentRef = useRef<HTMLDivElement>(null);

  // Single-source-of-truth facility status items (matches A* graph & Navigate page)
  const homeStatusCards = useMemo(() => {
    const preferredIds = ["hs-2", "hs-3", "hs-6", "hs-9"];
    return preferredIds
      .map((id) => facilityStatus.find((s) => s.id === id))
      .filter((item): item is NonNullable<typeof item> => Boolean(item));
  }, [facilityStatus]);

  // Search items across all doctors, departments, facilities and rooms
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];

    const items: Array<{
      id: string;
      title: string;
      subtitle: string;
      category:
        | "doctor"
        | "department"
        | "pharmacy"
        | "laboratory"
        | "imaging"
        | "billing"
        | "emergency"
        | "service";
      destination: Destination;
    }> = [];

    // Search Departments
    for (const d of DEPARTMENTS) {
      if (
        d.name.toLowerCase().includes(q) ||
        d.tags.some((t) => t.includes(q)) ||
        d.wing.toLowerCase().includes(q)
      ) {
        items.push({
          id: `dept-${d.id}`,
          title: d.name,
          subtitle: `Level ${d.floor} · ${d.wing} · ${d.waitMinutes}m wait`,
          category: d.id === "emergency" ? "emergency" : "department",
          destination: {
            name: d.name,
            floor: d.floor,
            category: d.id === "emergency" ? "emergency" : "department",
            description: `${d.name} located at ${d.wing}, Level ${d.floor}.`,
            open: d.open,
          },
        });
      }
    }

    // Search Facilities (Pharmacy, MRI, Lab, Billing, etc.)
    for (const f of FACILITIES) {
      if (
        f.name.toLowerCase().includes(q) ||
        f.type.toLowerCase().includes(q) ||
        f.services.some((s) => s.toLowerCase().includes(q))
      ) {
        items.push({
          id: `fac-${f.id}`,
          title: f.name,
          subtitle: `Level ${f.floor} · ${f.wing} · ${f.hours}`,
          category: f.type,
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

    // Search Doctors
    for (const doc of DOCTORS) {
      if (
        doc.name.toLowerCase().includes(q) ||
        doc.speciality.toLowerCase().includes(q) ||
        doc.room.toLowerCase().includes(q)
      ) {
        items.push({
          id: `doc-${doc.id}`,
          title: doc.name,
          subtitle: `${doc.speciality} · Room ${doc.room} (Level ${doc.floor})`,
          category: "doctor",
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

    // Deduplicate by title
    const seen = new Set<string>();
    return items
      .filter((item) => {
        if (seen.has(item.title)) return false;
        seen.add(item.title);
        return true;
      })
      .slice(0, 8);
  }, [searchQuery]);

  function handleSelectDestination(dest: Destination) {
    setDestination(dest);
    setSearchQuery("");
    setSearchFocused(false);
    navigate({ to: "/navigate" });
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (searchResults.length > 0) {
      handleSelectDestination(searchResults[0]!.destination);
    } else if (searchQuery.trim()) {
      navigate({ to: "/departments" });
    }
  }

  function handleAiPrompt(id: string) {
    if (id === "pharmacy") {
      const item = QUICK_ACCESS_ITEMS.find((i) => i.id === "pharmacy");
      if (item?.destination) return handleSelectDestination(item.destination);
    }
    if (id === "mri") {
      const item = QUICK_ACCESS_ITEMS.find((i) => i.id === "mri");
      if (item?.destination) return handleSelectDestination(item.destination);
    }
    if (id === "doctor") {
      navigate({ to: "/doctors" });
      return;
    }
    if (id === "appointment") {
      if (appointment) {
        appointmentRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      setAiHint(
        "You don't have any upcoming appointments. Search above or use Quick Access to navigate anywhere in the hospital.",
      );
      window.setTimeout(() => setAiHint(null), 6000);
    }
  }

  return (
    <AppShell
      title="MediNav AI"
      subtitle={`${currentLocation.hospital} · Indoor Wayfinding`}
      action={<StatusBadge label="QR Positioning Active" />}
    >
      <div className="space-y-6">
        {/* ── 1. PROMINENT CURRENT LOCATION CARD ── */}
        <section
          className={`relative overflow-hidden rounded-3xl border p-5 shadow-sm sm:p-6 ${
            hasVerifiedLocation
              ? "border-blue-100 bg-gradient-to-br from-blue-50 via-white to-slate-50"
              : "border-amber-200 bg-gradient-to-br from-amber-50/70 via-white to-slate-50"
          }`}
        >
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-600/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-blue-700">
              <span aria-hidden="true">📍</span> Current Indoor Location
            </span>
            {hasVerifiedLocation ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                <CheckCircle2 className="size-3 text-emerald-600" />
                {currentLocation.locationSource === "qr"
                  ? "Verified via QR Anchor"
                  : currentLocation.locationSource === "arrival"
                    ? "Updated on Arrival"
                    : "Selected Manually"}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-100/80 px-2.5 py-1 text-[11px] font-semibold text-amber-900">
                <AlertTriangle className="size-3 text-amber-700" /> Position Not Set
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center sm:gap-4">
              <span
                className={`grid size-12 shrink-0 place-items-center rounded-2xl text-white shadow-md sm:size-14 ${
                  hasVerifiedLocation ? "bg-blue-600 shadow-blue-500/20" : "bg-amber-600 shadow-amber-500/20"
                }`}
              >
                <MapPin className="size-6 sm:size-7" />
              </span>
              <div className="min-w-0 flex-1">
                <h1 className="font-display text-xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                  {hasVerifiedLocation ? currentLocation.floor : "Starting Location Required"}
                </h1>
                <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-sm font-semibold text-slate-700">
                  <span className="break-words">
                    {hasVerifiedLocation
                      ? currentLocation.location
                      : "Scan a QR code or select your starting point before navigating."}
                  </span>
                  {hasVerifiedLocation && (
                    <span className="font-mono text-[11px] font-bold text-blue-700 bg-blue-50 border border-blue-100 rounded-md px-1.5 py-0.5">
                      {currentLocation.anchorId}
                    </span>
                  )}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {hasVerifiedLocation
                    ? currentLocation.locationSource === "qr"
                      ? `${currentLocation.hospital} · Fixed to QR waypoint ${currentLocation.anchorId}`
                      : `${currentLocation.hospital} · Indoor starting point selected`
                    : "Signing in verifies your account only — it does not detect your indoor position."}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                asChild
                size="sm"
                variant={hasVerifiedLocation ? "outline" : "default"}
                className={`h-9 rounded-xl font-semibold text-xs shadow-sm ${
                  hasVerifiedLocation
                    ? "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    : "bg-blue-600 text-white hover:bg-blue-700"
                }`}
              >
                <Link to="/scan">
                  <QrCode className="size-3.5" /> {hasVerifiedLocation ? "Rescan Anchor" : "Scan QR Code"}
                </Link>
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setShowStartPicker((v) => !v)}
                className="h-9 rounded-xl border-slate-200 bg-white font-semibold text-xs text-slate-700 shadow-sm hover:bg-slate-50"
              >
                <MapPin className="size-3.5 text-blue-600" /> Select Starting Point
              </Button>
              <Button
                asChild
                size="sm"
                variant="outline"
                className="h-9 rounded-xl border-slate-200 bg-white font-semibold text-xs text-slate-700 shadow-sm hover:bg-slate-50"
              >
                <Link to="/navigate">
                  <Compass className="size-3.5 text-blue-600" /> View Map
                </Link>
              </Button>
            </div>
          </div>

          {showStartPicker && (
            <div className="mt-4 border-t border-slate-200/80 pt-3">
              <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Choose a verified starting point
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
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
                      setShowStartPicker(false);
                    }}
                    className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-xs transition-colors hover:border-blue-400 hover:bg-blue-50/50"
                  >
                    <div>
                      <p className="font-bold text-slate-900">{opt.label}</p>
                      <p className="text-[10px] font-mono text-slate-500">{opt.anchorId}</p>
                    </div>
                    <ChevronRight className="size-3.5 text-blue-600" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* ── 2. DESTINATION SEARCH (MAIN HERO ACTION) ── */}
        <section className="relative">
          <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-md shadow-slate-200/50 sm:p-6">
            <label htmlFor="main-destination-search" className="block text-center sm:text-left">
              <span className="block font-display text-xl font-bold text-slate-900 sm:text-2xl">
                Where do you want to go?
              </span>
              <span className="mt-1 block text-xs text-slate-500 sm:text-sm">
                Search doctors, departments, rooms, labs, pharmacy or emergency
              </span>
            </label>

            <form onSubmit={handleSearchSubmit} className="relative mt-4">
              <div className="flex flex-col gap-2 rounded-2xl border-2 border-slate-200 bg-slate-50/70 p-2.5 transition-all focus-within:border-blue-600 focus-within:bg-white focus-within:ring-4 focus-within:ring-blue-100 sm:flex-row sm:items-center sm:px-4 sm:py-2">
                <div className="flex min-w-0 flex-1 items-center gap-2 px-1.5 sm:px-0">
                  <Search className="size-5 shrink-0 text-blue-600" />
                  <input
                    id="main-destination-search"
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onFocus={() => setSearchFocused(true)}
                    placeholder="e.g. Pharmacy, MRI, Billing, Cardiology..."
                    className="min-w-0 flex-1 bg-transparent py-1.5 text-sm font-medium text-slate-900 outline-none placeholder:text-slate-400 sm:py-2 sm:text-base"
                    autoComplete="off"
                  />

                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      className="rounded-full p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-600"
                      aria-label="Clear search input"
                    >
                      <X className="size-4" />
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-end gap-1.5 border-t border-slate-200 pt-2 sm:border-l sm:border-t-0 sm:pl-2 sm:pt-0">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-9 shrink-0 rounded-xl text-blue-600 hover:bg-blue-50"
                    onClick={() => speak("Where would you like to navigate?", a11y.voiceGuidance)}
                    aria-label="Voice input search"
                    title="Speak destination"
                  >
                    <Mic className="size-4" />
                  </Button>
                  <Button
                    type="submit"
                    className="h-9 flex-1 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white shadow-sm hover:bg-blue-700 sm:flex-none"
                  >
                    Find Route
                  </Button>
                </div>
              </div>

              {/* Autocomplete Dropdown */}
              <AnimatePresence>
                {searchFocused && searchQuery.trim().length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    className="absolute inset-x-0 top-full z-50 mt-2 max-h-80 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-xl"
                  >
                    {searchResults.length > 0 ? (
                      <ul className="space-y-1">
                        {searchResults.map((res) => (
                          <li key={res.id}>
                            <button
                              type="button"
                              onClick={() => handleSelectDestination(res.destination)}
                              className="flex w-full items-center justify-between rounded-xl p-3 text-left transition-colors hover:bg-blue-50"
                            >
                              <div className="flex items-center gap-3">
                                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-blue-100/70 text-blue-700">
                                  {res.category === "pharmacy" && <Pill className="size-4" />}
                                  {res.category === "doctor" && <Stethoscope className="size-4" />}
                                  {res.category === "laboratory" && (
                                    <FlaskConical className="size-4" />
                                  )}
                                  {res.category === "imaging" && <Radio className="size-4" />}
                                  {res.category === "emergency" && (
                                    <Siren className="size-4 text-rose-600" />
                                  )}
                                  {res.category === "department" && (
                                    <Building2 className="size-4" />
                                  )}
                                  {res.category === "billing" && <FileText className="size-4" />}
                                  {res.category === "service" && <Zap className="size-4" />}
                                </span>
                                <div>
                                  <p className="text-sm font-bold text-slate-900">{res.title}</p>
                                  <p className="text-xs text-slate-500">{res.subtitle}</p>
                                </div>
                              </div>
                              <span className="flex items-center gap-1 text-xs font-semibold text-blue-600">
                                Select <ChevronRight className="size-3.5" />
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <div className="p-4 text-center text-xs text-slate-500">
                        No hospital locations matched &ldquo;{searchQuery}&rdquo;. Try
                        &ldquo;Pharmacy&rdquo;, &ldquo;MRI&rdquo;, or &ldquo;Billing&rdquo;.
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </form>
          </div>
        </section>

        {/* ── 3. QUICK ACCESS DESTINATIONS ── */}
        <section>
          <div className="flex flex-wrap items-end justify-between gap-2 mb-3">
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-slate-900">Quick Access</h2>
              <p className="text-xs text-slate-500">
                One-tap hospital wayfinding to frequently visited facilities
              </p>
            </div>
            <Link to="/departments" className="shrink-0 text-xs font-semibold text-blue-600 hover:underline">
              All Departments →
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-6">
            {QUICK_ACCESS_ITEMS.map((item) => {
              const tile = `grid size-10 shrink-0 place-items-center rounded-2xl text-xl shadow-sm sm:size-11 sm:text-2xl ${
                QUICK_ACCESS_TONES[item.tone] ?? "bg-blue-100"
              } group-hover:scale-105 transition-transform`;

              const cardInner = (
                <>
                  <div className="flex w-full flex-wrap items-start justify-between gap-1.5">
                    <span className={tile}>{item.emoji}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        item.tone === "emerald" || item.tone === "rose"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {item.badge}
                    </span>
                  </div>
                  <div className="mt-2.5 min-w-0 w-full sm:mt-3">
                    <h3 className="truncate font-display text-sm font-bold text-slate-900 group-hover:text-blue-600">
                      {item.label}
                    </h3>
                    <p className="mt-0.5 text-[11px] text-slate-500 line-clamp-1">
                      {item.subtitle}
                    </p>
                  </div>
                  <ArrowRight className="mt-2 size-3.5 text-slate-300 transition-all group-hover:translate-x-0.5 group-hover:text-blue-600" />
                </>
              );

              if (item.linkTo) {
                return (
                  <Link
                    key={item.id}
                    to={item.linkTo}
                    className="group flex flex-col items-start rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md"
                  >
                    {cardInner}
                  </Link>
                );
              }

              return (
                <motion.button
                  key={item.id}
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => {
                    if (item.destination) handleSelectDestination(item.destination);
                  }}
                  className="group flex flex-col items-start rounded-2xl border border-slate-200 bg-white p-3.5 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md"
                >
                  {cardInner}
                </motion.button>
              );
            })}
          </div>
        </section>

        {/* ── 4. APPOINTMENT (ONLY SHOWN IF USER HAS AN ACTIVE APPOINTMENT) ── */}
        {appointment && (
          <section
            ref={appointmentRef}
            className="rounded-3xl border border-blue-200 bg-blue-50/60 p-5 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="grid size-8 place-items-center rounded-xl bg-blue-600 text-white">
                  <Calendar className="size-4" />
                </span>
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700">
                    Confirmed Appointment
                  </span>
                  <h3 className="font-display text-base font-bold text-slate-900">
                    {appointment.doctorName}
                  </h3>
                </div>
              </div>
              <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-blue-700 shadow-sm border border-blue-100">
                {appointment.time} · Token {appointment.token}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 text-xs">
              <div className="rounded-xl bg-white p-2.5 border border-blue-100">
                <span className="text-slate-500">Department</span>
                <p className="font-bold text-slate-900">{appointment.department}</p>
              </div>
              <div className="rounded-xl bg-white p-2.5 border border-blue-100">
                <span className="text-slate-500">OPD Room</span>
                <p className="font-bold text-slate-900">{appointment.room}</p>
              </div>
              <div className="rounded-xl bg-white p-2.5 border border-blue-100">
                <span className="text-slate-500">Level</span>
                <p className="font-bold text-slate-900">Level {appointment.floor}</p>
              </div>
              <div className="rounded-xl bg-white p-2.5 border border-blue-100">
                <span className="text-slate-500">Queue Status</span>
                <p className="font-bold text-slate-900">{appointment.waitingAhead} ahead</p>
              </div>
            </div>

            <div className="mt-4 flex gap-2">
              <Button
                size="sm"
                className="rounded-xl bg-blue-600 font-semibold text-xs text-white hover:bg-blue-700"
                onClick={() =>
                  handleSelectDestination({
                    name: appointment.doctorName,
                    floor: appointment.floor,
                    room: appointment.room,
                    category: "doctor",
                    doctorSpeciality: appointment.specialty,
                    description: `Appointment with ${appointment.doctorName} at ${appointment.department}.`,
                  })
                }
              >
                <Navigation className="size-3.5" /> Navigate to Room {appointment.room}
              </Button>
            </div>
          </section>
        )}

        {/* ── 5. AI ASSISTANT SECTION ── */}
        <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-blue-600 text-white shadow-sm">
                <Bot className="size-5" />
              </span>
              <div className="min-w-0">
                <span className="block truncate text-[11px] font-bold uppercase tracking-wider text-blue-600">
                  MediNav AI Assistant
                </span>
                <h3 className="truncate font-display text-base font-bold text-slate-900">
                  How can I help you today?
                </h3>
              </div>
            </div>
            <Button
              asChild
              size="sm"
              variant="ghost"
              className="shrink-0 rounded-xl text-xs font-semibold text-blue-600"
            >
              <Link to="/assistant">
                Open Chat <ArrowRight className="ml-1 size-3.5" />
              </Link>
            </Button>
          </div>

          <p className="mt-2 text-xs text-slate-600 leading-relaxed">
            Ask any question about doctors, room locations, prescription pickups, or step-free
            routes.
          </p>

          <div className="mt-3 flex flex-wrap gap-2">
            {AI_PROMPTS.map((prompt) => (
              <button
                key={prompt.id}
                type="button"
                onClick={() => handleAiPrompt(prompt.id)}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-left text-xs font-medium text-slate-700 shadow-sm transition-all hover:-translate-y-0.5 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
              >
                <prompt.icon className="size-3 shrink-0 text-blue-600" />
                <span>&ldquo;{prompt.text}&rdquo;</span>
              </button>
            ))}
          </div>

          {aiHint && (
            <p className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
              {aiHint}
            </p>
          )}
        </section>

        {/* ── 6. COMPACT LIVE HOSPITAL STATUS ── */}
        <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="size-2 rounded-full bg-emerald-500 animate-pulse" />
              <h3 className="font-display text-sm font-bold text-slate-900">
                Live Hospital Status
              </h3>
            </div>
            <span className="text-[11px] font-medium text-slate-400">
              Updated live · Campus telemetry
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 min-[380px]:grid-cols-2 sm:grid-cols-4">
            {homeStatusCards.map((st) => {
              const isOk = st.status === "operational";
              const statusLabel =
                st.status === "operational"
                  ? "Operational"
                  : st.status === "maintenance"
                    ? "Maintenance"
                    : st.status === "closed"
                      ? "Closed"
                      : "Busy";
              return (
                <div
                  key={st.id}
                  className={`min-w-0 rounded-2xl border p-3 ${
                    isOk
                      ? "border-emerald-100 bg-emerald-50/50"
                      : "border-amber-200 bg-amber-50/60"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span className="text-xs font-bold text-slate-900">{st.title}</span>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        isOk
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {isOk ? (
                        <CheckCircle2 className="size-2.5" />
                      ) : (
                        <AlertTriangle className="size-2.5" />
                      )}
                      {statusLabel}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500 break-words">{st.detail}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* ── RECENT RECENT DESTINATIONS / ANNOUNCEMENTS ── */}
        <div className="grid gap-4 sm:grid-cols-2">
          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display text-sm font-bold text-slate-900">Recent Destinations</h3>
              <Link to="/history" className="text-xs font-semibold text-blue-600 hover:underline">
                History
              </Link>
            </div>
            <ul className="space-y-2">
              {HISTORY.slice(0, 3).map((h) => {
                const [cleanName, roomPart] = h.destination.split(" — Room ");
                return (
                  <li key={h.id}>
                    <button
                      type="button"
                      onClick={() =>
                        handleSelectDestination({
                          name: cleanName || h.destination,
                          floor: h.floor,
                          ...(roomPart ? { room: roomPart.trim() } : {}),
                          category: "department",
                        })
                      }
                      className="flex w-full items-center justify-between rounded-xl p-2.5 text-left transition-colors hover:bg-slate-50"
                    >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-600">
                        <MapPin className="size-3.5" />
                      </span>
                      <div className="truncate">
                        <p className="truncate text-xs font-bold text-slate-800">{h.destination}</p>
                        <p className="text-[10px] text-slate-400">
                          Level {h.floor} · {h.date}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 text-[11px] font-semibold text-blue-600">
                      {h.durationMin} min
                    </span>
                  </button>
                </li>
                );
              })}
            </ul>
          </section>

          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="font-display text-sm font-bold text-slate-900 mb-3">
              Campus Wayfinding Notice
            </h3>
            <div className="rounded-2xl border border-blue-100 bg-blue-50/50 p-3.5 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-blue-900">
                <Compass className="size-3.5 text-blue-600" />
                Step-Free A* Navigation Active
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                All routes prioritize operational elevators, wide ramp corridors, and visual wall QR
                anchors for wheelchair and low-vision accessibility.
              </p>
            </div>
          </section>
        </div>
      </div>
    </AppShell>
  );
}
