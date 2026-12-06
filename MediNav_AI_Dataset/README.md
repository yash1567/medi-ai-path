# MediNav AI: Hospital Infrastructure, Semantic Directory & Indoor Navigation Dataset

**Project Name:** MediNav AI — Intelligent Agentic AI-Based Indoor Hospital Navigation and Assistance System  
**Dataset Version:** 1.0.0 (Faculty Evaluation Release)  
**Extraction Date:** November 2, 2026  
**Curator / Engine:** MediNav AI Core Engineering Team  
**Evaluation Target:** Academic Faculty Committee Assessment  

---

> [!IMPORTANT]
> ### Official Dataset Declaration & Academic Scope
> Our MediNav AI project uses a structured demonstration dataset derived directly from the application's source code.
> 
> * **Dataset Contents:** The dataset contains hospital information, 12 departments, 27 rooms and facilities, 18 navigation nodes, 44 directed navigation edges, and 3 registered QR anchors.
> * **Graph Modeling:** The navigation nodes represent locations on our SVG floor maps, while the edges represent predefined connections between those locations with configured distances and accessibility attributes.
> * **Documentation:** A dedicated OpenXML data dictionary (`data_dictionary.xlsx`) explicitly details all fields, data types, and source code references.
> * **Real-World Scope:** We have not used an official hospital dataset because obtaining actual indoor floor plans and navigation information requires institutional authorization and clinical administrative cooperation.
> * **Evaluation Objective:** The current dataset is engineered to demonstrate, benchmark, and mathematically verify the A* indoor navigation algorithm, multi-floor transitions, and QR localization logic. Real-world validation using authorized hospital floor plans and physically measured distances is part of future production development.

---

## 1. Project Introduction

**MediNav AI** is an intelligent indoor hospital navigation and wayfinding assistance platform designed to solve the complexity of large clinical campuses. The system combines:
* A topological spatial graph with **A\* shortest-path routing**.
* **Step-free accessibility heuristics** (wheelchair-friendly corridors, elevator prioritization, and stair avoidance).
* Turn-by-turn route instruction synthesis with relative turn bearings.
* QR-code-based visual-inertial indoor positioning.
* A hospital directory index spanning departments, consultant physicians, operating facilities, and clinical services.

---

## 2. Purpose of the Dataset

This dataset provides an authoritative, structured export of all hospital entities, spatial topology, indoor map waypoints, and clinical directory records embedded within the MediNav AI application. 

It serves as:
1. **The Ground-Truth Evaluation Base:** Enables faculty and academic evaluators to verify the mathematical and architectural consistency of the navigation system against its source code implementation.
2. **Knowledge Graph & RAG Foundation:** Represents the tabular and topological dataset used to drive semantic entity search, pathfinding queries, and assistant reasoning.
3. **Auditing & Verification Reference:** Documents existing hospital assets, identifying exactly what is fully connected, what is partially mapped, and what remains to be mapped.

---

## 3. Dataset Folder Structure

The dataset is located in the project root under `MediNav_AI_Dataset/`:

```
MediNav_AI_Dataset/
├── README.md                   # Complete dataset documentation, metrics & audit findings
├── hospital_information.csv    # Campus overview, facility naming, floors & helpline
├── departments.csv             # 12 medical departments, wings, wait times & accessibility
├── rooms_and_facilities.csv    # 27 physical rooms & hospital facilities (navigation-focused)
├── navigation_nodes.json       # 18 spatial graph vertices (x, y, z canvas coordinates)
├── navigation_edges.json       # 44 directed edges (22 bidirectional pairs) with weights & flags
├── qr_anchors.csv              # 3 physical QR positioning anchors with canvas coordinates
└── data_dictionary.xlsx        # 6-sheet OpenXML data dictionary defining every field & type
```

> [!NOTE]
> Doctor records are intentionally separated from this core navigation dataset to maintain strict focus on spatial wayfinding. Doctor-only consultation room references (such as `B1-IM-03`) that lack physical SVG floor map polygons are excluded.

---

## 4. Description of Dataset Files

