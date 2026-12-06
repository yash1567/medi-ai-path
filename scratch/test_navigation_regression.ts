import { hospitalGraph, DEMO_NODES, DEMO_EDGES, HospitalSpatialGraph } from "../src/lib/navigation/graph.ts";
import { findPath } from "../src/lib/navigation/pathfinding.ts";
import { buildSpatialRoute, resolveNode } from "../src/lib/navigation/route-builder.ts";
import { generateRouteInstructions } from "../src/lib/navigation/route-instructions.ts";
import { parseAndValidateQRPayload } from "../src/lib/navigation/qr-resolver.ts";
import { DEPARTMENTS, FACILITIES } from "../src/lib/hospital-data.ts";
import type { SpatialEdge, SpatialNode } from "../src/lib/navigation/types.ts";

const DEFAULT_CURRENT_LOCATION = {
  hospital: "Apollo Metro Institute",
  floor: "Ground Floor",
  floorId: "G" as const,
  location: "Main Atrium",
  anchorId: "G-ATR-014",
};

function buildNavigationRoute(
  current: typeof DEFAULT_CURRENT_LOCATION,
  dest: { name: string; floor: "B1" | "G" | "1" | "2" | "3"; room?: string; category?: string },
  accessible: boolean = false,
  prefs?: { avoidStairs?: boolean },
) {
  const spatialRoute = buildSpatialRoute(
    {
      location: current.location,
      anchorId: current.anchorId,
      floorId: current.floorId,
    },
    {
      name: dest.name,
      floor: dest.floor,
      room: dest.room,
      departmentId: dest.category,
    },
    {
      accessibleOnly: accessible,
      avoidStairs: prefs?.avoidStairs,
    },
  );

  if (spatialRoute && spatialRoute.steps.length > 0) {
    return {
      steps: spatialRoute.steps,
      totalDistanceM: spatialRoute.totalDistanceM,
      estimatedMinutes: spatialRoute.estimatedMinutes,
      targetFloor: spatialRoute.targetFloor,
      pathNodes: spatialRoute.pathNodes,
      pathEdges: spatialRoute.pathEdges,
      floorsTraversed: spatialRoute.floorsTraversed,
    };
  }
  return null;
}

interface TestResult {
  suite: string;
  name: string;
  passed: boolean;
  error?: string;
  details?: string;
}

const results: TestResult[] = [];

