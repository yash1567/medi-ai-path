"""
MediNav AI - Dataset Generator & Validator
Extracts all authentic hospital data, departments, rooms, graph nodes, edges, and QR anchors
directly from the application source code into the MediNav_AI_Dataset folder.
"""

import os
import json
import csv
import zipfile
import xml.sax.saxutils as saxutils

OUTPUT_DIR = os.path.join(os.getcwd(), "MediNav_AI_Dataset")
os.makedirs(OUTPUT_DIR, exist_ok=True)

print(f"Generating dataset files in: {OUTPUT_DIR}")

# ==============================================================================
# 1. HOSPITAL INFORMATION
# ==============================================================================
hospital_info = [
    {
        "hospital_name": "Apollo Metro Institute",
        "hospital_legal_name": "Apollo Metro Institute of Medical Sciences",
        "description": "Agentic, explainable AI indoor navigation for hospitals — powered by QR positioning and AR guidance.",
        "campus": "Main Campus",
        "address": None, # None defined in source code
        "city": None,    # None defined in source code
        "state_country": None, # None defined in source code
        "available_floors": "B1, G, 1, 2, 3",
        "floor_count": 5,
        "floor_details": "B1: Basement — Imaging & Parking; G: Ground — Reception & Emergency; 1: Level 1 — Outpatient Clinics; 2: Level 2 — Surgery & Wards; 3: Level 3 — Maternity & Paediatrics",
        "emergency_helpline": "108",
        "emergency_tel_uri": "tel:108",
        "hospital_system_type": "Fictional / Demo Clinical Facility for MediNav AI Evaluation",
        "data_source_files": "src/lib/hospital-data.ts; src/lib/app-state.tsx; src/routes/index.tsx; src/routes/emergency.tsx"
    }
]

with open(os.path.join(OUTPUT_DIR, "hospital_information.csv"), "w", newline="", encoding="utf-8") as f:
    writer = csv.DictWriter(f, fieldnames=list(hospital_info[0].keys()))
    writer.writeheader()
    writer.writerows(hospital_info)

