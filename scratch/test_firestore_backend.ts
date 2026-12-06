/**
 * MediNav AI - Backend and Firestore Integration Verification Test Suite
 *
 * Verifies:
 * 1. Firebase initialization & module exports
 * 2. Firestore connectivity / health status check (offline/local fallback detection)
 * 3. Hospital information retrieval (with verified demo metadata)
 * 4. Department retrieval (12 verified departments)
 * 5. Room & facility retrieval (27 verified rooms)
 * 6. Navigation node retrieval (18 spatial nodes)
 * 7. Navigation edge retrieval (44 directed edges)
 * 8. QR anchor retrieval (3 registered anchors: G-ATR-014, 1-COR-108, B1-IMG-001)
 * 9. QR scanning workflow & payload resolution
 * 10. A* pathfinding & multi-floor navigation execution using spatial graph
 * 11. Offline / unconfigured fallback safety
 */

import { isFirebaseConfigured, checkFirestoreConnection } from "../src/lib/firebase";
import {
  fetchHospitalInfo,
  fetchDepartments,
  fetchRoomsAndFacilities,
  fetchNavigationNodes,
  fetchNavigationEdges,
  fetchQRAnchors,
  fetchDoctors,
  fetchServices,
  initializeNavigationGraph,
} from "../src/lib/firestore-service";
import { hospitalGraph, DEMO_NODES, DEMO_EDGES } from "../src/lib/navigation/graph";
import { findPath } from "../src/lib/navigation/pathfinding";
import { parseAndValidateQRPayload } from "../src/lib/navigation/qr-resolver";

