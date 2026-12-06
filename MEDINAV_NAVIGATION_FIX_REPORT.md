# MediNav AI: Navigation Correctness Fix Report

**Date:** 2026-10-28  
**Project:** MediNav AI — Indoor Hospital Navigation & Assistance System  
**Status:** High-Priority Fixes Verified & Integrated  

---

## 1. Executive Summary

This report documents the verification, implementation, and testing of fixes for the highest-priority navigation correctness issues identified in the MediNav navigation audit. All modifications preserve existing application architecture, avoid fictional graph data, and adhere to strict hospital indoor routing invariants.

---

## 2. Issues Verified Against Source Code

Before making changes, the codebase was inspected to confirm each issue:

1. **Silent Fallback to First Node (`src/lib/navigation/route-builder.ts`):**
   * *Verified:* `resolveNode` contained `if (floor) return floorNodes[0];`. When a department or room did not exist in the graph (e.g. any room on Level 2 or Level 3, or unmapped emergency rooms), the system silently redirected the route to the first node on that floor (often an entrance anchor or elevator lobby).
2. **Hardcoded Fallback Routes (`src/lib/app-state.tsx`):**
   * *Verified:* When pathfinding returned `null`, `buildNavigationRoute` fell back to hardcoded strings with synthetic 65m / 210m distances and dummy directions, hiding unmapped hospital areas behind simulated journeys.
3. **Inadmissible A\* Pathfinding Heuristic (`src/lib/navigation/pathfinding.ts`):**
   * *Verified:* Graph edges had real physical distances in meters ($4\text{ m} - 32\text{ m}$), whereas node $(x, y)$ coordinates were SVG canvas points ($0 - 310 \times 0 - 220$). Across verified edges, the ratio of meters to coordinate units ranged from $0.24$ to $0.76$. Unscaled Euclidean pixel distances exceeded real-world meter distances by up to $4.2\times$, violating the A\* admissibility criterion ($h(n) \le h^*(n)$) and risking suboptimal routes.
4. **Redundant Priority Queue Reprocessing (`src/lib/navigation/pathfinding.ts`):**
   * *Verified:* When shorter paths to nodes already dequeued were discovered, stale priority queue entries were not skipped upon dequeueing, causing redundant graph edge relaxations.
5. **Missing Arrival Instruction on 2-Node Routes (`src/lib/navigation/route-instructions.ts`):**
   * *Verified:* The instruction generator skipped index 0 with `if (i === 0) continue;`. For a 2-node path ($N = 2$), the arrival condition (`i === nodes.length - 2` i.e. $i = 0$) was never reached. The user was given a departure instruction but never informed they had arrived.
6. **Hardcoded Lift and Stair Text (`src/lib/navigation/route-instructions.ts`):**
   * *Verified:* Vertical transition text hardcoded "Lift 2" even when other lifts or stairs might be traversed, and turn directions for arrivals were generated with an arbitrary modulo check (`i % 2 === 0 ? "left" : "right"`).
7. **Premature Arrival and Location Desynchronization (`src/lib/app-state.tsx` & `src/routes/navigate.tsx`):**
   * *Verified:* `currentLocation` remained static at the starting location even after the user completed the journey, and the UI displayed hardcoded 110m distances and fallbacks when routes failed.

---

## 3. Files Changed and Beginner-Friendly Explanations

### 1. `src/lib/navigation/route-builder.ts`
* **What changed:** Removed `if (floor) return floorNodes[0];` fallback from `resolveNode`.
* **Explanation:** Imagine asking a hospital guide for the "Orthopaedics Ward" on Floor 2, but the guide doesn't know where it is, so they secretly drop you off at the elevator and pretend that's your destination. By removing this silent fallback, the system now honestly reports `undefined` when a room is not on the map, allowing the application to display a clear notice instead of guiding you to the wrong place.

### 2. `src/lib/navigation/graph.ts`
* **What changed:** Enhanced `findNodeByLabelOrType` with bidirectional substring and token matching against labels, department IDs, and room numbers.
* **Explanation:** Previously, searching for `"24×7 Pharmacy"` failed to match a node named `"Pharmacy"`. The enhanced search checks both ways so that verified hospital terms (e.g. "Pharmacy", "Diagnostic Laboratory", "Cardiology", "MRI Centre") resolve accurately without creating duplicate or fake nodes.