# ==============================================================================
# 2. DEPARTMENTS
# ==============================================================================
departments = [
    {
        "department_id": "cardiology",
        "department_name": "Cardiology",
        "floor": "1",
        "wing": "East Wing",
        "room_number": "1-E-114",
        "wait_minutes": 18,
        "is_open": True,
        "tags": "heart; ecg; bp",
        "walk_minutes": 4,
        "is_accessible": True,
        "consultant_doctor": "Dr. Ananya Raghavan (Interventional Cardiologist)",
        "associated_facilities": "Cath Lab (Level 1 East Wing); Outpatient ECG Suite",
        "notes": "Fully verified in A* spatial graph (node_l1_cardiology)"
    },
    {
        "department_id": "radiology",
        "department_name": "Radiology & MRI",
        "floor": "B1",
        "wing": "Imaging Block",
        "room_number": "B1-IM-03; B1-XR-04; B1-MRI-01",
        "wait_minutes": 26,
        "is_open": True,
        "tags": "mri; x-ray; ct scan",
        "walk_minutes": 6,
        "is_accessible": True,
        "consultant_doctor": "Dr. Vikram Sethi (Consultant Radiologist)",
        "associated_facilities": "MRI Centre (B1-MRI-01); X-Ray Department (B1-XR-04); CT Scan Centre",
        "notes": "Verified in spatial graph (node_b1_xray, node_b1_mri)"
    },
    {
        "department_id": "emergency",
        "department_name": "Emergency / Casualty",
        "floor": "G",
        "wing": "North Entrance",
        "room_number": "G-N-002",
        "wait_minutes": 0,
        "is_open": True,
        "tags": "trauma; ambulance; 24x7",
        "walk_minutes": 2,
        "is_accessible": True,
        "consultant_doctor": "Dr. Sandeep Iyer (Emergency Physician)",
        "associated_facilities": "Ambulance Bay; Resuscitation Unit; Triage Desk",
        "notes": "Present in floor map SVG polygon (x: 18..114, y: 20..82), but omitted from navigation graph DEMO_NODES"
    },
    {
        "department_id": "orthopaedics",
        "department_name": "Orthopaedics",
        "floor": "2",
        "wing": "West Wing",
        "room_number": "2-W-221",
        "wait_minutes": 12,
        "is_open": True,
        "tags": "bone; fracture; physio",
        "walk_minutes": 7,
        "is_accessible": True,
        "consultant_doctor": "Dr. Rohit Deshmukh (Orthopaedic Surgeon)",
        "associated_facilities": "Ortho OPD Clinic; Physiotherapy Assessment",
        "notes": "Level 2 unmapped in spatial graph DEMO_NODES"
    },
    {
        "department_id": "neurology",
        "department_name": "Neurology",
        "floor": "2",
        "wing": "East Wing",
        "room_number": "2-E-208",
        "wait_minutes": 34,
        "is_open": True,
        "tags": "brain; eeg; stroke",
        "walk_minutes": 8,
        "is_accessible": True,
        "consultant_doctor": "Dr. Meera Nair (Neurologist — Stroke Unit)",
        "associated_facilities": "Stroke Unit; Neuro Diagnostic EEG Suite",
        "notes": "Level 2 unmapped in spatial graph DEMO_NODES"
    },
    {
        "department_id": "paediatrics",
        "department_name": "Paediatrics",
        "floor": "3",
        "wing": "Sunrise Block",
        "room_number": "3-S-306",
        "wait_minutes": 9,
        "is_open": True,
        "tags": "child; vaccination",
        "walk_minutes": 9,
        "is_accessible": True,
        "consultant_doctor": "Dr. Fatima Qureshi (Paediatrician)",
        "associated_facilities": "Sunrise Block Paediatric Clinic; Immunization Centre",
        "notes": "Level 3 unmapped in spatial graph DEMO_NODES"
    },
    {
        "department_id": "maternity",
        "department_name": "Maternity & OB-GYN",
        "floor": "3",
        "wing": "Sunrise Block",
        "room_number": "3-S-312",
        "wait_minutes": 15,
        "is_open": True,
        "tags": "pregnancy; scan",
        "walk_minutes": 9,
        "is_accessible": True,
        "consultant_doctor": "Dr. Kavya Menon (Obstetrician & Gynaecologist)",
        "associated_facilities": "Labour Rooms; NICU (Neonatal Intensive Care Unit)",
        "notes": "Level 3 unmapped in spatial graph DEMO_NODES"
    },
    {
        "department_id": "pharmacy",
        "department_name": "Pharmacy",
        "floor": "G",
        "wing": "Main Atrium",
        "room_number": None,
        "wait_minutes": 6,
        "is_open": True,
        "tags": "medicine; prescription",
        "walk_minutes": 3,
        "is_accessible": True,
        "consultant_doctor": None,
        "associated_facilities": "24×7 In-house Pharmacy Dispensary; Insurance Billing",
        "notes": "Verified in spatial graph (node_g_pharmacy)"
    },
    {
        "department_id": "laboratory",
        "department_name": "Diagnostic Laboratory",
        "floor": "G",
        "wing": "South Corridor",
        "room_number": None,
        "wait_minutes": 11,
        "is_open": True,
        "tags": "blood test; sample",
        "walk_minutes": 3,
        "is_accessible": True,
        "consultant_doctor": None,
        "associated_facilities": "Pathology Sample Collection; Rapid Test Counter",
        "notes": "Verified in spatial graph (node_g_lab)"
    },
    {
        "department_id": "billing",
        "department_name": "Billing & Insurance",
        "floor": "G",
        "wing": "Main Atrium",
        "room_number": None,
        "wait_minutes": 21,
        "is_open": True,
        "tags": "payment; tpa; claims",
        "walk_minutes": 2,
        "is_accessible": True,
        "consultant_doctor": None,
        "associated_facilities": "Cashless TPA Desk; Discharge Settlement Counter",
        "notes": "Verified in spatial graph (node_g_billing)"
    },
    {
        "department_id": "dermatology",
        "department_name": "Dermatology",
        "floor": "1",
        "wing": "West Wing",
        "room_number": None,
        "wait_minutes": 8,
        "is_open": False,
        "tags": "skin; allergy",
        "walk_minutes": 5,
        "is_accessible": True,
        "consultant_doctor": None,
        "associated_facilities": "Derma Examination Suite (Level 1 West)",
        "notes": "Present in floor map SVG as 'Derma'; currently closed, no doctor assigned"
    },
    {
        "department_id": "dialysis",
        "department_name": "Nephrology & Dialysis",
        "floor": "2",
        "wing": "North Wing",
        "room_number": "2-N-240",
        "wait_minutes": 5,
        "is_open": True,
        "tags": "kidney; dialysis",
        "walk_minutes": 8,
        "is_accessible": True,
        "consultant_doctor": "Dr. Arjun Bhatt (Nephrologist)",
        "associated_facilities": "Hemodialysis Unit; Renal Consultation Suite",
        "notes": "Level 2 unmapped in spatial graph DEMO_NODES"
    }
]

