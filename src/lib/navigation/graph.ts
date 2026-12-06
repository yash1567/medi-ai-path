import type { FloorId } from "../hospital-data.ts";
import type { SpatialEdge, SpatialNode } from "./types.ts";

/**
 * Demo Hospital Spatial Graph (Apollo Metro Institute)
 *
 * Verified Floors (from MediNav_AI_Dataset):
 * - "B1": Basement (Imaging Block, MRI, X-Ray, Lift 2)
 * - "G": Ground Floor (Main Atrium, Reception, Pharmacy, Laboratory, Billing, Lift 2)
 * - "1": Level 1 (Lift 2, East Corridor, Cardiology)
 *
 * Demonstration Layout Floors (corridor nodes placed strictly inside verified
 * room bounding boxes from rooms_and_facilities.csv; field survey pending):
 * - "2": Level 2 (Lift 2 Demo, Neurology, Orthopaedics, Dialysis, OT, Wards)
 * - "3": Level 3 (Lift 2 Demo, Maternity & OB-GYN, Paediatrics, NICU, Labour Suites, Family Lounge)
 */

export const DEMO_NODES: SpatialNode[] = [
  // ── Ground Floor (z = 0) ──
  {
    id: "node_anchor_g_atrium",
    floorId: "G",
    x: 60,
    y: 190,
    z: 0,
    type: "anchor",
    label: "Anchor G-ATR-014",
    anchorId: "G-ATR-014",
  },
  {
    id: "node_g_atrium",
    floorId: "G",
    x: 65,
    y: 175,
    z: 0,
    type: "corridor",
    label: "Ground Floor Main Atrium",
  },
  {
    id: "node_g_reception",
    floorId: "G",
    x: 45,
    y: 145,
    z: 0,
    type: "facility",
    label: "Reception",
  },
  {
    id: "node_g_central_hall",
    floorId: "G",
    x: 130,
    y: 145,
    z: 0,
    type: "corridor",
    label: "Ground Central Concourse",
  },
  {
    id: "node_g_pharmacy",
    floorId: "G",
    x: 125,
    y: 105,
    z: 0,
    type: "facility",
    label: "Pharmacy",
    departmentId: "pharmacy",
  },
  {
    id: "node_g_lab",
    floorId: "G",
    x: 185,
    y: 155,
    z: 0,
    type: "facility",
    label: "Laboratory",
    departmentId: "laboratory",
  },
  {
    id: "node_g_billing",
    floorId: "G",
    x: 230,
    y: 145,
    z: 0,
    type: "facility",
    label: "Billing",
    departmentId: "billing",
  },
  {
    id: "node_g_lift2",
    floorId: "G",
    x: 155,
    y: 100,
    z: 0,
    type: "elevator",
    label: "Lift 2",
    facilityId: "lift-2",
  },
  {
    id: "node_g_emergency",
    floorId: "G",
    x: 65,
    y: 50,
    z: 0,
    type: "room",
    label: "Emergency",
    roomId: "G-N-002",
    departmentId: "emergency",
  },

  // ── Level 1 (z = 1) ──
  {
    id: "node_l1_lift2",
    floorId: "1",
    x: 155,
    y: 100,
    z: 1,
    type: "elevator",
    label: "Level 1 Lift 2",
    facilityId: "lift-2",
  },
  {
    id: "node_anchor_l1_east",
    floorId: "1",
    x: 175,
    y: 100,
    z: 1,
    type: "anchor",
    label: "Anchor 1-COR-108",
    anchorId: "1-COR-108",
  },
  {
    id: "node_l1_east_corridor",
    floorId: "1",
    x: 205,
    y: 100,
    z: 1,
    type: "corridor",
    label: "East Corridor",
  },
  {
    id: "node_l1_cardiology",
    floorId: "1",
    x: 245,
    y: 72,
    z: 1,
    type: "room",
    label: "Cardiology",
    roomId: "1-E-114",
    departmentId: "cardiology",
  },

  // ── Basement Level B1 (z = -1) ──
  {
    id: "node_b1_lift2",
    floorId: "B1",
    x: 155,
    y: 100,
    z: -1,
    type: "elevator",
    label: "Basement Lift 2",
    facilityId: "lift-2",
  },
  {
    id: "node_anchor_b1_imaging",
    floorId: "B1",
    x: 150,
    y: 75,
    z: -1,
    type: "anchor",
    label: "Anchor B1-IMG-001",
    anchorId: "B1-IMG-001",
  },
  {
    id: "node_b1_imaging",
    floorId: "B1",
    x: 145,
    y: 60,
    z: -1,
    type: "corridor",
    label: "Basement Imaging",
  },
  {
    id: "node_b1_xray",
    floorId: "B1",
    x: 235,
    y: 50,
    z: -1,
    type: "room",
    label: "X-Ray",
    roomId: "B1-XR-04",
    departmentId: "radiology",
  },
  {
    id: "node_b1_mri",
    floorId: "B1",
    x: 65,
    y: 50,
    z: -1,
    type: "room",
    label: "MRI",
    roomId: "B1-MRI-01",
    departmentId: "radiology",
  },

  // ── Level 2 Demonstration Layout (z = 2, derived from verified room bounding boxes) ──
  {
    id: "node_l2_lift2",
    floorId: "2",
    x: 155,
    y: 100,
    z: 2,
    type: "elevator",
    label: "Level 2 Lift 2",
    facilityId: "lift-2",
    isDemoLayout: true,
  },
  {
    id: "node_l2_west_corridor",
    floorId: "2",
    x: 95,
    y: 100,
    z: 2,
    type: "corridor",
    label: "Level 2 West Corridor",
    isDemoLayout: true,
  },
  {
    id: "node_l2_east_corridor",
    floorId: "2",
    x: 215,
    y: 100,
    z: 2,
    type: "corridor",
    label: "Level 2 East Corridor",
    isDemoLayout: true,
  },
  {
    id: "node_l2_neurology",
    floorId: "2",
    x: 66,
    y: 65,
    z: 2,
    type: "room",
    label: "Neurology",
    roomId: "2-E-208",
    departmentId: "neurology",
    isDemoLayout: true,
  },
  {
    id: "node_l2_orthopaedics",
    floorId: "2",
    x: 167,
    y: 65,
    z: 2,
    type: "room",
    label: "Orthopaedics",
    roomId: "2-W-221",
    departmentId: "orthopaedics",
    isDemoLayout: true,
  },
  {
    id: "node_l2_dialysis",
    floorId: "2",
    x: 256,
    y: 65,
    z: 2,
    type: "room",
    label: "Nephrology & Dialysis",
    roomId: "2-N-240",
    departmentId: "dialysis",
    isDemoLayout: true,
  },
  {
    id: "node_l2_ot",
    floorId: "2",
    x: 88,
    y: 150,
    z: 2,
    type: "room",
    label: "Operation Theatres",
    roomId: "2-OT-MAIN",
    departmentId: "surgery",
    isDemoLayout: true,
  },
  {
    id: "node_l2_wards",
    floorId: "2",
    x: 232,
    y: 150,
    z: 2,
    type: "room",
    label: "Inpatient Wards 201–216",
    roomId: "2-WRD-201",
    departmentId: "inpatient",
    isDemoLayout: true,
  },

  // ── Level 3 Demonstration Layout (z = 3, derived from verified room bounding boxes) ──
  {
    id: "node_l3_lift2",
    floorId: "3",
    x: 155,
    y: 100,
    z: 3,
    type: "elevator",
    label: "Level 3 Lift 2",
    facilityId: "lift-2",
    isDemoLayout: true,
  },
  {
    id: "node_l3_west_corridor",
    floorId: "3",
    x: 95,
    y: 100,
    z: 3,
    type: "corridor",
    label: "Level 3 West Corridor",
    isDemoLayout: true,
  },
  {
    id: "node_l3_east_corridor",
    floorId: "3",
    x: 215,
    y: 100,
    z: 3,
    type: "corridor",
    label: "Level 3 East Corridor",
    isDemoLayout: true,
  },
  {
    id: "node_l3_maternity",
    floorId: "3",
    x: 72,
    y: 65,
    z: 3,
    type: "room",
    label: "Maternity & OB-GYN",
    roomId: "3-S-312",
    departmentId: "maternity",
    isDemoLayout: true,
  },
  {
    id: "node_l3_paediatrics",
    floorId: "3",
    x: 179,
    y: 65,
    z: 3,
    type: "room",
    label: "Paediatrics",
    roomId: "3-S-306",
    departmentId: "paediatrics",
    isDemoLayout: true,
  },
  {
    id: "node_l3_nicu",
    floorId: "3",
    x: 262,
    y: 65,
    z: 3,
    type: "room",
    label: "NICU",
    roomId: "3-NICU-01",
    departmentId: "paediatrics",
    isDemoLayout: true,
  },
  {
    id: "node_l3_labour",
    floorId: "3",
    x: 82,
    y: 150,
    z: 3,
    type: "room",
    label: "Labour & Delivery Suites",
    roomId: "3-LBR-01",
    departmentId: "maternity",
    isDemoLayout: true,
  },
  {
    id: "node_l3_lounge",
    floorId: "3",
    x: 226,
    y: 150,
    z: 3,
    type: "room",
    label: "Family Waiting Lounge",
    roomId: "3-LNG-01",
    departmentId: "common",
    isDemoLayout: true,
  },
];

