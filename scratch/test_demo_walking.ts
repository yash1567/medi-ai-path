/**
 * MediNav AI — Demo Walking & Live Distance Progress Test Suite
 */
import {
  advanceDemoWalkerDistance,
  DEMO_POSITIONING_PROVIDER,
  evaluateDemoProgress,
  getStepStartDistanceM,
  validateRouteGeometryForSimulation,
} from "../src/lib/navigation/demo-walker";
import { buildNavigationRoute, DEFAULT_CURRENT_LOCATION } from "../src/lib/app-state";
import { HOSPITAL_STATUS, getUnavailableFacilityKeys } from "../src/lib/hospital-data";

let passed = 0;
let failed = 0;

function check(condition: boolean, label: string, detail?: string) {
  if (condition) {
    passed++;
    console.log(`  [PASS] ${label}${detail ? ` (${detail})` : ""}`);
  } else {
    failed++;
    console.error(`  [FAIL] ${label}${detail ? ` (${detail})` : ""}`);
  }
}

const unavail = getUnavailableFacilityKeys(HOSPITAL_STATUS);

console.log("====================================================================");
console.log("   MEDINAV AI — DEMO WALKING & LIVE PROGRESS VERIFICATION SUITE");
console.log("====================================================================\n");

// 1. Positioning Source Separation & Geometry Guard
console.log("1. Verifying Positioning Provenance & Route Geometry Guard...");
check(
  DEMO_POSITIONING_PROVIDER.source === "demo_simulation" &&
    DEMO_POSITIONING_PROVIDER.isHardwareConnected === false,
  "Demo positioning provider explicitly reports demo_simulation & no hardware connection",
);

const badGeom = validateRouteGeometryForSimulation({
  steps: [{ id: 1, text: "Walk", dist: "10 m", floor: "G" }],
  totalDistanceM: 10,
  estimatedMinutes: 1,
  pathNodes: [],
  pathEdges: [],
});
check(
  !badGeom.valid && Boolean(badGeom.reason),
  "Missing route geometry is rejected honestly without fabricating movement",
  badGeom.reason,
);

// 2. Full Cardiology Multi-Floor Simulated Walk (G-ATR-014 -> Level 1 Cardiology, 112m)
console.log("\n2. Verifying Continuous Walk, Linear Waypoints, Floor Transition & ETA (G -> Level 1 Cardiology)...");
const cardioRoute = buildNavigationRoute(
  DEFAULT_CURRENT_LOCATION,
  { name: "Cardiology", floor: "1", room: "1-E-114", category: "department" },
  false,
  { preferLifts: true, preferRamps: false, avoidStairs: false },
  unavail,
)!;

const geom = validateRouteGeometryForSimulation(cardioRoute);
check(geom.valid && geom.totalDistanceM === 112 && geom.segments.length === 7, "Cardiology route geometry validated (112m, 7 segments)");

const startSnap = evaluateDemoProgress(cardioRoute, 0, false);
check(
  startSnap.remainingDistanceM === 112 &&
    startSnap.progressPercent === 0 &&
    startSnap.stepIndex === 0 &&
    startSnap.currentFloorId === "G" &&
    startSnap.position?.x === 60 &&
    startSnap.position?.y === 190 &&
    startSnap.position?.source === "demo_simulation",
  "Start state (0m) places marker at G-ATR-014 (60, 190) on Ground Floor with 0% / 112m remaining",
);

// Mid-corridor walk along edge 2 (Ground Central Concourse (130, 145) -> Lift 2 (155, 100), 26m..48m)
const seg2 = geom.segments[2]!;
const edge2MidSnap = evaluateDemoProgress(cardioRoute, 35, false);
const minX = Math.min(seg2.fromNode.x, seg2.toNode.x);
const maxX = Math.max(seg2.fromNode.x, seg2.toNode.x);
const minY = Math.min(seg2.fromNode.y, seg2.toNode.y);
const maxY = Math.max(seg2.fromNode.y, seg2.toNode.y);
check(
  edge2MidSnap.currentFloorId === "G" &&
    edge2MidSnap.remainingDistanceM === 77 &&
    edge2MidSnap.progressPercent === 31 &&
    edge2MidSnap.position !== null &&
    edge2MidSnap.position.x > minX &&
    edge2MidSnap.position.x < maxX &&
    edge2MidSnap.position.y > minY &&
    edge2MidSnap.position.y < maxY,
  `Mid-segment linear interpolation places puck directly along ${seg2.fromNode.label} -> ${seg2.toNode.label} corridor`,
  `pos=(${edge2MidSnap.position?.x.toFixed(1)}, ${edge2MidSnap.position?.y.toFixed(1)}), rem=${edge2MidSnap.remainingDistanceM}m, ${edge2MidSnap.progressPercent}%`,
);

// Walk through Lift 2 transition segment (59m..71m: node_g_lift2 -> node_l1_lift2)
const liftSeg = geom.segments.find((s) => s.transitionType === "elevator")!;
const beforeLiftMid = evaluateDemoProgress(cardioRoute, liftSeg.startDistM + 2, false);
const afterLiftMid = evaluateDemoProgress(cardioRoute, liftSeg.startDistM + 8, false);
check(
  beforeLiftMid.currentFloorId === "G" &&
    afterLiftMid.currentFloorId === "1" &&
    beforeLiftMid.position?.transitionType === "elevator" &&
    afterLiftMid.position?.transitionType === "elevator",
  "Elevator transition switches active floor cleanly from 'G' to '1' at Lift 2 midpoint",
  `firstHalf=${beforeLiftMid.currentFloorId}, secondHalf=${afterLiftMid.currentFloorId}`,
);

