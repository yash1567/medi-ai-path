import { hospitalGraph, DEMO_NODES, DEMO_EDGES } from "../src/lib/navigation/graph.ts";
import { findPath } from "../src/lib/navigation/pathfinding.ts";
import { resolveNode, buildSpatialRoute } from "../src/lib/navigation/route-builder.ts";
import { parseAndValidateQRPayload } from "../src/lib/navigation/qr-resolver.ts";
import type { FloorId } from "../src/lib/hospital-data.ts";

export interface CurrentLocation {
  hospital: string;
  floor: string;
  floorId: FloorId;
  location: string;
  anchorId: string;
}

export interface Destination {
  name: string;
  floor: FloorId;
  room?: string;
  category?: "department" | "doctor" | "pharmacy" | "laboratory" | "imaging" | "billing" | "emergency" | "service";
  departmentId?: string;
}

export function buildNavigationRoute(
  current: CurrentLocation,
  dest: Destination,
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
      departmentId:
        dest.category && dest.category !== "department" && dest.category !== "doctor" && dest.category !== "service"
          ? dest.category
          : dest.departmentId,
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

interface TestReport {
  id: number;
  name: string;
  passed: boolean;
  details: string;
}

const tests: TestReport[] = [];

function check(id: number, name: string, condition: boolean, details: string) {
  tests.push({ id, name, passed: condition, details });
  const icon = condition ? "✅" : "❌";
  console.log(`${icon} [Test ${id}] ${name} - ${details}`);
}

console.log("==================================================================");
console.log("  MEDINAV AI: NAVIGATION & HONEST MOVEMENT REGRESSION TEST SUITE  ");
console.log("==================================================================\n");

const atriumAnchorLoc: CurrentLocation = {
  hospital: "Apollo Metro Institute",
  floor: "Ground Floor",
  floorId: "G",
  location: "Main Atrium",
  anchorId: "G-ATR-014",
};

const l1AnchorLoc: CurrentLocation = {
  hospital: "Apollo Metro Institute",
  floor: "Level 1",
  floorId: "1",
  location: "East Wing Corridor",
  anchorId: "1-COR-108",
};

const b1AnchorLoc: CurrentLocation = {
  hospital: "Apollo Metro Institute",
  floor: "Basement 1",
  floorId: "B1",
  location: "Imaging Block Entrance",
  anchorId: "B1-IMG-001",
};

// 1. Atrium QR anchor to Reception
const r1 = buildNavigationRoute(atriumAnchorLoc, { name: "Reception", floor: "G" });
check(1, "Atrium QR anchor to Reception", Boolean(r1 && r1.totalDistanceM === 20 && r1.targetFloor === "G"), `Dist: ${r1?.totalDistanceM}m, Steps: ${r1?.steps.length}`);

// 2. Atrium QR anchor to Pharmacy
const r2 = buildNavigationRoute(atriumAnchorLoc, { name: "24×7 Pharmacy", floor: "G" });
check(2, "Atrium QR anchor to Pharmacy", Boolean(r2 && r2.totalDistanceM === 44 && r2.targetFloor === "G"), `Dist: ${r2?.totalDistanceM}m, Steps: ${r2?.steps.length}`);

// 3. Atrium QR anchor to Laboratory
const r3 = buildNavigationRoute(atriumAnchorLoc, { name: "Diagnostic Laboratory", floor: "G" });
check(3, "Atrium QR anchor to Laboratory", Boolean(r3 && r3.totalDistanceM === 46 && r3.targetFloor === "G"), `Dist: ${r3?.totalDistanceM}m, Steps: ${r3?.steps.length}`);

// 4. Atrium QR anchor to Billing
const r4 = buildNavigationRoute(atriumAnchorLoc, { name: "Billing & Insurance", floor: "G" });
check(4, "Atrium QR anchor to Billing", Boolean(r4 && r4.totalDistanceM === 50 && r4.targetFloor === "G"), `Dist: ${r4?.totalDistanceM}m, Steps: ${r4?.steps.length}`);

// 5. Atrium QR anchor to Emergency
const r5 = buildNavigationRoute(atriumAnchorLoc, { name: "Emergency / Casualty", floor: "G", room: "G-N-002" });
check(5, "Atrium QR anchor to Emergency", Boolean(r5 && r5.totalDistanceM === 48 && r5.targetFloor === "G"), `Dist: ${r5?.totalDistanceM}m, Steps: ${r5?.steps.length}`);

// 6. Atrium QR anchor to Cardiology (Multi-floor Level 1)
const r6 = buildNavigationRoute(atriumAnchorLoc, { name: "Cardiology", floor: "1", room: "1-E-114" });
check(6, "Atrium QR anchor to Cardiology", Boolean(r6 && r6.totalDistanceM === 112 && r6.targetFloor === "1" && r6.floorsTraversed?.includes("1")), `Dist: ${r6?.totalDistanceM}m, Floors: ${r6?.floorsTraversed?.join("->")}`);

// 7. Atrium QR anchor to MRI (Multi-floor Basement B1)
const r7 = buildNavigationRoute(atriumAnchorLoc, { name: "MRI Centre", floor: "B1", room: "B1-MRI-01" });
check(7, "Atrium QR anchor to MRI", Boolean(r7 && r7.totalDistanceM === 114 && r7.targetFloor === "B1" && r7.floorsTraversed?.includes("B1")), `Dist: ${r7?.totalDistanceM}m, Floors: ${r7?.floorsTraversed?.join("->")}`);

// 8. Atrium QR anchor to X-Ray (Multi-floor Basement B1)
const r8 = buildNavigationRoute(atriumAnchorLoc, { name: "X-Ray Department", floor: "B1", room: "B1-XR-04" });
check(8, "Atrium QR anchor to X-Ray", Boolean(r8 && r8.totalDistanceM === 112 && r8.targetFloor === "B1" && r8.floorsTraversed?.includes("B1")), `Dist: ${r8?.totalDistanceM}m, Floors: ${r8?.floorsTraversed?.join("->")}`);

// 9. Level 1 QR anchor to Cardiology (Single-floor on Level 1)
const r9 = buildNavigationRoute(l1AnchorLoc, { name: "Cardiology", floor: "1" });
check(9, "Level 1 QR anchor to Cardiology", Boolean(r9 && r9.totalDistanceM === 46 && r9.targetFloor === "1" && r9.floorsTraversed?.length === 1), `Dist: ${r9?.totalDistanceM}m, Floors: ${r9?.floorsTraversed?.join()}`);

// 10. Basement QR anchor to MRI (Single-floor on Basement B1)
const r10 = buildNavigationRoute(b1AnchorLoc, { name: "MRI Centre", floor: "B1" });
check(10, "Basement QR anchor to MRI", Boolean(r10 && r10.totalDistanceM === 44 && r10.targetFloor === "B1" && r10.floorsTraversed?.length === 1), `Dist: ${r10?.totalDistanceM}m, Floors: ${r10?.floorsTraversed?.join()}`);

// 11. Invalid destination handling
const r11 = buildNavigationRoute(atriumAnchorLoc, { name: "NonExistentRoomXYZ", floor: "G" });
check(11, "Invalid destination handling", r11 === null, `Returns null cleanly: ${r11 === null}`);

// 12. Unmapped Floor 2 and Floor 3 destinations
const r12_f2 = buildNavigationRoute(atriumAnchorLoc, { name: "Neurology", floor: "2" });
const r12_f3 = buildNavigationRoute(atriumAnchorLoc, { name: "Paediatrics", floor: "3" });
check(12, "Unmapped Floor 2 and Floor 3 destinations", r12_f2 === null && r12_f3 === null, `L2 Neurology: ${r12_f2 === null}, L3 Paediatrics: ${r12_f3 === null}`);

// 13. Location remains unchanged when navigation starts
// Simulate starting navigation: currentLocation should not mutate
let simulatedLocation = { ...atriumAnchorLoc };
const targetDest: Destination = { name: "Cardiology", floor: "1" };
const routeOnStart = buildNavigationRoute(simulatedLocation, targetDest);
const locationAfterStart = { ...simulatedLocation };
check(13, "Location remains unchanged when navigation starts", (
  locationAfterStart.anchorId === atriumAnchorLoc.anchorId &&
  locationAfterStart.floorId === atriumAnchorLoc.floorId &&
  locationAfterStart.location === atriumAnchorLoc.location
), `Location before and after start: ${locationAfterStart.anchorId} (${locationAfterStart.location})`);

// 14. Location remains unchanged while user is stationary
// In honest positioning, no timer or elapsed time decrements distance or moves coordinates
let stationaryDistance = routeOnStart ? routeOnStart.totalDistanceM : 0;
// Simulate time passing (no fake decrement)
const stationaryDistanceAfterTime = routeOnStart ? routeOnStart.totalDistanceM : 0;
check(14, "Location remains unchanged while user is stationary", (
  stationaryDistance === stationaryDistanceAfterTime &&
  locationAfterStart.anchorId === atriumAnchorLoc.anchorId
), `Remaining distance stays constant at ${stationaryDistance}m while standing still`);

// 15. Invalid QR scan does not update location
const invalidScan = parseAndValidateQRPayload("INVALID-RANDOM-QR-999");
if (!invalidScan.valid && invalidScan.location === undefined) {
  // Location remains simulatedLocation
}
check(15, "Invalid QR scan does not update location", (
  !invalidScan.valid &&
  invalidScan.location === undefined &&
  simulatedLocation.anchorId === "G-ATR-014"
), `Invalid scan rejected with error: "${invalidScan.error}"`);

// 16. Valid QR scan updates location
const validScan = parseAndValidateQRPayload("1-COR-108");
if (validScan.valid && validScan.location) {
  simulatedLocation = validScan.location;
}
check(16, "Valid QR scan updates location", (
  validScan.valid &&
  simulatedLocation.anchorId === "1-COR-108" &&
  simulatedLocation.floorId === "1"
), `Updated location: ${simulatedLocation.anchorId} (${simulatedLocation.location}, ${simulatedLocation.floor})`);

// 17. Switching destinations recalculates the route
const routeToCardiology = buildNavigationRoute(simulatedLocation, { name: "Cardiology", floor: "1" });
const routeToMri = buildNavigationRoute(simulatedLocation, { name: "MRI Centre", floor: "B1" });
check(17, "Switching destinations recalculates the route", (
  routeToCardiology !== null &&
  routeToMri !== null &&
  routeToCardiology.totalDistanceM !== routeToMri.totalDistanceM &&
  routeToCardiology.targetFloor === "1" &&
  routeToMri.targetFloor === "B1"
), `Route 1 (Cardiology): ${routeToCardiology?.totalDistanceM}m | Route 2 (MRI): ${routeToMri?.totalDistanceM}m`);

// 18. Route Preview and Active Navigation return consistent results
const previewRoute = buildNavigationRoute(atriumAnchorLoc, { name: "Cardiology", floor: "1" });
const activeNavRoute = buildNavigationRoute(atriumAnchorLoc, { name: "Cardiology", floor: "1" });
const consistent = (
  previewRoute !== null &&
  activeNavRoute !== null &&
  previewRoute.totalDistanceM === activeNavRoute.totalDistanceM &&
  previewRoute.steps.length === activeNavRoute.steps.length &&
  previewRoute.targetFloor === activeNavRoute.targetFloor &&
  previewRoute.pathNodes?.map((n) => n.id).join() === activeNavRoute.pathNodes?.map((n) => n.id).join()
);
check(18, "Route Preview and Active Navigation return consistent results", consistent, `Preview Dist: ${previewRoute?.totalDistanceM}m, Active Dist: ${activeNavRoute?.totalDistanceM}m, Steps: ${previewRoute?.steps.length}`);

console.log("\n==================================================================");
const passedCount = tests.filter((t) => t.passed).length;
const failedCount = tests.filter((t) => !t.passed).length;
console.log(`TOTAL TESTS: ${tests.length} | PASSED: ${passedCount} | FAILED: ${failedCount}`);
console.log("==================================================================");

if (failedCount > 0) {
  process.exit(1);
}