/**
 * Bidirectional helper to build consistent edges.
 */
function createEdgePair(
  id: string,
  from: string,
  to: string,
  distance: number,
  options: {
    accessible?: boolean;
    active?: boolean;
    hasStairs?: boolean;
    hasLift?: boolean;
    congestion?: number;
    facilityId?: string;
    isDemoLayout?: boolean;
  } = {},
): SpatialEdge[] {
  const {
    accessible = true,
    active = true,
    hasStairs = false,
    hasLift = false,
    congestion = 0.1,
    facilityId,
    isDemoLayout,
  } = options;

  return [
    {
      id: `${id}_fwd`,
      from,
      to,
      distance,
      accessible,
      active,
      hasStairs,
      hasLift,
      congestion,
      ...(facilityId ? { facilityId } : {}),
      ...(isDemoLayout ? { isDemoLayout: true } : {}),
    },
    {
      id: `${id}_rev`,
      from: to,
      to: from,
      distance,
      accessible,
      active,
      hasStairs,
      hasLift,
      congestion,
      ...(facilityId ? { facilityId } : {}),
      ...(isDemoLayout ? { isDemoLayout: true } : {}),
    },
  ];
}

export const DEMO_EDGES: SpatialEdge[] = [
  // ── Ground Floor Horizontal Connections ──
  ...createEdgePair("e_g_anchor_atrium", "node_anchor_g_atrium", "node_g_atrium", 4, {
    accessible: true,
    congestion: 0.05,
  }),
  ...createEdgePair("e_g_atrium_reception", "node_g_atrium", "node_g_reception", 16, {
    accessible: true,
    congestion: 0.15,
  }),
  ...createEdgePair("e_g_atrium_central", "node_g_atrium", "node_g_central_hall", 22, {
    accessible: true,
    congestion: 0.1,
  }),
  ...createEdgePair("e_g_central_pharmacy", "node_g_central_hall", "node_g_pharmacy", 18, {
    accessible: true,
    congestion: 0.18,
  }),
  ...createEdgePair("e_g_central_lab", "node_g_central_hall", "node_g_lab", 20, {
    accessible: true,
    congestion: 0.12,
  }),
  ...createEdgePair("e_g_central_billing", "node_g_central_hall", "node_g_billing", 24, {
    accessible: true,
    congestion: 0.25,
  }),
  ...createEdgePair("e_g_pharmacy_lift2", "node_g_pharmacy", "node_g_lift2", 15, {
    accessible: true,
    congestion: 0.1,
  }),
  ...createEdgePair("e_g_central_lift2", "node_g_central_hall", "node_g_lift2", 22, {
    accessible: true,
    congestion: 0.1,
  }),
  ...createEdgePair("e_g_reception_emergency", "node_g_reception", "node_g_emergency", 28, {
    accessible: true,
    congestion: 0.05,
  }),
  ...createEdgePair("e_g_pharmacy_emergency", "node_g_pharmacy", "node_g_emergency", 24, {
    accessible: true,
    congestion: 0.05,
  }),

  // ── Level 1 Horizontal Connections ──
  ...createEdgePair("e_l1_lift2_anchor", "node_l1_lift2", "node_anchor_l1_east", 6, {
    accessible: true,
    congestion: 0.05,
  }),
  ...createEdgePair("e_l1_lift2_corridor", "node_l1_lift2", "node_l1_east_corridor", 28, {
    accessible: true,
    congestion: 0.1,
  }),
  ...createEdgePair("e_l1_anchor_corridor", "node_anchor_l1_east", "node_l1_east_corridor", 22, {
    accessible: true,
    congestion: 0.1,
  }),
  ...createEdgePair("e_l1_corridor_cardiology", "node_l1_east_corridor", "node_l1_cardiology", 24, {
    accessible: true,
    congestion: 0.15,
  }),

  // ── Basement Level B1 Horizontal Connections ──
  ...createEdgePair("e_b1_lift2_anchor", "node_b1_lift2", "node_anchor_b1_imaging", 10, {
    accessible: true,
    congestion: 0.05,
  }),
  ...createEdgePair("e_b1_lift2_imaging", "node_b1_lift2", "node_b1_imaging", 22, {
    accessible: true,
    congestion: 0.1,
  }),
  ...createEdgePair("e_b1_anchor_imaging", "node_anchor_b1_imaging", "node_b1_imaging", 12, {
    accessible: true,
    congestion: 0.05,
  }),
  ...createEdgePair("e_b1_imaging_mri", "node_b1_imaging", "node_b1_mri", 32, {
    accessible: true,
    congestion: 0.12,
  }),
  ...createEdgePair("e_b1_imaging_xray", "node_b1_imaging", "node_b1_xray", 30, {
    accessible: true,
    congestion: 0.14,
  }),

  // ── Multi-Floor Elevator (Lift 2) Vertical Connections ──
  // Ground (G) <-> Level 1
  ...createEdgePair("e_lift2_shaft_g_l1", "node_g_lift2", "node_l1_lift2", 12, {
    accessible: true,
    active: true,
    hasStairs: false,
    hasLift: true,
    congestion: 0.24,
    facilityId: "lift-2",
  }),
  // Ground (G) <-> Basement (B1)
  ...createEdgePair("e_lift2_shaft_g_b1", "node_g_lift2", "node_b1_lift2", 12, {
    accessible: true,
    active: true,
    hasStairs: false,
    hasLift: true,
    congestion: 0.24,
    facilityId: "lift-2",
  }),
  // Basement (B1) <-> Level 1
  ...createEdgePair("e_lift2_shaft_b1_l1", "node_b1_lift2", "node_l1_lift2", 24, {
    accessible: true,
    active: true,
    hasStairs: false,
    hasLift: true,
    congestion: 0.24,
    facilityId: "lift-2",
  }),

  // ── Level 2 Horizontal Connections (Demonstration Layout) ──
  ...createEdgePair("e_l2_lift2_west", "node_l2_lift2", "node_l2_west_corridor", 18, {
    accessible: true,
    congestion: 0.1,
    isDemoLayout: true,
  }),
  ...createEdgePair("e_l2_lift2_east", "node_l2_lift2", "node_l2_east_corridor", 18, {
    accessible: true,
    congestion: 0.1,
    isDemoLayout: true,
  }),
  ...createEdgePair("e_l2_west_neurology", "node_l2_west_corridor", "node_l2_neurology", 22, {
    accessible: true,
    congestion: 0.12,
    isDemoLayout: true,
  }),
  ...createEdgePair("e_l2_lift2_orthopaedics", "node_l2_lift2", "node_l2_orthopaedics", 16, {
    accessible: true,
    congestion: 0.1,
    isDemoLayout: true,
  }),
  ...createEdgePair("e_l2_east_dialysis", "node_l2_east_corridor", "node_l2_dialysis", 22, {
    accessible: true,
    congestion: 0.12,
    isDemoLayout: true,
  }),
  ...createEdgePair("e_l2_west_ot", "node_l2_west_corridor", "node_l2_ot", 24, {
    accessible: true,
    congestion: 0.08,
    isDemoLayout: true,
  }),
  ...createEdgePair("e_l2_east_wards", "node_l2_east_corridor", "node_l2_wards", 24, {
    accessible: true,
    congestion: 0.1,
    isDemoLayout: true,
  }),

  // ── Level 3 Horizontal Connections (Demonstration Layout) ──
  ...createEdgePair("e_l3_lift2_west", "node_l3_lift2", "node_l3_west_corridor", 18, {
    accessible: true,
    congestion: 0.1,
    isDemoLayout: true,
  }),
  ...createEdgePair("e_l3_lift2_east", "node_l3_lift2", "node_l3_east_corridor", 18, {
    accessible: true,
    congestion: 0.1,
    isDemoLayout: true,
  }),
  ...createEdgePair("e_l3_west_maternity", "node_l3_west_corridor", "node_l3_maternity", 22, {
    accessible: true,
    congestion: 0.1,
    isDemoLayout: true,
  }),
  ...createEdgePair("e_l3_lift2_paediatrics", "node_l3_lift2", "node_l3_paediatrics", 16, {
    accessible: true,
    congestion: 0.1,
    isDemoLayout: true,
  }),
  ...createEdgePair("e_l3_east_nicu", "node_l3_east_corridor", "node_l3_nicu", 22, {
    accessible: true,
    congestion: 0.08,
    isDemoLayout: true,
  }),
  ...createEdgePair("e_l3_west_labour", "node_l3_west_corridor", "node_l3_labour", 24, {
    accessible: true,
    congestion: 0.1,
    isDemoLayout: true,
  }),
  ...createEdgePair("e_l3_east_lounge", "node_l3_east_corridor", "node_l3_lounge", 24, {
    accessible: true,
    congestion: 0.1,
    isDemoLayout: true,
  }),

  // ── Multi-Floor Lift 2 Shaft Connections for Demonstration Levels 2 & 3 ──
  ...createEdgePair("e_lift2_shaft_g_l2", "node_g_lift2", "node_l2_lift2", 24, {
    accessible: true,
    active: true,
    hasStairs: false,
    hasLift: true,
    congestion: 0.24,
    facilityId: "lift-2",
    isDemoLayout: true,
  }),
  ...createEdgePair("e_lift2_shaft_l1_l2", "node_l1_lift2", "node_l2_lift2", 12, {
    accessible: true,
    active: true,
    hasStairs: false,
    hasLift: true,
    congestion: 0.24,
    facilityId: "lift-2",
    isDemoLayout: true,
  }),
  ...createEdgePair("e_lift2_shaft_b1_l2", "node_b1_lift2", "node_l2_lift2", 36, {
    accessible: true,
    active: true,
    hasStairs: false,
    hasLift: true,
    congestion: 0.24,
    facilityId: "lift-2",
    isDemoLayout: true,
  }),
  ...createEdgePair("e_lift2_shaft_g_l3", "node_g_lift2", "node_l3_lift2", 36, {
    accessible: true,
    active: true,
    hasStairs: false,
    hasLift: true,
    congestion: 0.24,
    facilityId: "lift-2",
    isDemoLayout: true,
  }),
  ...createEdgePair("e_lift2_shaft_l1_l3", "node_l1_lift2", "node_l3_lift2", 24, {
    accessible: true,
    active: true,
    hasStairs: false,
    hasLift: true,
    congestion: 0.24,
    facilityId: "lift-2",
    isDemoLayout: true,
  }),
  ...createEdgePair("e_lift2_shaft_l2_l3", "node_l2_lift2", "node_l3_lift2", 12, {
    accessible: true,
    active: true,
    hasStairs: false,
    hasLift: true,
    congestion: 0.24,
    facilityId: "lift-2",
    isDemoLayout: true,
  }),
  ...createEdgePair("e_lift2_shaft_b1_l3", "node_b1_lift2", "node_l3_lift2", 48, {
    accessible: true,
    active: true,
    hasStairs: false,
    hasLift: true,
    congestion: 0.24,
    facilityId: "lift-2",
    isDemoLayout: true,
  }),
];