// Walk just short of final arrival (111.5m out of 112m) — must NOT prematurely arrive!
const nearEndSnap = evaluateDemoProgress(cardioRoute, 111.5, false);
check(
  !nearEndSnap.completed && nearEndSnap.progressPercent <= 99 && nearEndSnap.remainingDistanceM >= 0,
  "Progress stops at <=99% before final waypoint completion (no premature 100% arrival)",
  `pct=${nearEndSnap.progressPercent}%, rem=${nearEndSnap.remainingDistanceM}m`,
);

// Complete final waypoint -> Arrival!
const arrivedSnap = evaluateDemoProgress(cardioRoute, 112, true);
check(
  arrivedSnap.completed &&
    arrivedSnap.progressPercent === 100 &&
    arrivedSnap.remainingDistanceM === 0 &&
    arrivedSnap.etaMinutes === 0 &&
    arrivedSnap.currentFloorId === "1" &&
    arrivedSnap.position?.x === 245 &&
    arrivedSnap.position?.y === 72,
  "Arrival shows 100%, 0m remaining, 0 min ETA, at Cardiology (245, 72) on Level 1",
);

// 3. Monotonic Walking Integration & Speed Multipliers
console.log("\n3. Verifying Speed Multipliers, Monotonic Distance/ETA & Step Sync...");
let dist = 0;
let prevRem = 112;
let prevEta = startSnap.etaMinutes;
let monotonicOk = true;
let stepsExecuted = 0;
while (stepsExecuted < 500) {
  const step = advanceDemoWalkerDistance(cardioRoute, dist, 0.25, 4);
  dist = step.nextDistanceM;
  const snap = evaluateDemoProgress(cardioRoute, dist, step.reachedEnd);
  if (snap.remainingDistanceM > prevRem || snap.etaMinutes > prevEta) {
    monotonicOk = false;
  }
  prevRem = snap.remainingDistanceM;
  prevEta = snap.etaMinutes;
  stepsExecuted++;
  if (step.reachedEnd) break;
}
check(
  monotonicOk && dist === 112 && prevRem === 0 && prevEta === 0,
  "Simulated walk at 4x completes 112m route cleanly with strictly non-increasing remaining distance and ETA",
  `ticks=${stepsExecuted}, finalDist=${dist}m`,
);

const step1x = advanceDemoWalkerDistance(cardioRoute, 0, 2, 1);
const step2x = advanceDemoWalkerDistance(cardioRoute, 0, 2, 2);
const step4x = advanceDemoWalkerDistance(cardioRoute, 0, 2, 4);
check(
  Math.abs(step2x.nextDistanceM - step1x.nextDistanceM * 2) < 1e-6 &&
    Math.abs(step4x.nextDistanceM - step1x.nextDistanceM * 4) < 1e-6,
  "Speed controls (1x, 2x, 4x) scale movement speed proportionally",
  `2s@1x=${step1x.nextDistanceM.toFixed(2)}m, 2s@2x=${step2x.nextDistanceM.toFixed(2)}m, 2s@4x=${step4x.nextDistanceM.toFixed(2)}m`,
);

const step3Start = getStepStartDistanceM(cardioRoute, 3);
const step3Snap = evaluateDemoProgress(cardioRoute, step3Start, false);
check(
  step3Snap.stepIndex === 3 && step3Snap.remainingDistanceM === 64,
  "Manual Next/Previous step syncs traveled distance & remaining distance identically",
  `step3Start=${step3Start}m, rem=${step3Snap.remainingDistanceM}m`,
);

// 4. Multi-Floor Level 2 & Level 3 Simulated Walks
console.log("\n4. Verifying Simulated Multi-Floor Walks to Level 2 & Level 3...");
const l2Route = buildNavigationRoute(
  DEFAULT_CURRENT_LOCATION,
  { name: "Neurology", floor: "2", room: "2-E-208" },
  true,
  { preferLifts: true, preferRamps: false, avoidStairs: true },
  unavail,
)!;
const l3Route = buildNavigationRoute(
  DEFAULT_CURRENT_LOCATION,
  { name: "NICU", floor: "3", room: "3-NICU-01" },
  true,
  { preferLifts: true, preferRamps: false, avoidStairs: true },
  unavail,
)!;

const l2Mid = evaluateDemoProgress(l2Route, l2Route.totalDistanceM * 0.75, false);
const l3Mid = evaluateDemoProgress(l3Route, l3Route.totalDistanceM * 0.8, false);
check(
  l2Mid.currentFloorId === "2" && l2Mid.remainingDistanceM > 0 && l2Mid.progressPercent < 100,
  "Level 2 simulated walk transitions onto Level 2 and tracks live progress",
  `floor=${l2Mid.currentFloorId}, rem=${l2Mid.remainingDistanceM}m, ${l2Mid.progressPercent}%`,
);
check(
  l3Mid.currentFloorId === "3" && l3Mid.remainingDistanceM > 0 && l3Mid.progressPercent < 100,
  "Level 3 simulated walk transitions onto Level 3 and tracks live progress",
  `floor=${l3Mid.currentFloorId}, rem=${l3Mid.remainingDistanceM}m, ${l3Mid.progressPercent}%`,
);

console.log("\n====================================================================");
console.log(`   DEMO WALKING SUITE RESULT: ${passed} PASSED / ${failed} FAILED`);
console.log("====================================================================");

if (failed > 0) process.exit(1);
