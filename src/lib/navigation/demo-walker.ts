import type { FloorId } from "../hospital-data.ts";
import type { SpatialEdge, SpatialNode } from "./types.ts";

/**
 * Distinguishes simulated demonstration movement from future hardware indoor positioning
 * (BLE beacons, UWB, Wi-Fi RTT, or continuous visual QR tracking).
 */
export type PositioningSourceMode = "demo_simulation" | "real_positioning";

export interface IndoorPositioningProvider {
  id: string;
  label: string;
  source: PositioningSourceMode;
  isHardwareConnected: boolean;
}

export const DEMO_POSITIONING_PROVIDER: IndoorPositioningProvider = {
  id: "demo-waypoint-walker",
  label: "Demo Simulation (Waypoint Interpolation — No Hardware Positioning Connected)",
  source: "demo_simulation",
  isHardwareConnected: false,
};

export type DemoSpeedMultiplier = 0.5 | 1 | 2 | 4;

export const DEMO_SPEED_OPTIONS: Array<{ value: DemoSpeedMultiplier; label: string }> = [
  { value: 0.5, label: "0.5×" },
  { value: 1, label: "1×" },
  { value: 2, label: "2×" },
  { value: 4, label: "4×" },
];

/** Base hospital walking pace matching A* ETA math (~55 metres/min = ~0.917 m/s). */
export const BASE_WALK_SPEED_MPS = 55 / 60;
/** Simulated elevator transit equivalent rate so a 1-floor (12m) lift ride lasts ~6s at 1×. */
export const BASE_ELEVATOR_SPEED_MPS = 2.0;

export interface RouteGeometrySegment {
  index: number;
  fromNode: SpatialNode;
  toNode: SpatialNode;
  edge: SpatialEdge;
  distanceM: number;
  startDistM: number;
  endDistM: number;
  transitionType: "walk" | "elevator" | "stairs" | "ramp";
}

export interface RouteGeometryValidation {
  valid: boolean;
  reason?: string;
  segments: RouteGeometrySegment[];
  totalDistanceM: number;
}

export interface RouteForSimulation {
  steps: ReadonlyArray<{
    id: number;
    text: string;
    dist: string;
    floor: FloorId;
    nodeId?: string | undefined;
  }>;
  totalDistanceM: number;
  estimatedMinutes: number;
  pathNodes?: SpatialNode[] | undefined;
  pathEdges?: SpatialEdge[] | undefined;
}

export interface LiveIndoorPosition {
  x: number;
  y: number;
  floorId: FloorId;
  nodeId: string;
  segmentIndex: number;
  source: PositioningSourceMode;
  transitionType: "walk" | "elevator" | "stairs" | "ramp" | "arrived";
  label: string;
}

export interface DemoSimulationSnapshot {
  traveledDistanceM: number;
  totalDistanceM: number;
  remainingDistanceM: number;
  progressPercent: number;
  etaMinutes: number;
  stepIndex: number;
  currentFloorId: FloorId;
  position: LiveIndoorPosition | null;
  completed: boolean;
}

/**
 * Validates that the computed A* route has complete waypoint coordinates and edge distances
 * before starting simulated movement (never fabricates missing geometry).
 */
export function validateRouteGeometryForSimulation(
  route: RouteForSimulation | null | undefined,
): RouteGeometryValidation {
  if (!route) {
    return { valid: false, reason: "No calculated route is active.", segments: [], totalDistanceM: 0 };
  }

  const nodes = route.pathNodes ?? [];
  const edges = route.pathEdges ?? [];

  if (nodes.length < 2 || edges.length === 0) {
    return {
      valid: false,
      reason: "Route lacks multi-waypoint geometry needed for simulated walking.",
      segments: [],
      totalDistanceM: 0,
    };
  }

  if (edges.length !== nodes.length - 1) {
    return {
      valid: false,
      reason: `Route node/edge mismatch (${nodes.length} nodes vs ${edges.length} edges).`,
      segments: [],
      totalDistanceM: 0,
    };
  }

  const segments: RouteGeometrySegment[] = [];
  let cursor = 0;

  for (let i = 0; i < edges.length; i++) {
    const fromNode = nodes[i];
    const toNode = nodes[i + 1];
    const edge = edges[i];

    if (
      !fromNode ||
      !toNode ||
      !edge ||
      !Number.isFinite(fromNode.x) ||
      !Number.isFinite(fromNode.y) ||
      !Number.isFinite(toNode.x) ||
      !Number.isFinite(toNode.y) ||
      !Number.isFinite(edge.distance) ||
      edge.distance <= 0
    ) {
      return {
        valid: false,
        reason: `Incomplete spatial geometry on route segment ${i + 1}.`,
        segments: [],
        totalDistanceM: 0,
      };
    }

    const isVertical = fromNode.floorId !== toNode.floorId || edge.hasLift || edge.hasStairs;
    const transitionType: RouteGeometrySegment["transitionType"] = edge.hasLift
      ? "elevator"
      : edge.hasStairs
        ? "stairs"
        : isVertical
          ? "ramp"
          : "walk";

    const distanceM = edge.distance;
    segments.push({
      index: i,
      fromNode,
      toNode,
      edge,
      distanceM,
      startDistM: cursor,
      endDistM: cursor + distanceM,
      transitionType,
    });
    cursor += distanceM;
  }

  return {
    valid: true,
    segments,
    totalDistanceM: Math.round(cursor),
  };
}

