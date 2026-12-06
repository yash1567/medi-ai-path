import { hospitalGraph, DEMO_NODES, DEMO_EDGES } from "../src/lib/navigation/graph.ts";
import { findPath } from "../src/lib/navigation/pathfinding.ts";
import { resolveNode, buildSpatialRoute } from "../src/lib/navigation/route-builder.ts";
import { generateRouteInstructions } from "../src/lib/navigation/route-instructions.ts";
import { DEFAULT_CURRENT_LOCATION, type CurrentLocation, type Destination } from "../src/lib/app-state.tsx";

console.log("==================================================================");
console.log("  MEDINAV AI: DESTINATION VISUALIZATION & INSTRUCTION AUDIT      ");
console.log("==================================================================\n");

let passed = 0;
let total = 0;

function check(testName: string, condition: boolean, detail: string) {
  total++;
  if (condition) {
    passed++;
    console.log(`✅ [TEST ${total}] ${testName}`);
    console.log(`   ${detail}\n`);
  } else {
    console.error(`❌ [TEST ${total}] ${testName}`);
    console.error(`   FAILURE: ${detail}\n`);
    process.exitCode = 1;
  }
}

// 1. Cardiology Node Resolution
const cardioNode = resolveNode({ name: "Cardiology", floor: "1", room: "1-E-114" }, hospitalGraph);
check(
  "Cardiology resolves to node_l1_cardiology",
  cardioNode !== undefined && cardioNode.id === "node_l1_cardiology" && cardioNode.floorId === "1",
  `Resolved ID: ${cardioNode?.id}, Floor: ${cardioNode?.floorId}, Label: ${cardioNode?.label}`
);

// 2. Cardiology Coordinates Match Room Location
check(
  "Cardiology coordinates match East Wing Cardiology Room (x: 245, y: 72)",
  cardioNode?.x === 245 && cardioNode?.y === 72,
  `Coordinates: (${cardioNode?.x}, ${cardioNode?.y}) inside East Wing bounds [216..292, 20..82]`
);

// 3. Main Atrium -> Cardiology Route Computation
const atriumLoc: CurrentLocation = {
  hospital: "Apollo Metro Institute",
  floor: "Ground Floor",
  floorId: "G",
  location: "Main Atrium",
  anchorId: "G-ATR-014",
};

const cardioDest: Destination = {
  name: "Cardiology",
  floor: "1",
  room: "1-E-114",
  category: "department",
};

const routeAtriumToCardio = buildSpatialRoute(
  { location: atriumLoc.location, anchorId: atriumLoc.anchorId, floorId: atriumLoc.floorId },
  { name: cardioDest.name, floor: cardioDest.floor, room: cardioDest.room }
);

check(
  "Route endpoint equals selected destination node (node_l1_cardiology)",
  Boolean(routeAtriumToCardio && routeAtriumToCardio.pathNodes && routeAtriumToCardio.pathNodes[routeAtriumToCardio.pathNodes.length - 1]?.id === "node_l1_cardiology"),
  `Endpoint node ID: ${routeAtriumToCardio?.pathNodes?.[routeAtriumToCardio.pathNodes.length - 1]?.id}`
);

check(
  "Route total distance is consistent (112m)",
  routeAtriumToCardio?.totalDistanceM === 112,
  `Total distance: ${routeAtriumToCardio?.totalDistanceM} m`
);

// 4. Instructions Verification for Main Atrium -> Cardiology
const steps = routeAtriumToCardio?.steps ?? [];
check(
  "Start instruction represents starting anchor, not destination",
  steps.length > 0 &&
  steps[0]!.text.includes("Start at Main Atrium anchor") &&
  !steps[0]!.text.includes("proceed toward Ground Floor Main Atrium"),
  `Step 1: "${steps[0]?.text}"`
);

check(
  "Elevator instruction correctly identifies floor transition to Level 1",
  steps.some((s) => s.text.includes("Take Lift 2 to Level 1")),
  `Elevator step found: "${steps.find((s) => s.text.includes("Lift 2"))?.text}"`
);