### 3. `src/lib/navigation/pathfinding.ts`
* **What changed:**
  1. Scaled coordinate differences in the Euclidean heuristic by `METERS_PER_COORDINATE_UNIT = 0.2`.
  2. Added a closed-set check `if (closedSet.has(currentId)) continue;` when popping items from `MinPriorityQueue`.
* **Explanation:** In A\* pathfinding, the "heuristic" is a mathematical estimate of how far is left to walk. In computer science, this estimate must never be larger than the actual shortest distance (called "admissibility"), otherwise the algorithm might give up on the best path. Because the map canvas coordinates were larger than real meters, we scaled the estimate down to guarantee the shortest route is always found. The closed-set check ensures that if a location has already been fully explored, the algorithm doesn't waste time re-checking it.

### 4. `src/lib/navigation/route-instructions.ts`
* **What changed:**
  1. Fixed the step loop so that 2-node paths output both the start instruction and the arrival instruction.
  2. Replaced hardcoded "Lift 2" text with the actual transition type and node label.
  3. Replaced arbitrary odd/even arrival sides with angle calculations relative to the user's heading.
* **Explanation:** For short walks between two adjacent points (e.g. from the Atrium entrance anchor to the reception desk), the instructions now clearly tell you to start walking and confirm when you have arrived at your destination.

### 5. `src/lib/app-state.tsx`
* **What changed:**
  1. Completely removed the hardcoded fallback routes (former lines 158–229) that returned synthetic 65m / 210m routes.
  2. `buildNavigationRoute` now returns `null` when a destination cannot be resolved or is unreachable.
  3. Added `"error"` to `NavigationStatus`.
  4. Updated `reachDestination()` to update `currentLocation` to the destination when the user completes navigation.
  5. Connected user accessibility preferences (`avoidStairs`, `accessibleOnly`) into pathfinding options.
* **Explanation:** The app no longer creates fake navigation steps for missing departments. When you reach your destination and confirm arrival, your current location in the app is properly updated to where you actually are.

### 6. `src/routes/navigate.tsx`
* **What changed:**
  1. Added a red warning banner ("Destination Not Mapped or Unreachable") when a user selects a destination that has no walkable path.
  2. Disabled the "Start Navigation" button and marked it "Route Unavailable" when `route === null`.
  3. Bound dynamic distances and times strictly to `route.totalDistanceM` and `route.estimatedMinutes` rather than hardcoded 110m fallbacks.
  4. Updated `FloorMap` invocation to only render route paths when `destination && route` are valid.
* **Explanation:** If a user selects a ward or clinic on an unmapped floor (e.g. Level 2 Orthopaedics), the app now clearly informs them that the destination is not yet mapped and allows them to browse mapped departments, preventing confusion.

### 7. `src/lib/navigation/types.ts`
* **What changed:** Added `exactOptionalPropertyTypes` compatibility (`boolean | undefined`) to `PathfindingOptions`.
* **Explanation:** Ensures strict TypeScript compiler settings do not fail when optional route preference fields are passed.

---

## 4. Commands Executed and Actual Results

| Step | Command | Result | Notes |
|---|---|---|---|
| 1 | `npx tsc --noEmit` | **Exit Code 0** | Type check passed across all project files with 0 errors. |
| 2 | `npm run build` | **Exit Code 0** | Full Vite client and Nitro server production build succeeded. |
| 3 | `node --experimental-strip-types <scratch>/test-nav.ts` | **Exit Code 0** | Executed automated verification suite for graph resolution, pathfinding, instructions, and accessibility. |

---

## 5. Tests Passed, Failed, and Unperformed

### Tests Passed (Verified with execution output)
- [x] **Invalid Destination Handling:**
  - Query `"NonExistentWardXYZ"` -> `resolveNode` returns `undefined`.
  - Query `"Orthopaedics Clinic"` (unmapped Level 2) -> `resolveNode` returns `undefined`.
  - Unmapped destination route calculation -> `buildSpatialRoute` returns `null`.