/**
 * Evaluates simulated indoor coordinates, remaining distance, ETA, progress %,
 * and active step index strictly from cumulative distance traveled along route segments.
 */
export function evaluateDemoProgress(
  route: RouteForSimulation | null | undefined,
  traveledDistanceM: number,
  completed = false,
): DemoSimulationSnapshot {
  const validation = validateRouteGeometryForSimulation(route);
  const steps = route?.steps ?? [];

  if (!validation.valid || validation.segments.length === 0) {
    const fallbackTotal = route?.totalDistanceM ?? 0;
    const fallbackFloor = steps[0]?.floor ?? "G";
    return {
      traveledDistanceM: 0,
      totalDistanceM: fallbackTotal,
      remainingDistanceM: completed ? 0 : fallbackTotal,
      progressPercent: completed ? 100 : 0,
      etaMinutes: completed ? 0 : (route?.estimatedMinutes ?? 0),
      stepIndex: 0,
      currentFloorId: fallbackFloor,
      position: null,
      completed,
    };
  }

  const segments = validation.segments;
  const totalDistExact = segments[segments.length - 1]!.endDistM;
  const totalDistanceM = Math.round(totalDistExact);
  const clampedTraveled = completed
    ? totalDistExact
    : Math.max(0, Math.min(totalDistExact, traveledDistanceM));

  if (completed) {
    const finalSeg = segments[segments.length - 1]!;
    const finalNode = finalSeg.toNode;
    return {
      traveledDistanceM: totalDistExact,
      totalDistanceM,
      remainingDistanceM: 0,
      progressPercent: 100,
      etaMinutes: 0,
      stepIndex: Math.max(0, steps.length - 1),
      currentFloorId: finalNode.floorId,
      position: {
        x: finalNode.x,
        y: finalNode.y,
        floorId: finalNode.floorId,
        nodeId: finalNode.id,
        segmentIndex: finalSeg.index,
        source: "demo_simulation",
        transitionType: "arrived",
        label: finalNode.label,
      },
      completed: true,
    };
  }

  // Locate active segment for current traveledDistanceM
  let activeSeg = segments[0]!;
  for (const seg of segments) {
    if (clampedTraveled < seg.endDistM || seg.index === segments.length - 1) {
      activeSeg = seg;
      break;
    }
  }

  const localDist = Math.max(0, clampedTraveled - activeSeg.startDistM);
  const t = Math.max(0, Math.min(1, localDist / activeSeg.distanceM));

  // Position interpolation: continuous linear movement on same-floor corridors;
  // floor-aware transfer at midpoint for elevator/stairs/ramp transitions.
  let posX: number;
  let posY: number;
  let posFloor: FloorId;
  let posNodeId: string;
  let posLabel: string;

  if (activeSeg.transitionType === "walk") {
    posX = activeSeg.fromNode.x + (activeSeg.toNode.x - activeSeg.fromNode.x) * t;
    posY = activeSeg.fromNode.y + (activeSeg.toNode.y - activeSeg.fromNode.y) * t;
    posFloor = activeSeg.fromNode.floorId;
    posNodeId = t < 0.5 ? activeSeg.fromNode.id : activeSeg.toNode.id;
    posLabel = `${activeSeg.fromNode.label} → ${activeSeg.toNode.label}`;
  } else {
    const arrivedNextFloor = t >= 0.5;
    const anchorNode = arrivedNextFloor ? activeSeg.toNode : activeSeg.fromNode;
    posX = anchorNode.x;
    posY = anchorNode.y;
    posFloor = anchorNode.floorId;
    posNodeId = anchorNode.id;
    const transitLabel =
      activeSeg.transitionType === "elevator"
        ? "Lift 2"
        : activeSeg.transitionType === "stairs"
          ? "Stairs"
          : "Ramp";
    posLabel = arrivedNextFloor
      ? `${transitLabel} arriving Level ${activeSeg.toNode.floorId}`
      : `${transitLabel} to Level ${activeSeg.toNode.floorId}`;
  }

  // Compute remaining distance directly from remaining segments
  const remainingExactM = Math.max(0, totalDistExact - clampedTraveled);
  const remainingDistanceM = Math.max(0, Math.round(remainingExactM));

  // Compute remaining ETA based on remaining walking distance + remaining lift transitions
  let remainingWalkM = 0;
  let remainingLifts = 0;
  for (const seg of segments) {
    if (seg.endDistM <= clampedTraveled) continue;
    const segRemaining = Math.min(seg.distanceM, seg.endDistM - clampedTraveled);
    if (seg.transitionType === "elevator") {
      remainingLifts += segRemaining / seg.distanceM;
    }
    remainingWalkM += segRemaining;
  }
  const etaMinutes =
    remainingDistanceM <= 0
      ? 0
      : Math.max(1, Math.round(remainingWalkM / 55 + remainingLifts * 0.75));

  // Never show 100% until final waypoint is explicitly completed
  const rawPct = totalDistExact > 0 ? Math.round((clampedTraveled / totalDistExact) * 100) : 0;
  const progressPercent = clampedTraveled <= 0 ? 0 : Math.min(99, Math.max(1, rawPct));

  const stepIndex =
    steps.length > 0
      ? Math.min(steps.length - 1, Math.max(0, activeSeg.index))
      : 0;

  return {
    traveledDistanceM: clampedTraveled,
    totalDistanceM,
    remainingDistanceM,
    progressPercent,
    etaMinutes,
    stepIndex,
    currentFloorId: posFloor,
    position: {
      x: posX,
      y: posY,
      floorId: posFloor,
      nodeId: posNodeId,
      segmentIndex: activeSeg.index,
      source: "demo_simulation",
      transitionType: activeSeg.transitionType,
      label: posLabel,
    },
    completed: false,
  };
}

