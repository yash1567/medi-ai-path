/**
 * MediNav AI — Urgent Regression Test Suite (Tests A through H)
 * Covers Cardiology, Dermatology, 24x7 Pharmacy floor sync, MRI Centre,
 * Diagnostic Laboratory, OPD Waiting, Emergency, Facility filtering,
 * and Route Failure Diagnostics.
 */
import assert from "node:assert/strict";
import { hospitalGraph, DEMO_NODES, DEMO_EDGES, HospitalSpatialGraph } from "../src/lib/navigation/graph";
import {
  buildSpatialRouteWithDiagnostics,
  diagnoseSpatialRoute,
  resolveNode,
} from "../src/lib/navigation/route-builder";
import {
  buildNavigationRouteWithDiagnostics,
  DEFAULT_CURRENT_LOCATION,
  UNVERIFIED_CURRENT_LOCATION,
} from "../src/lib/app-state";
import {
  HOSPITAL_STATUS,
  getUnavailableFacilityKeys,
  FLOOR_SVG_ROOMS,
} from "../src/lib/hospital-data";

let passed = 0;
let failed = 0;

function check(condition: boolean, label: string, details?: string) {
  if (condition) {
    passed++;
    console.log(`  [PASS] ${label}${details ? ` (${details})` : ""}`);
  } else {
    failed++;
    console.error(`  [FAIL] ${label}${details ? ` (${details})` : ""}`);
  }
}

const defaultUnavailable = getUnavailableFacilityKeys(HOSPITAL_STATUS);
const lift2MaintUnavailable = getUnavailableFacilityKeys(
  HOSPITAL_STATUS.map((item) =>
    item.facilityKey === "lift-2" ? { ...item, status: "maintenance" as const } : item,
  ),
);

console.log("====================================================================");
console.log("   MEDINAV AI — URGENT REGRESSION & ROUTE DIAGNOSTIC SUITE (A-H)");
console.log("====================================================================\n");

// Confirm local graph baseline (18 verified B1/G/1 nodes + 16 Level 2/3 demonstration nodes = 34 nodes, 86 edges)
check(
  hospitalGraph.getAllNodes().filter((n) => !n.isDemoLayout).length === 18 &&
    hospitalGraph.getAllNodes().length === 34 &&
    hospitalGraph.getAllEdges().length === 86,
  "Graph preserves 18 verified B1/G/1 nodes plus 16 Level 2/3 demo layout nodes (34 total, 86 directed edges)",
);
check(hospitalGraph.validateDemoConnectivity().valid, "All 34 graph nodes are connected from default start anchor");

// ── TEST A: Cardiology from Main Atrium (Standard, Wheelchair, Low Vision) ──
console.log("\n[TEST A] Cardiology (G-ATR-014 -> Level 1 Cardiology)");
const cardioStd = buildNavigationRouteWithDiagnostics(
  DEFAULT_CURRENT_LOCATION,
  { name: "Cardiology", floor: "1", room: "1-E-114", category: "department" },
  false,
  { preferLifts: true, preferRamps: false, avoidStairs: false },
  defaultUnavailable,
);
check(
  Boolean(cardioStd.route && cardioStd.diagnostics.ok && cardioStd.route.targetFloor === "1"),
  "Standard route from G-ATR-014 to Cardiology succeeds",
  `${cardioStd.route?.totalDistanceM}m, ${cardioStd.route?.steps.length} steps, floors=${cardioStd.route?.floorsTraversed?.join("->")}`,
);

const cardioWheelchair = buildNavigationRouteWithDiagnostics(
  DEFAULT_CURRENT_LOCATION,
  { name: "Cardiology", floor: "1", room: "1-E-114", category: "department" },
  true,
  { preferLifts: true, preferRamps: false, avoidStairs: true },
  defaultUnavailable,
);
check(
  Boolean(cardioWheelchair.route && cardioWheelchair.diagnostics.ok),
  "Wheelchair route from G-ATR-014 to Cardiology succeeds via Lift 2",
  `${cardioWheelchair.route?.totalDistanceM}m`,
);

// Low vision mode + even unchecked soft preferLifts checkbox
const cardioUncheckedPreferLifts = buildNavigationRouteWithDiagnostics(
  DEFAULT_CURRENT_LOCATION,
  { name: "Cardiology", floor: "1", room: "1-E-114", category: "department" },
  false,
  { preferLifts: false, preferRamps: true, avoidStairs: false },
  defaultUnavailable,
);
check(
  Boolean(cardioUncheckedPreferLifts.route && cardioUncheckedPreferLifts.diagnostics.ok),
  "Cardiology remains routable when soft 'preferLifts' checkbox is unchecked (no hard ban on operational Lift 2)",
  `${cardioUncheckedPreferLifts.route?.totalDistanceM}m`,
);

