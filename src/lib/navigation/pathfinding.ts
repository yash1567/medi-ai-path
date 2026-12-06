import type { FloorId } from "../hospital-data.ts";
import { hospitalGraph, HospitalSpatialGraph } from "./graph.ts";
import type { PathfindingOptions, PathfindingResult, SpatialEdge, SpatialNode } from "./types.ts";

interface PriorityQueueItem {
  nodeId: string;
  priority: number;
}

class MinPriorityQueue {
  private items: PriorityQueueItem[] = [];

  public enqueue(nodeId: string, priority: number) {
    this.items.push({ nodeId, priority });
    this.items.sort((a, b) => a.priority - b.priority);
  }

  public dequeue(): PriorityQueueItem | undefined {
    return this.items.shift();
  }

  public isEmpty(): boolean {
    return this.items.length === 0;
  }
}

/**
 * 3D Euclidean heuristic taking floor levels into account.
 * Node coordinates are in SVG coordinate units (~0.24-0.76 meters per unit across demo edges).
 * Using a conservative scaling factor of 0.2 meters/unit ensures the heuristic is strictly
 * admissible (never overestimates true remaining cost), guaranteeing shortest-path optimality.
 * Elevation difference is estimated at 4.0 meters per floor level.
 */
const METERS_PER_COORDINATE_UNIT = 0.2;

function heuristic(a: SpatialNode, b: SpatialNode): number {
  const dx = (a.x - b.x) * METERS_PER_COORDINATE_UNIT;
  const dy = (a.y - b.y) * METERS_PER_COORDINATE_UNIT;
  const dz = (a.z - b.z) * 4.0;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/**
 * A* Pathfinding implementation on the spatial hospital graph.
 */
export function findPath(
  startNodeId: string,
  targetNodeId: string,
  options: PathfindingOptions = {},
  graph: HospitalSpatialGraph = hospitalGraph,
): PathfindingResult | null {
  const startNode = graph.getNode(startNodeId);
  const targetNode = graph.getNode(targetNodeId);

  if (!startNode || !targetNode) return null;

  const unavailableSet = options.unavailableFacilities
    ? options.unavailableFacilities instanceof Set
      ? options.unavailableFacilities
      : new Set(options.unavailableFacilities)
    : null;

  if (unavailableSet) {
    if (startNode.facilityId && unavailableSet.has(startNode.facilityId)) return null;
    if (targetNode.facilityId && unavailableSet.has(targetNode.facilityId)) return null;
  }

  if (startNodeId === targetNodeId) {
    return {
      nodes: [startNode],
      edges: [],
      totalDistanceM: 0,
      estimatedMinutes: 0,
      floorsTraversed: [startNode.floorId],
    };
  }

  const openSet = new MinPriorityQueue();
  openSet.enqueue(startNodeId, 0);

  const cameFromNode = new Map<string, string>();
  const cameFromEdge = new Map<string, SpatialEdge>();

  const gScore = new Map<string, number>();
  gScore.set(startNodeId, 0);

  const fScore = new Map<string, number>();
  fScore.set(startNodeId, heuristic(startNode, targetNode));

  const closedSet = new Set<string>();

  while (!openSet.isEmpty()) {
    const current = openSet.dequeue()!;
    const currentId = current.nodeId;

    // Prevent unnecessary reprocessing of already-visited nodes
    if (closedSet.has(currentId)) continue;

    if (currentId === targetNodeId) {
      // Reconstruct path
      const pathNodes: SpatialNode[] = [];
      const pathEdges: SpatialEdge[] = [];
      let curr = targetNodeId;

      while (cameFromNode.has(curr)) {
        const node = graph.getNode(curr)!;
        pathNodes.unshift(node);
        const edge = cameFromEdge.get(curr)!;
        pathEdges.unshift(edge);
        curr = cameFromNode.get(curr)!;
      }
      pathNodes.unshift(startNode);

      const totalDistanceM = Math.round(
        pathEdges.reduce((sum, e) => sum + e.distance, 0),
      );

      // Estimate walking pace: ~55m per minute, plus 45 seconds for elevator transition
      const hasElevatorUse = pathEdges.some((e) => e.hasLift);
      const walkMinutes = totalDistanceM / 55;
      const elevatorMinutes = hasElevatorUse ? 0.75 : 0;
      const estimatedMinutes = Math.max(1, Math.round(walkMinutes + elevatorMinutes));

      const floorsTraversed = Array.from(new Set(pathNodes.map((n) => n.floorId)));

      return {
        nodes: pathNodes,
        edges: pathEdges,
        totalDistanceM,
        estimatedMinutes,
        floorsTraversed,
      };
    }

    closedSet.add(currentId);
    const neighbors = graph.getNeighbors(currentId);

    for (const { edge, neighbor } of neighbors) {
      if (closedSet.has(neighbor.id)) continue;
      if (!edge.active) continue;

      // Centralized facility availability constraint (e.g. Lift 2 under maintenance)
      if (unavailableSet) {
        if (edge.facilityId && unavailableSet.has(edge.facilityId)) continue;
        if (neighbor.facilityId && unavailableSet.has(neighbor.facilityId)) continue;
      }

      // Accessibility constraints
      if (options.accessibleOnly && (!edge.accessible || edge.hasStairs)) {
        continue;
      }

      if (options.avoidStairs && edge.hasStairs) {
        continue;
      }

      // Calculate traversal cost with congestion & soft vertical preference weighting.
      // Note: "Prefer lifts" / "Prefer ramps" adjust cost preference rather than hard-banning
      // operational lifts when no alternative inter-floor ramp/stair exists.
      const congestionMultiplier = options.avoidCongestion
        ? 1 + edge.congestion * (options.congestionWeight ?? 1.0)
        : 1 + edge.congestion * 0.2;

      let preferenceMultiplier = 1.0;
      if (edge.hasLift) {
        if (options.preferRamps) preferenceMultiplier *= 1.35;
        if (options.preferLifts === false) preferenceMultiplier *= 1.25;
      }

      // Tiny per-edge tie-breaker (+0.05) prefers direct lift hops (e.g. 3->B1) over redundant multi-stop shaft hops (3->G->B1)
      const tentativeGScore =
        (gScore.get(currentId) ?? Infinity) +
        edge.distance * congestionMultiplier * preferenceMultiplier +
        0.05;

      if (tentativeGScore < (gScore.get(neighbor.id) ?? Infinity)) {
        cameFromNode.set(neighbor.id, currentId);
        cameFromEdge.set(neighbor.id, edge);
        gScore.set(neighbor.id, tentativeGScore);

        const f = tentativeGScore + heuristic(neighbor, targetNode);
        fScore.set(neighbor.id, f);
        openSet.enqueue(neighbor.id, f);
      }
    }
  }

  return null; // No path found
}