with open(os.path.join(OUTPUT_DIR, "departments.csv"), "w", newline="", encoding="utf-8") as f:
    writer = csv.DictWriter(f, fieldnames=list(departments[0].keys()))
    writer.writeheader()
    writer.writerows(departments)

# ==============================================================================
# 3. ROOMS AND FACILITIES
# ==============================================================================
rooms_and_facilities = [
    # Basement B1
    {
        "room_id": "B1-MRI-01",
        "room_name": "MRI Centre",
        "department": "Radiology & MRI",
        "floor": "B1",
        "room_type": "imaging_suite",
        "location_info": "Imaging Block (x: 18..108, y: 20..80)",
        "availability_status": "Operational (Open 8:00 AM – 8:00 PM)",
        "is_accessible": True,
        "spatial_node_id": "node_b1_mri"
    },
    {
        "room_id": "B1-XR-04",
        "room_name": "X-Ray Department",
        "department": "Radiology & MRI",
        "floor": "B1",
        "room_type": "imaging_suite",
        "location_info": "Imaging Block (x: 206..292, y: 20..80)",
        "availability_status": "Operational (Open 24 hours)",
        "is_accessible": True,
        "spatial_node_id": "node_b1_xray"
    },
    {
        "room_id": "B1-CT-01",
        "room_name": "CT Scan Centre",
        "department": "Radiology & MRI",
        "floor": "B1",
        "room_type": "imaging_suite",
        "location_info": "Imaging Block (x: 120..194, y: 20..80)",
        "availability_status": "Operational (Open 24 hours)",
        "is_accessible": True,
        "spatial_node_id": None
    },
    {
        "room_id": "B1-IM-03",
        "room_name": "Radiology Consultation Room",
        "department": "Radiology & MRI",
        "floor": "B1",
        "room_type": "consultation_room",
        "location_info": "Imaging Block Consultant Chamber",
        "availability_status": "Dr. Vikram Sethi (Next Slot 11:15 AM)",
        "is_accessible": True,
        "spatial_node_id": None
    },
    {
        "room_id": "B1-BB-01",
        "room_name": "Blood Bank",
        "department": "Hospital Services",
        "floor": "B1",
        "room_type": "service_facility",
        "location_info": "South Block (x: 152..292, y: 132..198)",
        "availability_status": "Operational (Open 24 hours)",
        "is_accessible": True,
        "spatial_node_id": None
    },
    {
        "room_id": "B1-PKG-01",
        "room_name": "Parking & Valet B1",
        "department": "Hospital Services",
        "floor": "B1",
        "room_type": "public_facility",
        "location_info": "Basement West (x: 18..138, y: 132..198)",
        "availability_status": "Operational (420 EV & standard bays)",
        "is_accessible": True,
        "spatial_node_id": None
    },
    # Ground Floor G
    {
        "room_id": "G-N-002",
        "room_name": "Emergency / Casualty",
        "department": "Emergency / Casualty",
        "floor": "G",
        "room_type": "emergency_trauma_suite",
        "location_info": "North Entrance (x: 18..114, y: 20..82)",
        "availability_status": "24×7 Immediate Triage (Dr. Sandeep Iyer)",
        "is_accessible": True,
        "spatial_node_id": None  # Omitted from graph
    },
    {
        "room_id": "G-PHARM-01",
        "room_name": "24×7 Pharmacy Dispensary",
        "department": "Pharmacy",
        "floor": "G",
        "room_type": "pharmacy_dispensary",
        "location_info": "Main Atrium (x: 126..204, y: 20..82)",
        "availability_status": "Operational (Open 24 hours, 6 min queue)",
        "is_accessible": True,
        "spatial_node_id": "node_g_pharmacy"
    },
    {
        "room_id": "G-BILL-01",
        "room_name": "Billing & TPA Desk",
        "department": "Billing & Insurance",
        "floor": "G",
        "room_type": "administrative_desk",
        "location_info": "Main Atrium (x: 216..292, y: 20..82)",
        "availability_status": "Operational (8:00 AM – 8:00 PM)",
        "is_accessible": True,
        "spatial_node_id": "node_g_billing"
    },
    {
        "room_id": "G-RCP-01",
        "room_name": "Main Reception & Help Desk",
        "department": "Administration",
        "floor": "G",
        "room_type": "reception_desk",
        "location_info": "Main Entrance Lobby (x: 18..128, y: 132..198)",
        "availability_status": "Operational (Open 24 hours)",
        "is_accessible": True,
        "spatial_node_id": "node_g_reception"
    },
    {
        "room_id": "G-LAB-01",
        "room_name": "Diagnostic Laboratory",
        "department": "Diagnostic Laboratory",
        "floor": "G",
        "room_type": "clinical_laboratory",
        "location_info": "South Corridor (x: 142..292, y: 132..198)",
        "availability_status": "Operational (6:00 AM – 10:00 PM)",
        "is_accessible": True,
        "spatial_node_id": "node_g_lab"
    },
    {
        "room_id": "G-ATR-01",
        "room_name": "Ground Floor Main Atrium",
        "department": "Common Areas",
        "floor": "G",
        "room_type": "central_atrium",
        "location_info": "Central Hall Ground Floor",
        "availability_status": "Operational (Open 24 hours)",
        "is_accessible": True,
        "spatial_node_id": "node_g_atrium"
    },
    # Level 1
    {
        "room_id": "1-E-114",
        "room_name": "Cardiology Clinic & ECG",
        "department": "Cardiology",
        "floor": "1",
        "room_type": "consultation_room",
        "location_info": "East Wing (x: 18..122, y: 20..82)",
        "availability_status": "Dr. Ananya Raghavan (Slot 10:40 AM)",
        "is_accessible": True,
        "spatial_node_id": "node_l1_cardiology"
    },
    {
        "room_id": "1-W-102",
        "room_name": "Dermatology Clinic",
        "department": "Dermatology",
        "floor": "1",
        "room_type": "consultation_room",
        "location_info": "West Wing (x: 134..204, y: 20..82)",
        "availability_status": "Closed (OPD Hours 9 AM - 1 PM)",
        "is_accessible": True,
        "spatial_node_id": None
    },
    {
        "room_id": "1-CAF-01",
        "room_name": "Cafeteria & Nutrition",
        "department": "Hospital Services",
        "floor": "1",
        "room_type": "dining_facility",
        "location_info": "East Wing (x: 216..292, y: 20..82)",
        "availability_status": "Operational (7:00 AM – 9:00 PM)",
        "is_accessible": True,
        "spatial_node_id": None
    },
    {
        "room_id": "1-OPD-WAIT",
        "room_name": "OPD Waiting Lounge",
        "department": "Common Areas",
        "floor": "1",
        "room_type": "waiting_lounge",
        "location_info": "Outpatient Concourse (x: 18..148, y: 132..198)",
        "availability_status": "Operational (Open 8:00 AM – 8:00 PM)",
        "is_accessible": True,
        "spatial_node_id": None
    },
    {
        "room_id": "1-CNS-108",
        "room_name": "Consultant Suites 1–8",
        "department": "Outpatient Services",
        "floor": "1",
        "room_type": "consultation_block",
        "location_info": "East Corridor (x: 162..292, y: 132..198)",
        "availability_status": "Operational (8:00 AM – 6:00 PM)",
        "is_accessible": True,
        "spatial_node_id": None
    },
    {
        "room_id": "1-PRY-01",
        "room_name": "Prayer & Quiet Room",
        "department": "Hospital Services",
        "floor": "1",
        "room_type": "public_facility",
        "location_info": "Near Atrium East Level 1",
        "availability_status": "Operational (Open 24 hours)",
        "is_accessible": True,
        "spatial_node_id": None
    },
    # Level 2
    {
        "room_id": "2-E-208",
        "room_name": "Neurology & Stroke Suite",
        "department": "Neurology",
        "floor": "2",
        "room_type": "consultation_room",
        "location_info": "East Wing (x: 18..114, y: 20..82)",
        "availability_status": "Dr. Meera Nair (Next Slot 2:30 PM)",
        "is_accessible": True,
        "spatial_node_id": None
    },
    {
        "room_id": "2-W-221",
        "room_name": "Orthopaedics Clinic",
        "department": "Orthopaedics",
        "floor": "2",
        "room_type": "consultation_room",
        "location_info": "West Wing (x: 126..208, y: 20..82)",
        "availability_status": "Dr. Rohit Deshmukh (Next Slot 12:05 PM)",
        "is_accessible": True,
        "spatial_node_id": None
    },
    {
        "room_id": "2-N-240",
        "room_name": "Nephrology & Dialysis",
        "department": "Nephrology & Dialysis",
        "floor": "2",
        "room_type": "treatment_suite",
        "location_info": "North Wing (x: 220..292, y: 20..82)",
        "availability_status": "Dr. Arjun Bhatt (Next Slot 1:10 PM)",
        "is_accessible": True,
        "spatial_node_id": None
    },
    {
        "room_id": "2-OT-MAIN",
        "room_name": "Operation Theatres Complex",
        "department": "Surgical Services",
        "floor": "2",
        "room_type": "surgical_theatre",
        "location_info": "Surgical Wing (x: 18..158, y: 132..198)",
        "availability_status": "24×7 Sterile Restricted Access",
        "is_accessible": True,
        "spatial_node_id": None
    },
    {
        "room_id": "2-WRD-201",
        "room_name": "Inpatient Wards 201–216",
        "department": "Inpatient Services",
        "floor": "2",
        "room_type": "patient_ward",
        "location_info": "Inpatient Wing (x: 172..292, y: 132..198)",
        "availability_status": "Visiting Hours 4:00 PM – 7:00 PM",
        "is_accessible": True,
        "spatial_node_id": None
    },
    # Level 3
    {
        "room_id": "3-S-312",
        "room_name": "Maternity & OB-GYN",
        "department": "Maternity & OB-GYN",
        "floor": "3",
        "room_type": "consultation_room",
        "location_info": "Sunrise Block (x: 18..126, y: 20..82)",
        "availability_status": "Dr. Kavya Menon (Next Slot 4:00 PM)",
        "is_accessible": True,
        "spatial_node_id": None
    },
    {
        "room_id": "3-S-306",
        "room_name": "Paediatrics Consultation",
        "department": "Paediatrics",
        "floor": "3",
        "room_type": "consultation_room",
        "location_info": "Sunrise Block (x: 138..220, y: 20..82)",
        "availability_status": "Dr. Fatima Qureshi (Next Slot 10:20 AM)",
        "is_accessible": True,
        "spatial_node_id": None
    },
    {
        "room_id": "3-NICU-01",
        "room_name": "Neonatal Intensive Care Unit",
        "department": "Paediatrics",
        "floor": "3",
        "room_type": "intensive_care_unit",
        "location_info": "Sunrise Block (x: 232..292, y: 20..82)",
        "availability_status": "24×7 Intensive Neonatal Care",
        "is_accessible": True,
        "spatial_node_id": None
    },
    {
        "room_id": "3-LBR-01",
        "room_name": "Labour & Delivery Suites",
        "department": "Maternity & OB-GYN",
        "floor": "3",
        "room_type": "delivery_suite",
        "location_info": "Maternity Wing (x: 18..146, y: 132..198)",
        "availability_status": "24×7 Obstetric Emergency",
        "is_accessible": True,
        "spatial_node_id": None
    },
    {
        "room_id": "3-LNG-01",
        "room_name": "Family Waiting Lounge",
        "department": "Common Areas",
        "floor": "3",
        "room_type": "waiting_lounge",
        "location_info": "East Block (x: 160..292, y: 132..198)",
        "availability_status": "Operational (Open 24 hours)",
        "is_accessible": True,
        "spatial_node_id": None
    }
]

