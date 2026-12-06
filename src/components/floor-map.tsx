import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type TouchEvent as ReactTouchEvent } from "react";
import { AlertTriangle, Info, MapPinOff, Minus, Plus, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import { FLOOR_LAYOUT_STATUS, FLOOR_SVG_ROOMS, type FloorId } from "@/lib/hospital-data";
import type { SpatialNode } from "@/lib/navigation/types";
import {
  DEFAULT_CURRENT_LOCATION,
  isLocationVerified,
  type CurrentLocation,
  type NavigationRoute,
} from "@/lib/app-state";
import { buildSpatialRoute, resolveNode } from "@/lib/navigation/route-builder";
import { hospitalGraph } from "@/lib/navigation/graph";
import type { LiveIndoorPosition } from "@/lib/navigation/demo-walker";

export interface FloorMapProps {
  floor: FloorId;
  destination?: string | undefined;
  destinationFloor?: FloorId | undefined;
  onSelectFloor?: ((floor: FloorId) => void) | undefined;
  className?: string | undefined;
  /** Draws the animated A* route + live position puck. */
  showRoute?: boolean | undefined;
  wheelchair?: boolean | undefined;
  route?: NavigationRoute | null | undefined;
  currentLocation?: CurrentLocation | undefined;
  /** Active demo-step spatial node ID for simulated indoor movement puck. */
  activeNodeId?: string | undefined;
  /** Live interpolated indoor position (clearly tagged demo_simulation vs real_positioning). */
  simulatedPosition?: LiveIndoorPosition | null | undefined;
  /** Unavailable facility keys (e.g. ["lift-2"]) for accurate elevator status badge. */
  unavailableFacilities?: string[] | undefined;
}

/** Fallback origins on each floor (Lift 2 shaft on upper/basement levels, Atrium on Ground). */
const ORIGIN: Record<FloorId, { x: number; y: number }> = {
  B1: { x: 155, y: 100 },
  G: { x: 60, y: 190 },
  "1": { x: 155, y: 100 },
  "2": { x: 155, y: 100 },
  "3": { x: 155, y: 100 },
};

export function FloorMap({
  floor,
  destination,
  destinationFloor,
  onSelectFloor,
  className,
  showRoute = true,
  wheelchair,
  route,
  currentLocation,
  activeNodeId,
  simulatedPosition,
  unavailableFacilities,
}: FloorMapProps) {
  const rooms = FLOOR_SVG_ROOMS[floor] ?? [];
  const nodesOnFloor = hospitalGraph.getNodesByFloor(floor);
  const floorLayoutInfo = FLOOR_LAYOUT_STATUS[floor];
  const isDemoFloorLayout =
    floorLayoutInfo?.status === "demonstration" || nodesOnFloor.some((n) => n.isDemoLayout);
  const isFloorMapConfigured = nodesOnFloor.length > 0 && rooms.length > 0;
  const hasVerifiedOrigin = currentLocation ? isLocationVerified(currentLocation) : true;

  // 1. Determine effective route: prefer prop route, compute with verified spatial graph if omitted
  const effectiveRoute = useMemo(() => {
    if (!hasVerifiedOrigin) {
      return null;
    }
    if (route !== undefined) {
      return route;
    }
    if (!destination || showRoute === false) {
      return null;
    }
    const startLoc = currentLocation ?? DEFAULT_CURRENT_LOCATION;
    return buildSpatialRoute(
      {
        location: startLoc.location,
        anchorId: startLoc.anchorId,
        floorId: startLoc.floorId,
      },
      {
        name: destination,
      },
      {
        accessibleOnly: Boolean(wheelchair),
        unavailableFacilities,
      },
    );
  }, [hasVerifiedOrigin, route, destination, showRoute, currentLocation, wheelchair, unavailableFacilities]);

  const pathNodes = effectiveRoute?.pathNodes ?? [];
  const floorsTraversed = effectiveRoute?.floorsTraversed ?? [];
  const hasRouteAcrossBuilding = Boolean(effectiveRoute && pathNodes.length > 0);

  // 2. Extract contiguous segments of nodes strictly on the currently selected floor
  const floorSegments = useMemo(() => {
    if (!showRoute || !pathNodes.length || !isFloorMapConfigured) return [];

    const segments: SpatialNode[][] = [];
    let currentSegment: SpatialNode[] = [];

    for (const node of pathNodes) {
      if (node.floorId === floor) {
        currentSegment.push(node);
      } else {
        if (currentSegment.length > 0) {
          segments.push(currentSegment);
          currentSegment = [];
        }
      }
    }
    if (currentSegment.length > 0) {
      segments.push(currentSegment);
    }
    return segments;
  }, [pathNodes, floor, showRoute, isFloorMapConfigured]);

  // 3. Active puck position (prefers live simulated/real indoor position, falls back to activeNodeId or verified currentLocation)
  const activeDemoNode = activeNodeId ? hospitalGraph.getNode(activeNodeId) : undefined;
  const userFloor = simulatedPosition
    ? simulatedPosition.floorId
    : activeDemoNode
      ? activeDemoNode.floorId
      : (currentLocation?.floorId ?? DEFAULT_CURRENT_LOCATION.floorId);
  const isUserOnThisFloor =
    isFloorMapConfigured &&
    (Boolean(simulatedPosition) || Boolean(activeDemoNode) || hasVerifiedOrigin) &&
    userFloor === floor;

  const userPosition = useMemo(() => {
    if (!isUserOnThisFloor) {
      return null;
    }
    if (simulatedPosition && simulatedPosition.floorId === floor) {
      return { x: simulatedPosition.x, y: simulatedPosition.y };
    }
    if (activeDemoNode && activeDemoNode.floorId === floor) {
      return { x: activeDemoNode.x, y: activeDemoNode.y };
    }
    const startNode = pathNodes[0];
    if (startNode && startNode.floorId === floor) {
      return { x: startNode.x, y: startNode.y };
    }
    const resolved = resolveNode(
      {
        anchorId: currentLocation?.anchorId ?? DEFAULT_CURRENT_LOCATION.anchorId,
        location: currentLocation?.location ?? DEFAULT_CURRENT_LOCATION.location,
        floorId: floor,
      },
      hospitalGraph,
    );
    if (resolved) {
      return { x: resolved.x, y: resolved.y };
    }
    return ORIGIN[floor] ?? { x: 155, y: 100 };
  }, [simulatedPosition, activeDemoNode, pathNodes, floor, isUserOnThisFloor, currentLocation]);

  // 4. Target destination node on this floor
  const targetNode = pathNodes.length > 0 ? pathNodes[pathNodes.length - 1] : undefined;
  const authoritativeDestFloor = targetNode?.floorId ?? destinationFloor;
  const isTargetOnThisFloor = Boolean(isFloorMapConfigured && targetNode?.floorId === floor);
  const isViewingDifferentFloorFromDest = Boolean(
    destination && authoritativeDestFloor && authoritativeDestFloor !== floor,
  );

  // 5. Floor transition nodes (Elevator / Stairwell inter-floor transfers)
  const transitions = useMemo(() => {
    if (!pathNodes.length || !isFloorMapConfigured) return [];
    const list: Array<{
      node: SpatialNode;
      type: "exit" | "entry";
      otherFloor: FloorId;
      transport: "lift" | "stairs";
    }> = [];

    for (let i = 0; i < pathNodes.length; i++) {
      const node = pathNodes[i];
      if (!node) continue;

      if (node.floorId === floor) {
        if (i > 0) {
          const prev = pathNodes[i - 1];
          if (prev && prev.floorId !== floor) {
            list.push({
              node,
              type: "entry",
              otherFloor: prev.floorId,
              transport: node.type === "elevator" || prev.type === "elevator" ? "lift" : "stairs",
            });
          }
        }
        if (i < pathNodes.length - 1) {
          const next = pathNodes[i + 1];
          if (next && next.floorId !== floor) {
            list.push({
              node,
              type: "exit",
              otherFloor: next.floorId,
              transport: node.type === "elevator" || next.type === "elevator" ? "lift" : "stairs",
            });
          }
        }
      }
    }
    return list;
  }, [pathNodes, floor, isFloorMapConfigured]);

  const elevatorNodes = nodesOnFloor.filter((n) => n.type === "elevator");
  const anchorNodes = nodesOnFloor.filter((n) => n.type === "anchor");

  // Interactive Zoom & Touch/Pointer Pan state (preserves all SVG coordinates 0..310 x 0..220)
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ pointerId: number; startX: number; startY: number; baseX: number; baseY: number } | null>(null);
  const pinchRef = useRef<{ startDist: number; startZoom: number } | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [floor]);

  const clampPan = (nextX: number, nextY: number, z: number) => {
    if (z <= 1) return { x: 0, y: 0 };
    const rect = viewportRef.current?.getBoundingClientRect();
    const maxX = rect ? (rect.width * (z - 1)) / 2 : 140 * (z - 1);
    const maxY = rect ? (rect.height * (z - 1)) / 2 : 100 * (z - 1);
    return {
      x: Math.max(-maxX, Math.min(maxX, nextX)),
      y: Math.max(-maxY, Math.min(maxY, nextY)),
    };
  };

  const updateZoom = (nextZoomRaw: number) => {
    const nextZoom = Math.max(1, Math.min(2.5, Math.round(nextZoomRaw * 100) / 100));
    setZoom(nextZoom);
    setPan((prev) => clampPan(prev.x, prev.y, nextZoom));
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (zoom <= 1 || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      baseX: pan.x,
      baseY: pan.y,
    };
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragRef.current || dragRef.current.pointerId !== e.pointerId) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setPan(clampPan(dragRef.current.baseX + dx, dragRef.current.baseY + dy, zoom));
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragRef.current && dragRef.current.pointerId === e.pointerId) {
      dragRef.current = null;
    }
  };

  const handleTouchStart = (e: ReactTouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      const t0 = e.touches[0]!;
      const t1 = e.touches[1]!;
      pinchRef.current = {
        startDist: Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY),
        startZoom: zoom,
      };
      dragRef.current = null;
    }
  };

  const handleTouchMove = (e: ReactTouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchRef.current) {
      const t0 = e.touches[0]!;
      const t1 = e.touches[1]!;
      const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
      if (pinchRef.current.startDist > 0) {
        updateZoom(pinchRef.current.startZoom * (dist / pinchRef.current.startDist));
      }
    }
  };

  const handleTouchEnd = (e: ReactTouchEvent<HTMLDivElement>) => {
    if (e.touches.length < 2) {
      pinchRef.current = null;
    }
  };

  return (
    <div
      className={cn(
        "relative flex flex-col overflow-hidden rounded-3xl border border-border bg-surface-variant select-none",
        className,
      )}
    >
      {/* ── Interactive Map Canvas Viewport ── */}
      <div
        ref={viewportRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        style={{ touchAction: zoom > 1 ? "none" : "pan-y" }}
        className={cn(
          "relative min-h-[205px] flex-1 overflow-hidden sm:min-h-[265px]",
          zoom > 1 ? "cursor-grab active:cursor-grabbing" : "cursor-default",
        )}
      >
        <div className="grid-blueprint absolute inset-0 opacity-60" aria-hidden="true" />

      {/* ── Empty State 0: Floor map not configured (e.g. unmapped Levels 2 and 3) ── */}
      {!isFloorMapConfigured && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-surface/85 p-5 text-center backdrop-blur-xs">
          <span className="grid size-11 place-items-center rounded-2xl border border-border bg-muted text-muted-foreground">
            <MapPinOff className="size-5" />
          </span>
          <p className="mt-2.5 font-display text-sm font-bold text-foreground">
            Floor map not configured
          </p>
          <p className="mt-1 max-w-xs text-[11px] leading-relaxed text-muted-foreground">
            Level {floor} has no navigation graph nodes or indoor route paths configured yet.
            {rooms.length > 0
              ? ` Directory rooms on Level ${floor}: ${rooms.map((r) => r.label).join(", ")}.`
              : ""}
          </p>
          {isViewingDifferentFloorFromDest && authoritativeDestFloor && (
            <div className="mt-3 rounded-xl border border-primary/25 bg-primary/5 px-3 py-2 text-[11px] text-foreground">
              <p className="font-semibold">
                Active destination ({destination}) is on Level {authoritativeDestFloor}.
              </p>
              {onSelectFloor && (
                <button
                  type="button"
                  onClick={() => onSelectFloor(authoritativeDestFloor)}
                  className="mt-1.5 inline-flex items-center rounded-lg bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-foreground shadow-sm hover:opacity-95"
                >
                  Show Level {authoritativeDestFloor} Map
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* ── Empty State 1: Destination unmapped or unreachable ── */}
      {isFloorMapConfigured && hasVerifiedOrigin && destination && showRoute && !effectiveRoute && (
        <div className="absolute inset-x-3 top-3 z-10 flex items-center gap-2.5 rounded-2xl border border-destructive/30 bg-surface/95 p-3 text-destructive shadow-sm backdrop-blur-sm animate-fade-in">
          <AlertTriangle className="size-4 shrink-0 text-destructive" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold leading-tight">No Available Route</p>
            <p className="text-[11px] text-muted-foreground truncate">
              No active graph path to &ldquo;{destination}&rdquo; from this origin right now.
            </p>
          </div>
        </div>
      )}

      {/* ── Empty State 2: Active route exists, but user is previewing a different floor ── */}
      {isFloorMapConfigured && hasRouteAcrossBuilding && floorSegments.length === 0 && (
        <div className="absolute inset-x-3 top-3 z-10 flex items-center justify-between gap-2.5 rounded-2xl border border-border/80 bg-surface/95 p-2.5 text-xs shadow-sm backdrop-blur-sm animate-fade-in">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <Info className="size-4 shrink-0 text-primary" />
            <span className="text-[11px] text-muted-foreground truncate">
              Viewing <strong>Level {floor}</strong> · Route uses:{" "}
              <span className="font-semibold text-foreground">
                {floorsTraversed.map((f) => `Level ${f}`).join(" → ")}
              </span>
            </span>
          </div>
          {onSelectFloor && authoritativeDestFloor && authoritativeDestFloor !== floor && (
            <button
              type="button"
              onClick={() => onSelectFloor(authoritativeDestFloor)}
              className="shrink-0 rounded-lg bg-primary/10 px-2 py-1 text-[10px] font-bold text-primary hover:bg-primary/20"
            >
              Go to Level {authoritativeDestFloor}
            </button>
          )}
        </div>
      )}

      {/* ── SVG Floor Plan Canvas (ViewBox: 0 0 310 220, preserves exact room & route aspect ratio) ── */}
      <svg
        viewBox="0 0 310 220"
        preserveAspectRatio="xMidYMid meet"
        style={{
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          transformOrigin: "center center",
          transition: dragRef.current ? "none" : "transform 160ms ease-out",
        }}
        className={cn("relative h-full w-full", !isFloorMapConfigured && "opacity-25")}
        role="img"
        aria-label={`Floor plan of level ${floor}${destination ? `, route to ${destination}` : ""}`}
      >
        {/* Main Corridors (only drawn cleanly when floor is mapped) */}
        {isFloorMapConfigured && (
          <>
            <rect x="12" y="92" width="286" height="32" rx="12" className="fill-surface" />
            <rect x="150" y="14" width="26" height="192" rx="12" className="fill-surface" />
          </>
        )}

        {/* Floor-specific Room Polygons (never shows rooms from another floor) */}
        {rooms.map((r) => {
          let isTarget = false;
          if (isFloorMapConfigured && destination && targetNode && targetNode.floorId === floor) {
            if (r.spatialNodeId) {
              isTarget = r.spatialNodeId === targetNode.id;
            } else {
              const roomFirstWord = r.label.toLowerCase().split(" ")[0] ?? "";
              const targetFirstWord = targetNode.label.toLowerCase().split(" ")[0] ?? "";
              const isInsideRoom =
                targetNode.x >= r.x - 10 &&
                targetNode.x <= r.x + r.w + 10 &&
                targetNode.y >= r.y - 10 &&
                targetNode.y <= r.y + r.h + 10;
              const isLabelMatch = Boolean(
                (roomFirstWord && targetNode.label.toLowerCase().includes(roomFirstWord)) ||
                  (targetFirstWord && r.label.toLowerCase().includes(targetFirstWord)),
              );
              isTarget = isInsideRoom || isLabelMatch;
            }
          }

          return (
            <g key={`${floor}-${r.roomId}`}>
              <rect
                x={r.x}
                y={r.y}
                width={r.w}
                height={r.h}
                rx="12"
                className={cn(
                  "stroke-[1.5] transition-colors",
                  isTarget ? "fill-primary-container stroke-primary" : "fill-card stroke-border",
                )}
              />
              <text
                x={r.x + r.w / 2}
                y={r.y + r.h / 2 + 2}
                textAnchor="middle"
                className={cn(
                  "text-[9px] font-medium select-none pointer-events-none",
                  isTarget ? "fill-primary-container-foreground font-bold" : "fill-muted-foreground",
                )}
              >
                {r.label}
              </text>
              <text
                x={r.x + r.w / 2}
                y={r.y + r.h / 2 + 13}
                textAnchor="middle"
                className="fill-muted-foreground/60 text-[6.5px] font-mono select-none pointer-events-none"
              >
                {r.roomId}
              </text>
            </g>
          );
        })}

        {/* ── Floor Graph Infrastructure Markers (Elevators & QR Anchors) ── */}
        {isFloorMapConfigured &&
          elevatorNodes.map((el) => {
            const isUnavailable = Boolean(
              el.facilityId && unavailableFacilities?.includes(el.facilityId),
            );
            return (
              <g key={el.id} className="select-none pointer-events-none">
                <rect
                  x={el.x - (isUnavailable ? 24 : 16)}
                  y={el.y - 7}
                  width={isUnavailable ? 48 : 32}
                  height="14"
                  rx="5"
                  className={
                    isUnavailable
                      ? "fill-amber-100 stroke-amber-400"
                      : "fill-slate-100 stroke-slate-300"
                  }
                  strokeWidth="1"
                />
                <text
                  x={el.x}
                  y={el.y + 2.5}
                  textAnchor="middle"
                  className={
                    isUnavailable
                      ? "fill-amber-800 text-[6.5px] font-bold"
                      : "fill-slate-600 text-[7px] font-bold"
                  }
                >
                  {isUnavailable ? "Lift 2 Out" : "Lift 2"}
                </text>
              </g>
            );
          })}

        {isFloorMapConfigured &&
          anchorNodes.map((anc) => (
            <g key={anc.id} className="select-none pointer-events-none">
              <circle cx={anc.x} cy={anc.y} r="3" className="fill-cyan-500/40 stroke-cyan-600" strokeWidth="1" />
            </g>
          ))}

        {/* ── A* Calculated Path Segments on this Floor ── */}
        {floorSegments.map((segment, sIdx) => {
          if (segment.length === 1) {
            const single = segment[0]!;
            return (
              <circle
                key={`route-single-${sIdx}`}
                cx={single.x}
                cy={single.y}
                r="4"
                className="fill-primary stroke-surface"
                strokeWidth="1.5"
              />
            );
          }
          const pathD = segment.map((n, idx) => `${idx === 0 ? "M" : "L"} ${n.x} ${n.y}`).join(" ");

          return (
            <g key={`route-segment-${sIdx}`}>
              <path
                d={pathD}
                className="stroke-primary/25"
                strokeWidth="9"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
              <path
                d={pathD}
                className="animate-route-dash stroke-primary"
                strokeWidth="3.5"
                strokeDasharray="10 10"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
              {segment.slice(1, -1).map((n) => (
                <circle
                  key={n.id}
                  cx={n.x}
                  cy={n.y}
                  r="2.5"
                  className="fill-primary stroke-surface"
                  strokeWidth="1"
                />
              ))}
            </g>
          );
        })}

        {/* ── Floor Transition Indicators (Elevator / Stairwell transfers) ── */}
        {transitions.map((t, idx) => (
          <g key={`transition-${idx}`} className="transition-marker">
            <circle
              cx={t.node.x}
              cy={t.node.y}
              r="10"
              className="fill-amber-400/20 stroke-amber-500 animate-pulse"
              strokeWidth="1.5"
            />
            <circle
              cx={t.node.x}
              cy={t.node.y}
              r="5.5"
              className="fill-amber-500 stroke-surface"
              strokeWidth="2"
            />
            <g
              transform={`translate(${t.node.x}, ${t.node.y + (t.node.y < 35 ? 18 : -14)})`}
              className="select-none pointer-events-none"
            >
              <rect
                x="-38"
                y="-8"
                width="76"
                height="16"
                rx="8"
                className="fill-surface stroke-amber-400/80 shadow-sm"
                strokeWidth="1"
              />
              <text x="0" y="3" textAnchor="middle" className="fill-foreground text-[8px] font-bold">
                {t.type === "exit"
                  ? `${t.transport === "lift" ? "Lift" : "Stairs"} → L${t.otherFloor}`
                  : `From L${t.otherFloor}`}
              </text>
            </g>
          </g>
        ))}

        {/* ── Destination Marker (Only rendered when target node is on this floor) ── */}
        {isTargetOnThisFloor && targetNode && (
          <g aria-label={`Destination: ${targetNode.label}`}>
            <circle cx={targetNode.x} cy={targetNode.y} r="12" className="fill-accent/25 animate-ping" />
            <circle
              cx={targetNode.x}
              cy={targetNode.y}
              r="7.5"
              className="fill-accent stroke-surface"
              strokeWidth="2.5"
            />
            <circle cx={targetNode.x} cy={targetNode.y} r="2.5" className="fill-surface" />
            <g
              transform={`translate(${targetNode.x}, ${targetNode.y + (targetNode.y < 35 ? 18 : -14)})`}
              className="select-none pointer-events-none"
            >
              <rect
                x="-34"
                y="-8"
                width="68"
                height="16"
                rx="8"
                className="fill-accent text-accent-foreground shadow-sm"
              />
              <text x="0" y="3" textAnchor="middle" className="fill-white text-[8px] font-bold tracking-tight">
                Destination
              </text>
            </g>
          </g>
        )}

        {/* ── Live User Position Puck (Only rendered when user/demo step is on this floor) ── */}
        {isUserOnThisFloor && userPosition && (
          <g aria-label="Current position">
            <circle cx={userPosition.x} cy={userPosition.y} r="9" className="animate-pulse-ring fill-secondary/50" />
            <circle
              cx={userPosition.x}
              cy={userPosition.y}
              r="6"
              className="fill-secondary stroke-surface"
              strokeWidth="2.5"
            />
            <circle cx={userPosition.x} cy={userPosition.y} r="2" className="fill-surface" />
          </g>
        )}
      </svg>
      </div>

      {/* ── Non-Overlapping Bottom Metadata & Zoom Control Bar ── */}
      <div className="relative z-20 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 bg-surface/95 px-2.5 py-2 backdrop-blur-sm sm:px-3">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 text-[10px] font-medium">
          {!isFloorMapConfigured ? (
            <span className="rounded-full bg-muted px-2.5 py-1 text-muted-foreground">
              Map not mapped ({rooms.length} directory rooms)
            </span>
          ) : !hasVerifiedOrigin && !activeDemoNode ? (
            <span className="rounded-full bg-amber-50 px-2.5 py-1 text-amber-800 border border-amber-200">
              Origin not selected
            </span>
          ) : isUserOnThisFloor ? (
            <span className="rounded-full bg-muted/80 px-2.5 py-1 text-muted-foreground flex max-w-full items-center gap-1.5">
              <span className="size-1.5 shrink-0 rounded-full bg-secondary animate-pulse" />
              <span className="truncate">
                {simulatedPosition
                  ? simulatedPosition.source === "demo_simulation"
                    ? `Demo Walking: ${simulatedPosition.label}`
                    : `Live Position: ${simulatedPosition.label}`
                  : activeDemoNode
                    ? `Demo step: ${activeDemoNode.label}`
                    : "You are here"}
              </span>
            </span>
          ) : (
            <span className="rounded-full bg-muted/80 px-2.5 py-1 text-muted-foreground">
              Your position: Level {userFloor}
            </span>
          )}

          {destination && (
            <span className="rounded-full bg-accent-container px-2.5 py-1 text-accent-container-foreground font-semibold truncate max-w-[160px] sm:max-w-[200px]">
              {isViewingDifferentFloorFromDest && authoritativeDestFloor
                ? `${destination} (Level ${authoritativeDestFloor})`
                : destination}
            </span>
          )}

          {wheelchair && (
            <span className="rounded-full bg-secondary-container px-2.5 py-1 text-secondary-container-foreground">
              Step-free route
            </span>
          )}

          {floorSegments.length > 0 && (
            <span className="rounded-full bg-primary/10 px-2.5 py-1 text-primary font-semibold">
              A* Calculated Path
            </span>
          )}

          {isFloorMapConfigured && isDemoFloorLayout && (
            <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-1 text-amber-800 font-semibold">
              Demo Layout (Partial)
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {isFloorMapConfigured && (
            <div
              className="inline-flex items-center rounded-lg border border-border bg-background p-0.5 text-[10px] font-bold text-foreground shadow-elevation-1"
              role="group"
              aria-label="Map zoom controls"
            >
              <button
                type="button"
                onClick={() => updateZoom(zoom - 0.25)}
                disabled={zoom <= 1}
                aria-label="Zoom out floor map"
                className="grid size-6 place-items-center rounded-md text-muted-foreground hover:bg-muted disabled:opacity-40"
              >
                <Minus className="size-3" />
              </button>
              <span className="min-w-[2.1rem] text-center font-mono text-[10px]">
                {zoom.toFixed(1)}×
              </span>
              <button
                type="button"
                onClick={() => updateZoom(zoom + 0.25)}
                disabled={zoom >= 2.5}
                aria-label="Zoom in floor map"
                className="grid size-6 place-items-center rounded-md text-muted-foreground hover:bg-muted disabled:opacity-40"
              >
                <Plus className="size-3" />
              </button>
              {zoom > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1);
                    setPan({ x: 0, y: 0 });
                  }}
                  aria-label="Reset map zoom and pan"
                  className="grid size-6 place-items-center rounded-md text-primary hover:bg-primary/10"
                >
                  <RotateCcw className="size-3" />
                </button>
              )}
            </div>
          )}

          <div className="text-[10px] font-bold text-muted-foreground bg-muted px-2 py-1 rounded-lg">
            {isViewingDifferentFloorFromDest ? `Viewing: Level ${floor}` : `Level ${floor}`}
          </div>
        </div>
      </div>
    </div>
  );
}