export class HospitalSpatialGraph {
  private nodesMap = new Map<string, SpatialNode>();
  private adjacencyMap = new Map<string, Array<{ edge: SpatialEdge; neighbor: SpatialNode }>>();
  private allEdgesList: SpatialEdge[] = [];
  private listeners = new Set<() => void>();

  constructor(nodes: SpatialNode[] = DEMO_NODES, edges: SpatialEdge[] = DEMO_EDGES) {
    this.loadGraphData(nodes, edges);
  }

  public loadGraphData(nodes: SpatialNode[], edges: SpatialEdge[]): void {
    this.nodesMap.clear();
    this.adjacencyMap.clear();
    this.allEdgesList = [...edges];

    for (const node of nodes) {
      this.nodesMap.set(node.id, node);
      this.adjacencyMap.set(node.id, []);
    }

    for (const edge of edges) {
      const fromNode = this.nodesMap.get(edge.from);
      const toNode = this.nodesMap.get(edge.to);
      if (fromNode && toNode) {
        this.adjacencyMap.get(edge.from)?.push({ edge, neighbor: toNode });
      }
    }

    for (const listener of this.listeners) {
      listener();
    }
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getAllEdges(): SpatialEdge[] {
    return this.allEdgesList;
  }

  public getNode(id: string): SpatialNode | undefined {
    return this.nodesMap.get(id);
  }

  public getAllNodes(): SpatialNode[] {
    return Array.from(this.nodesMap.values());
  }

  public getNeighbors(nodeId: string): Array<{ edge: SpatialEdge; neighbor: SpatialNode }> {
    return this.adjacencyMap.get(nodeId) ?? [];
  }

  public getNodesByFloor(floor: FloorId): SpatialNode[] {
    return this.getAllNodes().filter((n) => n.floorId === floor);
  }

  public findNodeByAnchor(anchorId: string): SpatialNode | undefined {
    return this.getAllNodes().find((n) => n.anchorId?.toUpperCase() === anchorId.toUpperCase());
  }

  public findNodeByLabelOrType(query: string, floor?: FloorId): SpatialNode | undefined {
    const q = query.trim().toLowerCase();
    if (!q) return undefined;
    const candidateNodes = floor ? this.getNodesByFloor(floor) : this.getAllNodes();

    // 1. Exact match on label, id, or anchorId
    const exact = candidateNodes.find(
      (n) => n.label.toLowerCase() === q || n.id.toLowerCase() === q || n.anchorId?.toLowerCase() === q,
    );
    if (exact) return exact;

    // 2. Exact match on roomId or departmentId
    const exactRoomOrDept = candidateNodes.find(
      (n) =>
        (n.roomId && n.roomId.toLowerCase() === q) ||
        (n.departmentId && n.departmentId.toLowerCase() === q),
    );
    if (exactRoomOrDept) return exactRoomOrDept;

    // 3. Bidirectional partial match (e.g. "24×7 Pharmacy" matches "Pharmacy", "Diagnostic Laboratory" matches "Laboratory")
    const queryMentionsCorridorOrAnchor =
      q.includes("anchor") ||
      q.includes("corridor") ||
      q.includes("hall") ||
      q.includes("atrium") ||
      q.includes("lift") ||
      q.includes("elevator");

    return candidateNodes.find((n) => {
      // Never accidentally map an unmapped room/department (e.g. "CT Scan Centre" with category "imaging")
      // to a corridor/anchor node unless the query explicitly names an anchor/corridor/atrium.
      if (n.type === "anchor" && !queryMentionsCorridorOrAnchor) {
        return false;
      }

      const labelLower = n.label.toLowerCase();
      if (labelLower.includes(q) || q.includes(labelLower)) return true;

      // Clean underscores, but skip corridor/anchor/elevator node IDs for generic substring fallback
      const idClean = n.id.toLowerCase().replace(/_/g, " ");
      if (n.type !== "anchor" && n.type !== "corridor" && (idClean.includes(q) || q.includes(idClean))) {
        return true;
      }

      // Handle common hall/corridor/lift and Level 2/3 room aliases
      if (n.id === "node_g_central_hall" && (q.includes("central") || q.includes("concourse") || q.includes("hall"))) return true;
      if (n.id.includes("lift2") && (q === "lift 2" || q === "lift" || q === "elevator")) return true;
      if (n.id === "node_g_atrium" && (q.includes("atrium") || q.includes("main lobby") || q.includes("entrance lobby"))) return true;
      if (n.id === "node_g_reception" && (q.includes("reception") || q.includes("help desk") || q.includes("front desk"))) return true;
      if (n.id === "node_l3_nicu" && (q.includes("neonatal") || q.includes("nicu"))) return true;
      if (n.id === "node_l2_ot" && (q.includes("operation theatre") || q.includes("surgical"))) return true;
      if (n.id === "node_l2_wards" && (q.includes("ward") || q.includes("inpatient"))) return true;
      if (n.id === "node_l3_lounge" && (q.includes("family lounge") || q.includes("family waiting"))) return true;
      if (n.id === "node_l3_labour" && (q.includes("labour") || q.includes("delivery"))) return true;

      if (n.departmentId) {
        const deptLower = n.departmentId.toLowerCase();
        if (deptLower.includes(q) || q.includes(deptLower)) return true;
        if (deptLower === "emergency" && (q.includes("casualty") || q.includes("trauma"))) return true;
        if (deptLower === "cardiology" && (q.includes("cardiac") || q.includes("cath") || q.includes("heart") || q.includes("ecg"))) return true;
        if (deptLower === "pharmacy" && (q.includes("pharmacy") || q.includes("dispensary") || q.includes("medicine"))) return true;
        if (deptLower === "laboratory" && (q.includes("lab") || q.includes("pathology") || q.includes("blood test"))) return true;
      }

      if (n.roomId) {
        const roomLower = n.roomId.toLowerCase();
        if (roomLower.includes(q) || q.includes(roomLower)) return true;
      }

      return false;
    });
  }

  /**
   * Validates that all target demo locations are reachable from the default starting anchor.
   */
  public validateDemoConnectivity(startNodeId = "node_anchor_g_atrium"): {
    valid: boolean;
    visitedCount: number;
    unreachable: string[];
  } {
    const visited = new Set<string>();
    const queue = [startNodeId];
    visited.add(startNodeId);

    while (queue.length > 0) {
      const current = queue.shift()!;
      const neighbors = this.getNeighbors(current);
      for (const { neighbor, edge } of neighbors) {
        if (edge.active && !visited.has(neighbor.id)) {
          visited.add(neighbor.id);
          queue.push(neighbor.id);
        }
      }
    }

    const allNodeIds = Array.from(this.nodesMap.keys());
    const unreachable = allNodeIds.filter((id) => !visited.has(id));

    return {
      valid: unreachable.length === 0,
      visitedCount: visited.size,
      unreachable,
    };
  }
}

// Global default graph instance
export const hospitalGraph = new HospitalSpatialGraph();
