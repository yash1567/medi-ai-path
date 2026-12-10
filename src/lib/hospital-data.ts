/**
 * Static hospital knowledge base.
 *
 * In production this is served by Cloud Firestore (collections: hospitals,
 * departments, doctors, services, waypoints) and consumed by the hospital
 * directory & AI assistant. Shapes below mirror the Firestore documents.
 */

export type FloorId = "B1" | "G" | "1" | "2" | "3";

export interface Department {
  id: string;
  name: string;
  floor: FloorId;
  wing: string;
  waitMinutes: number;
  open: boolean;
  tags: string[];
  walkMinutes: number;
  accessible: boolean;
  room?: string;
  consultantDoctor?: string;
  associatedFacilities?: string;
  notes?: string;
}

export interface HospitalInformation {
  id: string;
  hospitalName: string;
  hospitalLegalName: string;
  description: string;
  campus: string;
  address?: string;
  city?: string;
  stateCountry?: string;
  availableFloors: FloorId[];
  floorCount: number;
  floorDetails: string;
  emergencyHelpline: string;
  emergencyTelUri: string;
  hospitalSystemType: string;
  dataSourceFiles: string[];
}

export interface RoomAndFacility {
  roomId: string;
  roomName: string;
  department: string;
  floor: FloorId;
  roomType: string;
  locationInfo: string;
  availabilityStatus: string;
  isAccessible: boolean;
  spatialNodeId?: string;
}

export interface QRAnchorData {
  qrAnchorId: string;
  associatedNodeId: string;
  floor: FloorId;
  floorLabel: string;
  physicalLocation: string;
  mapCoordinatesX: number;
  mapCoordinatesY: number;
  reportedPrecision: string;
  isDefaultStartPosition: boolean;
  uriPayloadFormat: string;
  notes: string;
}

export interface Doctor {
  id: string;
  name: string;
  speciality: string;
  departmentId: string;
  room: string;
  floor: FloorId;
  available: boolean;
  nextSlot: string;
  rating: number;
  languages: string[];
}

export interface HospitalService {
  id: string;
  name: string;
  description: string;
  floor: FloorId;
  hours: string;
  icon: string;
}

export interface HistoryEntry {
  id: string;
  destination: string;
  floor: FloorId;
  date: string;
  durationMin: number;
  distanceM: number;
  mode: "standard" | "wheelchair" | "emergency";
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  time: string;
  kind: "info" | "success" | "warning" | "critical";
  unread: boolean;
}

export const HOSPITAL_INFO: HospitalInformation = {
  id: "apollo_metro_institute",
  hospitalName: "Apollo Metro Institute",
  hospitalLegalName: "Apollo Metro Institute of Medical Sciences",
  description: "Intelligent Indoor Navigation and AI-Powered Hospital Assistant — powered by QR checkpoint positioning and A* pathfinding.",
  campus: "Main Campus",
  address: "",
  city: "",
  stateCountry: "",
  availableFloors: ["B1", "G", "1", "2", "3"],
  floorCount: 5,
  floorDetails: "B1: Basement — Imaging & Parking; G: Ground — Reception & Emergency; 1: Level 1 — Outpatient Clinics; 2: Level 2 — Surgery & Wards; 3: Level 3 — Maternity & Paediatrics",
  emergencyHelpline: "108",
  emergencyTelUri: "tel:108",
  hospitalSystemType: "Fictional / Demo Clinical Facility for MediNav AI Evaluation",
  dataSourceFiles: ["src/lib/hospital-data.ts", "src/lib/app-state.tsx", "src/routes/index.tsx", "src/routes/emergency.tsx"],
};

export const QR_ANCHORS: QRAnchorData[] = [
  {
    qrAnchorId: "G-ATR-014",
    associatedNodeId: "node_anchor_g_atrium",
    floor: "G",
    floorLabel: "Ground Floor",
    physicalLocation: "Main Atrium Entrance Pillar / Wall Sticker",
    mapCoordinatesX: 60,
    mapCoordinatesY: 190,
    reportedPrecision: "±0.4m Precision Fixed",
    isDefaultStartPosition: true,
    uriPayloadFormat: "https://medinav.ai?anchor=G-ATR-014",
    notes: "Verified default starting point for patient navigation simulation",
  },
  {
    qrAnchorId: "1-COR-108",
    associatedNodeId: "node_anchor_l1_east",
    floor: "1",
    floorLabel: "Level 1",
    physicalLocation: "Level 1 East Wing Corridor Wall Anchor",
    mapCoordinatesX: 175,
    mapCoordinatesY: 100,
    reportedPrecision: "±0.4m Precision Fixed",
    isDefaultStartPosition: false,
    uriPayloadFormat: "https://medinav.ai?anchor=1-COR-108",
    notes: "Verified Level 1 localization waypoint",
  },
  {
    qrAnchorId: "B1-IMG-001",
    associatedNodeId: "node_anchor_b1_imaging",
    floor: "B1",
    floorLabel: "Basement 1",
    physicalLocation: "Basement 1 Imaging Block Entrance Anchor",
    mapCoordinatesX: 150,
    mapCoordinatesY: 75,
    reportedPrecision: "±0.4m Precision Fixed",
    isDefaultStartPosition: false,
    uriPayloadFormat: "https://medinav.ai?anchor=B1-IMG-001",
    notes: "Verified Basement 1 localization waypoint",
  },
];

