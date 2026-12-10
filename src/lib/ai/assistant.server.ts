import { GoogleGenAI } from "@google/genai";
import {
  DEPARTMENTS,
  DOCTORS,
  FACILITIES,
  FLOORS,
  HOSPITAL_INFO,
  QR_ANCHORS,
  ROOMS_AND_FACILITIES,
  getUnavailableFacilityKeys,
  type FloorId,
  type HospitalStatusItem,
} from "../hospital-data";

export interface GeminiAssistantContext {
  currentLocation: {
    location: string;
    floor: string;
    floorId: FloorId;
    anchorId: string;
  };
  hasVerifiedLocation: boolean;
  wheelchair: boolean;
  routePreferences: {
    preferLifts: boolean;
    preferRamps: boolean;
    avoidStairs: boolean;
  };
  facilityStatus: HospitalStatusItem[];
}

export interface GeminiAssistantInput {
  question: string;
  context: GeminiAssistantContext;
}

export type GeminiAssistantErrorCode =
  | "missing_api_key"
  | "invalid_api_key"
  | "invalid_input"
  | "timeout"
  | "empty_response"
  | "api_error";

export type GeminiAssistantResult =
  | {
      ok: true;
      text: string;
      model: string;
      reasons: string[];
    }
  | {
      ok: false;
      errorCode: GeminiAssistantErrorCode;
      errorMessage: string;
      httpStatus?: number;
      model?: string;
    };

export interface GeminiServiceOptions {
  apiKey?: string | undefined;
  model?: string | undefined;
  timeoutMs?: number | undefined;
}

function isDevEnvironment(): boolean {
  return readServerEnv("NODE_ENV") !== "production";
}

function devLog(message: string, details?: Record<string, string | number | boolean | undefined>): void {
  if (!isDevEnvironment()) return;
  if (details) {
    console.info(`[MediNav AI][Server] ${message}`, details);
  } else {
    console.info(`[MediNav AI][Server] ${message}`);
  }
}