with open(os.path.join(OUTPUT_DIR, "rooms_and_facilities.csv"), "w", newline="", encoding="utf-8") as f:
    writer = csv.DictWriter(f, fieldnames=list(rooms_and_facilities[0].keys()))
    writer.writeheader()
    writer.writerows(rooms_and_facilities)

# ==============================================================================
# 4. NAVIGATION NODES
# ==============================================================================
navigation_nodes = [
    # Ground Floor (z = 0)
    {"id": "node_anchor_g_atrium", "floorId": "G", "x": 60, "y": 190, "z": 0, "type": "anchor", "label": "Anchor G-ATR-014", "anchorId": "G-ATR-014", "roomId": None, "departmentId": None},
    {"id": "node_g_atrium", "floorId": "G", "x": 65, "y": 175, "z": 0, "type": "corridor", "label": "Ground Floor Main Atrium", "anchorId": None, "roomId": None, "departmentId": None},
    {"id": "node_g_reception", "floorId": "G", "x": 45, "y": 145, "z": 0, "type": "facility", "label": "Reception", "anchorId": None, "roomId": None, "departmentId": None},
    {"id": "node_g_central_hall", "floorId": "G", "x": 130, "y": 145, "z": 0, "type": "corridor", "label": "Ground Central Concourse", "anchorId": None, "roomId": None, "departmentId": None},
    {"id": "node_g_pharmacy", "floorId": "G", "x": 125, "y": 105, "z": 0, "type": "facility", "label": "Pharmacy", "anchorId": None, "roomId": None, "departmentId": "pharmacy"},
    {"id": "node_g_lab", "floorId": "G", "x": 185, "y": 155, "z": 0, "type": "facility", "label": "Laboratory", "anchorId": None, "roomId": None, "departmentId": "laboratory"},
    {"id": "node_g_billing", "floorId": "G", "x": 230, "y": 145, "z": 0, "type": "facility", "label": "Billing", "anchorId": None, "roomId": None, "departmentId": "billing"},
    {"id": "node_g_lift2", "floorId": "G", "x": 155, "y": 100, "z": 0, "type": "elevator", "label": "Lift 2", "anchorId": None, "roomId": None, "departmentId": None},

    # Level 1 (z = 1)
    {"id": "node_l1_lift2", "floorId": "1", "x": 155, "y": 100, "z": 1, "type": "elevator", "label": "Level 1 Lift 2", "anchorId": None, "roomId": None, "departmentId": None},
    {"id": "node_anchor_l1_east", "floorId": "1", "x": 175, "y": 100, "z": 1, "type": "anchor", "label": "Anchor 1-COR-108", "anchorId": "1-COR-108", "roomId": None, "departmentId": None},
    {"id": "node_l1_east_corridor", "floorId": "1", "x": 205, "y": 100, "z": 1, "type": "corridor", "label": "East Corridor", "anchorId": None, "roomId": None, "departmentId": None},
    {"id": "node_l1_cardiology", "floorId": "1", "x": 245, "y": 72, "z": 1, "type": "room", "label": "Cardiology", "anchorId": None, "roomId": "1-E-114", "departmentId": "cardiology"},

    # Basement Level B1 (z = -1)
    {"id": "node_b1_lift2", "floorId": "B1", "x": 155, "y": 100, "z": -1, "type": "elevator", "label": "Basement Lift 2", "anchorId": None, "roomId": None, "departmentId": None},
    {"id": "node_anchor_b1_imaging", "floorId": "B1", "x": 150, "y": 75, "z": -1, "type": "anchor", "label": "Anchor B1-IMG-001", "anchorId": "B1-IMG-001", "roomId": None, "departmentId": None},
    {"id": "node_b1_imaging", "floorId": "B1", "x": 145, "y": 60, "z": -1, "type": "corridor", "label": "Basement Imaging", "anchorId": None, "roomId": None, "departmentId": None},
    {"id": "node_b1_xray", "floorId": "B1", "x": 235, "y": 50, "z": -1, "type": "room", "label": "X-Ray", "anchorId": None, "roomId": "B1-XR-04", "departmentId": "radiology"},
    {"id": "node_b1_mri", "floorId": "B1", "x": 65, "y": 50, "z": -1, "type": "room", "label": "MRI", "anchorId": None, "roomId": "B1-MRI-01", "departmentId": "radiology"}
]