export const ROOMS_AND_FACILITIES: RoomAndFacility[] = [
  { roomId: "B1-MRI-01", roomName: "MRI Centre", department: "Radiology & MRI", floor: "B1", roomType: "imaging_suite", locationInfo: "Imaging Block (x: 18..108, y: 20..80)", availabilityStatus: "Operational (Open 8:00 AM – 8:00 PM)", isAccessible: true, spatialNodeId: "node_b1_mri" },
  { roomId: "B1-XR-04", roomName: "X-Ray Department", department: "Radiology & MRI", floor: "B1", roomType: "imaging_suite", locationInfo: "Imaging Block (x: 206..292, y: 20..80)", availabilityStatus: "Operational (Open 24 hours)", isAccessible: true, spatialNodeId: "node_b1_xray" },
  { roomId: "B1-CT-01", roomName: "CT Scan Centre", department: "Radiology & MRI", floor: "B1", roomType: "imaging_suite", locationInfo: "Imaging Block (x: 120..194, y: 20..80)", availabilityStatus: "Operational (Open 24 hours)", isAccessible: true },
  { roomId: "B1-BB-01", roomName: "Blood Bank", department: "Hospital Services", floor: "B1", roomType: "service_facility", locationInfo: "South Block (x: 152..292, y: 132..198)", availabilityStatus: "Operational (Open 24 hours)", isAccessible: true },
  { roomId: "B1-PKG-01", roomName: "Parking & Valet B1", department: "Hospital Services", floor: "B1", roomType: "public_facility", locationInfo: "Basement West (x: 18..138, y: 132..198)", availabilityStatus: "Operational (420 EV & standard bays)", isAccessible: true },
  { roomId: "G-N-002", roomName: "Emergency / Casualty", department: "Emergency / Casualty", floor: "G", roomType: "emergency_trauma_suite", locationInfo: "North Entrance (x: 18..114, y: 20..82)", availabilityStatus: "24×7 Immediate Triage — Walk-in", isAccessible: true, spatialNodeId: "node_g_emergency" },
  { roomId: "G-PHARM-01", roomName: "24×7 Pharmacy Dispensary", department: "Pharmacy", floor: "G", roomType: "pharmacy_dispensary", locationInfo: "Main Atrium (x: 126..204, y: 20..82)", availabilityStatus: "Operational (Open 24 hours, 6 min queue)", isAccessible: true, spatialNodeId: "node_g_pharmacy" },
  { roomId: "G-BILL-01", roomName: "Billing & TPA Desk", department: "Billing & Insurance", floor: "G", roomType: "administrative_desk", locationInfo: "Main Atrium (x: 216..292, y: 20..82)", availabilityStatus: "Operational (8:00 AM – 8:00 PM)", isAccessible: true, spatialNodeId: "node_g_billing" },
  { roomId: "G-RCP-01", roomName: "Main Reception & Help Desk", department: "Administration", floor: "G", roomType: "reception_desk", locationInfo: "Main Entrance Lobby (x: 18..128, y: 132..198)", availabilityStatus: "Operational (Open 24 hours)", isAccessible: true, spatialNodeId: "node_g_reception" },
  { roomId: "G-LAB-01", roomName: "Diagnostic Laboratory", department: "Diagnostic Laboratory", floor: "G", roomType: "clinical_laboratory", locationInfo: "South Corridor (x: 142..292, y: 132..198)", availabilityStatus: "Operational (6:00 AM – 10:00 PM)", isAccessible: true, spatialNodeId: "node_g_lab" },
  { roomId: "G-ATR-01", roomName: "Ground Floor Main Atrium", department: "Common Areas", floor: "G", roomType: "central_atrium", locationInfo: "Central Hall Ground Floor", availabilityStatus: "Operational (Open 24 hours)", isAccessible: true, spatialNodeId: "node_g_atrium" },
  { roomId: "1-E-114", roomName: "Cardiology Clinic & ECG", department: "Cardiology", floor: "1", roomType: "consultation_room", locationInfo: "East Wing (x: 216..292, y: 20..82)", availabilityStatus: "OPD Open — Next slot 10:40 AM", isAccessible: true, spatialNodeId: "node_l1_cardiology" },
  { roomId: "1-W-102", roomName: "Dermatology Clinic", department: "Dermatology", floor: "1", roomType: "consultation_room", locationInfo: "West Wing (x: 134..204, y: 20..82)", availabilityStatus: "Closed (OPD Hours 9 AM – 1 PM)", isAccessible: true },
  { roomId: "1-CAF-01", roomName: "Cafeteria & Nutrition", department: "Hospital Services", floor: "1", roomType: "dining_facility", locationInfo: "West Wing (x: 18..122, y: 20..82)", availabilityStatus: "Operational (7:00 AM – 9:00 PM)", isAccessible: true },
  { roomId: "1-OPD-WAIT", roomName: "OPD Waiting Lounge", department: "Common Areas", floor: "1", roomType: "waiting_lounge", locationInfo: "Outpatient Concourse (x: 18..148, y: 132..198)", availabilityStatus: "Operational (Open 8:00 AM – 8:00 PM)", isAccessible: true },
  { roomId: "1-CNS-108", roomName: "Consultant Suites 1–8", department: "Outpatient Services", floor: "1", roomType: "consultation_block", locationInfo: "East Corridor (x: 162..292, y: 132..198)", availabilityStatus: "Operational (8:00 AM – 6:00 PM)", isAccessible: true },
  { roomId: "1-PRY-01", roomName: "Prayer & Quiet Room", department: "Hospital Services", floor: "1", roomType: "public_facility", locationInfo: "Near Atrium East Level 1", availabilityStatus: "Operational (Open 24 hours)", isAccessible: true },
  { roomId: "2-E-208", roomName: "Neurology & Stroke Suite", department: "Neurology", floor: "2", roomType: "consultation_room", locationInfo: "East Wing (x: 18..114, y: 20..82) — Demo layout node", availabilityStatus: "OPD Open — Next slot 2:30 PM", isAccessible: true, spatialNodeId: "node_l2_neurology" },
  { roomId: "2-W-221", roomName: "Orthopaedics Clinic", department: "Orthopaedics", floor: "2", roomType: "consultation_room", locationInfo: "West Wing (x: 126..208, y: 20..82) — Demo layout node", availabilityStatus: "OPD Open — Next slot 12:05 PM", isAccessible: true, spatialNodeId: "node_l2_orthopaedics" },
  { roomId: "2-N-240", roomName: "Nephrology & Dialysis", department: "Nephrology & Dialysis", floor: "2", roomType: "treatment_suite", locationInfo: "North Wing (x: 220..292, y: 20..82) — Demo layout node", availabilityStatus: "OPD Open — Next slot 1:10 PM", isAccessible: true, spatialNodeId: "node_l2_dialysis" },
  { roomId: "2-OT-MAIN", roomName: "Operation Theatres Complex", department: "Surgical Services", floor: "2", roomType: "surgical_theatre", locationInfo: "Surgical Wing (x: 18..158, y: 132..198) — Demo layout node", availabilityStatus: "24×7 Sterile Restricted Access", isAccessible: true, spatialNodeId: "node_l2_ot" },
  { roomId: "2-WRD-201", roomName: "Inpatient Wards 201–216", department: "Inpatient Services", floor: "2", roomType: "patient_ward", locationInfo: "Inpatient Wing (x: 172..292, y: 132..198) — Demo layout node", availabilityStatus: "Visiting Hours 4:00 PM – 7:00 PM", isAccessible: true, spatialNodeId: "node_l2_wards" },
  { roomId: "3-S-312", roomName: "Maternity & OB-GYN", department: "Maternity & OB-GYN", floor: "3", roomType: "consultation_room", locationInfo: "Sunrise Block (x: 18..126, y: 20..82) — Demo layout node", availabilityStatus: "OPD Open — Next slot 4:00 PM", isAccessible: true, spatialNodeId: "node_l3_maternity" },
  { roomId: "3-S-306", roomName: "Paediatrics Consultation", department: "Paediatrics", floor: "3", roomType: "consultation_room", locationInfo: "Sunrise Block (x: 138..220, y: 20..82) — Demo layout node", availabilityStatus: "OPD Open — Next slot 10:20 AM", isAccessible: true, spatialNodeId: "node_l3_paediatrics" },
  { roomId: "3-NICU-01", roomName: "Neonatal Intensive Care Unit", department: "Paediatrics", floor: "3", roomType: "intensive_care_unit", locationInfo: "Sunrise Block (x: 232..292, y: 20..82) — Demo layout node", availabilityStatus: "24×7 Intensive Neonatal Care", isAccessible: true, spatialNodeId: "node_l3_nicu" },
  { roomId: "3-LBR-01", roomName: "Labour & Delivery Suites", department: "Maternity & OB-GYN", floor: "3", roomType: "delivery_suite", locationInfo: "Maternity Wing (x: 18..146, y: 132..198) — Demo layout node", availabilityStatus: "24×7 Obstetric Emergency", isAccessible: true, spatialNodeId: "node_l3_labour" },
  { roomId: "3-LNG-01", roomName: "Family Waiting Lounge", department: "Common Areas", floor: "3", roomType: "waiting_lounge", locationInfo: "East Block (x: 160..292, y: 132..198) — Demo layout node", availabilityStatus: "Operational (Open 24 hours)", isAccessible: true, spatialNodeId: "node_l3_lounge" },
];

