import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const OUTPUT_FILE = path.resolve('MediNav_AI_Dataset', 'data_dictionary.xlsx');

// Simple XML escape
function esc(s) {
  if (s == null) return '';
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function colLetter(idx) {
  let result = '';
  idx += 1;
  while (idx > 0) {
    const rem = (idx - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    idx = Math.floor((idx - 1) / 26);
  }
  return result;
}

const sheetsData = {
  'Hospital Information': [
    ['Field Name','Data Type','Description','Example Value','Is Mandatory','Source File'],
    ['hospital_name','String','Short branding name of the hospital campus','Apollo Metro Institute','Yes','src/lib/app-state.tsx:113; src/lib/navigation/graph.ts:5'],
    ['hospital_legal_name','String','Full clinical/legal institutional name','Apollo Metro Institute of Medical Sciences','No','src/routes/index.tsx:74'],
    ['description','String','Platform purpose and system architectural scope','Agentic, explainable AI indoor navigation for hospitals...','Yes','src/routes/index.tsx:50-52'],
    ['campus','String','Campus division or campus title','Main Campus','No','src/routes/home.tsx:232'],
    ['address','String','Physical street address (null — not in source code)','null','No','N/A (Unspecified in source code)'],
    ['city','String','City municipality','null','No','N/A (Unspecified in source code)'],
    ['state_country','String','State or country jurisdiction','null','No','N/A (Unspecified in source code)'],
    ['available_floors','String','Floor identifiers configured in hospital system','B1, G, 1, 2, 3','Yes','src/lib/hospital-data.ts:64-70'],
    ['floor_count','Integer','Total number of configured building levels','5','Yes','src/lib/hospital-data.ts:64-70'],
    ['floor_details','String','Semicolon-delimited summary of floor purpose assignments','B1: Imaging & Parking; G: Reception & Emergency...','Yes','src/lib/hospital-data.ts:64-70'],
    ['emergency_helpline','String','Emergency dial code string for ambulance services','108','Yes','src/routes/emergency.tsx:59'],
    ['emergency_tel_uri','URI','Direct tel: URI protocol link for browser dialer','tel:108','Yes','src/routes/emergency.tsx:59'],
    ['hospital_system_type','String','Classification — Clinical Demo / Synthetic / Verified','Fictional / Demo Clinical Facility for MediNav AI Evaluation','Yes','System Architecture & Documentation'],
    ['data_source_files','String','Relative paths to source files containing hospital configuration','src/lib/hospital-data.ts; src/lib/app-state.tsx','Yes','Repository Structure'],
  ],
  'Departments': [
    ['Field Name','Data Type','Description','Example Value','Is Mandatory','Source File'],
    ['department_id','String (ID)','Unique alphanumeric identifier for the medical department','cardiology','Yes','src/lib/hospital-data.ts:72-85'],
    ['department_name','String','Official clinical name of the department','Cardiology','Yes','src/lib/hospital-data.ts:72-85'],
    ['floor','String (FloorId)','Assigned building floor level (B1, G, 1, 2, 3)','1','Yes','src/lib/hospital-data.ts:72-85'],
    ['wing','String','Architectural building wing or pavilion location','East Wing','Yes','src/lib/hospital-data.ts:72-85'],
    ['room_number','String','Associated primary consultation chamber or suite number','1-E-114','No','src/lib/hospital-data.ts:88-95'],
    ['wait_minutes','Integer','Live simulated patient queue waiting time in minutes','18','Yes','src/lib/hospital-data.ts:72-85'],
    ['is_open','Boolean','Operational clinic status (true: Open, false: Closed)','true','Yes','src/lib/hospital-data.ts:72-85'],
    ['tags','String (List)','Keywords and clinical symptom tags for search indexing','heart; ecg; bp','Yes','src/lib/hospital-data.ts:72-85'],
    ['walk_minutes','Integer','Estimated walking time in minutes from Main Atrium','4','Yes','src/lib/hospital-data.ts:72-85'],
    ['is_accessible','Boolean','Indicates if department entrance is step-free/wheelchair','true','Yes','src/lib/hospital-data.ts:72-85'],
    ['consultant_doctor','String','Primary specialist physician (reference only — not a navigation field)','Dr. Ananya Raghavan (Interventional Cardiologist)','No','src/lib/hospital-data.ts:88-95'],
    ['associated_facilities','String','Diagnostic or treatment facilities linked to department','Cath Lab (Level 1 East Wing); Outpatient ECG Suite','No','src/lib/hospital-data.ts:98-107'],
    ['notes','String','Navigation readiness notes and graph verification status','Fully verified in A* spatial graph (node_l1_cardiology)','Yes','Navigation Engine Audit'],
  ],
  'Rooms and Facilities': [
    ['Field Name','Data Type','Description','Example Value','Is Mandatory','Source File'],
    ['room_id','String (ID)','Unique room identifier from floor map polygon or navigation graph roomId. Doctor-only rooms (no floor map polygon) are excluded.','1-E-114','Yes','src/components/floor-map.tsx:34-70; src/lib/navigation/graph.ts:13-184'],
    ['room_name','String','Descriptive label of the physical room, ward, or service area','Cardiology Clinic & ECG','Yes','src/components/floor-map.tsx:34-70'],
    ['department','String','Governing department or service cluster','Cardiology','Yes','src/lib/hospital-data.ts:72-85'],
    ['floor','String (FloorId)','Building floor where the room is physically situated (B1, G, 1, 2, 3)','1','Yes','src/components/floor-map.tsx:34-70'],
    ['room_type','String','Functional classification (consultation_room, imaging_suite, waiting_lounge, etc.)','consultation_room','Yes','src/components/floor-map.tsx:34-70'],
    ['location_info','String','SVG canvas bounding box (x_min..x_max, y_min..y_max) on the floor plan','East Wing (x: 18..122, y: 20..82)','Yes','src/components/floor-map.tsx:34-70'],
    ['availability_status','String','Room or department operating hours. Doctor personal details are excluded; only room-level scheduling status is recorded.','OPD Open — Next slot 10:40 AM','Yes','src/lib/hospital-data.ts:72-85'],
    ['is_accessible','Boolean','Whether the room entrance supports barrier-free wheelchair access','true','Yes','src/lib/hospital-data.ts:159-168'],
    ['spatial_node_id','String (NodeID)','Linked A* graph vertex (null if room is not yet mapped in navigation graph)','node_l1_cardiology','No','src/lib/navigation/graph.ts:13-184'],
  ],
  'Navigation Nodes': [
    ['Field Name','Data Type','Description','Example Value','Is Mandatory','Source File'],
    ['id','String (NodeID)','Unique identifier for the topological navigation graph vertex','node_l1_cardiology','Yes','src/lib/navigation/graph.ts:13-184'],
    ['floorId','String (FloorId)','Floor level corresponding to the spatial vertex (B1, G, 1)','1','Yes','src/lib/navigation/graph.ts:13-184'],
    ['x','Float / Integer','X coordinate on the hospital floor plan SVG canvas viewport (0 to 310 units; dimensionless canvas space)','245','Yes','src/lib/navigation/graph.ts:60-195'],
    ['y','Float / Integer','Y coordinate on the hospital floor plan SVG canvas viewport (0 to 220 units; dimensionless canvas space)','72','Yes','src/lib/navigation/graph.ts:60-195'],
    ['z','Integer','Vertical elevation index (-1: Basement B1, 0: Ground, 1: Level 1)','1','Yes','src/lib/navigation/graph.ts:60-195'],
    ['type','String','Semantic vertex type (anchor, corridor, facility, room, elevator)','room','Yes','src/lib/navigation/types.ts:11-23'],
    ['label','String','Human-readable label presented in navigation turn instructions','Cardiology','Yes','src/lib/navigation/graph.ts:60-195'],
    ['anchorId','String','Associated QR positioning anchor code (populated for anchor nodes only)','1-COR-108','No','src/lib/navigation/graph.ts:60-195'],
    ['roomId','String','Linked hospital room identifier (null for corridor and elevator vertices)','1-E-114','No','src/lib/navigation/graph.ts:60-195'],
    ['departmentId','String','Associated department identifier for waypoint search queries','cardiology','No','src/lib/navigation/graph.ts:60-195'],
  ],
  'Navigation Edges': [
    ['Field Name','Data Type','Description','Example Value','Is Mandatory','Source File'],
    ['id','String (EdgeID)','Unique identifier for directed edge (_fwd or _rev suffix)','e_l1_corridor_cardiology_fwd','Yes','src/lib/navigation/graph.ts:248-355'],
    ['source','String (NodeID)','Originating spatial node vertex ID','node_l1_east_corridor','Yes','src/lib/navigation/graph.ts:248-355'],
    ['destination','String (NodeID)','Terminating spatial node vertex ID','node_l1_cardiology','Yes','src/lib/navigation/graph.ts:248-355'],
    ['distance_meters','Float / Integer','Configured demonstration walking distance in meters (assigned directly in graph definition; not derived from physical survey)','24','Yes','src/lib/navigation/graph.ts:248-355'],
    ['is_accessible','Boolean','Indicates if edge is barrier-free for wheelchairs (no steps)','true','Yes','src/lib/navigation/graph.ts:248-355'],
    ['is_active','Boolean','Operational status — false if corridor is under maintenance','true','Yes','src/lib/navigation/graph.ts:248-355'],
    ['has_stairs','Boolean','Indicates whether edge traverses architectural stairs','false','Yes','src/lib/navigation/graph.ts:248-355'],
    ['has_lift','Boolean','Indicates whether edge represents an inter-floor elevator transition','false','Yes','src/lib/navigation/graph.ts:248-355'],
    ['congestion_score','Float (0.0-1.0)','Pedestrian congestion penalty factor used by A* router','0.15','Yes','src/lib/navigation/graph.ts:248-355'],
  ],
  'QR Anchors': [
    ['Field Name','Data Type','Description','Example Value','Is Mandatory','Source File'],
    ['qr_anchor_id','String (AnchorID)','Alphanumeric code encoded inside physical hospital QR sticker','G-ATR-014','Yes','src/lib/navigation/graph.ts:23; src/routes/scan.tsx:40'],
    ['associated_node_id','String (NodeID)','Spatial graph node mapped to this physical anchor location','node_anchor_g_atrium','Yes','src/lib/navigation/graph.ts:16-24'],
    ['floor','String (FloorId)','Building floor level where anchor sticker is mounted','G','Yes','src/lib/navigation/graph.ts:16-24'],
    ['floor_label','String','Descriptive floor level title for user interface display','Ground Floor','Yes','src/lib/app-state.tsx:114'],
    ['physical_location','String','Exact physical placement of the QR sticker/plate','Main Atrium Entrance Pillar / Wall Sticker','Yes','src/routes/scan.tsx:66, 116'],
    ['map_coordinates_x','Float / Integer','X position on SVG canvas corresponding to anchor position','60','Yes','src/lib/navigation/graph.ts:18'],
    ['map_coordinates_y','Float / Integer','Y position on SVG canvas corresponding to anchor position','190','Yes','src/lib/navigation/graph.ts:19'],
    ['reported_precision','String','Localization precision accuracy estimate displayed to patient','+-0.4m Precision Fixed','Yes','src/routes/scan.tsx:118'],
    ['is_default_start_position','Boolean','Indicates whether anchor is the default PWA initial state','true','Yes','src/lib/app-state.tsx:112-119'],
    ['uri_payload_format','URI','Expected full URL encoded inside the physical QR matrix','https://medinav.ai?anchor=G-ATR-014','Yes','src/routes/scan.tsx:66'],
    ['notes','String','Validation remarks regarding anchor usage and navigation integration','Verified default starting point for patient navigation simulation','Yes','Navigation Engine Audit'],
  ],
};

// Build ZIP in memory (pure Node.js, no external deps)
// We'll use raw DEFLATE for each file and construct the ZIP structure manually.

function deflate(data) {
  const buf = Buffer.isBuffer(data) ? data : Buffer.from(data, 'utf8');
  return zlib.deflateRawSync(buf);
}

function uint16LE(n) {
  const b = Buffer.alloc(2);
  b.writeUInt16LE(n);
  return b;
}
function uint32LE(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n >>> 0);
  return b;
}

function crc32(buf) {
  const table = crc32.table || (crc32.table = (() => {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let j = 0; j < 8; j++) c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[i] = c;
    }
    return t;
  })());
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) crc = table[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function makeZip(entries) {
  // entries: [{name, data (Buffer)}]
  const localHeaders = [];
  const centralHeaders = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = Buffer.from(entry.name, 'utf8');
    const raw = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data, 'utf8');
    const compressed = deflate(raw);
    const crc = crc32(raw);

    const local = Buffer.concat([
      Buffer.from([0x50, 0x4b, 0x03, 0x04]),  // local file header sig
      uint16LE(20),      // version needed
      uint16LE(0),       // flags
      uint16LE(8),       // compression: DEFLATE
      uint16LE(0),       // mod time
      uint16LE(0),       // mod date
      uint32LE(crc),
      uint32LE(compressed.length),
      uint32LE(raw.length),
      uint16LE(nameBytes.length),
      uint16LE(0),       // extra length
      nameBytes,
      compressed,
    ]);

    localHeaders.push({ local, offset, nameBytes, crc, compressed, raw });
    offset += local.length;

    const central = Buffer.concat([
      Buffer.from([0x50, 0x4b, 0x01, 0x02]), // central dir sig
      uint16LE(20),   // version made by
      uint16LE(20),   // version needed
      uint16LE(0),    // flags
      uint16LE(8),    // compression
      uint16LE(0),    // mod time
      uint16LE(0),    // mod date
      uint32LE(crc),
      uint32LE(compressed.length),
      uint32LE(raw.length),
      uint16LE(nameBytes.length),
      uint16LE(0),    // extra
      uint16LE(0),    // comment
      uint16LE(0),    // disk start
      uint16LE(0),    // int attribs
      uint32LE(0),    // ext attribs
      uint32LE(localHeaders[localHeaders.length - 1].offset),
      nameBytes,
    ]);
    centralHeaders.push(central);
  }

  const centralDir = Buffer.concat(centralHeaders);
  const eocd = Buffer.concat([
    Buffer.from([0x50, 0x4b, 0x05, 0x06]),
    uint16LE(0),
    uint16LE(0),
    uint16LE(entries.length),
    uint16LE(entries.length),
    uint32LE(centralDir.length),
    uint32LE(offset),
    uint16LE(0),
  ]);

  return Buffer.concat([...localHeaders.map(h => h.local), centralDir, eocd]);
}