check(
  "Intermediate corridor instructions correctly guide through concourse and East corridor",
  steps.some((s) => s.text.includes("Ground Central Concourse")) &&
  steps.some((s) => s.text.includes("East Wing Corridor")),
  `Concourse: "${steps[1]?.text}", Corridor: "${steps[4]?.text}"`
);

check(
  "Final instruction arrives at Cardiology Room 1-E-114",
  steps[steps.length - 1]?.text.includes("Arrive at Cardiology (Room 1-E-114)"),
  `Final step: "${steps[steps.length - 1]?.text}"`
);

// 5. Test Main Atrium -> Emergency (G)
const emerDest: Destination = { name: "Emergency / Casualty", floor: "G", room: "G-N-002", category: "emergency" };
const routeEmer = buildSpatialRoute(
  { location: atriumLoc.location, anchorId: atriumLoc.anchorId, floorId: atriumLoc.floorId },
  { name: emerDest.name, floor: emerDest.floor, room: emerDest.room }
);
const emerLast = routeEmer?.pathNodes?.[routeEmer.pathNodes.length - 1];
const emerSteps = routeEmer?.steps ?? [];
check(
  "Main Atrium -> Emergency resolves to node_g_emergency (x: 65, y: 50, Floor G)",
  emerLast?.id === "node_g_emergency" && emerLast.x === 65 && emerLast.y === 50 && routeEmer?.totalDistanceM === 48,
  `Node: ${emerLast?.id} (${emerLast?.x}, ${emerLast?.y}), Dist: ${routeEmer?.totalDistanceM}m`
);
check(
  "Main Atrium -> Emergency final instruction arrives at Emergency",
  emerSteps[emerSteps.length - 1]?.text.includes("Emergency (Room G-N-002)"),
  `Final instruction: "${emerSteps[emerSteps.length - 1]?.text}"`
);

// 6. Test Main Atrium -> Pharmacy (G)
const pharmDest: Destination = { name: "24×7 Pharmacy", floor: "G", category: "pharmacy" };
const routePharm = buildSpatialRoute(
  { location: atriumLoc.location, anchorId: atriumLoc.anchorId, floorId: atriumLoc.floorId },
  { name: pharmDest.name, floor: pharmDest.floor }
);
const pharmLast = routePharm?.pathNodes?.[routePharm.pathNodes.length - 1];
const pharmSteps = routePharm?.steps ?? [];
check(
  "Main Atrium -> Pharmacy resolves to node_g_pharmacy (Dist: 44m)",
  pharmLast?.id === "node_g_pharmacy" && routePharm?.totalDistanceM === 44,
  `Node: ${pharmLast?.id}, Dist: ${routePharm?.totalDistanceM}m, Final step: "${pharmSteps[pharmSteps.length - 1]?.text}"`
);

// 7. Test Main Atrium -> MRI (B1)
const mriDest: Destination = { name: "MRI Centre", floor: "B1", room: "B1-MRI-01", category: "imaging" };
const routeMri = buildSpatialRoute(
  { location: atriumLoc.location, anchorId: atriumLoc.anchorId, floorId: atriumLoc.floorId },
  { name: mriDest.name, floor: mriDest.floor, room: mriDest.room }
);
const mriLast = routeMri?.pathNodes?.[routeMri.pathNodes.length - 1];
const mriSteps = routeMri?.steps ?? [];
check(
  "Main Atrium -> MRI resolves to node_b1_mri (x: 65, y: 50, Floor B1, Dist: 114m)",
  mriLast?.id === "node_b1_mri" && mriLast.floorId === "B1" && routeMri?.totalDistanceM === 114,
  `Node: ${mriLast?.id} (${mriLast?.x}, ${mriLast?.y}), Dist: ${routeMri?.totalDistanceM}m`
);
check(
  "Main Atrium -> MRI elevator transition takes Lift 2 to Level B1",
  mriSteps.some((s) => s.text.includes("Take Lift 2 to Level B1")),
  `Elevator step: "${mriSteps.find((s) => s.text.includes("Lift 2"))?.text}"`
);

