/**
 * MediNav AI — Gemini Server Integration, Grounding & Fallback Test Suite
 */
import { askGeminiHospitalAssistant, type GeminiAssistantContext } from "../src/lib/ai/assistant.server";
import { AskAssistantInputSchema } from "../src/lib/ai/assistant.functions";
import { generateAssistantReply, getAssistantReply } from "../src/routes/assistant";
import { DEFAULT_CURRENT_LOCATION } from "../src/lib/app-state";
import { HOSPITAL_STATUS } from "../src/lib/hospital-data";

let passed = 0;
let failed = 0;

function check(condition: boolean, label: string, detail?: string) {
  if (condition) {
    passed++;
    console.log(`  [PASS] ${label}${detail ? ` -> ${detail}` : ""}`);
  } else {
    failed++;
    console.error(`  [FAIL] ${label}${detail ? ` -> ${detail}` : ""}`);
  }
}

const baseContext: GeminiAssistantContext = {
  currentLocation: {
    location: DEFAULT_CURRENT_LOCATION.location,
    floor: DEFAULT_CURRENT_LOCATION.floor,
    floorId: DEFAULT_CURRENT_LOCATION.floorId,
    anchorId: DEFAULT_CURRENT_LOCATION.anchorId,
  },
  hasVerifiedLocation: true,
  wheelchair: false,
  routePreferences: { preferLifts: true, preferRamps: false, avoidStairs: false },
  facilityStatus: HOSPITAL_STATUS,
};

const uiCtx = {
  currentLocation: DEFAULT_CURRENT_LOCATION,
  hasVerifiedLocation: true,
  wheelchair: false,
  routePreferences: { preferLifts: true, preferRamps: false, avoidStairs: false },
  facilityStatus: HOSPITAL_STATUS,
};

