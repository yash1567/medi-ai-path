"""
Regenerates data_dictionary.xlsx with updated Rooms and Facilities sheet
(availability_status description updated — no longer references doctor names).
"""

import os
import zipfile
import xml.sax.saxutils as saxutils

OUTPUT_FILE = os.path.join(os.getcwd(), "MediNav_AI_Dataset", "data_dictionary.xlsx")

sheets_data = {
    "Hospital Information": [
        ["Field Name", "Data Type", "Description", "Example Value", "Is Mandatory", "Source File"],
        ["hospital_name", "String", "Short branding name of the hospital campus", "Apollo Metro Institute", "Yes", "src/lib/app-state.tsx:113; src/lib/navigation/graph.ts:5"],
        ["hospital_legal_name", "String", "Full clinical/legal institutional name of the facility", "Apollo Metro Institute of Medical Sciences", "No", "src/routes/index.tsx:74"],
        ["description", "String", "Platform purpose and system architectural scope", "Agentic, explainable AI indoor navigation for hospitals...", "Yes", "src/routes/index.tsx:50-52"],
        ["campus", "String", "Campus division or campus title", "Main Campus", "No", "src/routes/home.tsx:232"],
        ["address", "String", "Physical street address (null if unspecified in source)", "null", "No", "N/A (Unspecified in source code)"],
        ["city", "String", "City municipality where hospital is located", "null", "No", "N/A (Unspecified in source code)"],
        ["state_country", "String", "State or country jurisdiction", "null", "No", "N/A (Unspecified in source code)"],
        ["available_floors", "String", "List of building floor identifiers configured in hospital system", "B1, G, 1, 2, 3", "Yes", "src/lib/hospital-data.ts:64-70"],
        ["floor_count", "Integer", "Total number of configured building levels", "5", "Yes", "src/lib/hospital-data.ts:64-70"],
        ["floor_details", "String", "Semicolon-delimited summary of department assignments per floor", "B1: Imaging & Parking; G: Reception & Emergency...", "Yes", "src/lib/hospital-data.ts:64-70"],
        ["emergency_helpline", "String", "Emergency dial code string for ambulance services", "108", "Yes", "src/routes/emergency.tsx:59"],
        ["emergency_tel_uri", "URI", "Direct tel: URI protocol link for browser dialer", "tel:108", "Yes", "src/routes/emergency.tsx:59"],
        ["hospital_system_type", "String", "Classification of dataset (Clinical Demo / Synthetic / Verified)", "Fictional / Demo Clinical Facility for MediNav AI Evaluation", "Yes", "System Architecture & Documentation"],
        ["data_source_files", "String", "Relative paths to source code files containing hospital configuration", "src/lib/hospital-data.ts; src/lib/app-state.tsx; src/routes/index.tsx", "Yes", "Repository Structure"]
    ],
    "Departments": [
        ["Field Name", "Data Type", "Description", "Example Value", "Is Mandatory", "Source File"],
        ["department_id", "String (ID)", "Unique alphanumeric identifier for the medical department", "cardiology", "Yes", "src/lib/hospital-data.ts:72-85"],
        ["department_name", "String", "Official clinical name of the department", "Cardiology", "Yes", "src/lib/hospital-data.ts:72-85"],
        ["floor", "String (FloorId)", "Assigned building floor level (B1, G, 1, 2, 3)", "1", "Yes", "src/lib/hospital-data.ts:72-85"],
        ["wing", "String", "Architectural building wing or pavilion location", "East Wing", "Yes", "src/lib/hospital-data.ts:72-85"],
        ["room_number", "String", "Associated primary consultation chamber or suite number", "1-E-114", "No", "src/lib/hospital-data.ts:88-95"],
        ["wait_minutes", "Integer", "Live simulated patient queue waiting time estimate in minutes", "18", "Yes", "src/lib/hospital-data.ts:72-85"],
        ["is_open", "Boolean", "Current operational clinic status (true: Open, false: Closed)", "true", "Yes", "src/lib/hospital-data.ts:72-85"],
        ["tags", "String (List)", "Keywords and clinical symptom tags for search indexing", "heart; ecg; bp", "Yes", "src/lib/hospital-data.ts:72-85"],
        ["walk_minutes", "Integer", "Estimated walking time in minutes from Main Atrium entrance", "4", "Yes", "src/lib/hospital-data.ts:72-85"],
        ["is_accessible", "Boolean", "Indicates if department entrance is step-free / wheelchair friendly", "true", "Yes", "src/lib/hospital-data.ts:72-85"],
        ["consultant_doctor", "String", "Primary duty specialist physician assigned to department (reference only — not a navigation dataset field)", "Dr. Ananya Raghavan (Interventional Cardiologist)", "No", "src/lib/hospital-data.ts:88-95"],
        ["associated_facilities", "String", "Specialized diagnostic or treatment facilities linked to department", "Cath Lab (Level 1 East Wing); Outpatient ECG Suite", "No", "src/lib/hospital-data.ts:98-107"],
        ["notes", "String", "Navigation readiness notes and graph verification status", "Fully verified in A* spatial graph (node_l1_cardiology)", "Yes", "Navigation Engine Audit"]
    ],
    "Rooms and Facilities": [
        ["Field Name", "Data Type", "Description", "Example Value", "Is Mandatory", "Source File"],
        ["room_id", "String (ID)", "Unique identifier or hospital room designation code derived from floor map polygon or navigation graph roomId", "1-E-114", "Yes", "src/components/floor-map.tsx:34-70; src/lib/navigation/graph.ts:13-184"],
        ["room_name", "String", "Descriptive clinical label of the physical room, ward, or service area", "Cardiology Clinic & ECG", "Yes", "src/components/floor-map.tsx:34-70"],
        ["department", "String", "Governing department or service cluster", "Cardiology", "Yes", "src/lib/hospital-data.ts:72-85"],
        ["floor", "String (FloorId)", "Building floor where the room is physically situated (B1, G, 1, 2, 3)", "1", "Yes", "src/components/floor-map.tsx:34-70"],
        ["room_type", "String", "Functional classification of the physical space (consultation_room, imaging_suite, facility, waiting_lounge, etc.)", "consultation_room", "Yes", "src/components/floor-map.tsx:34-70"],
        ["location_info", "String", "SVG canvas bounding box coordinates (x_min..x_max, y_min..y_max) or descriptive corridor position on the floor plan", "East Wing (x: 18..122, y: 20..82)", "Yes", "src/components/floor-map.tsx:34-70"],
        ["availability_status", "String", "Physical operating hours or OPD slot availability of the room or department area. Doctor names are excluded; only room-level scheduling status is recorded.", "OPD Open — Next slot 10:40 AM", "Yes", "src/lib/hospital-data.ts:72-85"],
        ["is_accessible", "Boolean", "Whether the room entrance supports barrier-free wheelchair access", "true", "Yes", "src/lib/hospital-data.ts:159-168"],
        ["spatial_node_id", "String (NodeID)", "Linked navigation graph vertex for A* pathfinding (null if room is not yet mapped in graph)", "node_l1_cardiology", "No", "src/lib/navigation/graph.ts:13-184"]
    ],
    "Navigation Nodes": [
        ["Field Name", "Data Type", "Description", "Example Value", "Is Mandatory", "Source File"],
        ["id", "String (NodeID)", "Unique identifier for the topological navigation graph vertex", "node_l1_cardiology", "Yes", "src/lib/navigation/graph.ts:13-184"],
        ["floorId", "String (FloorId)", "Floor level corresponding to the spatial vertex (B1, G, 1)", "1", "Yes", "src/lib/navigation/graph.ts:13-184"],
        ["x", "Float / Integer", "X coordinate on the hospital floor plan SVG canvas (0 to 310)", "245", "Yes", "src/lib/navigation/graph.ts:13-184"],
        ["y", "Float / Integer", "Y coordinate on the hospital floor plan SVG canvas (0 to 220)", "72", "Yes", "src/lib/navigation/graph.ts:13-184"],
        ["z", "Integer", "Vertical elevation index (-1: Basement B1, 0: Ground, 1: Level 1)", "1", "Yes", "src/lib/navigation/graph.ts:13-184"],
        ["type", "String", "Semantic vertex type (anchor, corridor, facility, room, elevator)", "room", "Yes", "src/lib/navigation/types.ts:11-23"],
        ["label", "String", "Human-readable label presented in navigation turn instructions", "Cardiology", "Yes", "src/lib/navigation/graph.ts:13-184"],
        ["anchorId", "String", "Associated QR positioning anchor code (populated for anchor nodes only)", "1-COR-108", "No", "src/lib/navigation/graph.ts:13-184"],
        ["roomId", "String", "Linked hospital room identifier (null for corridor and elevator vertices)", "1-E-114", "No", "src/lib/navigation/graph.ts:13-184"],
        ["departmentId", "String", "Associated department identifier for waypoint search queries", "cardiology", "No", "src/lib/navigation/graph.ts:13-184"]
    ],
    "Navigation Edges": [
        ["Field Name", "Data Type", "Description", "Example Value", "Is Mandatory", "Source File"],
        ["id", "String (EdgeID)", "Unique identifier for the directed graph edge (_fwd or _rev suffix)", "e_l1_corridor_cardiology_fwd", "Yes", "src/lib/navigation/graph.ts:236-336"],
        ["source", "String (NodeID)", "Originating spatial node vertex ID", "node_l1_east_corridor", "Yes", "src/lib/navigation/graph.ts:236-336"],
        ["destination", "String (NodeID)", "Terminating spatial node vertex ID", "node_l1_cardiology", "Yes", "src/lib/navigation/graph.ts:236-336"],
        ["distance_meters", "Float / Integer", "Physical walking distance in real-world meters (canvas units scaled by ~0.2 m/unit)", "24", "Yes", "src/lib/navigation/graph.ts:236-336"],
        ["is_accessible", "Boolean", "Indicates if edge is barrier-free for wheelchairs (no steps)", "true", "Yes", "src/lib/navigation/graph.ts:236-336"],
        ["is_active", "Boolean", "Operational status of edge (false if corridor under maintenance)", "true", "Yes", "src/lib/navigation/graph.ts:236-336"],
        ["has_stairs", "Boolean", "Indicates whether edge traverses architectural stairs or steps", "false", "Yes", "src/lib/navigation/graph.ts:236-336"],
        ["has_lift", "Boolean", "Indicates whether edge represents an inter-floor elevator transition", "false", "Yes", "src/lib/navigation/graph.ts:236-336"],
        ["congestion_score", "Float (0.0-1.0)", "Pedestrian congestion weighting penalty factor used by A* router", "0.15", "Yes", "src/lib/navigation/graph.ts:236-336"]
    ],
    "QR Anchors": [
        ["Field Name", "Data Type", "Description", "Example Value", "Is Mandatory", "Source File"],
        ["qr_anchor_id", "String (AnchorID)", "Alphanumeric code encoded inside physical hospital QR code sticker", "G-ATR-014", "Yes", "src/lib/navigation/graph.ts:23; src/routes/scan.tsx:40"],
        ["associated_node_id", "String (NodeID)", "Spatial graph node mapped to this physical anchor location", "node_anchor_g_atrium", "Yes", "src/lib/navigation/graph.ts:16-24"],
        ["floor", "String (FloorId)", "Building floor level where anchor sticker is mounted", "G", "Yes", "src/lib/navigation/graph.ts:16-24"],
        ["floor_label", "String", "Descriptive floor level title for user interface display", "Ground Floor", "Yes", "src/lib/app-state.tsx:114"],
        ["physical_location", "String", "Exact physical placement description of the QR sticker/plate", "Main Atrium Entrance Pillar / Wall Sticker", "Yes", "src/routes/scan.tsx:66, 116"],
        ["map_coordinates_x", "Float / Integer", "X position on SVG canvas corresponding to anchor position", "60", "Yes", "src/lib/navigation/graph.ts:18"],
        ["map_coordinates_y", "Float / Integer", "Y position on SVG canvas corresponding to anchor position", "190", "Yes", "src/lib/navigation/graph.ts:19"],
        ["reported_precision", "String", "Localization precision accuracy estimate displayed to patient", "+-0.4m Precision Fixed", "Yes", "src/routes/scan.tsx:118"],
        ["is_default_start_position", "Boolean", "Indicates whether this anchor serves as the default PWA initial state", "true", "Yes", "src/lib/app-state.tsx:112-119"],
        ["uri_payload_format", "URI", "Expected full URL encoded inside the physical QR matrix", "https://medinav.ai?anchor=G-ATR-014", "Yes", "src/routes/scan.tsx:66"],
        ["notes", "String", "Validation remarks regarding anchor usage and navigation integration", "Verified default starting point for patient navigation simulation", "Yes", "Navigation Engine Audit"]
    ]
}

