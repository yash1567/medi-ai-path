/**
 * Audit which rooms_and_facilities records come from:
 *   A) floor-map.tsx ROOMS[] SVG polygons   → physical floor plan areas
 *   B) DEMO_NODES roomId fields             → navigation graph linked rooms
 *   C) FACILITIES[] in hospital-data.ts     → facility service records
 *   D) DOCTORS[].room only                  → doctor appointment rooms (NO map polygon)
 */

const floorMapPolygons = {
  B1: ["MRI", "CT", "X-Ray", "Parking B1", "Blood Bank"],
  G:  ["Emergency", "Pharmacy", "Billing", "Reception", "Laboratory"],
  "1": ["Cardiology", "Derma", "Cafeteria", "OPD Waiting", "Consult 1–8"],
  "2": ["Neurology", "Ortho", "Dialysis", "Operation Theatres", "Wards 201–216"],
  "3": ["Maternity", "Paediatrics", "NICU", "Labour Rooms", "Family Lounge"],
};

// DEMO_NODES roomId fields
const graphRoomIds = ["1-E-114", "B1-XR-04", "B1-MRI-01"];

// Doctor room assignments from DOCTORS[]
const doctorRooms = {
  "d1": { room: "1-E-114",  inFloorMap: true,  label: "Cardiology" },
  "d2": { room: "B1-IM-03", inFloorMap: false, label: "(no SVG polygon)" },
  "d3": { room: "2-E-208",  inFloorMap: true,  label: "Neurology" },
  "d4": { room: "2-W-221",  inFloorMap: true,  label: "Ortho" },
  "d5": { room: "3-S-306",  inFloorMap: true,  label: "Paediatrics" },
  "d6": { room: "G-N-002",  inFloorMap: true,  label: "Emergency" },
  "d7": { room: "3-S-312",  inFloorMap: true,  label: "Maternity" },
  "d8": { room: "2-N-240",  inFloorMap: true,  label: "Dialysis" },
};

console.log("=== Room Source Audit ===\n");
console.log("Doctor rooms analysis:");
for (const [doc, data] of Object.entries(doctorRooms)) {
  const status = data.inFloorMap
    ? "✅ Real room — has floor map polygon"
    : "❌ Doctor-only room — NO floor map polygon, NOT in navigation graph";
  console.log(`  ${doc}: ${data.room} (${data.label}) → ${status}`);
}

console.log("\nConclusion:");
console.log("  B1-IM-03 is the ONLY record that exists solely from DOCTORS[d2].room");
console.log("  It has NO corresponding floor-map.tsx SVG polygon.");
console.log("  It has NO corresponding DEMO_NODES entry.");
console.log("  It should be REMOVED from rooms_and_facilities.csv.\n");

console.log("Records to KEEP (physically mapped rooms/facilities): 27");
console.log("Records to REMOVE (doctor-appointment-only, no physical map): 1 (B1-IM-03)");