export interface FloorSvgRoom {
  roomId: string;
  label: string;
  department: string;
  floor: FloorId;
  x: number;
  y: number;
  w: number;
  h: number;
  spatialNodeId?: string;
}

/**
 * Authoritative floor-wise SVG room polygons linked to ROOMS_AND_FACILITIES and spatial nodes.
 * Floors B1, G, and 1 use verified dataset spatial nodes; Floors 2 and 3 use a clearly labelled
 * demonstration layout derived from verified room bounding boxes (field survey & QR anchors pending).
 */
export const FLOOR_LAYOUT_STATUS: Record<
  FloorId,
  {
    status: "verified" | "demonstration" | "unmapped";
    badgeLabel: string;
    detail: string;
    missingData?: string[];
  }
> = {
  B1: {
    status: "verified",
    badgeLabel: "Verified Spatial Graph",
    detail: "Verified imaging corridor & Lift 2 nodes (CT, Blood Bank, Parking are directory-only).",
  },
  G: {
    status: "verified",
    badgeLabel: "Verified Spatial Graph",
    detail: "Verified Ground Floor concourse, Emergency, Pharmacy, Lab, Billing, Reception & Lift 2.",
  },
  "1": {
    status: "verified",
    badgeLabel: "Verified Spatial Graph (Partial)",
    detail: "Cardiology & East Wing verified (Dermatology 1-W-102, OPD Waiting, Cafeteria pending survey).",
  },
  "2": {
    status: "demonstration",
    badgeLabel: "Demonstration Layout (Partial)",
    detail: "Demo corridor nodes derived from verified room boxes via Lift 2; field-measured distances, stairs, ramps & QR anchors missing.",
    missingData: [
      "Measured corridor distances & turns",
      "Level 2 QR wall anchors",
      "Level 2 stair & ramp shaft coordinates",
    ],
  },
  "3": {
    status: "demonstration",
    badgeLabel: "Demonstration Layout (Partial)",
    detail: "Demo corridor nodes derived from verified room boxes via Lift 2; field-measured distances, stairs, ramps & QR anchors missing.",
    missingData: [
      "Measured corridor distances & turns",
      "Level 3 QR wall anchors",
      "Level 3 stair & ramp shaft coordinates",
    ],
  },
};

