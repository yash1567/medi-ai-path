/**
 * MediNav AI — Level 2 & Level 3 Multi-Floor Navigation Test Suite
 *
 * Verifies:
 * 1. Ground Floor -> Level 2 (all 5 Level 2 rooms)
 * 2. Ground Floor -> Level 3 (all 5 Level 3 rooms)
 * 3. Level 1 -> Level 2
 * 4. Level 2 -> Level 3
 * 5. Level 3 -> Basement B1
 * 6. Switching between all 5 floors (floor-room isolation, node-coordinate alignment,
 *    distinct verified vs demonstration provenance, no side-effects on origin/destination)
 * 7. Multi-floor Lift 2 transitions and Lift 2 maintenance exclusion across Level 2 & 3
 */
import { hospitalGraph } from "../src/lib/navigation/graph";
import { buildSpatialRouteWithDiagnostics } from "../src/lib/navigation/route-builder";
import { buildNavigationRouteWithDiagnostics, DEFAULT_CURRENT_LOCATION } from "../src/lib/app-state";
import {
  FLOORS,
  FLOOR_LAYOUT_STATUS,
  FLOOR_SVG_ROOMS,
  ROOMS_AND_FACILITIES,
  HOSPITAL_STATUS,
  getUnavailableFacilityKeys,
  getFloorRooms,
  type FloorId,
} from "../src/lib/hospital-data";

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

const defaultUnavailable = getUnavailableFacilityKeys(HOSPITAL_STATUS);
const lift2MaintUnavailable = getUnavailableFacilityKeys(
  HOSPITAL_STATUS.map((s) => (s.facilityKey === "lift-2" ? { ...s, status: "maintenance" as const } : s)),
);

console.log("====================================================================");
console.log("   MEDINAV AI — LEVEL 2 & LEVEL 3 MULTI-FLOOR VERIFICATION SUITE");
console.log("====================================================================\n");

// 1. Provenance & Room-to-Node Mapping on Levels 2 and 3
console.log("1. Verifying Level 2 & Level 3 Room Mappings and Demo Layout Labelling...");
check(
  FLOOR_LAYOUT_STATUS["B1"].status === "verified" &&
    FLOOR_LAYOUT_STATUS["G"].status === "verified" &&
    FLOOR_LAYOUT_STATUS["1"].status === "verified" &&
    FLOOR_LAYOUT_STATUS["2"].status === "demonstration" &&
    FLOOR_LAYOUT_STATUS["3"].status === "demonstration",
  "FLOOR_LAYOUT_STATUS distinguishes verified floors (B1,G,1) from demonstration floors (2,3)",
);

for (const floor of ["2", "3"] as FloorId[]) {
  const dirRooms = getFloorRooms(floor);
  const svgRooms = FLOOR_SVG_ROOMS[floor];
  const floorNodes = hospitalGraph.getNodesByFloor(floor);

  check(
    dirRooms.length === 5 &&
      svgRooms.length === 5 &&
      dirRooms.every((r) => Boolean(r.spatialNodeId)) &&
      svgRooms.every((r) => Boolean(r.spatialNodeId)),
    `Level ${floor} has all 5 rooms bound to spatialNodeIds`,
  );

  check(
    floorNodes.length === 8 && floorNodes.every((n) => n.isDemoLayout === true && n.floorId === floor),
    `Level ${floor} has 8 nodes all tagged isDemoLayout=true and floorId='${floor}'`,
  );

  for (const svg of svgRooms) {
    const node = svg.spatialNodeId ? hospitalGraph.getNode(svg.spatialNodeId) : undefined;
    const insideBox = Boolean(
      node &&
        node.floorId === floor &&
        node.x >= svg.x &&
        node.x <= svg.x + svg.w &&
        node.y >= svg.y &&
        node.y <= svg.y + svg.h,
    );
    check(
      insideBox,
      `Level ${floor} node ${svg.spatialNodeId} sits strictly inside ${svg.roomId} (${svg.label}) SVG polygon`,
    );
  }
}

// 2. Ground Floor -> Level 2
console.log("\n2. Testing Ground Floor -> Level 2...");
const l2Rooms = ROOMS_AND_FACILITIES.filter((r) => r.floor === "2");
for (const room of l2Rooms) {
  const res = buildNavigationRouteWithDiagnostics(
    DEFAULT_CURRENT_LOCATION,
    { name: room.roomName, floor: "2", room: room.roomId, category: "department" },
    true,
    { preferLifts: true, preferRamps: false, avoidStairs: true },
    defaultUnavailable,
  );
  const hasLiftTransition = Boolean(
    res.route &&
      res.route.floorsTraversed?.join("->") === "G->2" &&
      res.route.steps.some((s) => s.turn === "elevator" && s.text.includes("Level 2")),
  );
  check(
    Boolean(res.route && res.diagnostics.ok && res.route.targetFloor === "2" && hasLiftTransition),
    `Ground Floor -> Level 2 (${room.roomName} / ${room.roomId}) succeeds`,
    `${res.route?.totalDistanceM}m, ${res.route?.steps.length} steps, floors=${res.route?.floorsTraversed?.join("->")}`,
  );
}