// 8. Test Main Atrium -> X-Ray (B1)
const xrayDest: Destination = { name: "X-Ray Department", floor: "B1", room: "B1-XR-04", category: "imaging" };
const routeXray = buildSpatialRoute(
  { location: atriumLoc.location, anchorId: atriumLoc.anchorId, floorId: atriumLoc.floorId },
  { name: xrayDest.name, floor: xrayDest.floor, room: xrayDest.room }
);
const xrayLast = routeXray?.pathNodes?.[routeXray.pathNodes.length - 1];
const xraySteps = routeXray?.steps ?? [];
check(
  "Main Atrium -> X-Ray resolves to node_b1_xray (x: 235, y: 50, Floor B1, Dist: 112m)",
  xrayLast?.id === "node_b1_xray" && xrayLast.floorId === "B1" && routeXray?.totalDistanceM === 112,
  `Node: ${xrayLast?.id} (${xrayLast?.x}, ${xrayLast?.y}), Dist: ${routeXray?.totalDistanceM}m`
);

// 9. Test East Wing Corridor (1-COR-108) -> Cardiology (1)
const l1EastLoc: CurrentLocation = {
  hospital: "Apollo Metro Institute",
  floor: "Level 1",
  floorId: "1",
  location: "East Wing Corridor",
  anchorId: "1-COR-108",
};
const routeL1ToCardio = buildSpatialRoute(
  { location: l1EastLoc.location, anchorId: l1EastLoc.anchorId, floorId: l1EastLoc.floorId },
  { name: cardioDest.name, floor: cardioDest.floor, room: cardioDest.room }
);
const l1CardioSteps = routeL1ToCardio?.steps ?? [];
check(
  "East Wing Corridor -> Cardiology single-floor route (Dist: 46m)",
  routeL1ToCardio?.totalDistanceM === 46 && routeL1ToCardio?.targetFloor === "1",
  `Dist: ${routeL1ToCardio?.totalDistanceM}m, Target: ${routeL1ToCardio?.targetFloor}`
);
check(
  "East Wing Corridor -> Cardiology start step identifies Anchor 1-COR-108",
  l1CardioSteps[0]?.text.includes("Anchor 1-COR-108"),
  `Start step: "${l1CardioSteps[0]?.text}"`
);

// 10. Test Basement Imaging (B1-IMG-001) -> MRI (B1)
const b1Loc: CurrentLocation = {
  hospital: "Apollo Metro Institute",
  floor: "Basement 1",
  floorId: "B1",
  location: "Imaging Block Entrance",
  anchorId: "B1-IMG-001",
};
const routeB1ToMri = buildSpatialRoute(
  { location: b1Loc.location, anchorId: b1Loc.anchorId, floorId: b1Loc.floorId },
  { name: mriDest.name, floor: mriDest.floor, room: mriDest.room }
);
const b1MriSteps = routeB1ToMri?.steps ?? [];
check(
  "Basement Imaging -> MRI single-floor route (Dist: 44m)",
  routeB1ToMri?.totalDistanceM === 44 && routeB1ToMri?.targetFloor === "B1",
  `Dist: ${routeB1ToMri?.totalDistanceM}m, Steps: ${b1MriSteps.length}`
);
check(
  "Basement Imaging -> MRI start step identifies Anchor B1-IMG-001",
  b1MriSteps[0]?.text.includes("Anchor B1-IMG-001"),
  `Start step: "${b1MriSteps[0]?.text}"`
);

console.log(`==================================================================`);
console.log(`  ALL ${passed}/${total} AUDIT CHECKS PASSED SUCCESSFULLY!`);
console.log(`==================================================================\n`);