// ── TEST B: Dermatology from Main Atrium ──
console.log("\n[TEST B] Dermatology (G-ATR-014 -> Level 1 Dermatology 1-W-102)");
const dermDiag = buildNavigationRouteWithDiagnostics(
  DEFAULT_CURRENT_LOCATION,
  { name: "Dermatology", floor: "1", category: "department", open: false },
  false,
  { preferLifts: true, preferRamps: false, avoidStairs: false },
  defaultUnavailable,
);
check(
  dermDiag.route === null && dermDiag.diagnostics.reason === "missing_destination_node",
  "Dermatology accurately diagnoses 'missing_destination_node' (1-W-102 not mapped in 18-node graph) instead of blaming facility restrictions",
  dermDiag.diagnostics.userMessage,
);
check(
  !dermDiag.diagnostics.userMessage.toLowerCase().includes("accessibility restrictions"),
  "Dermatology user message does NOT falsely blame facility/accessibility restrictions",
);

// ── TEST C: 24x7 Pharmacy Floor Sync Verification ──
console.log("\n[TEST C] 24x7 Pharmacy (G-ATR-014 -> Ground Floor Pharmacy)");
const pharmRes = buildNavigationRouteWithDiagnostics(
  DEFAULT_CURRENT_LOCATION,
  { name: "24×7 Pharmacy", floor: "G", category: "pharmacy", open: true },
  false,
  { preferLifts: true, preferRamps: false, avoidStairs: false },
  defaultUnavailable,
);
check(
  Boolean(
    pharmRes.route &&
      pharmRes.route.targetFloor === "G" &&
      pharmRes.route.floorsTraversed?.length === 1 &&
      pharmRes.route.floorsTraversed[0] === "G" &&
      pharmRes.route.totalDistanceM === 44,
  ),
  "24x7 Pharmacy resolves strictly on Ground Floor ('G'), distance 44m, never Level 2",
  `targetFloor=${pharmRes.route?.targetFloor}, pathEnd=${pharmRes.route?.pathNodes?.[pharmRes.route.pathNodes.length - 1]?.id}`,
);
const pharmSvg = FLOOR_SVG_ROOMS["G"].find((r) => r.spatialNodeId === "node_g_pharmacy");
const level2Nodes = hospitalGraph.getNodesByFloor("2");
check(
  Boolean(
    pharmSvg &&
      pharmSvg.floor === "G" &&
      level2Nodes.length > 0 &&
      level2Nodes.every((n) => Boolean(n.isDemoLayout)),
  ),
  "FloorMap receives Ground Floor ('G') polygon for Pharmacy while Level 2 uses clearly labelled demonstration layout",
);

// ── TEST D: MRI Centre (Operational Lift 2 vs Maintenance Lift 2) ──
console.log("\n[TEST D] MRI Centre (G-ATR-014 -> B1 MRI Centre)");
const mriOp = buildNavigationRouteWithDiagnostics(
  DEFAULT_CURRENT_LOCATION,
  { name: "MRI Centre", floor: "B1", room: "B1-MRI-01", category: "imaging" },
  false,
  { preferLifts: true, preferRamps: false, avoidStairs: false },
  defaultUnavailable,
);
check(
  Boolean(mriOp.route && mriOp.route.targetFloor === "B1" && mriOp.route.totalDistanceM === 114),
  "MRI Centre succeeds (114m, target B1) when Lift 2 is operational",
);

const mriMaint = buildNavigationRouteWithDiagnostics(
  DEFAULT_CURRENT_LOCATION,
  { name: "MRI Centre", floor: "B1", room: "B1-MRI-01", category: "imaging" },
  false,
  { preferLifts: true, preferRamps: false, avoidStairs: false },
  lift2MaintUnavailable,
);
check(
  mriMaint.route === null &&
    mriMaint.diagnostics.reason === "unavailable_facility" &&
    Boolean(mriMaint.diagnostics.blockedFacilityIds?.includes("lift-2")),
  "MRI Centre is blocked with 'unavailable_facility' ([lift-2]) when Lift 2 is under maintenance",
  mriMaint.diagnostics.userMessage,
);

// Also verify CT Scan Centre doesn't falsely match Imaging Block Anchor B1!
const ctScanNode = resolveNode({ name: "CT Scan Centre", floor: "B1" });
check(
  ctScanNode === undefined,
  "Unmapped CT Scan Centre does NOT falsely resolve to B1 anchor node",
);