function buildWorksheet(rows) {
  const lines = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
    '  <sheetFormatPr defaultRowHeight="18"/>',
    '  <cols>',
    '    <col min="1" max="1" width="30" customWidth="1"/>',
    '    <col min="2" max="2" width="22" customWidth="1"/>',
    '    <col min="3" max="3" width="68" customWidth="1"/>',
    '    <col min="4" max="4" width="42" customWidth="1"/>',
    '    <col min="5" max="5" width="14" customWidth="1"/>',
    '    <col min="6" max="6" width="52" customWidth="1"/>',
    '  </cols>',
    '  <sheetData>',
  ];
  for (let ri = 0; ri < rows.length; ri++) {
    const isHeader = ri === 0;
    const styleId = isHeader ? 1 : 2;
    const rowH = isHeader ? ' ht="24" customHeight="1"' : '';
    lines.push(`    <row r="${ri+1}"${rowH}>`);
    for (let ci = 0; ci < rows[ri].length; ci++) {
      const ref = `${colLetter(ci)}${ri+1}`;
      const val = esc(rows[ri][ci]);
      lines.push(`      <c r="${ref}" t="inlineStr" s="${styleId}"><is><t>${val}</t></is></c>`);
    }
    lines.push('    </row>');
  }
  lines.push('  </sheetData>');
  lines.push('</worksheet>');
  return lines.join('\n');
}