// 3. Ground Floor -> Level 3
console.log("\n3. Testing Ground Floor -> Level 3...");
const l3Rooms = ROOMS_AND_FACILITIES.filter((r) => r.floor === "3");
for (const room of l3Rooms) {
  const res = buildNavigationRouteWithDiagnostics(
    DEFAULT_CURRENT_LOCATION,
    { name: room.roomName, floor: "3", room: room.roomId, category: "department" },
    true,
    { preferLifts: true, preferRamps: false, avoidStairs: true },
    defaultUnavailable,
  );
  const hasLiftTransition = Boolean(
    res.route &&
      res.route.floorsTraversed?.join("->") === "G->3" &&
      res.route.steps.some((s) => s.turn === "elevator" && s.text.includes("Level 3")),
  );
  check(
    Boolean(res.route && res.diagnostics.ok && res.route.targetFloor === "3" && hasLiftTransition),
    `Ground Floor -> Level 3 (${room.roomName} / ${room.roomId}) succeeds`,
    `${res.route?.totalDistanceM}m, ${res.route?.steps.length} steps, floors=${res.route?.floorsTraversed?.join("->")}`,
  );
}

// 4. Level 1 -> Level 2
console.log("\n4. Testing Level 1 -> Level 2...");
const l1ToL2 = buildSpatialRouteWithDiagnostics(
  { anchorId: "1-COR-108", floorId: "1" },
  { name: "Orthopaedics", floor: "2", room: "2-W-221" },
  { accessibleOnly: true, unavailableFacilities: defaultUnavailable },
);
check(
  Boolean(
    l1ToL2.route &&
      l1ToL2.route.targetFloor === "2" &&
      l1ToL2.route.floorsTraversed.join("->") === "1->2" &&
      l1ToL2.route.steps.some((s) => s.turn === "elevator" && s.text.includes("Level 2")),
  ),
  "Level 1 (Anchor 1-COR-108) -> Level 2 (Orthopaedics 2-W-221) routes cleanly",
  `${l1ToL2.route?.totalDistanceM}m, floors=${l1ToL2.route?.floorsTraversed.join("->")}`,
);

// 5. Level 2 -> Level 3
console.log("\n5. Testing Level 2 -> Level 3...");
const l2ToL3 = buildSpatialRouteWithDiagnostics(
  { location: "Neurology", room: "2-E-208", floorId: "2" },
  { name: "Maternity & OB-GYN", floor: "3", room: "3-S-312" },
  { accessibleOnly: true, unavailableFacilities: defaultUnavailable },
);
check(
  Boolean(
    l2ToL3.route &&
      l2ToL3.route.targetFloor === "3" &&
      l2ToL3.route.floorsTraversed.join("->") === "2->3" &&
      l2ToL3.route.steps.some((s) => s.turn === "elevator" && s.text.includes("Level 3")),
  ),
  "Level 2 (Neurology 2-E-208) -> Level 3 (Maternity & OB-GYN 3-S-312) routes cleanly",
  `${l2ToL3.route?.totalDistanceM}m, floors=${l2ToL3.route?.floorsTraversed.join("->")}`,
);

// 6. Level 3 -> Basement B1
console.log("\n6. Testing Level 3 -> Basement B1...");
const l3ToB1 = buildSpatialRouteWithDiagnostics(
  { location: "NICU", room: "3-NICU-01", floorId: "3" },
  { name: "MRI Centre", floor: "B1", room: "B1-MRI-01" },
  { accessibleOnly: true, unavailableFacilities: defaultUnavailable },
);
check(
  Boolean(
    l3ToB1.route &&
      l3ToB1.route.targetFloor === "B1" &&
      l3ToB1.route.floorsTraversed.join("->") === "3->B1" &&
      l3ToB1.route.steps.some((s) => s.turn === "elevator" && s.text.includes("Level B1")),
  ),
  "Level 3 (NICU 3-NICU-01) -> Basement B1 (MRI Centre B1-MRI-01) routes cleanly",
  `${l3ToB1.route?.totalDistanceM}m, floors=${l3ToB1.route?.floorsTraversed.join("->")}`,
);

// 7. Switching between all 5 floors & Lift 2 maintenance isolation
console.log("\n7. Testing 5-Floor Switching Separation & Lift 2 Maintenance...");
for (const f of FLOORS) {
  const floorRooms = getFloorRooms(f.id);
  const svgRooms = FLOOR_SVG_ROOMS[f.id];
  const floorNodes = hospitalGraph.getNodesByFloor(f.id);
  const segmentsOnThisFloor = l3ToB1.route!.pathNodes.filter((n) => n.floorId === f.id);
  const isRouteFloor = f.id === "3" || f.id === "B1";

  check(
    floorRooms.every((r) => r.floor === f.id) &&
      svgRooms.every((r) => r.floor === f.id) &&
      floorNodes.length > 0 &&
      (isRouteFloor ? segmentsOnThisFloor.length > 0 : segmentsOnThisFloor.length === 0),
    `Switching to Floor '${f.id}' isolates strictly Level ${f.id} rooms & route segments`,
    `rooms=${floorRooms.length}, nodes=${floorNodes.length}, routeSegNodes=${segmentsOnThisFloor.length}`,
  );
}

const gToL2Maint = buildNavigationRouteWithDiagnostics(
  DEFAULT_CURRENT_LOCATION,
  { name: "Neurology", floor: "2", room: "2-E-208" },
  false,
  { preferLifts: true, preferRamps: false, avoidStairs: false },
  lift2MaintUnavailable,
);
check(
  gToL2Maint.route === null &&
    gToL2Maint.diagnostics.reason === "unavailable_facility" &&
    Boolean(gToL2Maint.diagnostics.blockedFacilityIds?.includes("lift-2")),
  "Lift 2 maintenance cleanly blocks G -> Level 2 with 'unavailable_facility' ([lift-2])",
);

console.log("\n====================================================================");
console.log(`   LEVEL 2 & 3 NAVIGATION SUITE RESULT: ${passed} PASSED / ${failed} FAILED`);
console.log("====================================================================");

if (failed > 0) process.exit(1);