// ── TEST E: Diagnostic Laboratory ──
console.log("\n[TEST E] Diagnostic Laboratory (G-ATR-014 -> Ground Floor Lab)");
const labOp = buildNavigationRouteWithDiagnostics(
  DEFAULT_CURRENT_LOCATION,
  { name: "Diagnostic Laboratory", floor: "G", category: "laboratory", open: true },
  false,
  { preferLifts: true, preferRamps: false, avoidStairs: false },
  defaultUnavailable,
);
const labWhileLift2Maint = buildNavigationRouteWithDiagnostics(
  DEFAULT_CURRENT_LOCATION,
  { name: "Diagnostic Laboratory", floor: "G", category: "laboratory", open: true },
  false,
  { preferLifts: true, preferRamps: false, avoidStairs: false },
  lift2MaintUnavailable,
);
check(
  Boolean(labOp.route && labOp.route.targetFloor === "G" && labWhileLift2Maint.route),
  "Diagnostic Laboratory succeeds on Ground Floor both when Lift 2 is operational and under maintenance",
  `${labOp.route?.totalDistanceM}m`,
);

// ── TEST F: OPD Waiting ──
console.log("\n[TEST F] OPD Waiting (G-ATR-014 -> Level 1 OPD Waiting)");
const opdDiag = buildNavigationRouteWithDiagnostics(
  DEFAULT_CURRENT_LOCATION,
  { name: "OPD Waiting Lounge", floor: "1" },
  false,
  { preferLifts: true, preferRamps: false, avoidStairs: false },
  defaultUnavailable,
);
check(
  opdDiag.route === null && opdDiag.diagnostics.reason === "missing_destination_node",
  "OPD Waiting diagnoses 'missing_destination_node' honestly without faking coordinates or blaming Lift 2",
  opdDiag.diagnostics.userMessage,
);

// ── TEST G: Emergency ──
console.log("\n[TEST G] Emergency / Casualty (G-ATR-014 -> Ground Floor Emergency)");
const emerRes = buildNavigationRouteWithDiagnostics(
  DEFAULT_CURRENT_LOCATION,
  { name: "Emergency / Casualty", floor: "G", room: "G-N-002", category: "emergency" },
  false,
  { preferLifts: true, preferRamps: false, avoidStairs: false },
  lift2MaintUnavailable,
);
check(
  Boolean(emerRes.route && emerRes.route.targetFloor === "G" && emerRes.route.totalDistanceM === 48),
  "Emergency / Casualty succeeds cleanly on Ground Floor even when Lift 2 is under maintenance (48m)",
);

// ── TEST H: Facility Status Isolation + Route Diagnostics Checks ──
console.log("\n[TEST H] Facility Filtering Isolation & Edge-Case Diagnostics");
// Test toggling Lift 3 / Corridor 2-W does NOT disconnect Cardiology or MRI
check(
  Boolean(
    buildSpatialRouteWithDiagnostics(
      { anchorId: "G-ATR-014", floorId: "G" },
      { name: "Cardiology", floor: "1" },
      { unavailableFacilities: ["lift-3", "corridor-2w"] },
    ).route,
  ),
  "Lift 3 / Corridor 2-W unavailability does NOT affect Lift 2 or Level 1 Cardiology edges",
);

// Test unverified origin diagnostic
const unverifiedDiag = buildNavigationRouteWithDiagnostics(
  UNVERIFIED_CURRENT_LOCATION,
  { name: "Cardiology", floor: "1" },
);
check(
  unverifiedDiag.route === null && unverifiedDiag.diagnostics.reason === "unverified_origin",
  "Unverified starting location diagnoses 'unverified_origin'",
);

// Test accessibility_restriction diagnostic on a simulated stairs-only graph edge
const syntheticGraph = new HospitalSpatialGraph(
  DEMO_NODES,
  DEMO_EDGES.map((e) =>
    e.to === "node_g_pharmacy" || e.from === "node_g_pharmacy"
      ? { ...e, accessible: false, hasStairs: true }
      : e,
  ),
);
const a11yDiag = diagnoseSpatialRoute(
  { anchorId: "G-ATR-014", floorId: "G" },
  { name: "24×7 Pharmacy", floor: "G" },
  { accessibleOnly: true, avoidStairs: true },
  syntheticGraph,
);
assert.equal(a11yDiag.reason, "accessibility_restriction");
check(
  a11yDiag.reason === "accessibility_restriction",
  "Stairs-only/inaccessible block classifies accurately as 'accessibility_restriction'",
);

// Test disconnected graph classification
const disconnectedGraph = new HospitalSpatialGraph(
  DEMO_NODES,
  DEMO_EDGES.filter((e) => e.from !== "node_l1_cardiology" && e.to !== "node_l1_cardiology"),
);
const disconnDiag = diagnoseSpatialRoute(
  { anchorId: "G-ATR-014", floorId: "G" },
  { name: "Cardiology", floor: "1" },
  {},
  disconnectedGraph,
);
check(
  disconnDiag.reason === "invalid_floor_transition" || disconnDiag.reason === "missing_connection",
  "Disconnected target node classifies accurately without throwing",
  disconnDiag.reason,
);

console.log("\n====================================================================");
console.log(`   URGENT REGRESSION SUITE RESULT: ${passed} PASSED / ${failed} FAILED`);
console.log("====================================================================");

if (failed > 0) {
  process.exit(1);
}