### 1. `hospital_information.csv`
Contains institutional-level metadata regarding the hospital campus, operational floor configurations, and emergency dispatch contact channels.
* **Demonstration Facility Name:** "Apollo Metro Institute" / "Apollo Metro Institute of Medical Sciences" is a fictional demonstration facility configured specifically for MediNav AI system evaluation.
* **Emergency Helpline:** The value `108` is a configured demonstration dial string (from `src/routes/emergency.tsx`).
* **Physical Address:** Street address, city, and jurisdiction are absent from the project source code. The fields `address`, `city`, and `state_country` are faithfully preserved as empty values (`null`). No real-world physical address is claimed or fabricated.
* **Primary Key:** `hospital_name`
* **Format:** RFC 4180 CSV, UTF-8 encoded.

### 2. `departments.csv`
Contains the complete registry of hospital clinical and administrative departments, including assigned floor levels, building wings, estimated wait times, search tags, walking durations from the main atrium, and assigned consultant physicians.
* **Preserved Missing Room Numbers:** Four departments operate without explicit room numbers in the source code (`pharmacy`, `laboratory`, `billing`, and `dermatology`). These are preserved as empty string values in `room_number` rather than fabricating artificial chamber codes.
* **Primary Key:** `department_id`
* **Foreign Keys:** `floor` $\rightarrow$ `hospital_information.available_floors`

### 3. `rooms_and_facilities.csv`
Catalogues all individual consultation chambers, diagnostic imaging suites, emergency bays, outpatient lounges, surgical blocks, and public hospital support desks across all 5 campus floors.
* **Primary Key:** `room_id`
* **Foreign Keys:** `floor` $\rightarrow$ `hospital_information.available_floors`, `department` $\rightarrow$ `departments.department_name`, `spatial_node_id` $\rightarrow$ `navigation_nodes.id`

### 4. `navigation_nodes.json`
Exports the topological graph vertices ($V$) utilized by the A\* pathfinding engine. Each node includes Cartesian SVG canvas coordinates $(x, y)$, vertical elevation index ($z$), vertex classification type, human-readable labels, and associated department or room bindings.
* **Primary Key:** `id`
* **Format:** Standard JSON array of objects.

### 5. `navigation_edges.json`
Exports the walkable corridor segments and inter-floor elevator shafts ($E$) connecting graph vertices. Contains configured demonstration walking distances, wheelchair accessibility compliance flags, maintenance status, stair/lift indicators, and dynamic pedestrian congestion penalties.
* **Primary Key:** `id`
* **Foreign Keys:** `source` $\rightarrow$ `navigation_nodes.id`, `destination` $\rightarrow$ `navigation_nodes.id`

### 6. `qr_anchors.csv`
Details the physical indoor localization anchors installed on walls and pillars across the campus. Maps visual QR matrix identifiers directly to topological graph nodes, providing starting coordinates for simulated patient journeys.
* **Primary Key:** `qr_anchor_id`
* **Foreign Keys:** `associated_node_id` $\rightarrow$ `navigation_nodes.id`

### 7. `data_dictionary.xlsx`
A comprehensive, multi-sheet workbook documenting technical schemas for all 6 datasets. Contains separate sheets for:
1. `Hospital Information`
2. `Departments`
3. `Rooms and Facilities`
4. `Navigation Nodes`
5. `Navigation Edges`
6. `QR Anchors`

Each sheet defines: `Field Name`, `Data Type`, `Description`, `Example Value`, `Is Mandatory`, and `Source File`.

---

## 5. Statistical Summary & Record Counts

| Dataset Entity | Record Count | Notes |
|---|---|---|
| **Hospital Facility Overview** | **1 record** | Apollo Metro Institute of Medical Sciences (Demonstration Facility) |
| **Configured Departments** | **12 departments** | Cardiology, Radiology, Emergency, Ortho, Neuro, etc. |
| **Rooms and Facilities** | **27 rooms/facilities** | Physical floor plan areas only — B1 (5), G (5), L1 (6), L2 (5), L3 (6); doctor records excluded; Emergency `G-N-002` mapped to `node_g_emergency` |
| **Navigation Graph Nodes ($V$)** | **18 nodes** | Ground (9), Level 1 (4), Basement B1 (5) |
| **Navigation Graph Edges ($E$)** | **44 directed edges** | 22 bidirectional pairs (19 horizontal, 3 vertical lift pairs) |
| **Physical QR Anchors** | **3 anchors** | Ground Atrium (`G-ATR-014`), Level 1 East (`1-COR-108`), Basement Imaging (`B1-IMG-001`) |
| **Configured Building Levels** | **5 floors** | B1, G, 1, 2, 3 |
| **Active Navigable Floors** | **3 floors** | B1, G, 1 (mapped in graph; Levels 2 and 3 unmapped) |

