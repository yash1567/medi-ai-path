import { hospitalGraph } from "./graph.ts";
import type { CurrentLocation } from "../app-state.tsx";
import type { SpatialNode } from "./types.ts";

export interface QRAnchorResolutionResult {
  valid: boolean;
  anchorId?: string;
  node?: SpatialNode;
  location?: CurrentLocation;
  error?: string;
}

/**
 * Parses and validates an indoor QR code payload against the hospital's registered spatial graph.
 * Supports:
 * - Direct anchor codes (e.g. "G-ATR-014", "1-COR-108", "B1-IMG-001")
 * - URL formats (e.g. "https://medinav.ai?anchor=G-ATR-014" or "https://medinav.ai/scan?code=1-COR-108")
 * - JSON structures (e.g. `{"anchorId":"G-ATR-014"}`)
 */
export function parseAndValidateQRPayload(rawText: string): QRAnchorResolutionResult {
  const trimmed = (rawText || "").trim();
  if (!trimmed) {
    return { valid: false, error: "Empty QR code detected." };
  }

  let candidateId: string | null = null;

  // 1. Try URL parsing
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    try {
      const url = new URL(trimmed);
      candidateId =
        url.searchParams.get("anchor") ||
        url.searchParams.get("code") ||
        url.searchParams.get("anchorId") ||
        url.searchParams.get("id");

      if (!candidateId) {
        // Path fallback e.g. https://medinav.ai/anchor/G-ATR-014
        const parts = url.pathname.split("/").filter(Boolean);
        const lastPart = parts[parts.length - 1];
        if (lastPart && /^[A-Za-z0-9]{1,2}-[A-Za-z0-9]{2,4}-[A-Za-z0-9]{2,4}$/.test(lastPart)) {
          candidateId = lastPart;
        }
      }
    } catch {
      // not a valid URL, fall through
    }
  }

  // 2. Try JSON parsing
  if (!candidateId && trimmed.startsWith("{") && trimmed.endsWith("}")) {
    try {
      const parsed = JSON.parse(trimmed);
      candidateId = parsed.anchorId || parsed.anchor || parsed.id || parsed.code;
    } catch {
      // not JSON, fall through
    }
  }

  // 3. Fallback to direct string or regex pattern extraction
  if (!candidateId) {
    const match = trimmed.match(/\b([A-Za-z0-9]{1,2}-[A-Za-z0-9]{2,4}-[A-Za-z0-9]{2,4})\b/);
    if (match && match[1]) {
      candidateId = match[1];
    } else {
      candidateId = trimmed;
    }
  }

  if (!candidateId) {
    return { valid: false, error: "No recognizable anchor identifier in QR code." };
  }

  // 4. Validate candidate against registered hospital spatial graph
  const node = hospitalGraph.findNodeByAnchor(candidateId);
  if (!node || !node.anchorId) {
    return {
      valid: false,
      anchorId: candidateId,
      error: `Unknown QR anchor "${candidateId}". Valid registered anchors are: G-ATR-014 (Atrium), 1-COR-108 (Level 1), B1-IMG-001 (Basement).`,
    };
  }

  // Determine user-friendly floor label
  let floorLabel = "Ground Floor";
  if (node.floorId === "B1") floorLabel = "Basement 1";
  else if (node.floorId === "1") floorLabel = "Level 1";
  else if (node.floorId === "2") floorLabel = "Level 2";
  else if (node.floorId === "3") floorLabel = "Level 3";

  // Determine user-friendly physical location name
  let locationName = "Main Atrium";
  if (node.id === "node_anchor_g_atrium") {
    locationName = "Main Atrium";
  } else if (node.id === "node_anchor_l1_east") {
    locationName = "East Wing Corridor";
  } else if (node.id === "node_anchor_b1_imaging") {
    locationName = "Imaging Block Entrance";
  } else {
    locationName = node.label.replace(/^Anchor\s+/i, "");
  }

  const location: CurrentLocation = {
    hospital: "Apollo Metro Institute",
    floor: floorLabel,
    floorId: node.floorId,
    location: locationName,
    anchorId: node.anchorId,
    locationSource: "qr",
  };

  return {
    valid: true,
    anchorId: node.anchorId,
    node,
    location,
  };
}