async function runBackendTests() {
  console.log("================================================================================");
  console.log("   MEDINAV AI — FIREBASE BACKEND & NAVIGATION INTEGRATION TEST SUITE");
  console.log("================================================================================\n");

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string, detail?: string) {
    if (condition) {
      console.log(`  [PASS] ${testName}`);
      if (detail) console.log(`         -> ${detail}`);
      passed++;
    } else {
      console.error(`  [FAIL] ${testName}`);
      if (detail) console.error(`         -> ${detail}`);
      failed++;
    }
  }

  // ── TEST 1: Firebase Initialization ──
  console.log("1. Testing Firebase Initialization & Configuration Module...");
  assert(
    typeof isFirebaseConfigured === "boolean",
    "isFirebaseConfigured is defined as boolean",
    `isFirebaseConfigured = ${isFirebaseConfigured}`
  );

  // ── TEST 2: Firestore Connectivity Check ──
  console.log("\n2. Testing Firestore Connectivity & Health Check Function...");
  const health = await checkFirestoreConnection();
  assert(
    health !== null && typeof health.mode === "string",
    "checkFirestoreConnection returns typed health status",
    `Mode: ${health.mode}, Configured: ${health.isConfigured}, Firestore: ${health.firestoreConnected}`
  );
  assert(
    health.mode === "offline_fallback" || health.mode === "live",
    "Mode is either 'live' or safe 'offline_fallback'",
    `Current mode: ${health.mode}`
  );

  // ── TEST 3: Hospital Information Retrieval ──
  console.log("\n3. Testing Hospital Information Retrieval...");
  const hospitalInfo = await fetchHospitalInfo();
  assert(
    Boolean(hospitalInfo && hospitalInfo.hospitalName === "Apollo Metro Institute"),
    "Hospital information retrieved with correct name",
    `Name: ${hospitalInfo.hospitalName}, Campus: ${hospitalInfo.campus}, Helpline: ${hospitalInfo.emergencyHelpline}`
  );
  assert(
    hospitalInfo.availableFloors.length === 5,
    "Hospital has 5 documented floors (B1, G, 1, 2, 3)",
    `Floors: ${hospitalInfo.availableFloors.join(", ")}`
  );

  // ── TEST 4: Department Retrieval ──
  console.log("\n4. Testing Department Retrieval...");
  const departments = await fetchDepartments();
  assert(
    departments.length === 12,
    "Retrieved all 12 departments",
    `Count: ${departments.length}`
  );
  const emergencyDept = departments.find((d) => d.id === "emergency");
  assert(
    Boolean(emergencyDept && emergencyDept.floor === "G"),
    "Emergency department is located on Ground Floor",
    `Floor: ${emergencyDept?.floor}, Wing: ${emergencyDept?.wing}`
  );
  const cardioDept = departments.find((d) => d.id === "cardiology");
  assert(
    Boolean(cardioDept && cardioDept.floor === "1"),
    "Cardiology department is located on Level 1",
    `Floor: ${cardioDept?.floor}, Wing: ${cardioDept?.wing}`
  );

  // ── TEST 5: Room & Facility Retrieval ──
  console.log("\n5. Testing Room & Facility Retrieval...");
  const rooms = await fetchRoomsAndFacilities();
  assert(
    rooms.length === 27,
    "Retrieved all 27 rooms and facilities from dataset",
    `Count: ${rooms.length}`
  );
  const mriRoom = rooms.find((r) => r.roomId === "B1-MRI-01");
  assert(
    Boolean(mriRoom && mriRoom.spatialNodeId === "node_b1_mri"),
    "MRI room maps to spatial node 'node_b1_mri'",
    `Room: ${mriRoom?.roomName}, Node: ${mriRoom?.spatialNodeId}`
  );

  // ── TEST 6: Navigation Node Retrieval ──
  console.log("\n6. Testing Navigation Node Retrieval...");
  const nodes = await fetchNavigationNodes();
  assert(
    nodes.length === 18,
    "Retrieved all 18 navigation nodes",
    `Count: ${nodes.length}`
  );
  const atriumNode = nodes.find((n) => n.id === "node_anchor_g_atrium");
  assert(
    Boolean(atriumNode && atriumNode.anchorId === "G-ATR-014"),
    "Ground floor atrium anchor node found",
    `Node: ${atriumNode?.id}, Anchor: ${atriumNode?.anchorId}, Coordinates: (${atriumNode?.x}, ${atriumNode?.y})`
  );

  // ── TEST 7: Navigation Edge Retrieval ──
  console.log("\n7. Testing Navigation Edge Retrieval...");
  const edges = await fetchNavigationEdges();
  assert(
    edges.length === 44,
    "Retrieved all 44 directed navigation edges",
    `Count: ${edges.length}`
  );
  const receptionEmergencyEdge = edges.find(
    (e) => e.from === "node_g_reception" && e.to === "node_g_emergency"
  );
  assert(
    Boolean(receptionEmergencyEdge && receptionEmergencyEdge.distance === 28),
    "Reception -> Emergency edge is preserved with distance = 28m",
    `Edge: ${receptionEmergencyEdge?.id}, Distance: ${receptionEmergencyEdge?.distance}m`
  );
  const pharmacyEmergencyEdge = edges.find(
    (e) => e.from === "node_g_pharmacy" && e.to === "node_g_emergency"
  );
  assert(
    Boolean(pharmacyEmergencyEdge && pharmacyEmergencyEdge.distance === 24),
    "Pharmacy -> Emergency edge is preserved with distance = 24m",
    `Edge: ${pharmacyEmergencyEdge?.id}, Distance: ${pharmacyEmergencyEdge?.distance}m`
  );

  // ── TEST 8: QR Anchor Retrieval ──
  console.log("\n8. Testing QR Anchor Retrieval...");
  const anchors = await fetchQRAnchors();
  assert(
    anchors.length === 3,
    "Retrieved all 3 registered QR anchors",
    `Anchors: ${anchors.map((a) => a.qrAnchorId).join(", ")}`
  );

  // ── TEST 9: In-Memory Graph Hydration ──
  console.log("\n9. Testing In-Memory Navigation Graph Hydration...");
  const initResult = await initializeNavigationGraph();
  assert(
    initResult.success && initResult.nodeCount === 18 && initResult.edgeCount === 44,
    "Graph initialized with 18 nodes and 44 edges",
    `Source: ${initResult.source}, Nodes: ${initResult.nodeCount}, Edges: ${initResult.edgeCount}`
  );

  // ── TEST 10: QR Scanning & Payload Resolution ──
  console.log("\n10. Testing QR Scanning Payload Resolution against Spatial Graph...");
  const qrTest1 = parseAndValidateQRPayload("G-ATR-014");
  assert(
    qrTest1.valid && qrTest1.node?.id === "node_anchor_g_atrium",
    "QR scan 'G-ATR-014' resolves to Ground Floor Atrium Anchor",
    `Valid: ${qrTest1.valid}, Node: ${qrTest1.node?.id}, Floor: ${qrTest1.location?.floorId}`
  );

  const qrTest2 = parseAndValidateQRPayload("https://medinav.ai?anchor=1-COR-108");
  assert(
    qrTest2.valid && qrTest2.node?.id === "node_anchor_l1_east",
    "QR URL 'https://medinav.ai?anchor=1-COR-108' resolves to Level 1 East Anchor",
    `Valid: ${qrTest2.valid}, Node: ${qrTest2.node?.id}, Floor: ${qrTest2.location?.floorId}`
  );

  const qrTest3 = parseAndValidateQRPayload('{"anchorId":"B1-IMG-001"}');
  assert(
    qrTest3.valid && qrTest3.node?.id === "node_anchor_b1_imaging",
    "QR JSON '{\"anchorId\":\"B1-IMG-001\"}' resolves to Basement 1 Anchor",
    `Valid: ${qrTest3.valid}, Node: ${qrTest3.node?.id}, Floor: ${qrTest3.location?.floorId}`
  );

  // ── TEST 11: A* Pathfinding Performance & Distances ──
  console.log("\n11. Testing Instantaneous A* Navigation Routing...");
  const startAtrium = hospitalGraph.getNode("node_anchor_g_atrium")!;
  const emergencyTarget = hospitalGraph.getNode("node_g_emergency")!;
  const cardiologyTarget = hospitalGraph.getNode("node_l1_cardiology")!;

  const t0 = performance.now();
  const emergencyRoute = findPath(startAtrium.id, emergencyTarget.id);
  const t1 = performance.now();
  assert(
    Boolean(emergencyRoute && emergencyRoute.nodes.length > 0),
    "A* calculates route from Atrium Anchor to Emergency",
    `Distance: ${emergencyRoute?.totalDistanceM}m, Steps: ${emergencyRoute?.nodes.length}, Nodes: ${emergencyRoute?.nodes.map((n) => n.id).join(" -> ")}, Calc time: ${(t1 - t0).toFixed(2)}ms`
  );

  const t2 = performance.now();
  const multiFloorRoute = findPath(startAtrium.id, cardiologyTarget.id);
  const t3 = performance.now();
  assert(
    Boolean(multiFloorRoute && multiFloorRoute.nodes.length > 0),
    "A* calculates multi-floor route from Ground Atrium to Level 1 Cardiology",
    `Distance: ${multiFloorRoute?.totalDistanceM}m, Nodes: ${multiFloorRoute?.nodes.map((n) => n.id).join(" -> ")}, Calc time: ${(t3 - t2).toFixed(2)}ms`
  );

  // ── TEST 12: Doctors and Services Retrieval ──
  console.log("\n12. Testing Doctors and Services Retrieval...");
  const doctors = await fetchDoctors();
  const services = await fetchServices();
  assert(
    doctors.length === 8,
    "Retrieved all 8 hospital doctors",
    `Count: ${doctors.length}`
  );
  assert(
    services.length === 8,
    "Retrieved all 8 hospital services",
    `Count: ${services.length}`
  );

  console.log("\n================================================================================");
  console.log(`   BACKEND INTEGRATION TEST SUMMARY: ${passed} PASSED / ${failed} FAILED`);
  console.log("================================================================================\n");

  if (failed > 0) {
    process.exit(1);
  }
}

void runBackendTests();