export const FLOOR_SVG_ROOMS: Record<FloorId, FloorSvgRoom[]> = {
  B1: [
    { roomId: "B1-MRI-01", label: "MRI", department: "Radiology & MRI", floor: "B1", x: 18, y: 20, w: 90, h: 60, spatialNodeId: "node_b1_mri" },
    { roomId: "B1-CT-01", label: "CT", department: "Radiology & MRI", floor: "B1", x: 120, y: 20, w: 74, h: 60 },
    { roomId: "B1-XR-04", label: "X-Ray", department: "Radiology & MRI", floor: "B1", x: 206, y: 20, w: 86, h: 60, spatialNodeId: "node_b1_xray" },
    { roomId: "B1-PKG-01", label: "Parking B1", department: "Hospital Services", floor: "B1", x: 18, y: 132, w: 120, h: 66 },
    { roomId: "B1-BB-01", label: "Blood Bank", department: "Hospital Services", floor: "B1", x: 152, y: 132, w: 140, h: 66 },
  ],
  G: [
    { roomId: "G-N-002", label: "Emergency", department: "Emergency / Casualty", floor: "G", x: 18, y: 20, w: 96, h: 62, spatialNodeId: "node_g_emergency" },
    { roomId: "G-PHARM-01", label: "Pharmacy", department: "Pharmacy", floor: "G", x: 126, y: 20, w: 78, h: 62, spatialNodeId: "node_g_pharmacy" },
    { roomId: "G-BILL-01", label: "Billing", department: "Billing & Insurance", floor: "G", x: 216, y: 20, w: 76, h: 62, spatialNodeId: "node_g_billing" },
    { roomId: "G-RCP-01", label: "Reception", department: "Administration", floor: "G", x: 18, y: 132, w: 110, h: 66, spatialNodeId: "node_g_reception" },
    { roomId: "G-LAB-01", label: "Laboratory", department: "Diagnostic Laboratory", floor: "G", x: 142, y: 132, w: 150, h: 66, spatialNodeId: "node_g_lab" },
  ],
  "1": [
    { roomId: "1-CAF-01", label: "Cafeteria", department: "Hospital Services", floor: "1", x: 18, y: 20, w: 104, h: 62 },
    { roomId: "1-W-102", label: "Derma", department: "Dermatology", floor: "1", x: 134, y: 20, w: 70, h: 62 },
    { roomId: "1-E-114", label: "Cardiology", department: "Cardiology", floor: "1", x: 216, y: 20, w: 76, h: 62, spatialNodeId: "node_l1_cardiology" },
    { roomId: "1-OPD-WAIT", label: "OPD Waiting", department: "Common Areas", floor: "1", x: 18, y: 132, w: 130, h: 66 },
    { roomId: "1-CNS-108", label: "Consult 1–8", department: "Outpatient Services", floor: "1", x: 162, y: 132, w: 130, h: 66 },
  ],
  "2": [
    { roomId: "2-E-208", label: "Neurology", department: "Neurology", floor: "2", x: 18, y: 20, w: 96, h: 62, spatialNodeId: "node_l2_neurology" },
    { roomId: "2-W-221", label: "Ortho", department: "Orthopaedics", floor: "2", x: 126, y: 20, w: 82, h: 62, spatialNodeId: "node_l2_orthopaedics" },
    { roomId: "2-N-240", label: "Dialysis", department: "Nephrology & Dialysis", floor: "2", x: 220, y: 20, w: 72, h: 62, spatialNodeId: "node_l2_dialysis" },
    { roomId: "2-OT-MAIN", label: "Operation Theatres", department: "Surgical Services", floor: "2", x: 18, y: 132, w: 140, h: 66, spatialNodeId: "node_l2_ot" },
    { roomId: "2-WRD-201", label: "Wards 201–216", department: "Inpatient Services", floor: "2", x: 172, y: 132, w: 120, h: 66, spatialNodeId: "node_l2_wards" },
  ],
  "3": [
    { roomId: "3-S-312", label: "Maternity", department: "Maternity & OB-GYN", floor: "3", x: 18, y: 20, w: 108, h: 62, spatialNodeId: "node_l3_maternity" },
    { roomId: "3-S-306", label: "Paediatrics", department: "Paediatrics", floor: "3", x: 138, y: 20, w: 82, h: 62, spatialNodeId: "node_l3_paediatrics" },
    { roomId: "3-NICU-01", label: "NICU", department: "Paediatrics", floor: "3", x: 232, y: 20, w: 60, h: 62, spatialNodeId: "node_l3_nicu" },
    { roomId: "3-LBR-01", label: "Labour Rooms", department: "Maternity & OB-GYN", floor: "3", x: 18, y: 132, w: 128, h: 66, spatialNodeId: "node_l3_labour" },
    { roomId: "3-LNG-01", label: "Family Lounge", department: "Common Areas", floor: "3", x: 160, y: 132, w: 132, h: 66, spatialNodeId: "node_l3_lounge" },
  ],
};

