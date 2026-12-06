import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DATASET_DIR = path.resolve('MediNav_AI_Dataset');

console.log('=== MediNav AI Dataset Validation Suite ===\n');
console.log(`Dataset directory: ${DATASET_DIR}\n`);

// Helper to parse simple CSV
function parseCSV(text) {
  const lines = text.trim().split(/\r?\n/);
  const headers = parseCSVLine(lines[0]);
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    const values = parseCSVLine(lines[i]);
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = values[idx] !== undefined ? values[idx] : '';
    });
    rows.push(obj);
  }
  return { headers, rows };
}

function parseCSVLine(line) {
  const result = [];
  let curr = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (inQuotes && line[i + 1] === '"') {
        curr += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (c === ',' && !inQuotes) {
      result.push(curr);
      curr = '';
    } else {
      curr += c;
    }
  }
  result.push(curr);
  return result;
}

// 1. Hospital Information
console.log('1. Checking hospital_information.csv...');
const hospRaw = fs.readFileSync(path.join(DATASET_DIR, 'hospital_information.csv'), 'utf8');
const hosp = parseCSV(hospRaw);
console.log(`   Total records: ${hosp.rows.length}`);
hosp.rows.forEach(r => {
  console.log(`   - Hospital Name: "${r.hospital_name}"`);
  console.log(`   - Available Floors: "${r.available_floors}"`);
  console.log(`   - Emergency Helpline: "${r.emergency_helpline}"`);
  console.log(`   - Address: "${r.address || '[Missing / Not in source code]'}"`);
});

// 2. Departments
console.log('\n2. Checking departments.csv...');
const deptRaw = fs.readFileSync(path.join(DATASET_DIR, 'departments.csv'), 'utf8');
const dept = parseCSV(deptRaw);
console.log(`   Total records: ${dept.rows.length}`);
const deptIds = dept.rows.map(r => r.department_id);
const dupDepts = deptIds.filter((item, index) => deptIds.indexOf(item) !== index);
console.log(`   Duplicate Department IDs: ${dupDepts.length > 0 ? dupDepts.join(', ') : 'None (0)'}`);
const deptsWithoutRoom = dept.rows.filter(r => !r.room_number || r.room_number.trim() === '');
console.log(`   Departments lacking room number: ${deptsWithoutRoom.length} (${deptsWithoutRoom.map(d => d.department_name).join(', ')})`);

// 3. Rooms and Facilities
console.log('\n3. Checking rooms_and_facilities.csv...');
const roomRaw = fs.readFileSync(path.join(DATASET_DIR, 'rooms_and_facilities.csv'), 'utf8');
const room = parseCSV(roomRaw);
console.log(`   Total records: ${room.rows.length}`);
const roomIds = room.rows.map(r => r.room_id);
const dupRooms = roomIds.filter((item, index) => roomIds.indexOf(item) !== index);
console.log(`   Duplicate Room IDs: ${dupRooms.length > 0 ? dupRooms.join(', ') : 'None (0)'}`);

// Check department floor vs room floor
const deptFloorMap = new Map();
dept.rows.forEach(d => {
  deptFloorMap.set(d.department_name, d.floor);
});
const floorMismatches = [];
room.rows.forEach(r => {
  const expectedFloor = deptFloorMap.get(r.department);
  if (expectedFloor && expectedFloor !== r.floor) {
    floorMismatches.push({ room: r.room_id, dept: r.department, roomFloor: r.floor, deptFloor: expectedFloor });
  }
});
console.log(`   Department Floor vs Room Floor Mismatches: ${floorMismatches.length > 0 ? JSON.stringify(floorMismatches) : 'None (All match)'}`);

// 4. Navigation Nodes
console.log('\n4. Checking navigation_nodes.json...');
const nodesRaw = fs.readFileSync(path.join(DATASET_DIR, 'navigation_nodes.json'), 'utf8');
const nodes = JSON.parse(nodesRaw);
console.log(`   Total records: ${nodes.length}`);
const nodeIds = nodes.map(n => n.id);
const dupNodes = nodeIds.filter((item, index) => nodeIds.indexOf(item) !== index);
console.log(`   Duplicate Node IDs: ${dupNodes.length > 0 ? dupNodes.join(', ') : 'None (0)'}`);
const missingCoords = nodes.filter(n => n.x === null || n.x === undefined || n.y === null || n.y === undefined);
console.log(`   Nodes with Missing Coordinates: ${missingCoords.length > 0 ? missingCoords.map(n => n.id).join(', ') : 'None (0)'}`);

const mappedFloors = new Set(nodes.map(n => n.floorId));
console.log(`   Floors with navigation nodes: ${Array.from(mappedFloors).sort().join(', ')}`);
const configuredFloors = ['B1', 'G', '1', '2', '3'];
const unmappedFloors = configuredFloors.filter(f => !mappedFloors.has(f));
console.log(`   Configured floors lacking navigation nodes: ${unmappedFloors.join(', ')}`);

const emergencyInGraph = nodes.some(n =>
  (n.id + (n.departmentId || '') + n.label).toLowerCase().includes('emergency')
);
console.log(`   Emergency department included in navigation nodes: ${emergencyInGraph ? 'YES' : 'NO (Missing from graph)'}`);

// 5. Navigation Edges
console.log('\n5. Checking navigation_edges.json...');
const edgesRaw = fs.readFileSync(path.join(DATASET_DIR, 'navigation_edges.json'), 'utf8');
const edges = JSON.parse(edgesRaw);
console.log(`   Total records: ${edges.length} (${edges.length / 2} bidirectional pairs)`);
const nodeIdSet = new Set(nodeIds);
const brokenEdges = edges.filter(e => !nodeIdSet.has(e.source) || !nodeIdSet.has(e.destination));
console.log(`   Broken edges (connecting non-existent nodes): ${brokenEdges.length > 0 ? JSON.stringify(brokenEdges) : 'None (0)'}`);

// 6. QR Anchors
console.log('\n6. Checking qr_anchors.csv...');
const qrRaw = fs.readFileSync(path.join(DATASET_DIR, 'qr_anchors.csv'), 'utf8');
const qr = parseCSV(qrRaw);
console.log(`   Total records: ${qr.rows.length}`);
const invalidAnchors = qr.rows.filter(a => !nodeIdSet.has(a.associated_node_id));
console.log(`   QR anchors referencing non-existent nodes: ${invalidAnchors.length > 0 ? JSON.stringify(invalidAnchors) : 'None (0)'}`);

// 7. Verify data_dictionary.xlsx
console.log('\n7. Checking data_dictionary.xlsx...');
const excelPath = path.join(DATASET_DIR, 'data_dictionary.xlsx');
if (fs.existsSync(excelPath)) {
  const stat = fs.statSync(excelPath);
  console.log(`   data_dictionary.xlsx exists, file size: ${stat.size} bytes`);
  // Inspect ZIP structure
  const buf = fs.readFileSync(excelPath);
  // Check ZIP header
  if (buf[0] === 0x50 && buf[1] === 0x4b) {
    console.log('   data_dictionary.xlsx is a valid ZIP/OpenXML archive (magic bytes PK..)');
  } else {
    console.log('   ERROR: data_dictionary.xlsx is not a valid ZIP file!');
  }
} else {
  console.log('   ERROR: data_dictionary.xlsx NOT FOUND!');
}

console.log('\n=== Validation Complete ===');

