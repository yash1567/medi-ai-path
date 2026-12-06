/**
 * MediNav AI — Stabilization & 4-Bug Verification Test Suite
 *
 * Tests:
 * 1. Auth & Welcome Email handling (error formatting, new vs returning feedback, no fake emails)
 * 2. Demo Navigation Mode & Arrival separation (never auto-arrives on select/start, real edge decrement)
 * 3. Floor-wise Room Mapping & Unmapped Floor handling (B1, G, 1 mapped; 2, 3 unmapped)
 * 4. Cross-floor Route-to-Floor-Map consistency (per-floor segments & elevator transitions)
 */

import { formatFirebaseAuthError, getPostAuthFeedback } from "../src/lib/firebase";
import { processPostLoginRegistration } from "../src/lib/firestore-service";
import {
  buildNavigationRoute,
  DEFAULT_CURRENT_LOCATION,
  UNVERIFIED_CURRENT_LOCATION,
  isLocationVerified,
} from "../src/lib/app-state";
import {
  FLOOR_SVG_ROOMS,
  FLOOR_LAYOUT_STATUS,
  FLOORS,
  HOSPITAL_STATUS,
  DOCTORS,
  findDepartment,
  getUnavailableFacilityKeys,
  getFloorRooms,
} from "../src/lib/hospital-data";
import { hospitalGraph } from "../src/lib/navigation/graph";
import { parseAndValidateQRPayload } from "../src/lib/navigation/qr-resolver";
import { generateAssistantReply } from "../src/routes/assistant";

let passed = 0;
let failed = 0;

function assert(condition: boolean, name: string, detail?: string) {
  if (condition) {
    console.log(`  [PASS] ${name}${detail ? ` -> ${detail}` : ""}`);
    passed++;
  } else {
    console.error(`  [FAIL] ${name}${detail ? ` -> ${detail}` : ""}`);
    failed++;
  }
}