export function getFloorRooms(floor: FloorId): RoomAndFacility[] {
  return ROOMS_AND_FACILITIES.filter((r) => r.floor === floor);
}

export const FLOORS: { id: FloorId; label: string; short: string }[] = [
  { id: "B1", label: "Basement — Imaging & Parking", short: "B1" },
  { id: "G", label: "Ground — Reception & Emergency", short: "G" },
  { id: "1", label: "Level 1 — Outpatient Clinics", short: "1" },
  { id: "2", label: "Level 2 — Surgery & Wards", short: "2" },
  { id: "3", label: "Level 3 — Maternity & Paediatrics", short: "3" },
];

export const DEPARTMENTS: Department[] = [
  { id: "cardiology", name: "Cardiology", floor: "1", wing: "East Wing", waitMinutes: 18, open: true, tags: ["heart", "ecg", "bp"], walkMinutes: 4, accessible: true },
  { id: "radiology", name: "Radiology & MRI", floor: "B1", wing: "Imaging Block", waitMinutes: 26, open: true, tags: ["mri", "x-ray", "ct scan"], walkMinutes: 6, accessible: true },
  { id: "emergency", name: "Emergency / Casualty", floor: "G", wing: "North Entrance", waitMinutes: 0, open: true, tags: ["trauma", "ambulance", "24x7"], walkMinutes: 2, accessible: true },
  { id: "orthopaedics", name: "Orthopaedics", floor: "2", wing: "West Wing", waitMinutes: 12, open: true, tags: ["bone", "fracture", "physio"], walkMinutes: 7, accessible: true },
  { id: "neurology", name: "Neurology", floor: "2", wing: "East Wing", waitMinutes: 34, open: true, tags: ["brain", "eeg", "stroke"], walkMinutes: 8, accessible: true },
  { id: "paediatrics", name: "Paediatrics", floor: "3", wing: "Sunrise Block", waitMinutes: 9, open: true, tags: ["child", "vaccination"], walkMinutes: 9, accessible: true },
  { id: "maternity", name: "Maternity & OB-GYN", floor: "3", wing: "Sunrise Block", waitMinutes: 15, open: true, tags: ["pregnancy", "scan"], walkMinutes: 9, accessible: true },
  { id: "pharmacy", name: "Pharmacy", floor: "G", wing: "Main Atrium", waitMinutes: 6, open: true, tags: ["medicine", "prescription"], walkMinutes: 3, accessible: true },
  { id: "laboratory", name: "Diagnostic Laboratory", floor: "G", wing: "South Corridor", waitMinutes: 11, open: true, tags: ["blood test", "sample"], walkMinutes: 3, accessible: true },
  { id: "billing", name: "Billing & Insurance", floor: "G", wing: "Main Atrium", waitMinutes: 21, open: true, tags: ["payment", "tpa", "claims"], walkMinutes: 2, accessible: true },
  { id: "dermatology", name: "Dermatology", floor: "1", wing: "West Wing", waitMinutes: 8, open: false, tags: ["skin", "allergy"], walkMinutes: 5, accessible: true },
  { id: "dialysis", name: "Nephrology & Dialysis", floor: "2", wing: "North Wing", waitMinutes: 5, open: true, tags: ["kidney", "dialysis"], walkMinutes: 8, accessible: true },
];