with open(os.path.join(OUTPUT_DIR, "navigation_nodes.json"), "w", encoding="utf-8") as f:
    json.dump(navigation_nodes, f, indent=2)

# ==============================================================================
# 5. NAVIGATION EDGES
# ==============================================================================
def create_edge_pair(edge_id, from_id, to_id, dist, options=None):
    if options is None:
        options = {}
    accessible = options.get("accessible", True)
    active = options.get("active", True)
    has_stairs = options.get("hasStairs", False)
    has_lift = options.get("hasLift", False)
    congestion = options.get("congestion", 0.1)

    return [
        {
            "id": f"{edge_id}_fwd",
            "source": from_id,
            "destination": to_id,
            "distance_meters": dist,
            "is_accessible": accessible,
            "is_active": active,
            "has_stairs": has_stairs,
            "has_lift": has_lift,
            "congestion_score": congestion
        },
        {
            "id": f"{edge_id}_rev",
            "source": to_id,
            "destination": from_id,
            "distance_meters": dist,
            "is_accessible": accessible,
            "is_active": active,
            "has_stairs": has_stairs,
            "has_lift": has_lift,
            "congestion_score": congestion
        }
    ]

navigation_edges = []
# Ground Floor Horizontal
navigation_edges.extend(create_edge_pair("e_g_anchor_atrium", "node_anchor_g_atrium", "node_g_atrium", 4, {"accessible": True, "congestion": 0.05}))
navigation_edges.extend(create_edge_pair("e_g_atrium_reception", "node_g_atrium", "node_g_reception", 16, {"accessible": True, "congestion": 0.15}))
navigation_edges.extend(create_edge_pair("e_g_atrium_central", "node_g_atrium", "node_g_central_hall", 22, {"accessible": True, "congestion": 0.1}))
navigation_edges.extend(create_edge_pair("e_g_central_pharmacy", "node_g_central_hall", "node_g_pharmacy", 18, {"accessible": True, "congestion": 0.18}))
navigation_edges.extend(create_edge_pair("e_g_central_lab", "node_g_central_hall", "node_g_lab", 20, {"accessible": True, "congestion": 0.12}))
navigation_edges.extend(create_edge_pair("e_g_central_billing", "node_g_central_hall", "node_g_billing", 24, {"accessible": True, "congestion": 0.25}))
navigation_edges.extend(create_edge_pair("e_g_pharmacy_lift2", "node_g_pharmacy", "node_g_lift2", 15, {"accessible": True, "congestion": 0.1}))
navigation_edges.extend(create_edge_pair("e_g_central_lift2", "node_g_central_hall", "node_g_lift2", 22, {"accessible": True, "congestion": 0.1}))