function assert(suite: string, name: string, condition: boolean, details = "") {
  if (condition) {
    results.push({ suite, name, passed: true, details });
  } else {
    results.push({ suite, name, passed: false, error: details || "Assertion failed" });
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// SUITE 1: GRAPH STRUCTURAL INTEGRITY
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n=== SUITE 1: GRAPH STRUCTURAL INTEGRITY ===");

// 1.1 Node count and unique IDs
const nodeIds = DEMO_NODES.map((n) => n.id);
const uniqueNodeIds = new Set(nodeIds);
assert("Graph Integrity", "Node IDs are strictly unique", nodeIds.length === uniqueNodeIds.size, `Total nodes: ${nodeIds.length}, Unique: ${uniqueNodeIds.size}`);
assert("Graph Integrity", "Node count is exactly 18", DEMO_NODES.length === 18, `Node count: ${DEMO_NODES.length}`);

// 1.2 Node distribution across floors
const groundNodes = DEMO_NODES.filter((n) => n.floorId === "G");
const l1Nodes = DEMO_NODES.filter((n) => n.floorId === "1");
const b1Nodes = DEMO_NODES.filter((n) => n.floorId === "B1");
assert("Graph Integrity", "Ground floor has 9 nodes", groundNodes.length === 9, `G nodes: ${groundNodes.length}`);
assert("Graph Integrity", "Level 1 has 4 nodes", l1Nodes.length === 4, `L1 nodes: ${l1Nodes.length}`);
assert("Graph Integrity", "Basement B1 has 5 nodes", b1Nodes.length === 5, `B1 nodes: ${b1Nodes.length}`);

// 1.3 Edge endpoints resolve to existing nodes
let allEndpointsExist = true;
const danglingEdges: string[] = [];
for (const edge of DEMO_EDGES) {
  const fromExists = uniqueNodeIds.has(edge.from);
  const toExists = uniqueNodeIds.has(edge.to);
  if (!fromExists || !toExists) {
    allEndpointsExist = false;
    danglingEdges.push(`${edge.id} (${edge.from} -> ${edge.to})`);
  }
}
assert("Graph Integrity", "All edge endpoints connect to existing nodes", allEndpointsExist, danglingEdges.length ? `Dangling: ${danglingEdges.join(", ")}` : "All 44 edges valid");

// 1.4 Bidirectional symmetry check
let isBidirectional = true;
const edgeMap = new Map<string, SpatialEdge>();
DEMO_EDGES.forEach((e) => edgeMap.set(`${e.from}->${e.to}`, e));

for (const edge of DEMO_EDGES) {
  const reverseKey = `${edge.to}->${edge.from}`;
  const reverseEdge = edgeMap.get(reverseKey);
  if (!reverseEdge) {
    isBidirectional = false;
    console.error(`Missing reverse edge for: ${edge.id} (${edge.from} -> ${edge.to})`);
  } else {
    if (reverseEdge.distance !== edge.distance) {
      isBidirectional = false;
      console.error(`Distance mismatch on reverse edge: ${edge.id} (${edge.distance}m vs ${reverseEdge.distance}m)`);
    }
    if (reverseEdge.accessible !== edge.accessible || reverseEdge.hasStairs !== edge.hasStairs || reverseEdge.hasLift !== edge.hasLift) {
      isBidirectional = false;
      console.error(`Attribute mismatch on reverse edge: ${edge.id}`);
    }
  }
}
assert("Graph Integrity", "All edges are symmetrically bidirectional with identical properties", isBidirectional, `Edge count: ${DEMO_EDGES.length} (22 pairs)`);

// 1.5 Global connectivity check (all 18 nodes in one component)
const connectivity = hospitalGraph.validateDemoConnectivity("node_anchor_g_atrium");
assert("Graph Integrity", "All 18 nodes are reachable from starting anchor G-ATR-014", connectivity.valid && connectivity.visitedCount === 18, `Visited: ${connectivity.visitedCount}/18, Unreachable: ${connectivity.unreachable.join(", ") || "None"}`);

// 1.6 All-pairs connectivity (18 * 17 = 306 pairs)
let allPairsReachable = true;
let testedPairs = 0;
for (const n1 of DEMO_NODES) {
  for (const n2 of DEMO_NODES) {
    if (n1.id === n2.id) continue;
    testedPairs++;
    const path = findPath(n1.id, n2.id, {}, hospitalGraph);
    if (!path) {
      allPairsReachable = false;
      console.error(`No path between ${n1.id} and ${n2.id}`);
    }
  }
}
assert("Graph Integrity", `All 306 directed node-to-node pairs are traversable via A*`, allPairsReachable, `Tested: ${testedPairs} pairs`);

// 1.7 Vertical elevator shaft consistency
const shaftEdges = DEMO_EDGES.filter((e) => e.hasLift);
assert("Graph Integrity", "Elevator shaft has exactly 6 directed edges (3 pairs)", shaftEdges.length === 6, `Found: ${shaftEdges.length}`);
const liftNodes = DEMO_NODES.filter((n) => n.type === "elevator");
assert("Graph Integrity", "Elevator nodes exist on B1, G, and 1 at (155, 100)", liftNodes.length === 3 && liftNodes.every((n) => n.x === 155 && n.y === 100), `Lift nodes count: ${liftNodes.length}`);

// ─────────────────────────────────────────────────────────────────────────────
// SUITE 2: SINGLE-FLOOR ROUTING
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n=== SUITE 2: SINGLE-FLOOR ROUTING ===");

// 2.1 Ground Floor routes from Atrium Anchor
const groundTargets = [
  { name: "Reception", id: "node_g_reception", expDist: 20 },
  { name: "Central Hall", id: "node_g_central_hall", expDist: 26 },
  { name: "Pharmacy", id: "node_g_pharmacy", expDist: 44 },
  { name: "Laboratory", id: "node_g_lab", expDist: 46 },
  { name: "Billing", id: "node_g_billing", expDist: 50 },
  { name: "Lift 2 (Ground)", id: "node_g_lift2", expDist: 48 },
  { name: "Emergency", id: "node_g_emergency", expDist: 48 }, // 4 + 16 + 28 = 48m via reception
];

for (const t of groundTargets) {
  const path = findPath("node_anchor_g_atrium", t.id, {}, hospitalGraph);
  const ok = Boolean(path && path.totalDistanceM === t.expDist && path.floorsTraversed.length === 1 && path.floorsTraversed[0] === "G");
  assert("Single-Floor Routing", `Ground: Atrium Anchor -> ${t.name} (${t.expDist}m)`, ok, `Actual: ${path?.totalDistanceM}m, Floors: ${path?.floorsTraversed.join()}`);
}

// 2.2 Emergency-specific connections and routing analysis
const emergencyEdges = DEMO_EDGES.filter((e) => e.from === "node_g_emergency" || e.to === "node_g_emergency");
assert("Emergency Routing", "Emergency has exactly 4 directed edges (2 bidirectional connections: Reception and Pharmacy)", emergencyEdges.length === 4, `Found: ${emergencyEdges.length} edges`);

const directAtriumEmergency = DEMO_EDGES.some((e) => (e.from === "node_g_atrium" && e.to === "node_g_emergency") || (e.from === "node_g_emergency" && e.to === "node_g_atrium"));
assert("Emergency Routing", "No direct Atrium-Emergency edge exists in graph (topology requires transit via Reception or Pharmacy)", !directAtriumEmergency, `Direct edge exists: ${directAtriumEmergency}`);

const emergencyRoutes = [
  { from: "node_g_reception", to: "node_g_emergency", expDist: 28, label: "Reception -> Emergency (Direct Edge)" },
  { from: "node_g_pharmacy", to: "node_g_emergency", expDist: 24, label: "Pharmacy -> Emergency (Direct Edge)" },
  { from: "node_g_emergency", to: "node_g_reception", expDist: 28, label: "Emergency -> Reception (Direct Edge)" },
  { from: "node_g_emergency", to: "node_g_pharmacy", expDist: 24, label: "Emergency -> Pharmacy (Direct Edge)" },
  { from: "node_g_emergency", to: "node_g_atrium", expDist: 44, label: "Emergency -> Atrium (Via Reception: 28m + 16m = 44m)" },
  { from: "node_anchor_g_atrium", to: "node_g_emergency", expDist: 48, label: "Atrium Anchor -> Emergency (Via Reception: 4m + 16m + 28m = 48m)" },
];

for (const ed of emergencyRoutes) {
  const path = findPath(ed.from, ed.to, {}, hospitalGraph);
  const ok = Boolean(path && path.totalDistanceM === ed.expDist);
  assert("Emergency Routing", `${ed.label} (${ed.expDist}m)`, ok, `Actual: ${path?.totalDistanceM}m`);
}

// Verify A* optimal selection: Path via Reception (48m) vs Path via Pharmacy (68m)
const atriumToEmergencyPath = findPath("node_anchor_g_atrium", "node_g_emergency", {}, hospitalGraph);
const usesReception = atriumToEmergencyPath?.nodes.some((n) => n.id === "node_g_reception");
const usesPharmacy = atriumToEmergencyPath?.nodes.some((n) => n.id === "node_g_pharmacy");
assert("Emergency Routing", "A* selects shorter route via Reception (48m) instead of alternative via Pharmacy (68m)", Boolean(usesReception && !usesPharmacy && atriumToEmergencyPath?.totalDistanceM === 48), `Nodes: ${atriumToEmergencyPath?.nodes.map((n) => n.id).join(" -> ")}`);

// 2.3 Level 1 routes
const l1Targets = [
  { from: "node_l1_lift2", to: "node_anchor_l1_east", expDist: 6, label: "L1 Lift -> Anchor L1" },
  { from: "node_l1_lift2", to: "node_l1_east_corridor", expDist: 28, label: "L1 Lift -> East Corridor" },
  { from: "node_l1_lift2", to: "node_l1_cardiology", expDist: 52, label: "L1 Lift -> Cardiology" },
  { from: "node_anchor_l1_east", to: "node_l1_cardiology", expDist: 46, label: "Anchor L1 -> Cardiology" },
  { from: "node_l1_cardiology", to: "node_l1_lift2", expDist: 52, label: "Cardiology -> L1 Lift" },
];

for (const lt of l1Targets) {
  const path = findPath(lt.from, lt.to, {}, hospitalGraph);
  const ok = Boolean(path && path.totalDistanceM === lt.expDist && path.floorsTraversed.length === 1 && path.floorsTraversed[0] === "1");
  assert("Single-Floor Routing", `Level 1: ${lt.label} (${lt.expDist}m)`, ok, `Actual: ${path?.totalDistanceM}m`);
}

// 2.4 Basement B1 routes
const b1Targets = [
  { from: "node_b1_lift2", to: "node_anchor_b1_imaging", expDist: 10, label: "B1 Lift -> Anchor B1" },
  { from: "node_b1_lift2", to: "node_b1_imaging", expDist: 22, label: "B1 Lift -> Imaging Corridor" },
  { from: "node_b1_lift2", to: "node_b1_mri", expDist: 54, label: "B1 Lift -> MRI" },
  { from: "node_b1_lift2", to: "node_b1_xray", expDist: 52, label: "B1 Lift -> X-Ray" },
  { from: "node_anchor_b1_imaging", to: "node_b1_mri", expDist: 44, label: "Anchor B1 -> MRI" },
  { from: "node_anchor_b1_imaging", to: "node_b1_xray", expDist: 42, label: "Anchor B1 -> X-Ray" },
  { from: "node_b1_mri", to: "node_b1_xray", expDist: 62, label: "MRI -> X-Ray" },
  { from: "node_b1_xray", to: "node_b1_mri", expDist: 62, label: "X-Ray -> MRI" },
];

for (const bt of b1Targets) {
  const path = findPath(bt.from, bt.to, {}, hospitalGraph);
  const ok = Boolean(path && path.totalDistanceM === bt.expDist && path.floorsTraversed.length === 1 && path.floorsTraversed[0] === "B1");
  assert("Single-Floor Routing", `Basement B1: ${bt.label} (${bt.expDist}m)`, ok, `Actual: ${path?.totalDistanceM}m`);
}

// ─────────────────────────────────────────────────────────────────────────────
// SUITE 3: MULTI-FLOOR INTER-LEVEL ELEVATOR ROUTING
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n=== SUITE 3: MULTI-FLOOR INTER-LEVEL ELEVATOR ROUTING ===");

const multiFloorTests = [
  {
    name: "Ground (Atrium) -> Level 1 (Cardiology)",
    from: "node_anchor_g_atrium",
    to: "node_l1_cardiology",
    expDist: 112, // 4 + 22 + 22 (to lift) + 12 (lift) + 28 + 24 = 112m
    expFloors: ["G", "1"],
  },
  {
    name: "Level 1 (Cardiology) -> Ground (Atrium)",
    from: "node_l1_cardiology",
    to: "node_anchor_g_atrium",
    expDist: 112,
    expFloors: ["1", "G"],
  },
  {
    name: "Ground (Atrium) -> Basement (MRI)",
    from: "node_anchor_g_atrium",
    to: "node_b1_mri",
    expDist: 114, // 4 + 22 + 22 (lift G) + 12 (lift) + 22 + 32 = 114m
    expFloors: ["G", "B1"],
  },
  {
    name: "Ground (Atrium) -> Basement (X-Ray)",
    from: "node_anchor_g_atrium",
    to: "node_b1_xray",
    expDist: 112, // 4 + 22 + 22 + 12 + 22 + 30 = 112m
    expFloors: ["G", "B1"],
  },
  {
    name: "Level 1 (Cardiology) -> Basement (MRI)",
    from: "node_l1_cardiology",
    to: "node_b1_mri",
    expDist: 130, // 24 + 28 + 24 (lift shaft B1<->L1) + 22 + 32 = 130m
    expFloors: ["1", "B1"],
  },
  {
    name: "Basement (MRI) -> Level 1 (Cardiology)",
    from: "node_b1_mri",
    to: "node_l1_cardiology",
    expDist: 130,
    expFloors: ["B1", "1"],
  },
  {
    name: "Basement (X-Ray) -> Ground (Emergency)",
    from: "node_b1_xray",
    to: "node_g_emergency",
    expDist: 103, // 30 + 22 + 12 + 15 + 24 = 103m
    expFloors: ["B1", "G"],
  },
  {
    name: "Ground (Emergency) -> Basement (X-Ray)",
    from: "node_g_emergency",
    to: "node_b1_xray",
    expDist: 103,
    expFloors: ["G", "B1"],
  },
  {
    name: "Ground (Emergency) -> Level 1 (Cardiology)",
    from: "node_g_emergency",
    to: "node_l1_cardiology",
    expDist: 103, // 24 + 15 + 12 + 28 + 24 = 103m
    expFloors: ["G", "1"],
  },
];

for (const mf of multiFloorTests) {
  const path = findPath(mf.from, mf.to, {}, hospitalGraph);
  const hasLiftEdge = path?.edges.some((e) => e.hasLift);
  const floorsMatch = path ? mf.expFloors.every((f) => path.floorsTraversed.includes(f as any)) : false;
  const ok = Boolean(path && path.totalDistanceM === mf.expDist && hasLiftEdge && floorsMatch);
  assert("Multi-Floor Routing", `${mf.name} via Lift 2 (${mf.expDist}m)`, ok, `Actual: ${path?.totalDistanceM}m, Lift Used: ${hasLiftEdge}`);
}

// ─────────────────────────────────────────────────────────────────────────────
// SUITE 4: DESTINATION RESOLUTION (DEPARTMENTS & FACILITIES)
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n=== SUITE 4: DESTINATION RESOLUTION ===");

// 4.1 Mapped departments resolution
const mappedDepartments = [
  { id: "pharmacy", name: "Pharmacy", floor: "G", validNodeIds: ["node_g_pharmacy"] },
  { id: "laboratory", name: "Diagnostic Laboratory", floor: "G", validNodeIds: ["node_g_lab"] },
  { id: "billing", name: "Billing & Insurance", floor: "G", validNodeIds: ["node_g_billing"] },
  { id: "emergency", name: "Emergency / Casualty", floor: "G", validNodeIds: ["node_g_emergency"] },
  { id: "cardiology", name: "Cardiology", floor: "1", validNodeIds: ["node_l1_cardiology"] },
  { id: "radiology", name: "Radiology & MRI", floor: "B1", validNodeIds: ["node_b1_mri", "node_b1_xray"] },
];

for (const md of mappedDepartments) {
  // Resolve by department ID
  const resolvedById = resolveNode({ departmentId: md.id, floor: md.floor as any }, hospitalGraph);
  assert("Destination Resolution", `Dept ID "${md.id}" resolves to valid node`, Boolean(resolvedById && md.validNodeIds.includes(resolvedById.id)), `Got: ${resolvedById?.id}`);

  // Resolve by department name
  const resolvedByName = resolveNode({ name: md.name, floor: md.floor as any }, hospitalGraph);
  assert("Destination Resolution", `Dept Name "${md.name}" resolves to valid node`, Boolean(resolvedByName && md.validNodeIds.includes(resolvedByName.id)), `Got: ${resolvedByName?.id}`);

  // Verify full route builds successfully from default location
  const route = buildSpatialRoute(
    { location: "Main Atrium", anchorId: "G-ATR-014", floorId: "G" },
    { name: md.name, floor: md.floor as any, departmentId: md.id },
  );
  assert("Destination Resolution", `Full route builds for ${md.name}`, Boolean(route && route.steps.length > 0), `Steps: ${route?.steps.length}, Dist: ${route?.totalDistanceM}m`);
}

// 4.2 Mapped facilities resolution
const mappedFacilities = [
  { name: "24×7 Pharmacy", floor: "G", expNodeId: "node_g_pharmacy" },
  { name: "Diagnostic Laboratory", floor: "G", expNodeId: "node_g_lab" },
  { name: "Billing & Insurance", floor: "G", expNodeId: "node_g_billing" },
  { name: "MRI Centre", floor: "B1", expNodeId: "node_b1_mri" },
  { name: "X-Ray Department", floor: "B1", expNodeId: "node_b1_xray" },
];

for (const mf of mappedFacilities) {
  const resolved = resolveNode({ name: mf.name, floor: mf.floor as any }, hospitalGraph);
  assert("Destination Resolution", `Facility "${mf.name}" resolves to ${mf.expNodeId}`, resolved?.id === mf.expNodeId, `Got: ${resolved?.id}`);
}

// 4.3 Unmapped departments & facilities (graceful null return without crash)
const unmappedTargets = [
  { name: "Orthopaedics", floor: "2" as const, reason: "Floor 2 unmapped" },
  { name: "Neurology", floor: "2" as const, reason: "Floor 2 unmapped" },
  { name: "Paediatrics", floor: "3" as const, reason: "Floor 3 unmapped" },
  { name: "Maternity & OB-GYN", floor: "3" as const, reason: "Floor 3 unmapped" },
  { name: "Blood Bank", floor: "B1" as const, reason: "Unmapped B1 facility" },
  { name: "Cafeteria & Nutrition", floor: "1" as const, reason: "Unmapped L1 facility" },
  { name: "Completely Nonexistent Ward", floor: "G" as const, reason: "Invalid name" },
];

for (const ut of unmappedTargets) {
  const resolved = resolveNode({ name: ut.name, floor: ut.floor }, hospitalGraph);
  const route = buildSpatialRoute(
    { location: "Main Atrium", anchorId: "G-ATR-014", floorId: "G" },
    { name: ut.name, floor: ut.floor },
  );
  assert("Destination Resolution", `Unmapped destination "${ut.name}" safely returns null (${ut.reason})`, resolved === undefined && route === null, `Resolved: ${resolved?.id}, Route: ${Boolean(route)}`);
}

// ─────────────────────────────────────────────────────────────────────────────
// SUITE 5: QR ANCHOR SCANNING & POSITIONING
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n=== SUITE 5: QR ANCHOR SCANNING & POSITIONING ===");

// 5.1 Valid QR payloads across formats
const validAnchors = [
  { raw: "G-ATR-014", expId: "G-ATR-014", expFloor: "G", expLocation: "Main Atrium", expNode: "node_anchor_g_atrium" },
  { raw: "1-COR-108", expId: "1-COR-108", expFloor: "1", expLocation: "East Wing Corridor", expNode: "node_anchor_l1_east" },
  { raw: "B1-IMG-001", expId: "B1-IMG-001", expFloor: "B1", expLocation: "Imaging Block Entrance", expNode: "node_anchor_b1_imaging" },
  // URL formats
  { raw: "https://medinav.ai?anchor=G-ATR-014", expId: "G-ATR-014", expFloor: "G", expLocation: "Main Atrium", expNode: "node_anchor_g_atrium" },
  { raw: "https://medinav.ai/scan?code=1-COR-108", expId: "1-COR-108", expFloor: "1", expLocation: "East Wing Corridor", expNode: "node_anchor_l1_east" },
  { raw: "https://medinav.ai/anchor/B1-IMG-001", expId: "B1-IMG-001", expFloor: "B1", expLocation: "Imaging Block Entrance", expNode: "node_anchor_b1_imaging" },
  // JSON formats
  { raw: '{"anchorId":"G-ATR-014"}', expId: "G-ATR-014", expFloor: "G", expLocation: "Main Atrium", expNode: "node_anchor_g_atrium" },
];

for (const va of validAnchors) {
  const res = parseAndValidateQRPayload(va.raw);
  const ok = Boolean(res.valid && res.anchorId === va.expId && res.location?.floorId === va.expFloor && res.location?.location === va.expLocation && res.node?.id === va.expNode);
  assert("QR Scanning", `QR Payload "${va.raw}" resolves to ${va.expId} (${va.expLocation})`, ok, `Got: valid=${res.valid}, anchorId=${res.anchorId}, floor=${res.location?.floorId}`);
}

// 5.2 Invalid & unknown QR codes rejected
const invalidQRPayloads = [
  "",
  "   ",
  "https://example.com/other",
  "G-UNKNOWN-999",
  "RANDOM_BARCODE_12345",
  '{"invalidKey":"foo"}',
];

for (const iq of invalidQRPayloads) {
  const res = parseAndValidateQRPayload(iq);
  assert("QR Scanning", `Invalid QR "${iq.slice(0, 20)}" correctly rejected`, !res.valid && Boolean(res.error), `Error: ${res.error}`);
}

// 5.3 Routing from each QR anchor
for (const va of validAnchors.slice(0, 3)) {
  const route = buildSpatialRoute(
    { anchorId: va.expId, floorId: va.expFloor as any },
    { name: "Emergency", floor: "G" },
  );
  assert("QR Scanning", `Route from scanned anchor ${va.expId} to Emergency computes successfully`, Boolean(route && route.steps.length > 0), `Total dist: ${route?.totalDistanceM}m, Steps: ${route?.steps.length}`);
}

// ─────────────────────────────────────────────────────────────────────────────
// SUITE 6: ACCESSIBILITY & STEP-FREE ROUTING
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n=== SUITE 6: ACCESSIBILITY & STEP-FREE ROUTING ===");

// 6.1 All standard graph edges are accessible
let allEdgesAccessible = true;
for (const edge of DEMO_EDGES) {
  if (!edge.accessible || edge.hasStairs) {
    allEdgesAccessible = false;
  }
}
assert("Accessibility", "All production DEMO_EDGES are step-free and wheelchair accessible", allEdgesAccessible, `Edges checked: ${DEMO_EDGES.length}`);

// 6.2 accessibleOnly flag preserves shortest paths across the campus
let allAccessiblePathsValid = true;
for (const t of groundTargets) {
  const standardPath = findPath("node_anchor_g_atrium", t.id, {}, hospitalGraph);
  const wheelchairPath = findPath("node_anchor_g_atrium", t.id, { accessibleOnly: true }, hospitalGraph);
  if (!wheelchairPath || wheelchairPath.totalDistanceM !== standardPath?.totalDistanceM) {
    allAccessiblePathsValid = false;
  }
}
assert("Accessibility", "Wheelchair mode generates optimal step-free routes for all Ground destinations", allAccessiblePathsValid);

// 6.3 Multi-floor wheelchair path uses Lift 2
const wheelchairL1 = findPath("node_anchor_g_atrium", "node_l1_cardiology", { accessibleOnly: true }, hospitalGraph);
const usesWheelchairLift = Boolean(wheelchairL1 && wheelchairL1.edges.some((e) => e.hasLift && e.accessible && !e.hasStairs));
assert("Accessibility", "Multi-floor wheelchair route to Level 1 strictly uses accessible Lift 2", usesWheelchairLift, `Total dist: ${wheelchairL1?.totalDistanceM}m`);

// 6.4 Synthetic test with simulated stair edge: verify pathfinder respects stairs avoidance
const syntheticNodes: SpatialNode[] = [
  { id: "n_a", floorId: "G", x: 0, y: 0, z: 0, type: "corridor", label: "Node A" },
  { id: "n_b_stairs", floorId: "G", x: 10, y: 0, z: 0, type: "stairs", label: "Stairs Path" },
  { id: "n_b_ramp", floorId: "G", x: 0, y: 15, z: 0, type: "corridor", label: "Ramp Path" },
  { id: "n_c", floorId: "G", x: 10, y: 15, z: 0, type: "facility", label: "Node C" },
];

const syntheticEdges: SpatialEdge[] = [
  // Short path via stairs: 10m + 15m = 25m
  { id: "e_stairs_1", from: "n_a", to: "n_b_stairs", distance: 10, accessible: false, active: true, hasStairs: true, hasLift: false, congestion: 0 },
  { id: "e_stairs_2", from: "n_b_stairs", to: "n_c", distance: 15, accessible: false, active: true, hasStairs: true, hasLift: false, congestion: 0 },
  // Longer path via wheelchair ramp: 15m + 15m = 30m
  { id: "e_ramp_1", from: "n_a", to: "n_b_ramp", distance: 15, accessible: true, active: true, hasStairs: false, hasLift: false, congestion: 0 },
  { id: "e_ramp_2", from: "n_b_ramp", to: "n_c", distance: 15, accessible: true, active: true, hasStairs: false, hasLift: false, congestion: 0 },
];

const syntheticGraph = new HospitalSpatialGraph(syntheticNodes, syntheticEdges);

// Standard mode prefers shorter stairs (25m)
const stdSynthetic = findPath("n_a", "n_c", {}, syntheticGraph);
assert("Accessibility", "Standard routing chooses shorter path (even if stairs present)", stdSynthetic?.totalDistanceM === 25, `Distance: ${stdSynthetic?.totalDistanceM}m`);

// Wheelchair mode avoids stairs and takes ramp (30m)
const a11ySynthetic = findPath("n_a", "n_c", { accessibleOnly: true }, syntheticGraph);
assert("Accessibility", "Accessible mode avoids stairs and redirects via ramp", a11ySynthetic?.totalDistanceM === 30 && a11ySynthetic.nodes.some((n) => n.id === "n_b_ramp"), `Distance: ${a11ySynthetic?.totalDistanceM}m, Nodes: ${a11ySynthetic?.nodes.map((n) => n.id).join("->")}`);

// avoidStairs option avoids stairs and takes ramp (30m)
const avoidStairsSynthetic = findPath("n_a", "n_c", { avoidStairs: true }, syntheticGraph);
assert("Accessibility", "avoidStairs=true avoids stairs and takes ramp", avoidStairsSynthetic?.totalDistanceM === 30, `Distance: ${avoidStairsSynthetic?.totalDistanceM}m`);

// When only stairs exist and accessibleOnly=true, findPath returns null
const stairsOnlyGraph = new HospitalSpatialGraph(
  [syntheticNodes[0]!, syntheticNodes[1]!, syntheticNodes[3]!],
  [syntheticEdges[0]!, syntheticEdges[1]!],
);
const blockedSynthetic = findPath("n_a", "n_c", { accessibleOnly: true }, stairsOnlyGraph);
assert("Accessibility", "When no accessible path exists, findPath safely returns null", blockedSynthetic === null, `Result: ${blockedSynthetic}`);

// ─────────────────────────────────────────────────────────────────────────────
// SUITE 7: ROUTE INSTRUCTIONS & STEPS
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n=== SUITE 7: ROUTE INSTRUCTIONS & STEPS ===");

// 7.1 Single node route (already at destination)
const singleNodeInstructions = generateRouteInstructions([DEMO_NODES[0]!], []);
assert("Instructions", "Single node route outputs 'You are already at ...' with turn: arrive", singleNodeInstructions.length === 1 && singleNodeInstructions[0]?.turn === "arrive" && singleNodeInstructions[0]?.dist === "0 m", `Step: ${singleNodeInstructions[0]?.text}`);

// 7.2 Two-node route (start and arrival)
const twoNodePath = findPath("node_anchor_g_atrium", "node_g_atrium", {}, hospitalGraph)!;
const twoNodeInstructions = generateRouteInstructions(twoNodePath.nodes, twoNodePath.edges);
assert("Instructions", "Two-node route generates start and arrive instructions", twoNodeInstructions.length === 2 && twoNodeInstructions[1]?.turn === "arrive", `Count: ${twoNodeInstructions.length}, Last: ${twoNodeInstructions[1]?.text}`);

// 7.3 Multi-node multi-floor route with elevator step
const multiNodePath = findPath("node_anchor_g_atrium", "node_l1_cardiology", {}, hospitalGraph)!;
const multiNodeInstructions = generateRouteInstructions(multiNodePath.nodes, multiNodePath.edges, true);
assert("Instructions", "Multi-floor route includes elevator transition instruction", multiNodeInstructions.some((s) => s.turn === "elevator" && s.text.includes("Lift 2")), `Elevator step found: ${multiNodeInstructions.some((s) => s.turn === "elevator")}`);
assert("Instructions", "Final step is arrive with correct destination name", multiNodeInstructions[multiNodeInstructions.length - 1]?.turn === "arrive" && multiNodeInstructions[multiNodeInstructions.length - 1]?.text.includes("Cardiology"), `Last step: ${multiNodeInstructions[multiNodeInstructions.length - 1]?.text}`);

// 7.4 Consistency between buildNavigationRoute and buildSpatialRoute
const appRoute = buildNavigationRoute(DEFAULT_CURRENT_LOCATION, { name: "Cardiology", floor: "1", room: "1-E-114", category: "department" });
assert("Instructions", "buildNavigationRoute returns complete NavigationRoute object", Boolean(appRoute && appRoute.steps.length > 0 && appRoute.totalDistanceM === 112 && appRoute.targetFloor === "1"), `Total dist: ${appRoute?.totalDistanceM}m, Target: ${appRoute?.targetFloor}`);

// ─────────────────────────────────────────────────────────────────────────────
// SUMMARY & EXIT
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n========================================");
console.log("       REGRESSION AUDIT SUMMARY         ");
console.log("========================================");

const passedCount = results.filter((r) => r.passed).length;
const failedCount = results.filter((r) => !r.passed).length;

console.log(`Total test cases: ${results.length}`);
console.log(`Passed: ${passedCount}`);
console.log(`Failed: ${failedCount}`);

if (failedCount > 0) {
  console.log("\nFAILED TESTS:");
  results.filter((r) => !r.passed).forEach((r) => {
    console.error(`❌ [${r.suite}] ${r.name}: ${r.error}`);
  });
} else {
  console.log("\n✅ ALL REGRESSION TESTS PASSED PERFECTLY!");
}