export const DOCTORS: Doctor[] = [
  { id: "d1", name: "Dr. Ananya Raghavan", speciality: "Interventional Cardiologist", departmentId: "cardiology", room: "1-E-114", floor: "1", available: true, nextSlot: "10:40 AM", rating: 4.9, languages: ["English", "Hindi", "Tamil"] },
  { id: "d2", name: "Dr. Vikram Sethi", speciality: "Consultant Radiologist", departmentId: "radiology", room: "B1-IM-03", floor: "B1", available: true, nextSlot: "11:15 AM", rating: 4.7, languages: ["English", "Hindi"] },
  { id: "d3", name: "Dr. Meera Nair", speciality: "Neurologist — Stroke Unit", departmentId: "neurology", room: "2-E-208", floor: "2", available: false, nextSlot: "2:30 PM", rating: 4.8, languages: ["English", "Malayalam"] },
  { id: "d4", name: "Dr. Rohit Deshmukh", speciality: "Orthopaedic Surgeon", departmentId: "orthopaedics", room: "2-W-221", floor: "2", available: true, nextSlot: "12:05 PM", rating: 4.6, languages: ["English", "Marathi", "Hindi"] },
  { id: "d5", name: "Dr. Fatima Qureshi", speciality: "Paediatrician", departmentId: "paediatrics", room: "3-S-306", floor: "3", available: true, nextSlot: "10:20 AM", rating: 5.0, languages: ["English", "Urdu", "Hindi"] },
  { id: "d6", name: "Dr. Sandeep Iyer", speciality: "Emergency Physician", departmentId: "emergency", room: "G-N-002", floor: "G", available: true, nextSlot: "Walk-in", rating: 4.8, languages: ["English", "Kannada"] },
  { id: "d7", name: "Dr. Kavya Menon", speciality: "Obstetrician & Gynaecologist", departmentId: "maternity", room: "3-S-312", floor: "3", available: false, nextSlot: "4:00 PM", rating: 4.9, languages: ["English", "Malayalam", "Hindi"] },
  { id: "d8", name: "Dr. Arjun Bhatt", speciality: "Nephrologist", departmentId: "dialysis", room: "2-N-240", floor: "2", available: true, nextSlot: "1:10 PM", rating: 4.5, languages: ["English", "Gujarati"] },
];

export const SERVICES: HospitalService[] = [
  { id: "s1", name: "24×7 Pharmacy", description: "In-house dispensary with insurance-linked billing.", floor: "G", hours: "Open 24 hours", icon: "pill" },
  { id: "s2", name: "Diagnostic Laboratory", description: "Blood, pathology and rapid sample collection.", floor: "G", hours: "6:00 AM – 10:00 PM", icon: "flask" },
  { id: "s3", name: "Cafeteria & Nutrition", description: "Dietitian-approved meals, wheelchair accessible.", floor: "1", hours: "7:00 AM – 9:00 PM", icon: "coffee" },
  { id: "s4", name: "Billing & TPA Desk", description: "Cashless claims, estimates and discharge settlement.", floor: "G", hours: "8:00 AM – 8:00 PM", icon: "receipt" },
  { id: "s5", name: "Blood Bank", description: "Component separation unit and donor registration.", floor: "B1", hours: "Open 24 hours", icon: "droplet" },
  { id: "s6", name: "Prayer & Quiet Room", description: "Multi-faith reflection space near the atrium.", floor: "1", hours: "Open 24 hours", icon: "heart" },
  { id: "s7", name: "Wheelchair & Attendant Help", description: "Request assistance to any waypoint in the campus.", floor: "G", hours: "Open 24 hours", icon: "accessibility" },
  { id: "s8", name: "Parking & Valet", description: "Level B1, 420 slots with EV charging bays.", floor: "B1", hours: "Open 24 hours", icon: "car" },
];

export const HISTORY: HistoryEntry[] = [
  { id: "h1", destination: "Cardiology — Room 1-E-114", floor: "1", date: "Today, 9:42 AM", durationMin: 4, distanceM: 210, mode: "standard" },
  { id: "h2", destination: "Diagnostic Laboratory", floor: "G", date: "Today, 8:55 AM", durationMin: 3, distanceM: 140, mode: "standard" },
  { id: "h3", destination: "Radiology & MRI", floor: "B1", date: "Yesterday, 5:10 PM", durationMin: 7, distanceM: 380, mode: "wheelchair" },
  { id: "h4", destination: "Emergency / Casualty", floor: "G", date: "12 Mar, 11:20 PM", durationMin: 2, distanceM: 95, mode: "emergency" },
  { id: "h5", destination: "Pharmacy", floor: "G", date: "12 Mar, 6:30 PM", durationMin: 3, distanceM: 160, mode: "standard" },
];

