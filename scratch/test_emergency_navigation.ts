import { hospitalGraph } from "../src/lib/navigation/graph.ts";
import { buildSpatialRoute, resolveNode } from "../src/lib/navigation/route-builder.ts";
import { findPath } from "../src/lib/navigation/pathfinding.ts";

console.log("=== MediNav AI — Emergency Navigation Verification Suite ===\n");

let passed = 0;
let failed = 0;

function assert(condition: boolean, testName: string, details: string = "") {
  if (condition) {
    console.log(`✅ PASS: ${testName} ${details ? `(${details})` : ""}`);
    passed++;
  } else {
    console.error(`❌ FAIL: ${testName} ${details ? `(${details})` : ""}`);
    failed++;
  }
}

// 0. Graph Connectivity & Node Verification
console.log("--- 0. Graph Connectivity & Emergency Node Verification ---");
const emergencyNode = hospitalGraph.getNode("node_g_emergency");
assert(emergencyNode !== undefined, "node_g_emergency exists in graph");
if (emergencyNode) {
  assert(emergencyNode.floorId === "G", "Emergency floor is Ground (G)", `floorId: ${emergencyNode.floorId}`);
  assert(emergencyNode.x === 65 && emergencyNode.y === 50, "Emergency coordinates match canvas bounds", `x: ${emergencyNode.x}, y: ${emergencyNode.y}`);
  assert(emergencyNode.roomId === "G-N-002", "Emergency room ID matches hospital-data.ts", `roomId: ${emergencyNode.roomId}`);
  assert(emergencyNode.departmentId === "emergency", "Emergency department ID matches", `departmentId: ${emergencyNode.departmentId}`);
}

const connectivity = hospitalGraph.validateDemoConnectivity("node_anchor_g_atrium");
assert(connectivity.valid, "validateDemoConnectivity() from Atrium anchor passes", `Visited ${connectivity.visitedCount} nodes, unreachable: [${connectivity.unreachable.join(", ")}]`);

// Check destination resolution
console.log("\n--- Destination Resolution Checks ---");
const resolvedByEmergency = resolveNode({ name: "Emergency", floor: "G" });
assert(resolvedByEmergency?.id === "node_g_emergency", "Resolve by name 'Emergency'");

const resolvedByDeptName = resolveNode({ name: "Emergency / Casualty", floor: "G" });
assert(resolvedByDeptName?.id === "node_g_emergency", "Resolve by name 'Emergency / Casualty'");

const resolvedByCasualty = resolveNode({ name: "Casualty", floor: "G" });
assert(resolvedByCasualty?.id === "node_g_emergency", "Resolve by alias 'Casualty'");

const resolvedByRoom = resolveNode({ room: "G-N-002", floor: "G" });
assert(resolvedByRoom?.id === "node_g_emergency", "Resolve by room 'G-N-002'");

const resolvedByDeptId = resolveNode({ departmentId: "emergency", floor: "G" });
assert(resolvedByDeptId?.id === "node_g_emergency", "Resolve by departmentId 'emergency'");

// Test 1: Atrium to Emergency
console.log("\n--- Test 1: Atrium to Emergency ---");
const atriumToEmergency = buildSpatialRoute(
  { location: "Main Atrium", anchorId: "G-ATR-014", floorId: "G" },
  { name: "Emergency", floor: "G" }
);
assert(atriumToEmergency !== null, "Route generated from Atrium to Emergency");
if (atriumToEmergency) {
  const nodeIds = atriumToEmergency.pathNodes.map((n) => n.id);
  assert(nodeIds[0] === "node_anchor_g_atrium" || nodeIds[0] === "node_g_atrium", "Starts at Atrium node", `Start: ${nodeIds[0]}`);
  assert(nodeIds[nodeIds.length - 1] === "node_g_emergency", "Ends at Emergency node", `End: ${nodeIds[nodeIds.length - 1]}`);
  assert(atriumToEmergency.totalDistanceM > 0, "Distance is computed", `${atriumToEmergency.totalDistanceM} m`);
  assert(atriumToEmergency.steps.length > 0, "Turn instructions generated", `${atriumToEmergency.steps.length} steps`);
  console.log(`   Path: ${nodeIds.join(" -> ")} (${atriumToEmergency.totalDistanceM}m, ~${atriumToEmergency.estimatedMinutes} min)`);
  atriumToEmergency.steps.forEach((s) => console.log(`   - Step ${s.id}: ${s.text} [${s.dist}]`));
}

// Test 2: Reception to Emergency
console.log("\n--- Test 2: Reception to Emergency ---");
const receptionToEmergency = buildSpatialRoute(
  { name: "Reception", floor: "G" },
  { name: "Emergency", floor: "G" }
);
assert(receptionToEmergency !== null, "Route generated from Reception to Emergency");
if (receptionToEmergency) {
  const nodeIds = receptionToEmergency.pathNodes.map((n) => n.id);
  assert(nodeIds[0] === "node_g_reception", "Starts at Reception", `Start: ${nodeIds[0]}`);
  assert(nodeIds[nodeIds.length - 1] === "node_g_emergency", "Ends at Emergency", `End: ${nodeIds[nodeIds.length - 1]}`);
  console.log(`   Path: ${nodeIds.join(" -> ")} (${receptionToEmergency.totalDistanceM}m)`);
  receptionToEmergency.steps.forEach((s) => console.log(`   - Step ${s.id}: ${s.text} [${s.dist}]`));
}

