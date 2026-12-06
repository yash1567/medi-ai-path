import type { FloorId } from "../hospital-data.ts";
import { hospitalGraph, HospitalSpatialGraph } from "./graph.ts";
import { findPath } from "./pathfinding.ts";
import { generateRouteInstructions } from "./route-instructions.ts";
import type {
  PathfindingOptions,
  RouteDiagnostics,
  SpatialNavigationRoute,
  SpatialNode,
  SpatialRouteDiagnosticResult,
} from "./types.ts";

export interface RouteEndpointInput {
  name?: string | undefined;
  location?: string | undefined;
  anchorId?: string | undefined;
  floor?: FloorId | undefined;
  floorId?: FloorId | undefined;
  room?: string | undefined;
  departmentId?: string | undefined;
}

/**
 * Resolves any endpoint input (location, anchor, room, department) to a node in the graph.
 */
export function resolveNode(
  input: RouteEndpointInput,
  graph: HospitalSpatialGraph = hospitalGraph,
): SpatialNode | undefined {
  // 1. By anchor ID
  if (input.anchorId) {
    const byAnchor = graph.findNodeByAnchor(input.anchorId);
    if (byAnchor) return byAnchor;
  }

  const floor = input.floorId ?? input.floor;

  // 2. By name or location
  const query = input.name ?? input.location;
  if (query) {
    const byLabel = graph.findNodeByLabelOrType(query, floor);
    if (byLabel) return byLabel;
    if (floor) {
      const byLabelAnyFloor = graph.findNodeByLabelOrType(query);
      if (byLabelAnyFloor) return byLabelAnyFloor;
    }
  }

  // 3. By department ID
  if (input.departmentId) {
    const byDept = graph.findNodeByLabelOrType(input.departmentId, floor);
    if (byDept) return byDept;
    if (floor) {
      const byDeptAnyFloor = graph.findNodeByLabelOrType(input.departmentId);
      if (byDeptAnyFloor) return byDeptAnyFloor;
    }
  }

  // 4. By room
  if (input.room) {
    const byRoom = graph.findNodeByLabelOrType(input.room, floor);
    if (byRoom) return byRoom;
    if (floor) {
      const byRoomAnyFloor = graph.findNodeByLabelOrType(input.room);
      if (byRoomAnyFloor) return byRoomAnyFloor;
    }
  }

  // Do not fall back to arbitrary first node on floor when destination cannot be resolved
  return undefined;
}

/**
 * High-level route builder that executes A* pathfinding, formats turn-by-turn navigation,
 * and returns structured diagnostics explaining why a route succeeded or failed.
 */