- [x] **Valid Destination Resolution:**
  - Query `"24×7 Pharmacy"` -> resolves to node `node_g_pharmacy`.
  - Query `"Diagnostic Laboratory"` -> resolves to node `node_g_lab`.
  - Query `"Cardiology Clinic"` -> resolves to node `node_l1_cardiology`.
- [x] **Two-Node Route & Instructions:**
  - Route from `node_anchor_g_atrium` to `node_g_atrium` (1 edge, 2 nodes).
  - Output: 2 instructions (Step 1: Start toward Main Atrium; Step 2: Arrive at Ground Floor Main Atrium).
  - Step 2 contains `turn: "arrive"`.
- [x] **Multi-Floor Routing (Ground to Level 1):**
  - Route from Main Atrium anchor to Cardiology Clinic on Level 1.
  - Calculated total distance: 112 m, estimated time: 3 min, floors traversed: `['G', '1']`.
  - Step 4 instructs vertical transition: *"Take Lift 2 to Level 1."*
  - Final step instructs arrival: *"Arrive at Cardiology (Room 1-E-114) on your left."*
- [x] **Multi-Floor Routing (Ground to Basement 1):**
  - Route from Main Atrium anchor to MRI Centre on Basement 1.
  - Calculated total distance: 114 m, estimated time: 3 min, floors traversed: `['G', 'B1']`.
  - Step 4 instructs vertical transition: *"Take Lift 2 to Level B1."*
  - Final step instructs arrival: *"Arrive at MRI (Room B1-MRI-01) on your left."*
- [x] **Accessibility Restrictions:**
  - With `avoidStairs: true` and `accessibleOnly: true`, path uses elevator vertical shaft, contains no stairs, and all edges have `accessible: true`.
- [x] **Graph Demo Connectivity:**
  - Breadth-first reachability search from starting anchor: 17 of 17 nodes visited; 0 unreachable.

### Tests Not Performed (Due to Missing Map Data)
- [ ] **Level 2 and Level 3 Pathfinding:**
  - *Status:* **NOT PERFORMED**.
  - *Reason:* Level 2 and Level 3 floor plans are not currently defined in `DEMO_NODES` or `DEMO_EDGES`. Per project instructions, fictional coordinates were not invented. When requested, Level 2 and 3 destinations correctly yield `route = null` and display the "Destination Not Mapped" banner.

---

## 6. Remaining Issues

1. **Floor Coverage for Levels 2 and 3:**
   - The hospital registry lists departments and doctors on Level 2 (e.g. Orthopaedics, Neurology) and Level 3 (e.g. Oncology, Intensive Care), but `DEMO_NODES` only contains spatial coordinates for Ground, Level 1, and Basement 1. Verified CAD/SVG floor coordinates and edge connections for Levels 2 and 3 are required to enable pathfinding to those floors.
2. **FloorMap SVG Path Projection:**
   - `src/components/floor-map.tsx` currently draws a stylized schematic path. It should be updated to accept `pathNodes` from `NavigationRoute` and project the calculated SVG coordinates directly onto the active floor plan.
3. **QR Scanner & Anchor Detection:**
   - `src/routes/scan.tsx` currently simulates QR scanning via mock anchor buttons rather than camera feed detection via `html5-qrcode` or `@zxing/library`.
4. **Walking Progress Simulation:**
   - Walking progress is currently driven by a `setInterval` timer rather than step detection or anchor re-scanning.

---

## 7. Recommended Next Steps

1. **Map Floor Coordinates for Level 2 & Level 3:**
   - Add nodes and edges for Level 2 and Level 3 to `src/lib/navigation/graph.ts` using verified architectural floor plans, extending the Lift 2 and Stairwell B vertical shafts to $z = 2$ and $z = 3$.
2. **Project A\* Calculated Path on `FloorMap`:**
   - Pass `route.pathNodes` into `FloorMap` so that the SVG `<path>` element renders the exact polyline of coordinates calculated by A\*.
3. **Implement Real Camera QR Scanning:**
   - Replace the simulated scan buttons in `src/routes/scan.tsx` with a camera stream that decodes physical MediNav QR codes and calls `setCurrentLocation`.