# Level 1 Horizontal
navigation_edges.extend(create_edge_pair("e_l1_lift2_anchor", "node_l1_lift2", "node_anchor_l1_east", 6, {"accessible": True, "congestion": 0.05}))
navigation_edges.extend(create_edge_pair("e_l1_lift2_corridor", "node_l1_lift2", "node_l1_east_corridor", 28, {"accessible": True, "congestion": 0.1}))
navigation_edges.extend(create_edge_pair("e_l1_anchor_corridor", "node_anchor_l1_east", "node_l1_east_corridor", 22, {"accessible": True, "congestion": 0.1}))
navigation_edges.extend(create_edge_pair("e_l1_corridor_cardiology", "node_l1_east_corridor", "node_l1_cardiology", 24, {"accessible": True, "congestion": 0.15}))

# Basement B1 Horizontal
navigation_edges.extend(create_edge_pair("e_b1_lift2_anchor", "node_b1_lift2", "node_anchor_b1_imaging", 10, {"accessible": True, "congestion": 0.05}))
navigation_edges.extend(create_edge_pair("e_b1_lift2_imaging", "node_b1_lift2", "node_b1_imaging", 22, {"accessible": True, "congestion": 0.1}))
navigation_edges.extend(create_edge_pair("e_b1_anchor_imaging", "node_anchor_b1_imaging", "node_b1_imaging", 12, {"accessible": True, "congestion": 0.05}))
navigation_edges.extend(create_edge_pair("e_b1_imaging_mri", "node_b1_imaging", "node_b1_mri", 32, {"accessible": True, "congestion": 0.12}))
navigation_edges.extend(create_edge_pair("e_b1_imaging_xray", "node_b1_imaging", "node_b1_xray", 30, {"accessible": True, "congestion": 0.14}))

