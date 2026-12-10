import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bot,
  ChevronRight,
  Cpu,
  Mic,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Volume2,
  Zap,
} from "lucide-react";
import { motion } from "framer-motion";
import { AppShell } from "@/components/app-shell";
import { ExplainCard, StatusBadge } from "@/components/primitives";
import { Button } from "@/components/ui/button";
import {
  DEPARTMENTS,
  DOCTORS,
  FACILITIES,
  SUGGESTED_QUESTIONS,
  getUnavailableFacilityKeys,
  type FloorId,
} from "@/lib/hospital-data";
import {
  buildNavigationRoute,
  speak,
  useAppState,
  type CurrentLocation,
  type Destination,
  type RoutePreferences,
} from "@/lib/app-state";
import type { HospitalStatusItem } from "@/lib/hospital-data";
import {
  askHospitalAssistantFn,
  type AskAssistantInput,
  type AskAssistantResponse,
} from "@/lib/ai/assistant.functions";

export const Route = createFileRoute("/assistant")({
  head: () => ({
    meta: [
      { title: "MediNav AI Assistant — Explainable Wayfinding" },
      {
        name: "description",
        content:
          "Ask the MediNav assistant for hospital departments, doctors, wait times and A* routes — every answer explains its graph reasoning.",
      },
      { property: "og:title", content: "MediNav AI Assistant" },
      { property: "og:description", content: "Gemini-powered hospital wayfinding assistant integrated with live A* routing and facility telemetry." },
    ],
  }),
  component: AssistantScreen,
});

interface AssistantAction {
  label: string;
  destination?: Destination;
  routeTo?: "/navigate" | "/departments" | "/doctors" | "/emergency" | "/scan" | "/ar";
  enableWheelchair?: boolean;
  prompt?: string;
}

interface Msg {
  id: string;
  role: "user" | "agent";
  text: string;
  source?: "gemini" | "fallback";
  model?: string;
  reasons?: string[];
  actions?: AssistantAction[];
  timestamp: string;
}

export interface AssistantContext {
  currentLocation: CurrentLocation;
  hasVerifiedLocation: boolean;
  wheelchair: boolean;
  routePreferences: RoutePreferences;
  facilityStatus: HospitalStatusItem[];
}

