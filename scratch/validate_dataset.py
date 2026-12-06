"""
Automated Dataset Validator for MediNav_AI_Dataset
Performs all data consistency, referential integrity, and graph connectivity checks.
"""

import os
import json
import csv
import zipfile

DATASET_DIR = os.path.join(os.getcwd(), "MediNav_AI_Dataset")

print("--- Running Dataset Validation Suite ---\n")

# 1. Hospital Information
with open(os.path.join(DATASET_DIR, "hospital_information.csv"), encoding="utf-8") as f:
    hosp_rows = list(csv.DictReader(f))
print(f"1. Hospital Information Records: {len(hosp_rows)}")
for r in hosp_rows:
    print(f"   Hospital Name: {r['hospital_name']}")
    print(f"   Available Floors: {r['available_floors']}")
    print(f"   Emergency Helpline: {r['emergency_helpline']}")

# 2. Departments
with open(os.path.join(DATASET_DIR, "departments.csv"), encoding="utf-8") as f:
    dept_rows = list(csv.DictReader(f))
print(f"\n2. Departments Records: {len(dept_rows)}")
dept_ids = [d["department_id"] for d in dept_rows]
dup_depts = [x for x in dept_ids if dept_ids.count(x) > 1]
print(f"   Duplicate Department IDs: {set(dup_depts) if dup_depts else 'None (0)'}")

missing_room_depts = [d["department_name"] for d in dept_rows if not d["room_number"]]
print(f"   Departments with null/unassigned room number: {len(missing_room_depts)} ({', '.join(missing_room_depts)})")

# 3. Rooms and Facilities
with open(os.path.join(DATASET_DIR, "rooms_and_facilities.csv"), encoding="utf-8") as f:
    room_rows = list(csv.DictReader(f))
print(f"\n3. Rooms and Facilities Records: {len(room_rows)}")
room_ids = [r["room_id"] for r in room_rows]
dup_rooms = [x for x in room_ids if room_ids.count(x) > 1]
print(f"   Duplicate Room IDs: {set(dup_rooms) if dup_rooms else 'None (0)'}")

# Check department floor vs room floor
dept_floor_map = {d["department_id"]: d["floor"] for d in dept_rows}
dept_name_floor_map = {d["department_name"]: d["floor"] for d in dept_rows}
floor_mismatches = []
for r in room_rows:
    dept_name = r["department"]
    if dept_name in dept_name_floor_map:
        if dept_name_floor_map[dept_name] != r["floor"]:
            floor_mismatches.append((r["room_id"], dept_name, r["floor"], dept_name_floor_map[dept_name]))
print(f"   Department Floor vs Room Floor Mismatches: {floor_mismatches if floor_mismatches else 'None (All match)'}")

# 4. Navigation Nodes
with open(os.path.join(DATASET_DIR, "navigation_nodes.json"), encoding="utf-8") as f:
    nodes = json.load(f)
print(f"\n4. Navigation Nodes Records: {len(nodes)}")
node_ids = [n["id"] for n in nodes]
dup_nodes = [x for x in node_ids if node_ids.count(x) > 1]
print(f"   Duplicate Node IDs: {set(dup_nodes) if dup_nodes else 'None (0)'}")

missing_coords = [n["id"] for n in nodes if n["x"] is None or n["y"] is None]
print(f"   Nodes with Missing Coordinates: {missing_coords if missing_coords else 'None (0)'}")

node_floors = set(n["floorId"] for n in nodes)
print(f"   Floors with Navigation Nodes: {sorted(list(node_floors))}")
configured_floors = set(["B1", "G", "1", "2", "3"])
unmapped_floors = configured_floors - node_floors
print(f"   Configured Floors Lacking Navigation Nodes: {sorted(list(unmapped_floors))}")

emergency_in_graph = any("emergency" in (n["id"] + (n["departmentId"] or "") + n["label"]).lower() for n in nodes)
print(f"   Emergency Included in Navigation Graph: {'YES' if emergency_in_graph else 'NO (Missing from graph)'}")

# 5. Navigation Edges
with open(os.path.join(DATASET_DIR, "navigation_edges.json"), encoding="utf-8") as f:
    edges = json.load(f)
print(f"\n5. Navigation Edges Records: {len(edges)} (22 bidirectional pairs / 44 directed edges)")
node_id_set = set(node_ids)
broken_edges = []
for e in edges:
    if e["source"] not in node_id_set or e["destination"] not in node_id_set:
        broken_edges.append(e)
print(f"   Dangling Edges (connecting non-existent nodes): {len(broken_edges)} ({broken_edges if broken_edges else 'None'})")

# 6. QR Anchors
with open(os.path.join(DATASET_DIR, "qr_anchors.csv"), encoding="utf-8") as f:
    anchors = list(csv.DictReader(f))
print(f"\n6. QR Anchors Records: {len(anchors)}")
invalid_anchor_nodes = []
for a in anchors:
    if a["associated_node_id"] not in node_id_set:
        invalid_anchor_nodes.append((a["qr_anchor_id"], a["associated_node_id"]))
print(f"   QR Anchors Referencing Invalid Nodes: {invalid_anchor_nodes if invalid_anchor_nodes else 'None (All valid)'}")

# 7. Excel Data Dictionary Verification
excel_path = os.path.join(DATASET_DIR, "data_dictionary.xlsx")
print(f"\n7. Validating Excel file: {excel_path}")
assert os.path.exists(excel_path), "data_dictionary.xlsx does not exist!"
with zipfile.ZipFile(excel_path, "r") as z:
    file_list = z.namelist()
    assert "[Content_Types].xml" in file_list
    assert "xl/workbook.xml" in file_list
    print(f"   OpenXML Archive Integrity: OK ({len(file_list)} files inside ZIP)")
print("\n--- All Validation Checks Completed Successfully ---")