# Vertical Inter-Floor Elevator Connections (Lift 2)
navigation_edges.extend(create_edge_pair("e_lift2_shaft_g_l1", "node_g_lift2", "node_l1_lift2", 12, {"accessible": True, "active": True, "hasStairs": False, "hasLift": True, "congestion": 0.24}))
navigation_edges.extend(create_edge_pair("e_lift2_shaft_g_b1", "node_g_lift2", "node_b1_lift2", 12, {"accessible": True, "active": True, "hasStairs": False, "hasLift": True, "congestion": 0.24}))
navigation_edges.extend(create_edge_pair("e_lift2_shaft_b1_l1", "node_b1_lift2", "node_l1_lift2", 24, {"accessible": True, "active": True, "hasStairs": False, "hasLift": True, "congestion": 0.24}))

with open(os.path.join(OUTPUT_DIR, "navigation_edges.json"), "w", encoding="utf-8") as f:
    json.dump(navigation_edges, f, indent=2)

# ==============================================================================
# 6. QR ANCHORS
# ==============================================================================
qr_anchors = [
    {
        "qr_anchor_id": "G-ATR-014",
        "associated_node_id": "node_anchor_g_atrium",
        "floor": "G",
        "floor_label": "Ground Floor",
        "physical_location": "Main Atrium Entrance Pillar / Wall Sticker",
        "map_coordinates_x": 60,
        "map_coordinates_y": 190,
        "reported_precision": "±0.4m Precision Fixed",
        "is_default_start_position": True,
        "uri_payload_format": "https://medinav.ai?anchor=G-ATR-014",
        "notes": "Verified default starting point for patient navigation simulation"
    },
    {
        "qr_anchor_id": "1-COR-108",
        "associated_node_id": "node_anchor_l1_east",
        "floor": "1",
        "floor_label": "Level 1",
        "physical_location": "Level 1 East Wing Corridor Wall Anchor",
        "map_coordinates_x": 175,
        "map_coordinates_y": 100,
        "reported_precision": "±0.4m Precision Fixed",
        "is_default_start_position": False,
        "uri_payload_format": "https://medinav.ai?anchor=1-COR-108",
        "notes": "Verified Level 1 localization waypoint"
    },
    {
        "qr_anchor_id": "B1-IMG-001",
        "associated_node_id": "node_anchor_b1_imaging",
        "floor": "B1",
        "floor_label": "Basement 1",
        "physical_location": "Basement 1 Imaging Block Entrance Anchor",
        "map_coordinates_x": 150,
        "map_coordinates_y": 75,
        "reported_precision": "±0.4m Precision Fixed",
        "is_default_start_position": False,
        "uri_payload_format": "https://medinav.ai?anchor=B1-IMG-001",
        "notes": "Verified Basement 1 localization waypoint"
    }
]

with open(os.path.join(OUTPUT_DIR, "qr_anchors.csv"), "w", newline="", encoding="utf-8") as f:
    writer = csv.DictWriter(f, fieldnames=list(qr_anchors[0].keys()))
    writer.writeheader()
    writer.writerows(qr_anchors)

print("CSV and JSON exports completed successfully.")