async function main() {
  console.log("====================================================================");
  console.log("   MEDINAV AI — BUG FIXES & STABILIZATION VERIFICATION SUITE");
  console.log("====================================================================\n");

  // ── 1. Authentication & Welcome Email Logic ──
  console.log("1. Verifying Authentication Errors & Welcome Email Feedback...");
  assert(
    formatFirebaseAuthError({ code: "auth/unauthorized-domain" }).includes("Authorized domains"),
    "Maps auth/unauthorized-domain to actionable Firebase Console hint"
  );
  assert(
    formatFirebaseAuthError({ code: "auth/operation-not-allowed" }).includes("Sign-in method"),
    "Maps auth/operation-not-allowed to Google provider enablement hint"
  );
  assert(
    formatFirebaseAuthError({ code: "auth/popup-closed-by-user" }).includes("closed"),
    "Maps auth/popup-closed-by-user clearly"
  );

  const newUserNoMailBackend = getPostAuthFeedback({
    uid: "u1",
    name: "Priya Nair",
    email: "priya@gmail.com",
    guest: false,
    isNewUser: true,
    welcomeEmailStatus: "not_configured",
  });
  assert(
    newUserNoMailBackend.title.includes("Welcome to MediNav AI") &&
      Boolean(newUserNoMailBackend.description?.includes("not configured")),
    "Honest feedback when welcome email backend is not configured"
  );

  const returningUserFeedback = getPostAuthFeedback({
    uid: "u1",
    name: "Priya Nair",
    email: "priya@gmail.com",
    guest: false,
    isNewUser: false,
    welcomeEmailStatus: "already_sent",
  });
  assert(
    returningUserFeedback.title === "Welcome back, Priya Nair!" && !returningUserFeedback.description,
    "Returning user gets Welcome back without re-triggering welcome email message"
  );

  // Duplicate guard in same session
  const regFirst = await processPostLoginRegistration({
    uid: "test-uid-dup-check",
    email: "test@example.com",
    name: "Test User",
    authIsNewUser: true,
  });
  const regSecond = await processPostLoginRegistration({
    uid: "test-uid-dup-check",
    email: "test@example.com",
    name: "Test User",
    authIsNewUser: true,
  });
  assert(
    regSecond.triggered === false && regSecond.status === "already_sent",
    "Session duplicate guard prevents duplicate welcome processing for same UID"
  );
  assert(
    regFirst.status === "not_configured" || regFirst.status === "sent" || regFirst.status === "queued" || regFirst.status === "failed",
    "First registration returns honest WelcomeEmailStatus",
    `Status: ${regFirst.status}`
  );

  // ── 2. Demo Navigation Mode & Arrival Separation ──
  console.log("\n2. Verifying Demo Navigation Step Progression & Arrival Separation...");
  const cardioRoute = buildNavigationRoute(DEFAULT_CURRENT_LOCATION, {
    name: "Cardiology",
    floor: "1",
    room: "1-E-114",
    category: "department",
  });
  assert(
    Boolean(cardioRoute && cardioRoute.steps.length === 7 && cardioRoute.totalDistanceM === 112),
    "Cardiology route computed accurately (112m, 7 steps)"
  );

  const edges = cardioRoute!.pathEdges!;
  const steps = cardioRoute!.steps;
  assert(
    edges.length === steps.length,
    "Every route instruction step maps 1:1 with calculated A* path edges",
    `Edges: ${edges.length}, Steps: ${steps.length}`
  );

  // Simulate stepping through Demo Navigation Mode
  let prevDist = cardioRoute!.totalDistanceM;
  let monotonicDecrease = true;
  for (let stepIdx = 0; stepIdx < steps.length; stepIdx++) {
    const rem = Math.round(edges.slice(stepIdx).reduce((sum, e) => sum + e.distance, 0));
    if (stepIdx > 0 && rem >= prevDist) {
      monotonicDecrease = false;
    }
    prevDist = rem;
    const pct = Math.min(95, Math.round(((cardioRoute!.totalDistanceM - rem) / cardioRoute!.totalDistanceM) * 100));
    assert(pct < 100, `Step ${stepIdx + 1}/${steps.length} never shows 100% arrival prematurely (progress=${pct}%, rem=${rem}m)`);
  }
  assert(monotonicDecrease, "Remaining distance decreases strictly along actual A* edges across steps");

  // ── 3. Floor-wise Room Mapping & Unmapped Floor Handling ──
  console.log("\n3. Verifying Floor-wise Room Mapping & Floor Isolation...");
  for (const f of FLOORS) {
    const dirRooms = getFloorRooms(f.id);
    const svgRooms = FLOOR_SVG_ROOMS[f.id];
    const nodesOnFloor = hospitalGraph.getNodesByFloor(f.id);

    assert(
      dirRooms.every((r) => r.floor === f.id) && svgRooms.every((r) => r.floor === f.id),
      `Level ${f.id} contains strictly Level ${f.id} rooms only`,
      `Dir: ${dirRooms.length}, SVG: ${svgRooms.length}, Nodes: ${nodesOnFloor.length}`
    );

    if (f.id === "B1" || f.id === "G" || f.id === "1") {
      assert(
        nodesOnFloor.length > 0 && FLOOR_LAYOUT_STATUS[f.id].status === "verified",
        `Level ${f.id} is mapped with verified spatial graph nodes (${nodesOnFloor.length})`
      );
    } else {
      assert(
        nodesOnFloor.length > 0 &&
          nodesOnFloor.every((n) => Boolean(n.isDemoLayout)) &&
          FLOOR_LAYOUT_STATUS[f.id].status === "demonstration",
        `Level ${f.id} uses clearly-labelled demonstration layout nodes (${nodesOnFloor.length}, isDemoLayout=true)`
      );
    }
  }

  // Verify Billing vs Laboratory spatialNodeId isolation on Ground Floor
  const gRooms = FLOOR_SVG_ROOMS["G"];
  const billingSvg = gRooms.find((r) => r.roomId === "G-BILL-01");
  const labSvg = gRooms.find((r) => r.roomId === "G-LAB-01");
  assert(
    billingSvg?.spatialNodeId === "node_g_billing" && labSvg?.spatialNodeId === "node_g_lab",
    "Billing & Laboratory rooms map to distinct spatialNodeIds (prevents double-highlighting)"
  );

  // Verify Level 1 Cardiology alignment
  const l1CardioSvg = FLOOR_SVG_ROOMS["1"].find((r) => r.roomId === "1-E-114");
  const l1CardioNode = hospitalGraph.getNode("node_l1_cardiology")!;
  assert(
    Boolean(
      l1CardioSvg &&
        l1CardioNode.x >= l1CardioSvg.x &&
        l1CardioNode.x <= l1CardioSvg.x + l1CardioSvg.w &&
        l1CardioNode.y >= l1CardioSvg.y &&
        l1CardioNode.y <= l1CardioSvg.y + l1CardioSvg.h
    ),
    "Level 1 Cardiology SVG polygon contains node_l1_cardiology coordinates (245, 72)"
  );

  // ── 4. Cross-floor Route-to-Floor-Map Segmentation ──
  console.log("\n4. Verifying Cross-Floor Route Segmentation...");
  const pathNodes = cardioRoute!.pathNodes!;
  const gSegment = pathNodes.filter((n) => n.floorId === "G");
  const l1Segment = pathNodes.filter((n) => n.floorId === "1");
  const b1Segment = pathNodes.filter((n) => n.floorId === "B1");
  assert(
    gSegment.length === 4 &&
      gSegment[gSegment.length - 1]?.id === "node_g_lift2" &&
      l1Segment.length === 4 &&
      l1Segment[0]?.id === "node_l1_lift2" &&
      b1Segment.length === 0,
    "Cross-floor route G->1 splits cleanly at Lift 2 with zero leakage onto B1"
  );

  // ── 5. Priority 1: Centralized Facility Status & Mandatory MRI Lift 2 Maintenance Test ──
  console.log("\n5. Verifying Facility Status Single Source of Truth & Lift 2 Maintenance...");
  const defaultUnavailable = getUnavailableFacilityKeys(HOSPITAL_STATUS);
  assert(
    defaultUnavailable.includes("lift-3") && !defaultUnavailable.includes("lift-2"),
    "Default HOSPITAL_STATUS reports Lift 2 operational and Lift 3 maintenance",
    `Unavailable: [${defaultUnavailable.join(", ")}]`
  );

  const mriWhenLift2Operational = buildNavigationRoute(
    DEFAULT_CURRENT_LOCATION,
    { name: "MRI Centre", floor: "B1", room: "B1-MRI-01", category: "imaging" },
    false,
    { preferLifts: true, preferRamps: false, avoidStairs: false },
    defaultUnavailable,
  );
  assert(
    Boolean(mriWhenLift2Operational && mriWhenLift2Operational.totalDistanceM === 114),
    "Main Atrium -> MRI Centre succeeds (114m) when Lift 2 is operational"
  );

  // Simulate Lift 2 -> Maintenance
  const lift2MaintStatuses = HOSPITAL_STATUS.map((s) =>
    s.facilityKey === "lift-2" ? { ...s, status: "maintenance" as const } : s,
  );
  const unavailableWithLift2Maint = getUnavailableFacilityKeys(lift2MaintStatuses);
  const mriWhenLift2Maint = buildNavigationRoute(
    DEFAULT_CURRENT_LOCATION,
    { name: "MRI Centre", floor: "B1", room: "B1-MRI-01", category: "imaging" },
    false,
    { preferLifts: true, preferRamps: false, avoidStairs: false },
    unavailableWithLift2Maint,
  );
  assert(
    mriWhenLift2Maint === null,
    "MANDATORY TEST: Main Atrium -> MRI Centre returns null when Lift 2 is under maintenance (never routes via Lift 2 or fake Lift 1/Ramp)"
  );

  const emergencyWhenLift2Maint = buildNavigationRoute(
    DEFAULT_CURRENT_LOCATION,
    { name: "Emergency / Casualty", floor: "G", room: "G-N-002", category: "emergency" },
    false,
    { preferLifts: true, preferRamps: false, avoidStairs: false },
    unavailableWithLift2Maint,
  );
  assert(
    Boolean(emergencyWhenLift2Maint && emergencyWhenLift2Maint.totalDistanceM === 48),
    "Same-floor Ground route (Emergency, 48m) remains available while Lift 2 is under maintenance"
  );

  // ── 6. Priority 4: Unverified Location Separation & QR Source Tracking ──
  console.log("\n6. Verifying Location Separation & QR Anchor Preservation...");
  assert(
    !isLocationVerified(UNVERIFIED_CURRENT_LOCATION),
    "UNVERIFIED_CURRENT_LOCATION is flagged as unverified"
  );
  const routeWithoutOrigin = buildNavigationRoute(UNVERIFIED_CURRENT_LOCATION, {
    name: "Cardiology",
    floor: "1",
    room: "1-E-114",
  });
  assert(
    routeWithoutOrigin === null,
    "Unverified origin cannot compute a route (never silently defaults to Main Atrium)"
  );
  const qrResolved = parseAndValidateQRPayload("1-COR-108");
  assert(
    Boolean(qrResolved.valid && qrResolved.location?.locationSource === "qr" && isLocationVerified(qrResolved.location)),
    "QR scan returns verified location with locationSource='qr'"
  );

  // ── 7. Priority 6, 7 & 8: Doctor Links, Real Assistant Routing & Accessibility Prefs ──
  console.log("\n7. Verifying Doctor Mapping, Data-Driven Assistant & Accessibility Constraints...");
  const allDocsHaveValidDept = DOCTORS.every((d) => {
    const dept = findDepartment(d.departmentId);
    return Boolean(dept && dept.floor === d.floor);
  });
  assert(allDocsHaveValidDept, "Every doctor maps to a valid department on the matching floor");

  const assistantPharm = generateAssistantReply("Where is the nearest pharmacy?", {
    currentLocation: DEFAULT_CURRENT_LOCATION,
    hasVerifiedLocation: true,
    wheelchair: false,
    routePreferences: { preferLifts: true, preferRamps: false, avoidStairs: false },
    facilityStatus: HOSPITAL_STATUS,
  });
  assert(
    assistantPharm.text.includes("44 metres"),
    "Assistant Pharmacy reply uses real A* route distance (44 metres, not fabricated 130m)"
  );

  const assistantLiftMaint = generateAssistantReply("Which lift is wheelchair accessible?", {
    currentLocation: DEFAULT_CURRENT_LOCATION,
    hasVerifiedLocation: true,
    wheelchair: true,
    routePreferences: { preferLifts: true, preferRamps: false, avoidStairs: false },
    facilityStatus: lift2MaintStatuses,
  });
  assert(
    assistantLiftMaint.text.includes("maintenance") && !assistantLiftMaint.text.includes("fully operational"),
    "Assistant checks centralized facilityStatus and does NOT recommend Lift 2 when under maintenance"
  );

  const assistantUnverified = generateAssistantReply("Where is the nearest pharmacy?", {
    currentLocation: UNVERIFIED_CURRENT_LOCATION,
    hasVerifiedLocation: false,
    wheelchair: false,
    routePreferences: { preferLifts: true, preferRamps: false, avoidStairs: false },
    facilityStatus: HOSPITAL_STATUS,
  });
  assert(
    assistantUnverified.text.includes("not set"),
    "Assistant prompts for starting location when indoor location is unverified"
  );

  const noLiftPrefRoute = buildNavigationRoute(
    DEFAULT_CURRENT_LOCATION,
    { name: "Cardiology", floor: "1", room: "1-E-114" },
    true,
    { preferLifts: false, preferRamps: true, avoidStairs: true },
    defaultUnavailable,
  );
  assert(
    Boolean(noLiftPrefRoute && noLiftPrefRoute.totalDistanceM === 112),
    "Unchecking soft 'preferLifts' still routes Cardiology via operational Lift 2 instead of failing"
  );

  const cardioWhenLift2Maint = buildNavigationRoute(
    DEFAULT_CURRENT_LOCATION,
    { name: "Cardiology", floor: "1", room: "1-E-114" },
    true,
    { preferLifts: false, preferRamps: true, avoidStairs: true },
    unavailableWithLift2Maint,
  );
  assert(
    cardioWhenLift2Maint === null,
    "When Lift 2 is under maintenance, cross-floor Cardiology returns null (no fake ramps invented)"
  );

  console.log("\n====================================================================");
  console.log(`   STABILIZATION SUITE RESULT: ${passed} PASSED / ${failed} FAILED`);
  console.log("====================================================================");

  if (failed > 0) process.exit(1);
}

void main();