export function generateAssistantReply(question: string, ctx: AssistantContext): Msg {
  const q = question.trim().toLowerCase();
  const time = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const unavailable = getUnavailableFacilityKeys(ctx.facilityStatus);
  const lift2 = ctx.facilityStatus.find((f) => f.facilityKey === "lift-2" || f.title === "Lift 2");
  const lift3 = ctx.facilityStatus.find((f) => f.facilityKey === "lift-3" || f.title === "Lift 3");
  const lift2Available = lift2?.status === "operational";

  const computeRouteSummary = (dest: Destination) => {
    if (!ctx.hasVerifiedLocation) {
      return {
        route: null,
        summary: `Starting location is not set yet. Scan a hospital QR anchor or choose a starting point first to calculate the exact distance to ${dest.name} (Level ${dest.floor}).`,
        reason: "Indoor location has not been verified (account login does not determine indoor position).",
      };
    }

    const r = buildNavigationRoute(
      ctx.currentLocation,
      dest,
      ctx.wheelchair,
      ctx.routePreferences,
      unavailable,
    );

    if (!r) {
      return {
        route: null,
        summary: `No available route to ${dest.name} (Level ${dest.floor}) from ${ctx.currentLocation.location} with the current facility and accessibility restrictions.`,
        reason: !lift2Available && dest.floor !== ctx.currentLocation.floorId
          ? `Lift 2 is currently ${lift2?.status ?? "unavailable"}, and no alternative cross-floor connection exists in the hospital graph.`
          : `Destination ${dest.name} is not mapped with walkable graph connections or is blocked by accessibility filters.`,
      };
    }

    const transitionNote =
      r.floorsTraversed && r.floorsTraversed.length > 1
        ? `via Lift 2 (${r.floorsTraversed.map((f) => `Level ${f}`).join(" → ")})`
        : `on Level ${dest.floor} (same floor)`;

    return {
      route: r,
      summary: `${dest.name} is ${r.totalDistanceM} metres away (approx. ${r.estimatedMinutes} min walk) ${transitionNote}.`,
      reason: `A* computed ${r.totalDistanceM} m across ${r.steps.length} steps from ${ctx.currentLocation.location} (${ctx.currentLocation.anchorId}).`,
    };
  };

  // 1. Emergency intent
  if (q.includes("emergency") || q.includes("casualty") || q.includes("trauma") || q.includes("urgent")) {
    const dest: Destination = {
      name: "Emergency / Casualty",
      floor: "G",
      room: "G-N-002",
      category: "emergency",
    };
    const res = computeRouteSummary(dest);
    return {
      id: crypto.randomUUID(),
      role: "agent",
      text: `Emergency / Casualty (Room G-N-002, Ground Floor North Entrance) is open 24×7. ${res.summary}`,
      reasons: [
        "Matched emergency intent to Emergency / Casualty (Room G-N-002).",
        res.reason,
      ],
      actions: [
        { label: "Open emergency mode", routeTo: "/emergency" },
        ...(res.route ? [{ label: "Navigate to Emergency", destination: dest, routeTo: "/navigate" as const }] : []),
      ],
      timestamp: time,
    };
  }

  // 2. Lift / Wheelchair / Accessibility query
  if (q.includes("wheelchair") || q.includes("accessible") || q.includes("lift") || q.includes("elevator") || q.includes("ramp")) {
    const lift2Msg = lift2Available
      ? "Lift 2 is currently operational and wheelchair accessible, connecting Basement B1, Ground Floor, and Level 1."
      : `Lift 2 is currently marked ${lift2?.status ?? "unavailable"} and is excluded from all routes.`;
    const lift3Msg = lift3 && lift3.status !== "operational"
      ? ` Lift 3 is ${lift3.status} and excluded.`
      : "";

    return {
      id: crypto.randomUUID(),
      role: "agent",
      text: `${lift2Msg}${lift3Msg} Note: No inter-floor ramp edges are mapped in the current graph — cross-floor step-free routes require an operational lift.`,
      reasons: [
        `Read centralized facility status: Lift 2 is ${lift2?.status ?? "unknown"}; Lift 3 is ${lift3?.status ?? "unknown"}.`,
        `Wheelchair step-free mode is currently ${ctx.wheelchair ? "enabled" : "disabled"}.`,
      ],
      actions: [
        ...(!ctx.wheelchair ? [{ label: "Enable wheelchair mode", enableWheelchair: true }] : []),
        { label: "Open route map", routeTo: "/navigate" },
      ],
      timestamp: time,
    };
  }

  // 3. Radiology / Wait times query
  if (q.includes("wait") || q.includes("queue")) {
    const rad = DEPARTMENTS.find((d) => d.id === "radiology");
    const card = DEPARTMENTS.find((d) => d.id === "cardiology");
    const pharm = DEPARTMENTS.find((d) => d.id === "pharmacy");
    return {
      id: crypto.randomUUID(),
      role: "agent",
      text: `Configured department wait times: Radiology & MRI (~${rad?.waitMinutes ?? 26} min), Cardiology (~${card?.waitMinutes ?? 18} min), Pharmacy (~${pharm?.waitMinutes ?? 6} min), Emergency (0 min immediate triage).`,
      reasons: [
        "Retrieved waitMinutes directly from the hospital department dataset (src/lib/hospital-data.ts).",
      ],
      actions: [
        { label: "Browse all departments", routeTo: "/departments" },
      ],
      timestamp: time,
    };
  }

  // 4. Match specific doctors
  const matchedDoctor = DOCTORS.find(
    (doc) =>
      q.includes(doc.name.toLowerCase()) ||
      q.includes(doc.name.toLowerCase().replace(/^dr\.\s*/i, "")) ||
      q.includes(doc.speciality.toLowerCase()),
  );
  if (matchedDoctor) {
    const dept = DEPARTMENTS.find((d) => d.id === matchedDoctor.departmentId);
    const dest: Destination = {
      name: dept?.name || matchedDoctor.name,
      floor: matchedDoctor.floor,
      room: matchedDoctor.room,
      category: "doctor",
      doctorSpeciality: matchedDoctor.speciality,
    };
    const res = computeRouteSummary(dest);
    return {
      id: crypto.randomUUID(),
      role: "agent",
      text: `${matchedDoctor.name} (${matchedDoctor.speciality}) is in Room ${matchedDoctor.room} on Level ${matchedDoctor.floor}. ${matchedDoctor.available ? `Next slot: ${matchedDoctor.nextSlot}.` : `Currently away — back at ${matchedDoctor.nextSlot}.`} ${res.summary}`,
      reasons: [
        `Matched doctor record ${matchedDoctor.id} (${matchedDoctor.name}, ${matchedDoctor.room}).`,
        res.reason,
      ],
      actions: [
        ...(res.route ? [{ label: `Navigate to Room ${matchedDoctor.room}`, destination: dest, routeTo: "/navigate" as const }] : []),
        { label: "View all doctors", routeTo: "/doctors" },
      ],
      timestamp: time,
    };
  }

  // 5. Match specific facilities (Pharmacy, Lab, MRI, X-Ray, Billing, etc.)
  const matchedFacility = FACILITIES.find(
    (f) =>
      q.includes(f.name.toLowerCase()) ||
      q.includes(f.type.toLowerCase()) ||
      (f.type === "pharmacy" && q.includes("medicine")) ||
      (f.type === "laboratory" && (q.includes("lab") || q.includes("blood"))) ||
      (f.type === "billing" && q.includes("bill")) ||
      (f.id === "f-mri" && q.includes("mri")) ||
      (f.id === "f-xray" && (q.includes("x-ray") || q.includes("xray"))),
  );
  if (matchedFacility) {
    const roomId =
      matchedFacility.id === "f-mri"
        ? "B1-MRI-01"
        : matchedFacility.id === "f-xray"
          ? "B1-XR-04"
          : undefined;
    const dest: Destination = {
      name: matchedFacility.name,
      floor: matchedFacility.floor,
      ...(roomId ? { room: roomId } : {}),
      category: matchedFacility.type,
      hours: matchedFacility.hours,
      services: matchedFacility.services,
      open: matchedFacility.open,
    };
    const res = computeRouteSummary(dest);
    return {
      id: crypto.randomUUID(),
      role: "agent",
      text: `${matchedFacility.name} is located on Level ${matchedFacility.floor} (${matchedFacility.wing}) · Hours: ${matchedFacility.hours}. ${res.summary}`,
      reasons: [
        `Matched facility record "${matchedFacility.name}" on Level ${matchedFacility.floor}.`,
        res.reason,
      ],
      actions: [
        ...(res.route ? [{ label: `Navigate to ${matchedFacility.name}`, destination: dest, routeTo: "/navigate" as const }] : []),
        ...(!ctx.hasVerifiedLocation ? [{ label: "Select starting location", routeTo: "/navigate" as const }] : []),
      ],
      timestamp: time,
    };
  }

  // 6. Match specific departments (Cardiology, Dermatology, Radiology, etc.)
  const matchedDept = DEPARTMENTS.find(
    (d) =>
      q.includes(d.name.toLowerCase()) ||
      q.includes(d.id.toLowerCase()) ||
      d.tags.some((t) => q.includes(t)),
  );
  if (matchedDept) {
    const dest: Destination = {
      name: matchedDept.name,
      floor: matchedDept.floor,
      ...(matchedDept.room ? { room: matchedDept.room } : {}),
      category: matchedDept.id === "emergency" ? "emergency" : "department",
      open: matchedDept.open,
    };
    const res = computeRouteSummary(dest);
    return {
      id: crypto.randomUUID(),
      role: "agent",
      text: `${matchedDept.name} is on Level ${matchedDept.floor} (${matchedDept.wing}) · Estimated wait: ${matchedDept.waitMinutes} min · Status: ${matchedDept.open ? "Open" : "Closed"}. ${res.summary}`,
      reasons: [
        `Matched department "${matchedDept.name}" (Level ${matchedDept.floor}, ${matchedDept.wing}).`,
        res.reason,
      ],
      actions: [
        ...(res.route ? [{ label: `Navigate to ${matchedDept.name}`, destination: dest, routeTo: "/navigate" as const }] : []),
        { label: `See ${matchedDept.name} doctors`, routeTo: "/doctors" },
      ],
      timestamp: time,
    };
  }

  // 7. Generic fallback (honest rule-based directory response)
  return {
    id: crypto.randomUUID(),
    role: "agent",
    text: "I use rule-based hospital directory matching and live A* graph routing. Ask about a department (Cardiology, Pharmacy, Laboratory, MRI, X-Ray, Billing, Emergency), a doctor, lift availability, or wait times.",
    reasons: [
      "No specific department, doctor, or facility keyword matched in your query.",
      `Current starting location: ${ctx.hasVerifiedLocation ? `${ctx.currentLocation.location} (${ctx.currentLocation.anchorId})` : "Not set yet"}.`,
    ],
    actions: [
      { label: "Browse departments", routeTo: "/departments" },
      { label: "Browse doctors", routeTo: "/doctors" },
      { label: "Open navigation map", routeTo: "/navigate" },
    ],
    timestamp: time,
  };
}

