import type { FloorId } from "../hospital-data.ts";
import type { NavigationRouteStep, SpatialEdge, SpatialNode, StepTurn } from "./types.ts";

/**
 * Computes turning angle between two successive 2D vectors in degrees.
 * Returns positive for right turn, negative for left turn.
 */
function calculateTurnAngle(
  prev: { x: number; y: number },
  curr: { x: number; y: number },
  next: { x: number; y: number },
): number {
  const v1x = curr.x - prev.x;
  const v1y = curr.y - prev.y;
  const v2x = next.x - curr.x;
  const v2y = next.y - curr.y;

  const cross = v1x * v2y - v1y * v2x;
  const dot = v1x * v2x + v1y * v2y;

  return (Math.atan2(cross, dot) * 180) / Math.PI;
}

function classifyTurn(angleDeg: number): StepTurn {
  if (angleDeg > 35 && angleDeg < 145) return "turn-right";
  if (angleDeg < -35 && angleDeg > -145) return "turn-left";
  if (angleDeg >= 15 && angleDeg <= 35) return "slight-right";
  if (angleDeg <= -15 && angleDeg >= -35) return "slight-left";
  return "straight";
}

function getStartInstruction(currNode: SpatialNode, nextNode: SpatialNode): string {
  if (currNode.id === "node_anchor_g_atrium") {
    return "Start at Main Atrium anchor (Anchor G-ATR-014) and proceed through the Ground Floor corridor.";
  }
  if (currNode.id === "node_anchor_l1_east") {
    return "Start at East Wing Corridor anchor (Anchor 1-COR-108) and follow the East Wing Corridor.";
  }
  if (currNode.id === "node_anchor_b1_imaging") {
    return "Start at Imaging Block anchor (Anchor B1-IMG-001) and proceed along the Imaging Block corridor.";
  }
  if (currNode.type === "anchor") {
    return `Start at ${currNode.label} and proceed along the corridor.`;
  }
  return `Head straight from ${currNode.label} toward ${nextNode.label}.`;
}

function getIntermediateInstruction(
  prevNode: SpatialNode | undefined,
  currNode: SpatialNode,
  nextNode: SpatialNode,
): { text: string; turn: StepTurn } {
  if (currNode.type === "elevator") {
    if (nextNode.id === "node_anchor_l1_east" || nextNode.id === "node_l1_east_corridor") {
      return { text: "Follow the East Wing Corridor.", turn: "straight" };
    }
    if (nextNode.id === "node_anchor_b1_imaging" || nextNode.id === "node_b1_imaging") {
      return { text: "Follow the Basement Imaging corridor.", turn: "straight" };
    }
    if (nextNode.id === "node_anchor_g_atrium" || nextNode.id === "node_g_atrium" || nextNode.id === "node_g_central_hall") {
      return { text: "Proceed into the Ground Floor Main Atrium.", turn: "straight" };
    }
    return { text: `Exit the lift and proceed toward ${nextNode.label}.`, turn: "straight" };
  }
  if (nextNode.type === "elevator") {
    return { text: `Reach ${nextNode.label}.`, turn: "straight" };
  }
  if (nextNode.id === "node_g_central_hall") {
    return { text: "Proceed through Ground Central Concourse.", turn: "straight" };
  }
  if (nextNode.id === "node_l1_east_corridor") {
    return { text: "Follow the East Wing Corridor.", turn: "straight" };
  }
  if (nextNode.id === "node_b1_imaging") {
    return { text: "Follow the Basement Imaging corridor.", turn: "straight" };
  }
  if (nextNode.id === "node_g_atrium") {
    return { text: "Proceed into the Ground Floor Main Atrium.", turn: "straight" };
  }

  let turn: StepTurn = "straight";
  if (prevNode && prevNode.floorId === currNode.floorId && currNode.floorId === nextNode.floorId) {
    const angle = calculateTurnAngle(prevNode, currNode, nextNode);
    turn = classifyTurn(angle);
  }

  if (turn === "turn-right" || turn === "slight-right") {
    return { text: `Turn right toward ${nextNode.label}.`, turn };
  }
  if (turn === "turn-left" || turn === "slight-left") {
    return { text: `Turn left toward ${nextNode.label}.`, turn };
  }
  return { text: `Proceed toward ${nextNode.label}.`, turn: "straight" };
}

/**
 * Transforms raw spatial path nodes and edges into human-friendly turn-by-turn route instructions.
 */