---

## 6. Available Floors Breakdown

| Floor ID | Short Label | Full Architectural Title | Graph Node Count | Walkable Edges | Floor Map Representation |
|---|---|---|---|---|---|
| **B1** | `B1` | Basement — Imaging & Parking | 5 nodes | 10 directed edges | SVG Polygons & Active A\* Path |
| **G** | `G` | Ground — Reception & Emergency | 9 nodes | 20 directed edges | SVG Polygons & Active A\* Path |
| **1** | `1` | Level 1 — Outpatient Clinics | 4 nodes | 8 directed edges | SVG Polygons & Active A\* Path |
| **2** | `2` | Level 2 — Surgery & Wards | **0 nodes** | **0 edges** | SVG Room Polygons Only (Unmapped in Graph) |
| **3** | `3` | Level 3 — Maternity & Paediatrics | **0 nodes** | **0 edges** | SVG Room Polygons Only (Unmapped in Graph) |

*(Note: Vertical elevator shaft connections account for 6 directed edges connecting Ground, Level 1, and Basement B1 via Lift 2).*

---

## 7. Data Extraction Methodology

All records in this dataset were extracted deterministically from the production codebase using strict non-destructive static analysis:
1. **Hospital & Clinical Entities:** Extracted from `src/lib/hospital-data.ts` (`FLOORS`, `DEPARTMENTS`, `DOCTORS`, `SERVICES`, `FACILITIES`, `HOSPITAL_STATUS`).
2. **Topological Spatial Graph:** Parsed from `src/lib/navigation/graph.ts` (`DEMO_NODES`, `DEMO_EDGES`, `createEdgePair()`).
3. **Floor Map Geometries:** Extracted from `src/components/floor-map.tsx` (`ROOMS`, `ORIGIN`, SVG `<rect>` corridor bounds).
4. **Localization & State Binding:** Extracted from `src/lib/app-state.tsx` (`DEFAULT_CURRENT_LOCATION`) and `src/routes/scan.tsx`.
5. **Brand & Emergency Protocols:** Extracted from `src/routes/index.tsx` and `src/routes/emergency.tsx`.

No fictional entities or real-world hospital names outside the codebase were introduced.

---

## 8. Missing, Incomplete, or Inconsistent Information

In accordance with strict evaluation guidelines, the following data realities and gaps are formally disclosed:

1. **Emergency Department Graph Integration (RESOLVED):**
   * **Initial Audit Finding:** The Emergency department was configured in `hospital-data.ts` (`id: "emergency"`, room `G-N-002`, floor `"G"`), and rendered on the Ground Floor map canvas (`{ x: 18, y: 20, w: 96, h: 62, label: "Emergency" }`), but was initially omitted from `DEMO_NODES` in `src/lib/navigation/graph.ts`.
   * **Current State:** Fully resolved. `node_g_emergency` has been integrated into `DEMO_NODES` and connected via bidirectional edges to Reception (`node_g_reception`, 28m) and Pharmacy (`node_g_pharmacy`, 24m). A* successfully routes to Emergency from any campus location.
2. **Departments Lacking Room Numbers:**
   * Four departments in `departments.csv` do not have explicit room numbers assigned in source code:
     * `pharmacy` (Operates as open dispensary counter in Main Atrium)
     * `laboratory` (Operates as walk-in specimen collection counter)
     * `billing` (Operates as administrative counter in Main Atrium)
     * `dermatology` (Marked closed; labelled "Derma" on Level 1 map, but lacks an assigned room ID)