// Test 3: Pharmacy to Emergency
console.log("\n--- Test 3: Pharmacy to Emergency ---");
const pharmacyToEmergency = buildSpatialRoute(
  { name: "Pharmacy", floor: "G" },
  { name: "Emergency", floor: "G" }
);
assert(pharmacyToEmergency !== null, "Route generated from Pharmacy to Emergency");
if (pharmacyToEmergency) {
  const nodeIds = pharmacyToEmergency.pathNodes.map((n) => n.id);
  assert(nodeIds[0] === "node_g_pharmacy", "Starts at Pharmacy", `Start: ${nodeIds[0]}`);
  assert(nodeIds[nodeIds.length - 1] === "node_g_emergency", "Ends at Emergency", `End: ${nodeIds[nodeIds.length - 1]}`);
  console.log(`   Path: ${nodeIds.join(" -> ")} (${pharmacyToEmergency.totalDistanceM}m)`);
  pharmacyToEmergency.steps.forEach((s) => console.log(`   - Step ${s.id}: ${s.text} [${s.dist}]`));
}

// Test 4: Emergency to Atrium
console.log("\n--- Test 4: Emergency to Atrium (Reverse Route) ---");
const emergencyToAtrium = buildSpatialRoute(
  { name: "Emergency", floor: "G" },
  { name: "Ground Floor Main Atrium", floor: "G" }
);
assert(emergencyToAtrium !== null, "Route generated from Emergency to Atrium");
if (emergencyToAtrium) {
  const nodeIds = emergencyToAtrium.pathNodes.map((n) => n.id);
  assert(nodeIds[0] === "node_g_emergency", "Starts at Emergency", `Start: ${nodeIds[0]}`);
  assert(nodeIds[nodeIds.length - 1] === "node_g_atrium", "Ends at Atrium", `End: ${nodeIds[nodeIds.length - 1]}`);
  console.log(`   Path: ${nodeIds.join(" -> ")} (${emergencyToAtrium.totalDistanceM}m)`);
  emergencyToAtrium.steps.forEach((s) => console.log(`   - Step ${s.id}: ${s.text} [${s.dist}]`));
}

// Test 5: Emergency to Reception
console.log("\n--- Test 5: Emergency to Reception (Reverse Route) ---");
const emergencyToReception = buildSpatialRoute(
  { name: "Emergency", floor: "G" },
  { name: "Reception", floor: "G" }
);
assert(emergencyToReception !== null, "Route generated from Emergency to Reception");
if (emergencyToReception) {
  const nodeIds = emergencyToReception.pathNodes.map((n) => n.id);
  assert(nodeIds[0] === "node_g_emergency", "Starts at Emergency", `Start: ${nodeIds[0]}`);
  assert(nodeIds[nodeIds.length - 1] === "node_g_reception", "Ends at Reception", `End: ${nodeIds[nodeIds.length - 1]}`);
  console.log(`   Path: ${nodeIds.join(" -> ")} (${emergencyToReception.totalDistanceM}m)`);
  emergencyToReception.steps.forEach((s) => console.log(`   - Step ${s.id}: ${s.text} [${s.dist}]`));
}

// Test 6: Invalid Destination Handling
console.log("\n--- Test 6: Invalid Destination Handling ---");
const invalidDest1 = buildSpatialRoute(
  { name: "Emergency", floor: "G" },
  { name: "NonExistentWard_XYZ", floor: "G" }
);
assert(invalidDest1 === null, "Invalid destination name returns null");

const invalidDest2 = buildSpatialRoute(
  { name: "Emergency", floor: "G" },
  { name: "Emergency", floor: "3" } // Emergency is not on Floor 3
);
assert(invalidDest2 === null, "Emergency with wrong floor (Level 3) returns null");

const invalidStart = buildSpatialRoute(
  { name: "GhostCorridor_999", floor: "G" },
  { name: "Emergency", floor: "G" }
);
assert(invalidStart === null, "Invalid start location returns null");

// Test 7: Accessibility-Aware Routing
console.log("\n--- Test 7: Accessibility-Aware Routing ---");
const accessibleRoute = buildSpatialRoute(
  { location: "Main Atrium", anchorId: "G-ATR-014", floorId: "G" },
  { name: "Emergency", floor: "G" },
  { accessibleOnly: true, avoidStairs: true }
);
assert(accessibleRoute !== null, "Step-free accessible route successfully created");
if (accessibleRoute) {
  const allAccessible = accessibleRoute.pathEdges.every((e) => e.accessible && !e.hasStairs);
  assert(allAccessible, "All edges in route are 100% accessible and step-free");
  console.log(`   Accessible path: ${accessibleRoute.pathNodes.map((n) => n.id).join(" -> ")} (${accessibleRoute.totalDistanceM}m)`);
}

// Inter-floor test: Level 1 (Cardiology) to Emergency via Lift 2
console.log("\n--- Extra Check: Level 1 (Cardiology) to Emergency ---");
const l1ToEmergency = buildSpatialRoute(
  { name: "Cardiology", floor: "1" },
  { name: "Emergency", floor: "G" },
  { accessibleOnly: true }
);
assert(l1ToEmergency !== null, "Cardiology (Level 1) to Emergency (Ground) routed via elevator");
if (l1ToEmergency) {
  const nodeIds = l1ToEmergency.pathNodes.map((n) => n.id);
  assert(nodeIds.includes("node_l1_lift2") && nodeIds.includes("node_g_lift2"), "Traverses Lift 2 elevator shaft between Level 1 and Ground");
  console.log(`   Path: ${nodeIds.join(" -> ")} (${l1ToEmergency.totalDistanceM}m)`);
}

console.log(`\n==============================================`);
console.log(`Summary: ${passed} passed, ${failed} failed`);
console.log(`==============================================`);

if (failed > 0) {
  process.exit(1);
}