def col_letter(col_idx):
    result = ""
    col_idx += 1
    while col_idx > 0:
        col_idx, remainder = divmod(col_idx - 1, 26)
        result = chr(65 + remainder) + result
    return result

def escape_xml(s):
    if s is None:
        return ""
    return saxutils.escape(str(s))

def generate_xlsx(output_path, sheets):
    sheet_names = list(sheets.keys())
    
    content_types = [
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
        '  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
        '  <Default Extension="xml" ContentType="application/xml"/>',
        '  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>',
        '  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
    ]
    for idx in range(1, len(sheet_names) + 1):
        content_types.append(f'  <Override PartName="/xl/worksheets/sheet{idx}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>')
    content_types.append('</Types>')
    
    root_rels = [
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
        '  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>',
        '</Relationships>'
    ]
    
    wb_rels = [
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    ]
    for idx, name in enumerate(sheet_names, start=1):
        wb_rels.append(f'  <Relationship Id="rId{idx}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet{idx}.xml"/>')
    wb_rels.append(f'  <Relationship Id="rId{len(sheet_names) + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>')
    wb_rels.append('</Relationships>')
    
    wb_xml = [
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">',
        '  <sheets>'
    ]
    for idx, name in enumerate(sheet_names, start=1):
        wb_xml.append(f'    <sheet name="{escape_xml(name)}" sheetId="{idx}" r:id="rId{idx}"/>')
    wb_xml.append('  </sheets>')
    wb_xml.append('</workbook>')
    
    styles_xml = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font>
      <sz val="11"/><color rgb="000000"/><name val="Calibri"/><family val="2"/>
    </font>
    <font>
      <b/><sz val="11"/><color rgb="FFFFFF"/><name val="Calibri"/><family val="2"/>
    </font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="1E40AF"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="D4D4D8"/></left>
      <right style="thin"><color rgb="D4D4D8"/></right>
      <top style="thin"><color rgb="D4D4D8"/></top>
      <bottom style="thin"><color rgb="D4D4D8"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="3">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/>
  </cellXfs>