3. **Upper Floor Spatial Graph Omission (Levels 2 & 3):**
   * While departments on Level 2 (Orthopaedics, Neurology, Dialysis) and Level 3 (Paediatrics, Maternity) are registered in `hospital-data.ts` and mapped with SVG room blocks in `floor-map.tsx`, **zero topological navigation nodes or edges exist for Levels 2 and 3** in `graph.ts`. They are intentionally documented and handled as unmapped destination levels.
4. **Physical Campus Address:**
   * The hospital is termed *"Apollo Metro Institute"* / *"Apollo Metro Institute of Medical Sciences"*, but no postal street address, city, or geographical GPS coordinates exist in source code. `address`, `city`, and `state_country` are correctly recorded as `null`.

---

## 9. Simulated vs. Synthetic vs. Source-Derived Records

To guarantee academic integrity, data records are classified by their implementation reality:

| Record Classification | Applicable Dataset Records | Explanation |
|---|---|---|
| **Source-Derived (Verified)** | `navigation_nodes.json`, `navigation_edges.json`, `departments.csv`, `qr_anchors.csv` | Represents real, active TypeScript objects compiled and executed by the A\* pathfinding engine, router, and QR resolver. |
| **Synthetic / Mock (Demo Data)** | `wait_minutes`, `walk_minutes`, `congestion_score`, `doctor ratings` | Pre-configured realistic values mirroring the planned Cloud Firestore data models. |
| **Simulated vs. Real Interfaces** | QR Scanner (`/scan`), Voice Input (`/assistant`) | In `/scan`, genuine real-time camera scanning via `html5-qrcode` is implemented alongside manual anchor code input fallback. Voice input currently uses an interface simulation. |

---

## 10. Dataset Nature & Limitations

> [!IMPORTANT]
> **Nature of Dataset:** This dataset is a structured demonstration dataset derived directly from the MediNav AI software implementation. It is **not** an official municipal hospital dataset or a physically surveyed architectural blueprint. No physical measurements or coordinates outside the application source code have been invented.

1. **Coordinate Scale & Dimensionless Canvas Space:**
   * **No Verified Physical Scale:** There is no uniform, physically surveyed metre-per-unit scale factor in the MediNav codebase.
   * **Dimensionless SVG Canvas:** Graph node coordinates $(x, y)$ are purely dimensionless coordinate points within the $310 \times 220$ layout viewBox of `src/components/floor-map.tsx`.
   * **Configured Demonstration Edge Distances:** Graph edge distances (`distance` in `graph.ts`, `distance_meters` in `navigation_edges.json`) are configured demonstration values assigned directly to edges, rather than measured physical corridor distances.
   * **Admissibility Heuristic Factor (0.2):** In `src/lib/navigation/pathfinding.ts`, the constant `METERS_PER_COORDINATE_UNIT = 0.2` is an internal algorithmic lower-bound multiplier chosen conservatively so that the 3D Euclidean heuristic never overestimates actual edge weights ($h(n) \le h^*(n)$). Similarly, earlier informal documentation references to $\approx 0.3\text{ m/unit}$ were rough empirical ratios observed across select corridor segments. Neither value represents a physically surveyed architectural scale.
2. **Elevator Vertical Shaft Coverage:** Lift 2 is the sole active vertical transfer shaft mapped between B1, G, and 1. Lifts 1, 3, 4, and 5 exist in the textual status roster (`HOSPITAL_STATUS`), but lack geometric graph vertices.
3. **Doctor Records:** Doctor directory information is kept separate from this core navigation dataset to maintain strict focus on spatial wayfinding.
4. **Static Snapshot:** This dataset reflects the local code baseline prior to live Cloud Firestore seeding.

---

## 11. Verification Checklist

- [x] 0 duplicate node IDs
- [x] 0 duplicate department IDs
- [x] 0 duplicate room IDs
- [x] 0 dangling navigation edges (all sources and destinations resolve)
- [x] 100% of nodes possess valid Cartesian coordinates $(x, y, z)$
- [x] 100% of room floors match their respective parent department floors
- [x] All 3 QR anchors reference valid existing navigation nodes
- [x] All CSV files conform to RFC 4180
- [x] All JSON files validate against strict JSON syntax
- [x] `data_dictionary.xlsx` conforms to ECMA-376 OpenXML spreadsheet standards