export const NOTIFICATIONS: AppNotification[] = [
  { id: "n1", title: "Your token is next at Cardiology", body: "Token C-042 — please proceed to Room 1-E-114. Estimated 3 min walk from your position.", time: "2 min ago", kind: "success", unread: true },
  { id: "n2", title: "Lift 3 temporarily out of service", body: "MediNav re-routed 14 active journeys via Lift 2 and the East ramp.", time: "18 min ago", kind: "warning", unread: true },
  { id: "n3", title: "Lab report ready", body: "Complete Blood Count report is available for pickup at the Ground floor lab desk.", time: "1 hr ago", kind: "info", unread: false },
  { id: "n4", title: "Code Blue drill — Level 2", body: "Corridor 2-W will be restricted between 3:00 PM and 3:20 PM.", time: "3 hrs ago", kind: "critical", unread: false },
];

export const HOSPITAL_UPDATES = [
  { id: "u1", title: "New Cath Lab now live", body: "24×7 interventional cardiology on Level 1, East Wing.", tone: "primary" as const },
  { id: "u2", title: "Free health camp — Saturday", body: "Diabetes and BP screening at the Ground floor atrium.", tone: "accent" as const },
  { id: "u3", title: "Visiting hours updated", body: "Wards now open to visitors from 4:00 PM to 7:00 PM.", tone: "secondary" as const },
];

export const SUGGESTED_QUESTIONS = [
  "Where is the nearest pharmacy?",
  "Take me to Cardiology",
  "Which lift is wheelchair accessible?",
  "How long is the wait at Radiology?",
  "I need emergency help",
  "Where can I pay my bill?",
];

export function findDepartment(id: string) {
  return DEPARTMENTS.find((d) => d.id === id);
}

/* ── New data for redesign ── */

export interface Facility {
  id: string;
  name: string;
  type: "pharmacy" | "laboratory" | "imaging" | "billing" | "service";
  floor: FloorId;
  wing: string;
  distance: number;
  walkMinutes: number;
  open: boolean;
  hours: string;
  services: string[];
  accessible: boolean;
}

export const FACILITIES: Facility[] = [
  { id: "f-pharmacy", name: "24×7 Pharmacy", type: "pharmacy", floor: "G", wing: "Main Atrium", distance: 130, walkMinutes: 3, open: true, hours: "Open 24 hours", services: ["Prescription dispensing", "OTC medicines", "Insurance billing"], accessible: true },
  { id: "f-lab", name: "Diagnostic Laboratory", type: "laboratory", floor: "G", wing: "South Corridor", distance: 140, walkMinutes: 3, open: true, hours: "6:00 AM – 10:00 PM", services: ["Blood test", "Urine analysis", "Pathology", "Rapid results"], accessible: true },
  { id: "f-mri", name: "MRI Centre", type: "imaging", floor: "B1", wing: "Imaging Block", distance: 380, walkMinutes: 6, open: true, hours: "8:00 AM – 8:00 PM", services: ["Brain MRI", "Spine MRI", "Cardiac MRI", "Contrast MRI"], accessible: true },
  { id: "f-xray", name: "X-Ray Department", type: "imaging", floor: "B1", wing: "Imaging Block", distance: 350, walkMinutes: 6, open: true, hours: "Open 24 hours", services: ["Chest X-Ray", "Dental X-Ray", "Bone X-Ray", "Fluoroscopy"], accessible: true },
  { id: "f-ct", name: "CT Scan Centre", type: "imaging", floor: "B1", wing: "Imaging Block", distance: 360, walkMinutes: 6, open: true, hours: "Open 24 hours", services: ["CT Head", "CT Abdomen", "CT Angiography"], accessible: true },
  { id: "f-billing", name: "Billing & Insurance", type: "billing", floor: "G", wing: "Main Atrium", distance: 90, walkMinutes: 2, open: true, hours: "8:00 AM – 8:00 PM", services: ["Cashless claims", "Discharge settlement", "TPA desk", "Cost estimates"], accessible: true },
  { id: "f-bloodbank", name: "Blood Bank", type: "service", floor: "B1", wing: "South Block", distance: 400, walkMinutes: 7, open: true, hours: "Open 24 hours", services: ["Blood donation", "Component separation", "Cross-matching"], accessible: true },
  { id: "f-cafeteria", name: "Cafeteria & Nutrition", type: "service", floor: "1", wing: "East Wing", distance: 200, walkMinutes: 4, open: true, hours: "7:00 AM – 9:00 PM", services: ["Dietitian meals", "Beverages", "Snacks"], accessible: true },
];

export interface HospitalStatusItem {
  id: string;
  facilityKey?: string;
  category: "lift" | "corridor" | "facility" | "closure";
  title: string;
  status: "operational" | "busy" | "maintenance" | "closed";
  detail: string;
}

/**
 * Single centralized source of truth for hospital operational status (lifts, corridors, closures).
 * Consumed synchronously by Home, Navigate, Assistant, Notifications, and the A* Pathfinder.
 */