function sanitizeConfiguredModel(rawModel: string | undefined): string {
  if (!rawModel) return "gemini-3.5-flash-lite";
  let cleaned = rawModel.trim();
  // Guard against accidental `GEMINI_MODEL=GEMINI_MODEL=model-name` copy-paste in .env
  if (/^GEMINI_MODEL=/i.test(cleaned)) {
    cleaned = cleaned.replace(/^GEMINI_MODEL=/i, "").trim();
  }
  cleaned = cleaned.replace(/^["']|["']$/g, "").trim();
  return cleaned || "gemini-3.5-flash-lite";
}

function readServerEnv(key: string): string | undefined {
  if (typeof process === "undefined" || !process.env) return undefined;
  return process.env[key];
}

/**
 * Builds grounded system instructions strictly from verified project data in hospital-data.ts
 * plus current session telemetry. Never instructs the model to invent rooms or doctors.
 */
export function buildHospitalSystemInstruction(context: GeminiAssistantContext): string {
  const unavailable = getUnavailableFacilityKeys(context.facilityStatus);

  const floorLines = FLOORS.map((f) => `- ${f.id}: ${f.label}`).join("\n");

  const departmentLines = DEPARTMENTS.map(
    (d) =>
      `- ${d.name} (id: ${d.id}): Level ${d.floor}, ${d.wing}` +
      `${d.room ? `, Room ${d.room}` : ""}` +
      `, status: ${d.open ? "Open" : "Closed"}, wait ~${d.waitMinutes} min` +
      `${d.consultantDoctor ? `, doctor: ${d.consultantDoctor}` : ""}` +
      `${d.associatedFacilities ? `, facilities: ${d.associatedFacilities}` : ""}` +
      `${d.notes ? `, notes: ${d.notes}` : ""}`,
  ).join("\n");

  const doctorLines = DOCTORS.map(
    (doc) =>
      `- ${doc.name}: ${doc.speciality}, Dept ID: ${doc.departmentId}, Room ${doc.room}, Level ${doc.floor}, ` +
      `status: ${doc.available ? `On duty (next slot: ${doc.nextSlot})` : `Away (returns ${doc.nextSlot})`}, ` +
      `languages: ${doc.languages.join(", ")}, rating: ${doc.rating}/5`,
  ).join("\n");

  const facilityLines = FACILITIES.map(
    (f) =>
      `- ${f.name} (${f.type}): Level ${f.floor}, ${f.wing}, ${f.open ? "Open" : "Closed"}, ` +
      `hours: ${f.hours}, services: ${f.services.join(", ")}`,
  ).join("\n");

  const roomLines = ROOMS_AND_FACILITIES.map(
    (r) =>
      `- ${r.roomId} (${r.roomName}): Dept=${r.department}, Level ${r.floor}, Status=${r.availabilityStatus}, ` +
      `Accessible=${r.isAccessible ? "Yes" : "No"}, SpatialNode=${r.spatialNodeId ?? "unmapped"}`,
  ).join("\n");

  const anchorLines = QR_ANCHORS.map(
    (a) => `- ${a.qrAnchorId}: Level ${a.floor} (${a.floorLabel}), ${a.physicalLocation}`,
  ).join("\n");

  const statusLines = context.facilityStatus
    .map((s) => `- ${s.title} (${s.category}): ${s.status.toUpperCase()} — ${s.detail}`)
    .join("\n");

  return [
    `You are MediNav AI Assistant for ${HOSPITAL_INFO.hospitalLegalName} (${HOSPITAL_INFO.hospitalName}, ${HOSPITAL_INFO.campus}).`,
    `Emergency helpline: ${HOSPITAL_INFO.emergencyHelpline}.`,
    "",
    "STRICT GROUNDING RULES:",
    "1. For any hospital-related question (doctors, departments, rooms, facilities, hours, wait times, or navigation), answer ONLY using the verified hospital records and live session context provided below.",
    "2. NEVER invent doctor names, room numbers, departments, phone numbers, wait times, opening hours, or hospital facilities.",
    "3. If a user asks about a doctor, department, or hospital service not listed below, clearly state what IS or IS NOT in our hospital directory. Never give clinical diagnoses or prescribe medications. If a user asks a harmless general non-hospital knowledge question (such as astronomy or general facts), you may answer briefly and accurately while noting you are MediNav's hospital navigation assistant.",
    "4. Do NOT fabricate step-by-step route distances in metres. If the user asks how to reach a location, state the verified floor, wing, and room ID, note whether any lift/corridor is under maintenance, and tell them to use the navigation button/map for A* step-by-step routing.",
    "5. Keep replies concise (2-5 sentences), clear, and helpful for patients and visitors.",
    "",
    "CURRENT PATIENT SESSION CONTEXT:",
    `- Indoor starting location verified: ${context.hasVerifiedLocation ? "Yes" : "No (user must scan a QR anchor or choose a starting point in Navigation)"}`,
    `- Current indoor location: ${context.hasVerifiedLocation ? `${context.currentLocation.location} (${context.currentLocation.floor}, Anchor ${context.currentLocation.anchorId})` : "Not set"}`,
    `- Wheelchair step-free mode: ${context.wheelchair ? "Enabled" : "Disabled"}`,
    `- Route preferences: preferLifts=${context.routePreferences.preferLifts}, preferRamps=${context.routePreferences.preferRamps}, avoidStairs=${context.routePreferences.avoidStairs}`,
    `- Currently unavailable/blocked facility keys: ${unavailable.length > 0 ? unavailable.join(", ") : "None"}`,
    "",
    "HOSPITAL FLOORS:",
    floorLines,
    "",
    "DEPARTMENTS:",
    departmentLines,
    "",
    "DOCTORS:",
    doctorLines,
    "",
    "HOSPITAL FACILITIES:",
    facilityLines,
    "",
    "VERIFIED ROOMS & GRAPH MAPPING:",
    roomLines,
    "",
    "QR POSITIONING ANCHORS:",
    anchorLines,
    "",
    "LIVE FACILITY OPERATIONAL STATUS:",
    statusLines,
  ].join("\n");
}

function classifyGeminiError(err: unknown, aborted: boolean): {
  errorCode: GeminiAssistantErrorCode;
  errorMessage: string;
  httpStatus?: number;
  category: string;
} {
  if (aborted) {
    return {
      errorCode: "timeout",
      errorMessage: "Gemini request timed out.",
      category: "timeout",
    };
  }

  const rawMsg =
    err instanceof Error ? err.message : typeof err === "string" ? err : "Unknown Gemini API error";
  const rawStatus =
    typeof err === "object" && err !== null && "status" in err
      ? Number((err as { status?: unknown }).status)
      : undefined;
  const httpStatus = rawStatus !== undefined && Number.isFinite(rawStatus) ? rawStatus : undefined;
  const lower = rawMsg.toLowerCase();

  if (
    httpStatus === 401 ||
    httpStatus === 403 ||
    lower.includes("api_key_invalid") ||
    lower.includes("api key not valid") ||
    lower.includes("invalid api key") ||
    lower.includes("permission denied")
  ) {
    return {
      errorCode: "invalid_api_key",
      errorMessage: `Gemini API key was rejected by Google AI${httpStatus ? ` (HTTP ${httpStatus})` : ""}.`,
      ...(httpStatus !== undefined ? { httpStatus } : {}),
      category: "auth_rejected",
    };
  }

  if (httpStatus === 400 || lower.includes("invalid_argument") || lower.includes("unexpected model name")) {
    return {
      errorCode: "api_error",
      errorMessage: `Gemini request rejected (HTTP 400 invalid argument or model format).`,
      ...(httpStatus !== undefined ? { httpStatus } : {}),
      category: "invalid_argument",
    };
  }

  if (httpStatus === 404 || lower.includes("not_found")) {
    return {
      errorCode: "api_error",
      errorMessage: `Configured Gemini model was not found (HTTP 404).`,
      ...(httpStatus !== undefined ? { httpStatus } : {}),
      category: "model_not_found",
    };
  }

  if (httpStatus === 429 || lower.includes("resource_exhausted")) {
    return {
      errorCode: "api_error",
      errorMessage: `Gemini API rate limit or quota exceeded (HTTP 429).`,
      ...(httpStatus !== undefined ? { httpStatus } : {}),
      category: "rate_limited",
    };
  }

  if (httpStatus === 503 || lower.includes("unavailable") || lower.includes("high demand")) {
    return {
      errorCode: "api_error",
      errorMessage: `Gemini AI service is temporarily unavailable (HTTP ${httpStatus ?? 503}).`,
      ...(httpStatus !== undefined ? { httpStatus } : {}),
      category: "upstream_unavailable",
    };
  }

  return {
    errorCode: "api_error",
    errorMessage: `Gemini AI service error${httpStatus ? ` (HTTP ${httpStatus})` : ""}.`,
    ...(httpStatus !== undefined ? { httpStatus } : {}),
    category: "upstream_error",
  };
}

/**
 * Generates a natural-language hospital assistant answer using @google/genai on the server.
 * Never logs or exposes GEMINI_API_KEY.
 */
export async function askGeminiHospitalAssistant(
  input: GeminiAssistantInput,
  options?: GeminiServiceOptions,
): Promise<GeminiAssistantResult> {
  const question = input.question.trim();
  if (!question) {
    devLog("Rejected empty question input", { errorCode: "invalid_input" });
    return {
      ok: false,
      errorCode: "invalid_input",
      errorMessage: "Question must not be empty.",
    };
  }

  const rawModel = options?.model !== undefined ? options.model : readServerEnv("GEMINI_MODEL");
  const model = sanitizeConfiguredModel(rawModel);
  devLog("Model name selected", { model, hadDuplicatePrefix: Boolean(rawModel && /^GEMINI_MODEL=/i.test(rawModel.trim())) });

  const apiKey = (options?.apiKey !== undefined ? options.apiKey : readServerEnv("GEMINI_API_KEY"))?.trim();
  if (!apiKey) {
    devLog("Gemini request skipped — missing API key", { model, errorCode: "missing_api_key" });
    return {
      ok: false,
      errorCode: "missing_api_key",
      errorMessage: "GEMINI_API_KEY is not configured on the server.",
      model,
    };
  }

  const timeoutMs = options?.timeoutMs ?? 12_000;

  const controller = new AbortController();
  let abortedByTimeout = false;
  const timer = setTimeout(() => {
    abortedByTimeout = true;
    controller.abort();
  }, timeoutMs);

  devLog("Gemini request started", { model, timeoutMs });

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model,
      contents: question,
      config: {
        systemInstruction: buildHospitalSystemInstruction(input.context),
        temperature: 0.25,
        maxOutputTokens: 450,
        abortSignal: controller.signal,
      },
    });

    const text = response.text?.trim();
    if (!text) {
      devLog("Gemini request failed — empty response", { httpStatus: 200, category: "empty_response", model });
      return {
        ok: false,
        errorCode: "empty_response",
        errorMessage: "Gemini returned an empty response.",
        httpStatus: 200,
        model,
      };
    }

    devLog("Gemini request succeeded", { httpStatus: 200, model, responseLength: text.length });
    return {
      ok: true,
      text,
      model,
      reasons: [
        `Answered by Google Gemini (${model}) grounded on verified hospital-data.ts records.`,
        input.context.hasVerifiedLocation
          ? `Session origin: ${input.context.currentLocation.location} (${input.context.currentLocation.anchorId}).`
          : "Session origin not verified yet; navigation routes require selecting or scanning a starting point.",
      ],
    };
  } catch (err) {
    const classified = classifyGeminiError(err, abortedByTimeout);
    devLog("Gemini request failed", {
      httpStatus: classified.httpStatus ?? "none",
      category: classified.category,
      errorCode: classified.errorCode,
      model,
    });
    return {
      ok: false,
      errorCode: classified.errorCode,
      errorMessage: classified.errorMessage,
      ...(classified.httpStatus !== undefined ? { httpStatus: classified.httpStatus } : {}),
      model,
    };
  } finally {
    clearTimeout(timer);
  }
}