const sheetNames = Object.keys(sheetsData);

const contentTypes = [
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
  '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
  '  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
  '  <Default Extension="xml" ContentType="application/xml"/>',
  '  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>',
  '  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>',
  ...sheetNames.map((_, i) => `  <Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`),
  '</Types>',
].join('\n');

const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

const wbRels = [
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
  ...sheetNames.map((_, i) => `  <Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`),
  `  <Relationship Id="rId${sheetNames.length+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`,
  '</Relationships>',
].join('\n');

const workbook = [
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
  '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">',
  '  <sheets>',
  ...sheetNames.map((name, i) => `    <sheet name="${esc(name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`),
  '  </sheets>',
  '</workbook>',
].join('\n');

const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><color rgb="000000"/><name val="Calibri"/><family val="2"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFF"/><name val="Calibri"/><family val="2"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="1E40AF"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="D4D4D8"/></left><right style="thin"><color rgb="D4D4D8"/></right>
      <top style="thin"><color rgb="D4D4D8"/></top><bottom style="thin"><color rgb="D4D4D8"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="3">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/>
  </cellXfs>
</styleSheet>`;

const entries = [
  { name: '[Content_Types].xml', data: contentTypes },
  { name: '_rels/.rels', data: rootRels },
  { name: 'xl/_rels/workbook.xml.rels', data: wbRels },
  { name: 'xl/workbook.xml', data: workbook },
  { name: 'xl/styles.xml', data: styles },
  ...sheetNames.map((name, i) => ({
    name: `xl/worksheets/sheet${i+1}.xml`,
    data: buildWorksheet(sheetsData[name]),
  })),
];

const zipBuf = makeZip(entries);
fs.writeFileSync(OUTPUT_FILE, zipBuf);
console.log(`data_dictionary.xlsx written: ${zipBuf.length} bytes`);
console.log(`File: ${OUTPUT_FILE}`);

// Verify ZIP magic bytes
const check = fs.readFileSync(OUTPUT_FILE);
console.log(`ZIP magic bytes: ${check[0].toString(16)} ${check[1].toString(16)} (should be 50 4b)`);