export const HOSPITAL_STATUS: HospitalStatusItem[] = [
  { id: "hs-1", facilityKey: "lift-1", category: "lift", title: "Lift 1", status: "operational", detail: "Running · Directory lift (unmapped in demo graph)" },
  { id: "hs-2", facilityKey: "lift-2", category: "lift", title: "Lift 2", status: "operational", detail: "Running · Wheelchair accessible · Connected B1 ↔ G ↔ L1 (+ L2/L3 demo layout)" },
  { id: "hs-3", facilityKey: "lift-3", category: "lift", title: "Lift 3", status: "maintenance", detail: "Under routine maintenance" },
  { id: "hs-4", facilityKey: "lift-4", category: "lift", title: "Lift 4", status: "operational", detail: "Running · Outpatient wing" },
  { id: "hs-5", facilityKey: "lift-5", category: "lift", title: "Lift 5", status: "operational", detail: "Running · Service block" },
  { id: "hs-6", facilityKey: "corridor-atrium", category: "corridor", title: "Main Atrium", status: "operational", detail: "Clear — low foot traffic" },
  { id: "hs-7", facilityKey: "corridor-opd", category: "corridor", title: "OPD Wing Corridor", status: "busy", detail: "Moderate congestion (42%)" },
  { id: "hs-8", facilityKey: "corridor-east", category: "corridor", title: "East Wing L1", status: "operational", detail: "Clear — low foot traffic" },
  { id: "hs-9", facilityKey: "facility-cath", category: "facility", title: "Cath Lab", status: "operational", detail: "Live — 24×7 interventional cardiology" },
  { id: "hs-10", facilityKey: "corridor-2w", category: "closure", title: "Corridor 2-W", status: "closed", detail: "Code Blue drill 3:00 PM – 3:20 PM" },
];

export function getUnavailableFacilityKeys(statuses: HospitalStatusItem[]): string[] {
  return statuses
    .filter((s) => (s.status === "maintenance" || s.status === "closed") && Boolean(s.facilityKey))
    .map((s) => s.facilityKey!);
}

export interface VerifiedStartLocationOption {
  id: string;
  label: string;
  floor: string;
  floorId: FloorId;
  location: string;
  anchorId: string;
  nodeId: string;
}

export const VERIFIED_START_LOCATIONS: VerifiedStartLocationOption[] = [
  {
    id: "start-g-atrium",
    label: "Main Atrium (Ground Floor)",
    floor: "Ground Floor",
    floorId: "G",
    location: "Main Atrium",
    anchorId: "G-ATR-014",
    nodeId: "node_anchor_g_atrium",
  },
  {
    id: "start-g-reception",
    label: "Main Reception & Help Desk (Ground Floor)",
    floor: "Ground Floor",
    floorId: "G",
    location: "Reception",
    anchorId: "G-RCP-01",
    nodeId: "node_g_reception",
  },
  {
    id: "start-l1-east",
    label: "East Wing Corridor (Level 1)",
    floor: "Level 1",
    floorId: "1",
    location: "East Wing Corridor",
    anchorId: "1-COR-108",
    nodeId: "node_anchor_l1_east",
  },
  {
    id: "start-b1-imaging",
    label: "Imaging Block Entrance (Basement 1)",
    floor: "Basement 1",
    floorId: "B1",
    location: "Imaging Block Entrance",
    anchorId: "B1-IMG-001",
    nodeId: "node_anchor_b1_imaging",
  },
];

export interface Appointment {
  doctorName: string;
  specialty: string;
  department: string;
  time: string;
  room: string;
  floor: FloorId;
  token: string;
  waitingAhead: number;
  status: "confirmed" | "waiting" | "in-progress" | "completed";
}

export const APPOINTMENT: Appointment = {
  doctorName: "Dr. Ananya Raghavan",
  specialty: "Interventional Cardiologist",
  department: "Cardiology",
  time: "10:40 AM",
  room: "1-E-114",
  floor: "1",
  token: "C-042",
  waitingAhead: 3,
  status: "confirmed",
};

export type RoutePreference = "standard" | "wheelchair" | "low-vision" | "avoid-stairs" | "prefer-elevators" | "prefer-ramps";

export const ROUTE_PREFERENCES: { id: RoutePreference; label: string; description: string }[] = [
  { id: "standard", label: "Standard", description: "Fastest available route" },
  { id: "wheelchair", label: "Wheelchair Accessible", description: "Wide corridors, ramps, accessible lifts" },
  { id: "low-vision", label: "Low Vision", description: "Larger guidance text + continuous voice" },
  { id: "avoid-stairs", label: "Avoid Stairs", description: "Step-free paths using lifts and ramps" },
  { id: "prefer-elevators", label: "Prefer Elevators", description: "Use lifts whenever available" },
  { id: "prefer-ramps", label: "Prefer Ramps", description: "Gradual inclines over lifts" },
];

// You are MediNav AI, a hospital assistance assistant.

// You help users find doctors, departments, and hospital facilities.

// Use only the hospital information supplied by the application.
// Never invent doctor names, room numbers, departments, or facility details.

// If information is unavailable, clearly say that you do not have
// verified information.

// For medical emergencies, advise the user to contact hospital
// emergency staff immediately.

// You do not diagnose diseases or prescribe medicines.

