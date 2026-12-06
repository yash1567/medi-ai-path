import { hospitalGraph } from "../src/lib/navigation/graph.ts";
import { parseAndValidateQRPayload } from "../src/lib/navigation/qr-resolver.ts";
import { buildSpatialRoute } from "../src/lib/navigation/route-builder.ts";
import { Html5Qrcode } from "html5-qrcode";

console.log("=== MediNav AI — Genuine QR Scanning & Anchor Verification Suite ===\n");

let passed = 0;
let failed = 0;

function assert(condition: boolean, testName: string, details = "") {
  if (condition) {
    console.log(`✅ PASS: ${testName} ${details ? `(${details})` : ""}`);
    passed++;
  } else {
    console.error(`❌ FAIL: ${testName} ${details ? `(${details})` : ""}`);
    failed++;
  }
}

// 1. Library Availability & Class Verification
console.log("--- 1. Library Installation & Class Interface Verification ---");
assert(typeof Html5Qrcode === "function", "Html5Qrcode class is available and exported by html5-qrcode");

// 2. Testing All Registered Physical Hospital QR Anchors
console.log("\n--- 2. Valid Registered Hospital QR Anchors ---");

const anchorGround = parseAndValidateQRPayload("G-ATR-014");
assert(anchorGround.valid === true, "G-ATR-014 payload validated");
assert(anchorGround.node?.id === "node_anchor_g_atrium", "G-ATR-014 mapped to node_anchor_g_atrium");
assert(anchorGround.location?.floorId === "G", "G-ATR-014 floor is Ground Floor (G)");
assert(anchorGround.location?.location === "Main Atrium", "G-ATR-014 location is Main Atrium");

const anchorLevel1 = parseAndValidateQRPayload("1-COR-108");
assert(anchorLevel1.valid === true, "1-COR-108 payload validated");
assert(anchorLevel1.node?.id === "node_anchor_l1_east", "1-COR-108 mapped to node_anchor_l1_east");
assert(anchorLevel1.location?.floorId === "1", "1-COR-108 floor is Level 1");
assert(anchorLevel1.location?.location === "East Wing Corridor", "1-COR-108 location is East Wing Corridor");

const anchorBasement = parseAndValidateQRPayload("B1-IMG-001");
assert(anchorBasement.valid === true, "B1-IMG-001 payload validated");
assert(anchorBasement.node?.id === "node_anchor_b1_imaging", "B1-IMG-001 mapped to node_anchor_b1_imaging");
assert(anchorBasement.location?.floorId === "B1", "B1-IMG-001 floor is Basement 1");
assert(anchorBasement.location?.location === "Imaging Block Entrance", "B1-IMG-001 location is Imaging Block Entrance");

// 3. Testing Real-World Physical URL Payloads
console.log("\n--- 3. URL QR Code Payloads ---");
const urlPayload1 = parseAndValidateQRPayload("https://medinav.ai?anchor=G-ATR-014");
assert(urlPayload1.valid === true && urlPayload1.anchorId === "G-ATR-014", "URL with ?anchor=G-ATR-014 parsed and resolved");

const urlPayload2 = parseAndValidateQRPayload("https://medinav.ai/scan?code=1-COR-108");
assert(urlPayload2.valid === true && urlPayload2.anchorId === "1-COR-108", "URL with ?code=1-COR-108 parsed and resolved");

const urlPayload3 = parseAndValidateQRPayload("https://medinav.ai/anchors/B1-IMG-001");
assert(urlPayload3.valid === true && urlPayload3.anchorId === "B1-IMG-001", "URL path /anchors/B1-IMG-001 parsed and resolved");

// 4. Testing JSON Formatted QR Payloads
console.log("\n--- 4. JSON Formatted QR Payloads ---");
const jsonPayload1 = parseAndValidateQRPayload('{"anchorId":"G-ATR-014"}');
assert(jsonPayload1.valid === true && jsonPayload1.anchorId === "G-ATR-014", "JSON with anchorId parsed and resolved");

const jsonPayload2 = parseAndValidateQRPayload('{"anchor":"1-COR-108"}');
assert(jsonPayload2.valid === true && jsonPayload2.anchorId === "1-COR-108", "JSON with anchor parsed and resolved");

// 5. Testing Invalid & Unknown QR Codes Rejection
console.log("\n--- 5. Invalid / Unknown QR Codes Rejection (Security & Integrity) ---");

const invalidCode1 = parseAndValidateQRPayload("UNKNOWN-ANCHOR-999");
assert(invalidCode1.valid === false, "Rejects unknown anchor UNKNOWN-ANCHOR-999");
assert(Boolean(invalidCode1.error), "Provides descriptive error message for unknown anchor");

const invalidCode2 = parseAndValidateQRPayload("https://www.google.com");
assert(invalidCode2.valid === false, "Rejects generic external URL without valid anchor");

const invalidCode3 = parseAndValidateQRPayload("");
assert(invalidCode3.valid === false, "Rejects empty QR code string");

const invalidCode4 = parseAndValidateQRPayload("WIFI:T:WPA;S:Hospital_Guest;P:secret123;;");
assert(invalidCode4.valid === false, "Rejects unrelated Wi-Fi QR code");

// 6. Navigation Route Integration with Scanned QR Anchors
console.log("\n--- 6. Navigation Integration from Scanned Anchors ---");

// Test: Scan Ground Floor anchor G-ATR-014 -> Route to Emergency
const routeFromScannedAtrium = buildSpatialRoute(
  { anchorId: anchorGround.anchorId, floorId: anchorGround.location!.floorId },
  { name: "Emergency", floor: "G" }
);
assert(routeFromScannedAtrium !== null, "Route successfully built from scanned Ground Anchor to Emergency");
assert(routeFromScannedAtrium?.pathNodes[0]?.id === "node_anchor_g_atrium", "Route originates precisely at scanned anchor node");

// Test: Scan Level 1 anchor 1-COR-108 -> Route to Cardiology
const routeFromScannedL1 = buildSpatialRoute(
  { anchorId: anchorLevel1.anchorId, floorId: anchorLevel1.location!.floorId },
  { name: "Cardiology", floor: "1" }
);
assert(routeFromScannedL1 !== null, "Route successfully built from scanned Level 1 Anchor to Cardiology");
assert(routeFromScannedL1?.pathNodes[0]?.id === "node_anchor_l1_east", "Route originates precisely at Level 1 anchor node");

// Test: Scan Basement anchor B1-IMG-001 -> Route to MRI
const routeFromScannedB1 = buildSpatialRoute(
  { anchorId: anchorBasement.anchorId, floorId: anchorBasement.location!.floorId },
  { name: "MRI", floor: "B1" }
);
assert(routeFromScannedB1 !== null, "Route successfully built from scanned Basement Anchor to MRI");
assert(routeFromScannedB1?.pathNodes[0]?.id === "node_anchor_b1_imaging", "Route originates precisely at Basement anchor node");

console.log("\n==============================================");
console.log(`Scan Verification Summary: ${passed} passed, ${failed} failed`);
console.log("==============================================");

if (failed > 0) {
  process.exit(1);
}