/**
 * Queries the Gemini TanStack Start server function first, attaches A*-validated
 * navigation actions from existing app logic, and falls back to generateAssistantReply
 * automatically on missing API key, invalid key, timeout, or API error.
 */
export async function getAssistantReply(
  question: string,
  ctx: AssistantContext,
  invokeServerFn: (opts: { data: AskAssistantInput }) => Promise<AskAssistantResponse> = askHospitalAssistantFn,
): Promise<Msg> {
  const time = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const ruleBasedBaseline = generateAssistantReply(question, ctx);
  const isDev = Boolean(import.meta.env?.DEV);

  try {
    if (isDev) {
      console.info("[MediNav AI][Client] Invoking askHospitalAssistantFn");
    }

    const response = await invokeServerFn({
      data: {
        question: question.trim(),
        context: {
          currentLocation: {
            location: ctx.currentLocation.location,
            floor: ctx.currentLocation.floor,
            floorId: ctx.currentLocation.floorId,
            anchorId: ctx.currentLocation.anchorId,
          },
          hasVerifiedLocation: ctx.hasVerifiedLocation,
          wheelchair: ctx.wheelchair,
          routePreferences: ctx.routePreferences,
          facilityStatus: ctx.facilityStatus.map((item) => ({
            id: item.id,
            ...(item.facilityKey ? { facilityKey: item.facilityKey } : {}),
            category: item.category,
            title: item.title,
            status: item.status,
            detail: item.detail,
          })),
        },
      },
    });

    if (response.source === "gemini" && response.ok && response.text) {
      if (isDev) {
        console.info("[MediNav AI][Client] Gemini succeeded — final source: gemini", {
          model: response.model,
          httpStatus: response.httpStatus ?? 200,
        });
      }

      const matchedHospitalQuery = !ruleBasedBaseline.reasons?.some((r) =>
        r.includes("No specific department, doctor, or facility keyword matched"),
      );
      const mergedReasons = matchedHospitalQuery
        ? [...(response.reasons ?? []), ...(ruleBasedBaseline.reasons ?? [])]
        : [...(response.reasons ?? [])];

      return {
        id: crypto.randomUUID(),
        role: "agent",
        text: response.text,
        source: "gemini",
        ...(response.model ? { model: response.model } : {}),
        reasons: Array.from(new Set(mergedReasons)),
        ...(matchedHospitalQuery && ruleBasedBaseline.actions ? { actions: ruleBasedBaseline.actions } : {}),
        timestamp: time,
      };
    }

    if (isDev) {
      console.warn("[MediNav AI][Client] Fallback activated — final source: fallback", {
        model: response.model,
        httpStatus: response.httpStatus ?? "none",
        errorCode: response.errorCode ?? "unknown",
        errorMessage: response.errorMessage,
      });
    }

    const statusTag = response.httpStatus ? `HTTP ${response.httpStatus}` : response.errorCode ?? "error";
    const fallbackReason = response.errorMessage
      ? `Gemini fallback (${statusTag}): ${response.errorMessage} Used rule-based fallback.`
      : `Gemini unavailable (${statusTag}); used rule-based fallback.`;

    return {
      ...ruleBasedBaseline,
      source: "fallback",
      reasons: [fallbackReason, ...(ruleBasedBaseline.reasons ?? [])],
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : "Network or server function error";
    if (isDev) {
      console.warn("[MediNav AI][Client] Server function error — fallback activated (final source: fallback)", {
        error: errMsg,
      });
    }
    return {
      ...ruleBasedBaseline,
      source: "fallback",
      reasons: [
        `Gemini server call failed (${errMsg}); used rule-based fallback.`,
        ...(ruleBasedBaseline.reasons ?? []),
      ],
    };
  }
}

function AssistantScreen() {
  const {
    a11y,
    setA11y,
    currentLocation,
    hasVerifiedLocation,
    routePreferences,
    facilityStatus,
    setDestination,
  } = useAppState();
  const navigate = useNavigate();

  const initialSeed = useMemo<Msg[]>(
    () => [
      {
        id: "m0",
        role: "agent",
        text: hasVerifiedLocation
          ? `Hello! I am MediNav AI Assistant. Your current location is ${currentLocation.location} (${currentLocation.floor}, ${currentLocation.anchorId}). Ask about departments, doctors, lift status, facilities, or directions.`
          : "Hello! I am MediNav AI Assistant. Your indoor starting location is not set yet — scan a hospital QR anchor or choose a starting point in Navigation so I can compute live A* distances.",
        reasons: [
          hasVerifiedLocation
            ? `Active origin: ${currentLocation.location} (${currentLocation.anchorId}, ${currentLocation.locationSource ?? "verified"}).`
            : "Origin not selected yet; distance estimates require a verified starting location.",
          "Connected to live A* pathfinding graph and centralized facility status.",
        ],
        actions: [
          { label: "Nearest pharmacy", prompt: "Where is the nearest pharmacy?" },
          { label: "Take me to Cardiology", prompt: "Take me to Cardiology" },
          { label: "Which lift is wheelchair accessible?", prompt: "Which lift is wheelchair accessible?" },
          { label: "Check wait times", prompt: "How long is the wait at Radiology?" },
        ],
        timestamp: "Ready",
      },
    ],
    [hasVerifiedLocation, currentLocation],
  );

  const [messages, setMessages] = useState<Msg[]>(initialSeed);
  const [input, setInput] = useState("");
  const [typing, setTyping] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, typing]);

  async function send(text: string) {
    const value = text.trim();
    if (!value || typing) return;
    const time = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    setMessages((m) => [...m, { id: crypto.randomUUID(), role: "user", text: value, timestamp: time }]);
    setInput("");
    setTyping(true);
    try {
      const reply = await getAssistantReply(value, {
        currentLocation,
        hasVerifiedLocation,
        wheelchair: a11y.wheelchair,
        routePreferences,
        facilityStatus,
      });
      setMessages((m) => [...m, reply]);
      if (a11y.voiceGuidance) {
        speak(reply.text, true);
      }
    } finally {
      setTyping(false);
    }
  }

  function handleAction(action: AssistantAction) {
    if (action.enableWheelchair) {
      setA11y({ wheelchair: true });
      send("Which lift is wheelchair accessible?");
      return;
    }
    if (action.destination) {
      setDestination(action.destination);
      navigate({ to: "/navigate" });
      return;
    }
    if (action.routeTo) {
      navigate({ to: action.routeTo });
      return;
    }
    if (action.prompt) {
      send(action.prompt);
    }
  }

  function toggleVoice() {
    if (listening) {
      setListening(false);
      return;
    }

    const SpeechRecognitionCtor =
      typeof window !== "undefined"
        ? ((window as unknown as { SpeechRecognition?: any; webkitSpeechRecognition?: any }).SpeechRecognition ||
            (window as unknown as { webkitSpeechRecognition?: any }).webkitSpeechRecognition)
        : undefined;

    if (SpeechRecognitionCtor) {
      try {
        const recognition = new SpeechRecognitionCtor();
        recognition.lang = "en-US";
        recognition.interimResults = false;
        recognition.maxAlternatives = 1;
        setVoiceNotice("Listening via browser microphone...");
        setListening(true);

        recognition.onresult = (event: any) => {
          const transcript = event?.results?.[0]?.[0]?.transcript;
          setListening(false);
          setVoiceNotice(null);
          if (transcript) {
            send(transcript);
          }
        };
        recognition.onerror = () => {
          setListening(false);
          setVoiceNotice("Browser microphone speech recognition was unavailable.");
        };
        recognition.onend = () => {
          setListening(false);
        };
        recognition.start();
        return;
      } catch {
        // fall through to clearly labelled demo prompt
      }
    }

    // Honest simulated demo prompt if Web Speech Recognition API is unavailable
    setListening(true);
    setVoiceNotice("Simulated voice prompt (browser SpeechRecognition unavailable)");
    window.setTimeout(() => {
      setListening(false);
      setVoiceNotice(null);
      send("Where is the nearest pharmacy?");
    }, 1200);
  }

  return (
    <AppShell
      title="MediNav AI Assistant"
      subtitle="Gemini AI Wayfinding Assistant · Live A* Graph"
      action={<StatusBadge label="Gemini AI + A* Graph" />}
    >
      {/* Top Reasoning & Telemetry Status Bar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border/80 bg-surface/90 px-3 py-2 text-xs shadow-elevation-1 sm:px-4">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5 font-medium text-foreground sm:gap-2">
          <Cpu className="size-4 shrink-0 text-primary" />
          <span>Gemini AI + Verified A* Graph</span>
          <span className="text-muted-foreground">•</span>
          <span className="text-emerald-600 font-bold">
            {hasVerifiedLocation ? `Origin: ${currentLocation.anchorId}` : "Origin Not Set"}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setMessages(initialSeed)}
            className="h-7 text-[11px] font-semibold text-muted-foreground hover:text-foreground"
          >
            <RotateCcw className="mr-1 size-3" /> Reset Chat
          </Button>
        </div>
      </div>

      {/* Chat Messages Timeline */}
      <div className="space-y-5 pb-44">
        {messages.map((m) => (
          <motion.article
            key={m.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className={m.role === "user" ? "flex justify-end" : "flex justify-start"}
          >
            {m.role === "user" ? (
              <div className="max-w-[88%] break-words rounded-3xl rounded-br-md bg-primary px-4 py-3 text-sm leading-relaxed text-primary-foreground shadow-elevation-1 sm:max-w-[85%]">
                <p>{m.text}</p>
                <span className="mt-1 block text-right text-[10px] opacity-75">{m.timestamp}</span>
              </div>
            ) : (
              <div className="min-w-0 max-w-[95%] space-y-3 sm:max-w-[85%]">
                <div className="flex items-center gap-2">
                  <span className="grid size-8 place-items-center rounded-2xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white shadow-elevation-1">
                    <Bot className="size-4" />
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-xs font-bold text-foreground">MediNav Assistant</span>
                    <span className="text-[10px] text-muted-foreground">{m.timestamp}</span>
                    {import.meta.env.DEV && m.source && (
                      <span
                        data-testid="assistant-source-badge"
                        title={m.model ? `Model: ${m.model}` : undefined}
                        className={
                          m.source === "gemini"
                            ? "rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary"
                            : "rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300"
                        }
                      >
                        {m.source === "gemini" ? "Gemini AI response" : "Rule-based fallback"}
                      </span>
                    )}
                  </div>
                </div>

                <div className="surface-card p-4 shadow-elevation-1">
                  <p className="text-sm leading-relaxed text-foreground">{m.text}</p>

                  {m.reasons && m.reasons.length > 0 && (
                    <div className="mt-4">
                      <ExplainCard reasons={m.reasons} title="Routing & lookup trace" />
                    </div>
                  )}

                  {m.actions && (
                    <div className="mt-4 flex flex-wrap gap-2 pt-2 border-t border-border/60">
                      {m.actions.map((a) => (
                        <Button
                          key={a.label}
                          size="sm"
                          variant="secondary"
                          className="ripple rounded-full text-xs font-semibold shadow-elevation-1"
                          onClick={() => handleAction(a)}
                        >
                          {a.label}
                          <ChevronRight className="ml-1 size-3" />
                        </Button>
                      ))}
                      <Button
                        size="sm"
                        variant="ghost"
                        className="ripple rounded-full text-xs font-medium text-muted-foreground hover:text-foreground"
                        onClick={() => speak(m.text, true)}
                        aria-label="Read this answer aloud"
                      >
                        <Volume2 className="mr-1 size-3.5" /> Read Aloud
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </motion.article>
        ))}

        {typing && (
          <motion.div
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center gap-3 rounded-2xl border border-secondary/30 bg-secondary-container/40 p-3.5 text-secondary-container-foreground backdrop-blur-md"
          >
            <span className="grid size-8 place-items-center rounded-xl bg-secondary/20 text-secondary">
              <Sparkles className="size-4 animate-spin" />
            </span>
            <div className="text-xs font-medium">
              <p className="font-bold flex items-center gap-1.5">
                <Zap className="size-3.5 text-secondary animate-pulse" /> Consulting MediNav Gemini AI &amp; A* Graph...
              </p>
            </div>
          </motion.div>
        )}
        <div ref={endRef} />
      </div>

      {/* Fixed Multi-modal Input Drawer Bar */}
      <div className="fixed inset-x-0 bottom-[4.15rem] z-30 border-t border-border/80 bg-surface/95 px-3 pb-2.5 pt-2.5 backdrop-blur-xl shadow-elevation-3 sm:bottom-[4.5rem] sm:px-6 sm:pb-3 sm:pt-3">
        <div className="mx-auto max-w-5xl">
          {voiceNotice && (
            <p className="mb-2 text-[11px] font-semibold text-primary">{voiceNotice}</p>
          )}
          {/* Suggested Prompts Pill Carousel */}
          <div className="mb-2.5 flex gap-2 overflow-x-auto pb-1">
            {SUGGESTED_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => send(q)}
                className="ripple shrink-0 rounded-full border border-border bg-surface-variant px-3 py-1.5 text-xs font-semibold text-muted-foreground transition-all hover:border-primary hover:bg-primary-container hover:text-primary-container-foreground shadow-elevation-1"
              >
                {q}
              </button>
            ))}
          </div>

          <form
            className="flex items-end gap-1.5 sm:gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
          >
            <div className="relative min-w-0 flex-1">
              <input
                id="ask"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask MediNav about navigation, doctors..."
                className="h-11 w-full min-w-0 rounded-2xl border border-input bg-background px-3.5 text-sm outline-none placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary shadow-elevation-1 sm:h-12 sm:px-4"
              />
              {listening && (
                <div className="absolute right-3 top-1/2 flex -translate-y-1/2 items-center gap-1 text-xs font-bold text-destructive">
                  <span className="size-2 rounded-full bg-destructive animate-ping" />
                  Listening...
                </div>
              )}
            </div>

            <Button
              type="button"
              size="icon"
              variant={listening ? "destructive" : "outline"}
              onClick={toggleVoice}
              className="ripple size-11 shrink-0 rounded-2xl shadow-elevation-1 sm:size-12"
              aria-label={listening ? "Stop voice input" : "Start voice input"}
              title="Voice input (uses Web Speech API if available, or simulated demo prompt)"
            >
              {listening ? <Square className="size-5 animate-pulse" /> : <Mic className="size-5 text-primary" />}
            </Button>

            <Button
              type="submit"
              size="icon"
              disabled={!input.trim() || typing}
              className="ripple size-11 shrink-0 rounded-2xl bg-primary text-primary-foreground shadow-elevation-1 sm:size-12"
              aria-label="Send message"
            >
              <Send className="size-5" />
            </Button>
          </form>
        </div>
      </div>
    </AppShell>
  );
}