/**
 * Advances simulated traveled distance by elapsed time `dtSec` at the selected speed multiplier,
 * respecting walking vs vertical transition rates.
 */
export function advanceDemoWalkerDistance(
  route: RouteForSimulation | null | undefined,
  currentTraveledM: number,
  dtSec: number,
  speedMultiplier: DemoSpeedMultiplier,
): { nextDistanceM: number; reachedEnd: boolean } {
  const validation = validateRouteGeometryForSimulation(route);
  if (!validation.valid || validation.segments.length === 0 || dtSec <= 0 || speedMultiplier <= 0) {
    return { nextDistanceM: currentTraveledM, reachedEnd: false };
  }

  const segments = validation.segments;
  const totalDistExact = segments[segments.length - 1]!.endDistM;

  let activeSeg = segments[segments.length - 1]!;
  for (const seg of segments) {
    if (currentTraveledM < seg.endDistM) {
      activeSeg = seg;
      break;
    }
  }

  const baseRate =
    activeSeg.transitionType === "elevator" ? BASE_ELEVATOR_SPEED_MPS : BASE_WALK_SPEED_MPS;
  const deltaM = baseRate * speedMultiplier * dtSec;
  const nextDistanceM = Math.min(totalDistExact, currentTraveledM + deltaM);
  const reachedEnd = nextDistanceM >= totalDistExact - 1e-6;

  return {
    nextDistanceM: reachedEnd ? totalDistExact : nextDistanceM,
    reachedEnd,
  };
}

/**
 * Returns the cumulative start distance (in metres) for a given step/segment index,
 * keeping manual Next/Previous Step controls synchronized with continuous demo walking.
 */
export function getStepStartDistanceM(
  route: RouteForSimulation | null | undefined,
  stepIndex: number,
): number {
  const validation = validateRouteGeometryForSimulation(route);
  if (!validation.valid || validation.segments.length === 0) return 0;
  const clampedIdx = Math.max(0, Math.min(validation.segments.length - 1, stepIndex));
  return validation.segments[clampedIdx]?.startDistM ?? 0;
}