export function buildSpatialRouteWithDiagnostics(
  startInput: RouteEndpointInput,
  targetInput: RouteEndpointInput,
  options: PathfindingOptions = {},
  graph: HospitalSpatialGraph = hospitalGraph,
): SpatialRouteDiagnosticResult {
  const startNode = resolveNode(startInput, graph);
  const targetLabel = targetInput.name ?? targetInput.room ?? targetInput.departmentId ?? "selected destination";
  const requestedTargetFloor = targetInput.floorId ?? targetInput.floor;

  if (!startNode) {
    return {
      route: null,
      diagnostics: {
        ok: false,
        reason: "missing_start_node",
        userMessage: "Your starting location is not linked to a mapped indoor corridor point. Please select a verified starting anchor.",
        developerReason: `Start node could not be resolved for input (${startInput.anchorId ?? startInput.location ?? startInput.name ?? "unknown"}).`,
        startFloor: startInput.floorId ?? startInput.floor,
        targetFloor: requestedTargetFloor,
      },
    };
  }

  const targetNode = resolveNode(targetInput, graph);
  if (!targetNode) {
    return {
      route: null,
      diagnostics: {
        ok: false,
        reason: "missing_destination_node",
        userMessage: requestedTargetFloor
          ? `${targetLabel} is listed on Level ${requestedTargetFloor}, but this room does not yet have connected indoor corridor waypoints.`
          : `${targetLabel} does not yet have connected indoor corridor waypoints in the navigation map.`,
        developerReason: `Destination "${targetLabel}" (floor=${requestedTargetFloor ?? "any"}, room=${targetInput.room ?? "none"}) has no mapped node in spatial graph.`,
        startNodeId: startNode.id,
        startFloor: startNode.floorId,
        targetFloor: requestedTargetFloor,
      },
    };
  }

  if (requestedTargetFloor && targetNode.floorId !== requestedTargetFloor) {
    return {
      route: null,
      diagnostics: {
        ok: false,
        reason: "department_mapping_mismatch",
        userMessage: `${targetLabel} is listed on Level ${requestedTargetFloor}, but its map node points to Level ${targetNode.floorId}.`,
        developerReason: `Floor mismatch for "${targetLabel}": expected floor ${requestedTargetFloor}, resolved node ${targetNode.id} on floor ${targetNode.floorId}.`,
        startNodeId: startNode.id,
        targetNodeId: targetNode.id,
        startFloor: startNode.floorId,
        targetFloor: requestedTargetFloor,
      },
    };
  }

  const pathResult = findPath(startNode.id, targetNode.id, options, graph);
  if (pathResult) {
    const steps = generateRouteInstructions(
      pathResult.nodes,
      pathResult.edges,
      Boolean(options.accessibleOnly),
    );
    const route: SpatialNavigationRoute = {
      steps,
      totalDistanceM: pathResult.totalDistanceM,
      estimatedMinutes: pathResult.estimatedMinutes,
      targetFloor: targetNode.floorId,
      pathNodes: pathResult.nodes,
      pathEdges: pathResult.edges,
      floorsTraversed: pathResult.floorsTraversed,
    };

    return {
      route,
      diagnostics: {
        ok: true,
        reason: "none",
        userMessage: "Route calculated successfully.",
        developerReason: `Path found from ${startNode.id} to ${targetNode.id} (${route.totalDistanceM}m, ${steps.length} steps).`,
        startNodeId: startNode.id,
        targetNodeId: targetNode.id,
        startFloor: startNode.floorId,
        targetFloor: targetNode.floorId,
      },
    };
  }

  // Path failed even though both startNode and targetNode exist. Probe exact cause:
  const unavailableList = Array.isArray(options.unavailableFacilities)
    ? options.unavailableFacilities
    : options.unavailableFacilities
      ? Array.from(options.unavailableFacilities)
      : [];

  const withoutFacilityBlocks = findPath(
    startNode.id,
    targetNode.id,
    { ...options, unavailableFacilities: [] },
    graph,
  );

  if (withoutFacilityBlocks) {
    const blockedSet = new Set(unavailableList);
    const blockedFacilities = Array.from(
      new Set([
        ...withoutFacilityBlocks.edges
          .map((e) => e.facilityId)
          .filter((id): id is string => Boolean(id && blockedSet.has(id))),
        ...withoutFacilityBlocks.nodes
          .map((n) => n.facilityId)
          .filter((id): id is string => Boolean(id && blockedSet.has(id))),
      ]),
    );
    const usesLift2 = blockedFacilities.includes("lift-2");
    return {
      route: null,
      diagnostics: {
        ok: false,
        reason: "unavailable_facility",
        userMessage: usesLift2
          ? `Lift 2 is currently under maintenance, and there is no alternate floor connection to reach ${targetNode.label} on Level ${targetNode.floorId}.`
          : `A required corridor or facility (${blockedFacilities.join(", ") || "facility restriction"}) along this path is currently closed or under maintenance.`,
        developerReason: `Path from ${startNode.id} to ${targetNode.id} blocked by unavailable facilities: [${blockedFacilities.join(", ")}].`,
        startNodeId: startNode.id,
        targetNodeId: targetNode.id,
        startFloor: startNode.floorId,
        targetFloor: targetNode.floorId,
        blockedFacilityIds: blockedFacilities,
      },
    };
  }

  const withoutA11yBlocks = findPath(
    startNode.id,
    targetNode.id,
    { ...options, accessibleOnly: false, avoidStairs: false },
    graph,
  );

  if (withoutA11yBlocks) {
    return {
      route: null,
      diagnostics: {
        ok: false,
        reason: "accessibility_restriction",
        userMessage: `No step-free or stairs-free route is currently available to reach ${targetNode.label} under the active accessibility filters.`,
        developerReason: `Path from ${startNode.id} to ${targetNode.id} blocked by accessibility constraints (accessibleOnly=${Boolean(options.accessibleOnly)}, avoidStairs=${Boolean(options.avoidStairs)}).`,
        startNodeId: startNode.id,
        targetNodeId: targetNode.id,
        startFloor: startNode.floorId,
        targetFloor: targetNode.floorId,
      },
    };
  }

  const unconstrained = findPath(startNode.id, targetNode.id, {}, graph);
  if (unconstrained && unavailableList.length > 0) {
    return {
      route: null,
      diagnostics: {
        ok: false,
        reason: "unavailable_facility",
        userMessage: `Required facilities or accessible corridors needed to reach ${targetNode.label} are currently unavailable.`,
        developerReason: `Path from ${startNode.id} to ${targetNode.id} blocked by combined unavailable facilities [${unavailableList.join(", ")}] and accessibility constraints.`,
        startNodeId: startNode.id,
        targetNodeId: targetNode.id,
        startFloor: startNode.floorId,
        targetFloor: targetNode.floorId,
        blockedFacilityIds: unavailableList,
      },
    };
  }

  const isCrossFloor = startNode.floorId !== targetNode.floorId;
  return {
    route: null,
    diagnostics: {
      ok: false,
      reason: isCrossFloor ? "invalid_floor_transition" : "missing_connection",
      userMessage: isCrossFloor
        ? `No working lift or stair connection links Level ${startNode.floorId} to Level ${targetNode.floorId} for ${targetNode.label}.`
        : `${targetNode.label} has no active corridor path connecting it to your starting location.`,
      developerReason: `Disconnected graph between ${startNode.id} (floor=${startNode.floorId}) and ${targetNode.id} (floor=${targetNode.floorId}).`,
      startNodeId: startNode.id,
      targetNodeId: targetNode.id,
      startFloor: startNode.floorId,
      targetFloor: targetNode.floorId,
    },
  };
}

export function diagnoseSpatialRoute(
  startInput: RouteEndpointInput,
  targetInput: RouteEndpointInput,
  options: PathfindingOptions = {},
  graph: HospitalSpatialGraph = hospitalGraph,
): RouteDiagnostics {
  return buildSpatialRouteWithDiagnostics(startInput, targetInput, options, graph).diagnostics;
}

/**
 * High-level route builder that executes A* pathfinding and formats turn-by-turn navigation.
 */
export function buildSpatialRoute(
  startInput: RouteEndpointInput,
  targetInput: RouteEndpointInput,
  options: PathfindingOptions = {},
  graph: HospitalSpatialGraph = hospitalGraph,
): SpatialNavigationRoute | null {
  return buildSpatialRouteWithDiagnostics(startInput, targetInput, options, graph).route;
}