async function main() {
  console.log("====================================================================");
  console.log("   MEDINAV AI — GEMINI INTEGRATION & FALLBACK VERIFICATION SUITE");
  console.log("====================================================================\n");

  // 1. Input schema validation
  console.log("1. Testing Input Validation...");
  check(!AskAssistantInputSchema.safeParse({ question: "   ", context: baseContext }).success, "Rejects empty/whitespace question");
  check(!AskAssistantInputSchema.safeParse({ question: "a".repeat(605), context: baseContext }).success, "Rejects oversized (>600 char) question");
  check(AskAssistantInputSchema.safeParse({ question: "Where is Cardiology?", context: baseContext }).success, "Accepts valid question + hospital context");

  // 2. Missing API Key Fallback
  console.log("\n2. Testing Missing API Key Fallback...");
  const missingKeyRes = await askGeminiHospitalAssistant(
    { question: "Where is Pharmacy?", context: baseContext },
    { apiKey: "" },
  );
  check(!missingKeyRes.ok && missingKeyRes.errorCode === "missing_api_key", "Server returns missing_api_key cleanly when GEMINI_API_KEY is empty");

  const missingUiReply = await getAssistantReply("Where is the nearest pharmacy?", uiCtx, async () => ({
    ok: false,
    source: "fallback_required",
    errorCode: missingKeyRes.ok ? undefined : missingKeyRes.errorCode,
    errorMessage: missingKeyRes.ok ? undefined : missingKeyRes.errorMessage,
  }));
  check(
    missingUiReply.text.includes("44 metres") &&
      Boolean(missingUiReply.reasons?.some((r) => r.includes("rule-based fallback"))),
    "Frontend falls back cleanly to generateAssistantReply with live 44m A* Pharmacy route",
    missingUiReply.text,
  );

  // 3. Invalid API Key Fallback (hits real Google endpoint with bad key)
  console.log("\n3. Testing Invalid API Key Fallback...");
  const invalidKeyRes = await askGeminiHospitalAssistant(
    { question: "Where is Cardiology?", context: baseContext },
    { apiKey: "AIzaSyInvalidKeyForMediNavTest0000000" },
  );
  check(
    !invalidKeyRes.ok && (invalidKeyRes.errorCode === "invalid_api_key" || invalidKeyRes.errorCode === "api_error"),
    "Invalid API key is rejected cleanly without throwing or exposing credentials",
    invalidKeyRes.ok ? "unexpected ok" : `${invalidKeyRes.errorCode}: ${invalidKeyRes.errorMessage}`,
  );
  const invalidUiReply = await getAssistantReply("Take me to Cardiology", uiCtx, async () => ({
    ok: false,
    source: "fallback_required",
    errorCode: invalidKeyRes.ok ? undefined : invalidKeyRes.errorCode,
    errorMessage: invalidKeyRes.ok ? undefined : invalidKeyRes.errorMessage,
  }));
  check(
    invalidUiReply.text.includes("Cardiology") &&
      Boolean(invalidUiReply.actions?.some((a) => a.destination?.name === "Cardiology")),
    "Invalid API key triggers rule-based fallback preserving A* Cardiology navigation action",
  );

  // 4. Timeout Fallback
  console.log("\n4. Testing Timeout Handling...");
  const timeoutRes = await askGeminiHospitalAssistant(
    { question: "Where is Cardiology?", context: baseContext },
    { timeoutMs: 1 },
  );
  check(
    !timeoutRes.ok && (timeoutRes.errorCode === "timeout" || timeoutRes.errorCode === "api_error" || timeoutRes.errorCode === "missing_api_key"),
    "Extremely tight timeout aborts cleanly without hanging",
    timeoutRes.ok ? "unexpected ok" : timeoutRes.errorCode,
  );

  // 5. Real Gemini API Queries (if GEMINI_API_KEY is present)
  console.log("\n5. Testing Live Gemini API Responses (Doctors, Departments, Facilities, Unsupported)...");
  const hasRealKey = Boolean(process.env.GEMINI_API_KEY?.trim());
  const configuredModel = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
  console.log(`  Configured GEMINI_API_KEY present: ${hasRealKey} | GEMINI_MODEL: ${configuredModel}`);

  const testPrompts = [
    {
      kind: "Minimal exact reply",
      q: "Reply with exactly: MediNav AI is working.",
      verify: (txt: string) => txt.includes("MediNav AI is working."),
    },
    {
      kind: "Available departments list",
      q: "List the available departments.",
      verify: (txt: string) => /cardiology/i.test(txt) && /radiology/i.test(txt) && /pharmacy/i.test(txt),
    },
    {
      kind: "Cardiology doctors question",
      q: "Who are the doctors in Cardiology?",
      verify: (txt: string) => txt.includes("Ananya Raghavan") && txt.includes("1-E-114"),
    },
    {
      kind: "Mars general question (Gemini vs old rule-based fallback)",
      q: "What is the environment on Mars?",
      verify: (txt: string) =>
        !txt.includes("I use rule-based hospital directory matching") &&
        (/mars/i.test(txt) || /atmosphere|carbon dioxide|cold|dust|planet/i.test(txt)),
    },
    {
      kind: "Facility question",
      q: "What are the hours of 24x7 Pharmacy and is Lift 2 operational?",
      verify: (txt: string) => /24|open/i.test(txt) && /lift 2/i.test(txt),
    },
  ];

  let liveGeminiSucceededCount = 0;
  for (const item of testPrompts) {
    const serverRes = await askGeminiHospitalAssistant({ question: item.q, context: baseContext });
    const uiRes = await getAssistantReply(item.q, uiCtx, async () =>
      serverRes.ok
        ? { ok: true, source: "gemini", text: serverRes.text, model: serverRes.model, reasons: serverRes.reasons, httpStatus: 200 }
        : {
            ok: false,
            source: "fallback_required",
            errorCode: serverRes.errorCode,
            errorMessage: serverRes.errorMessage,
            ...(serverRes.httpStatus !== undefined ? { httpStatus: serverRes.httpStatus } : {}),
            ...(serverRes.model ? { model: serverRes.model } : {}),
          },
    );

    if (serverRes.ok) {
      liveGeminiSucceededCount++;
      check(
        item.verify(serverRes.text) && uiRes.text === serverRes.text && uiRes.source === "gemini",
        `Live Gemini (${item.kind}) succeeded & reached UI with source='gemini'`,
        serverRes.text.slice(0, 140).replace(/\s+/g, " "),
      );
    } else {
      console.log(`  [INFO] Live Gemini (${item.kind}) returned ${serverRes.errorCode}: ${serverRes.errorMessage} -> verified rule-based fallback ran: "${uiRes.text.slice(0, 100)}..."`);
      check(
        Boolean(uiRes.text && uiRes.text.length > 10),
        `Fallback answered ${item.kind} safely when live Gemini returned ${serverRes.errorCode}`,
      );
    }
  }

  console.log(`\n  Summary: Live Gemini API live calls succeeded for ${liveGeminiSucceededCount}/${testPrompts.length} prompts.`);
  check(liveGeminiSucceededCount === testPrompts.length, "All live Gemini API prompts returned HTTP 200 & generated grounded text");
  const directRuleCheck = generateAssistantReply("Take me to MRI", uiCtx);
  check(directRuleCheck.text.includes("114 metres"), "Direct rule-based fallback still matches exact 114m MRI distance");

  console.log("\n====================================================================");
  console.log(`   GEMINI INTEGRATION SUITE RESULT: ${passed} PASSED / ${failed} FAILED`);
  console.log("====================================================================");

  if (failed > 0) process.exit(1);
}

export const testPromise = main();