</styleSheet>"""

    with zipfile.ZipFile(output_path, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("[Content_Types].xml", "\n".join(content_types))
        zf.writestr("_rels/.rels", "\n".join(root_rels))
        zf.writestr("xl/_rels/workbook.xml.rels", "\n".join(wb_rels))
        zf.writestr("xl/workbook.xml", "\n".join(wb_xml))
        zf.writestr("xl/styles.xml", styles_xml)
        
        for idx, (sname, rows) in enumerate(sheets.items(), start=1):
            ws_lines = [
                '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
                '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
                '  <sheetViews><sheetView tabSelected="' + ('1' if idx == 1 else '0') + '" workbookViewId="0"/></sheetViews>',
                '  <sheetFormatPr defaultRowHeight="18"/>',
                '  <cols>'
            ]
            col_widths = [28, 20, 65, 40, 14, 50]
            for c_i, w in enumerate(col_widths, start=1):
                ws_lines.append(f'    <col min="{c_i}" max="{c_i}" width="{w}" customWidth="1"/>')
            ws_lines.append('  </cols>')
            ws_lines.append('  <sheetData>')
            
            for r_i, row in enumerate(rows, start=1):
                is_header = (r_i == 1)
                style_id = 1 if is_header else 2
                row_h = ' ht="24" customHeight="1"' if is_header else ''
                ws_lines.append(f'    <row r="{r_i}"{row_h}>')
                for c_i, val in enumerate(row):
                    cell_ref = f"{col_letter(c_i)}{r_i}"
                    val_str = escape_xml(val)
                    ws_lines.append(f'      <c r="{cell_ref}" t="inlineStr" s="{style_id}"><is><t>{val_str}</t></is></c>')
                ws_lines.append('    </row>')
            
            ws_lines.append('  </sheetData>')
            ws_lines.append('</worksheet>')
            zf.writestr(f"xl/worksheets/sheet{idx}.xml", "\n".join(ws_lines))

generate_xlsx(OUTPUT_FILE, sheets_data)
print(f"data_dictionary.xlsx regenerated at: {OUTPUT_FILE}")
