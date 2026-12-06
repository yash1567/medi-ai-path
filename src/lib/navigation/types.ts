import type { FloorId } from "../hospital-data";

export type NodeType =
  | "anchor"
  | "room"
  | "corridor"
  | "elevator"
  | "stairs"
  | "entrance"
  | "facility";

export interface SpatialNode {
  id: string;
  floorId: FloorId;
  x: number;
  y: number;
  z: number;
  type: NodeType;
  label: string;
  anchorId?: string;
  roomId?: string;
  departmentId?: string;
  facilityId?: string;
  isDemoLayout?: boolean;
}

export interface SpatialEdge {
  id: string;
  from: string;
  to: string;
  distance: number;
  accessible: boolean;
  active: boolean;
  hasStairs: boolean;
  hasLift: boolean;
  congestion: number; // 0.0 (empty) to 1.0 (heavily congested)
  facilityId?: string;
  isDemoLayout?: boolean;
}

export interface PathfindingOptions {
  accessibleOnly?: boolean | undefined;
  avoidStairs?: boolean | undefined;
  preferLifts?: boolean | undefined;
  preferRamps?: boolean | undefined;
  avoidCongestion?: boolean | undefined;
  congestionWeight?: number | undefined; // Cost multiplier for congestion
  unavailableFacilities?: Set<string> | string[] | undefined;
}

export interface PathfindingResult {
  nodes: SpatialNode[];
  edges: SpatialEdge[];
  totalDistanceM: number;
  estimatedMinutes: number;
  floorsTraversed: FloorId[];
}

export type StepTurn = "straight" | "turn-left" | "turn-right" | "slight-left" | "slight-right" | "elevator" | "arrive";

export interface NavigationRouteStep {
  id: number;
  text: string;
  dist: string;
  floor: FloorId;
  nodeId?: string;
  turn?: StepTurn;
}

export interface SpatialNavigationRoute {
  steps: NavigationRouteStep[];
  totalDistanceM: number;
  estimatedMinutes: number;
  targetFloor: FloorId;
  pathNodes: SpatialNode[];
  pathEdges: SpatialEdge[];
  floorsTraversed: FloorId[];
}

export type RouteFailureReason =
  | "none"
  | "unverified_origin"
  | "missing_start_node"
  | "missing_destination_node"
  | "unavailable_facility"
  | "accessibility_restriction"
  | "invalid_floor_transition"
  | "department_mapping_mismatch"
  | "missing_connection";

export interface RouteDiagnostics {
  ok: boolean;
  reason: RouteFailureReason;
  userMessage: string;
  developerReason: string;
  startNodeId?: string | undefined;
  targetNodeId?: string | undefined;
  startFloor?: FloorId | undefined;
  targetFloor?: FloorId | undefined;
  blockedFacilityIds?: string[] | undefined;
}

export interface SpatialRouteDiagnosticResult {
  route: SpatialNavigationRoute | null;
  diagnostics: RouteDiagnostics;
}