export function generateRouteInstructions(
  nodes: SpatialNode[],
  edges: SpatialEdge[],
  accessible = false,
): NavigationRouteStep[] {
  if (nodes.length === 0) return [];
  const first = nodes[0];
  if (!first) return [];

  // Single-node route: User is already at the destination
  if (nodes.length === 1) {
    return [
      {
        id: 1,
        text: `You are already at ${first.label}.`,
        dist: "0 m",
        floor: first.floorId,
        nodeId: first.id,
        turn: "arrive",
      },
    ];
  }

  // Two-node route: Must include both start and arrival instructions
  if (nodes.length === 2) {
    const startNode = nodes[0]!;
    const endNode = nodes[1]!;
    const edge = edges[0];
    const edgeDist = edge ? edge.distance : Math.round(Math.hypot(endNode.x - startNode.x, endNode.y - startNode.y));
    const roomSuffix = endNode.roomId ? ` (Room ${endNode.roomId})` : "";

    // Vertical transition
    if (startNode.floorId !== endNode.floorId || edge?.hasLift || edge?.hasStairs) {
      const isStairs = Boolean(edge?.hasStairs || startNode.type === "stairs" || endNode.type === "stairs");
      const liftMatch = startNode.label.match(/lift\s*\w+/i) || endNode.label.match(/lift\s*\w+/i);
      const transitName = isStairs ? "the stairs" : liftMatch ? liftMatch[0] : "the elevator";
      const transitText = isStairs
        ? `Take ${transitName} to Level ${endNode.floorId}.`
        : accessible
          ? `Take ${transitName} (Step-free wheelchair accessible) to Level ${endNode.floorId}.`
          : `Take ${transitName} to Level ${endNode.floorId}.`;

      return [
        {
          id: 1,
          text: transitText,
          dist: isStairs ? "Stairs" : "Elevator",
          floor: endNode.floorId,
          nodeId: endNode.id,
          turn: isStairs ? "straight" : "elevator",
        },
        {
          id: 2,
          text: `Arrive at ${endNode.label}${roomSuffix}.`,
          dist: "Arrived",
          floor: endNode.floorId,
          nodeId: endNode.id,
          turn: "arrive",
        },
      ];
    }

    const startText = getStartInstruction(startNode, endNode);

    return [
      {
        id: 1,
        text: startText,
        dist: `${edgeDist} m`,
        floor: startNode.floorId,
        nodeId: startNode.id,
        turn: "straight",
      },
      {
        id: 2,
        text: `Arrive at ${endNode.label}${roomSuffix}.`,
        dist: "Arrived",
        floor: endNode.floorId,
        nodeId: endNode.id,
        turn: "arrive",
      },
    ];
  }

  // Multi-node route (3 or more nodes)
  const steps: NavigationRouteStep[] = [];
  let stepIndex = 1;

  for (let i = 0; i < nodes.length - 1; i++) {
    const currNode = nodes[i];
    const nextNode = nodes[i + 1];
    if (!currNode || !nextNode) continue;

    const edge = edges[i];
    const edgeDist = edge ? edge.distance : Math.round(Math.hypot(nextNode.x - currNode.x, nextNode.y - currNode.y));

    // Case 1: Multi-floor elevator / stairs transition
    if (currNode.floorId !== nextNode.floorId || edge?.hasLift || edge?.hasStairs) {
      const isStairs = Boolean(edge?.hasStairs || currNode.type === "stairs" || nextNode.type === "stairs");
      const liftMatch = currNode.label.match(/lift\s*\w+/i) || nextNode.label.match(/lift\s*\w+/i);
      const transitName = isStairs ? "the stairs" : liftMatch ? liftMatch[0] : "the elevator";
      const transitText = isStairs
        ? `Take ${transitName} to Level ${nextNode.floorId}.`
        : accessible
          ? `Take ${transitName} (Step-free wheelchair accessible) to Level ${nextNode.floorId}.`
          : `Take ${transitName} to Level ${nextNode.floorId}.`;

      steps.push({
        id: stepIndex++,
        text: transitText,
        dist: isStairs ? "Stairs" : "Elevator",
        floor: nextNode.floorId,
        nodeId: nextNode.id,
        turn: isStairs ? "straight" : "elevator",
      });
      continue;
    }

    // Case 2: Initial start step
    if (i === 0) {
      const startText = getStartInstruction(currNode, nextNode);

      steps.push({
        id: stepIndex++,
        text: startText,
        dist: `${edgeDist} m`,
        floor: currNode.floorId,
        nodeId: currNode.id,
        turn: "straight",
      });
      continue;
    }

    // Case 3: Final arrival step
    if (i === nodes.length - 2) {
      const prevNode = nodes[i - 1];
      let side = "";
      if (prevNode && prevNode.floorId === currNode.floorId && currNode.floorId === nextNode.floorId) {
        const angle = calculateTurnAngle(prevNode, currNode, nextNode);
        if (angle > 20) side = " on your right";
        else if (angle < -20) side = " on your left";
      }

      const roomSuffix = nextNode.roomId ? ` (Room ${nextNode.roomId})` : "";
      steps.push({
        id: stepIndex++,
        text: `Arrive at ${nextNode.label}${roomSuffix}${side}.`,
        dist: `${edgeDist} m`,
        floor: nextNode.floorId,
        nodeId: nextNode.id,
        turn: "arrive",
      });
      continue;
    }

    // Case 4: Corridor turns & wayfinding
    const prevNode = nodes[i - 1];
    const { text: turnText, turn } = getIntermediateInstruction(prevNode, currNode, nextNode);

    steps.push({
      id: stepIndex++,
      text: turnText,
      dist: `${edgeDist} m`,
      floor: currNode.floorId,
      nodeId: currNode.id,
      turn,
    });
  }

  return steps;
}
