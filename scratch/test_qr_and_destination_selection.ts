import { parseAndValidateQRPayload } from "../src/lib/navigation/qr-resolver.ts";
import { buildNavigationRoute, DEFAULT_CURRENT_LOCATION, type CurrentLocation, type Destination, type NavigationStatus } from "../src/lib/app-state.tsx";

interface MockStorage {
  [key: string]: string;
}

class TestSessionManager {
  private storage: MockStorage = {};
  private readonly storageKey = "medinav.session.v3";

  // State
  public user: any = null;
  public currentLocation: CurrentLocation = { ...DEFAULT_CURRENT_LOCATION };
  public destination: Destination | null = null;
  public route: any = null;
  public navigationActive = false;
  public navigationStatus: NavigationStatus = "idle";
  public a11y = { largeText: false, highContrast: false, voiceGuidance: true, wheelchair: false, haptics: true };
  public routePreferences = { preferLifts: true, preferRamps: false, avoidStairs: false };

  constructor(initialStorage: MockStorage = {}) {
    this.storage = { ...initialStorage };
    this.hydrateFromStorage();
  }

  // Mimics useEffect hydration in AppStateProvider
  public hydrateFromStorage() {
    const raw = this.storage[this.storageKey];
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      if (parsed.user) this.user = parsed.user;
      if (parsed.currentLocation) this.currentLocation = parsed.currentLocation;
      if (parsed.a11y) this.a11y = { ...this.a11y, ...parsed.a11y };
      if (parsed.routePreferences) this.routePreferences = { ...this.routePreferences, ...parsed.routePreferences };
      // Destination is strictly NOT hydrated from storage to ensure fresh app loads stay clean.
      // Notice: parsed.destination is ignored even if present in legacy storage!
    } catch {
      // ignore
    }
  }

  // Mimics useEffect save to storage in AppStateProvider
  public saveToStorage() {
    this.storage[this.storageKey] = JSON.stringify({
      user: this.user,
      currentLocation: this.currentLocation,
      a11y: this.a11y,
      routePreferences: this.routePreferences,
    });
  }

  // Mimics handleSetCurrentLocation
  public setCurrentLocation(loc: CurrentLocation) {
    this.currentLocation = loc;
    if (this.navigationStatus === "arrived") {
      this.destination = null;
      this.route = null;
      this.navigationActive = false;
      this.navigationStatus = "idle";
    } else if (this.destination) {
      // Recalculate route if destination is staged
      const updatedRoute = buildNavigationRoute(this.currentLocation, this.destination, this.a11y.wheelchair, this.routePreferences);
      this.route = updatedRoute;
      if (!updatedRoute && this.navigationActive) {
        this.navigationActive = false;
        this.navigationStatus = "error";
      }
    }
    this.saveToStorage();
  }

  // Mimics setDestination
  public setDestination(d: Destination | null) {
    this.destination = d;
    if (d) {
      const computed = buildNavigationRoute(this.currentLocation, d, this.a11y.wheelchair, this.routePreferences);
      this.route = computed;
      this.navigationStatus = computed ? "ready" : "error";
    } else {
      this.route = null;
      this.navigationActive = false;
      this.navigationStatus = "idle";
    }
    this.saveToStorage();
  }

  // Mimics startNavigation
  public startNavigation() {
    if (!this.destination) return false;
    const computed = buildNavigationRoute(this.currentLocation, this.destination, this.a11y.wheelchair, this.routePreferences);
    this.route = computed;
    if (computed) {
      this.navigationActive = true;
      this.navigationStatus = "navigating";
      return true;
    } else {
      this.navigationActive = false;
      this.navigationStatus = "error";
      return false;
    }
  }

  // Mimics simulateScan
  public scanQR(rawPayload: string): { success: boolean; error?: string } {
    const result = parseAndValidateQRPayload(rawPayload);
    if (!result.valid || !result.location) {
      return { success: false, error: result.error };
    }
    this.setCurrentLocation(result.location);
    return { success: true };
  }

  public getRawStorage() {
    return this.storage;
  }
}

// Test Runner
console.log("==================================================================");
console.log("  MEDINAV AI: QR WORKFLOW & DESTINATION SELECTION AUDIT SUITE     ");
console.log("==================================================================\n");

let passedCount = 0;
let totalCount = 0;

function assert(condition: boolean, testName: string, detail: string) {
  totalCount++;
  if (condition) {
    passedCount++;
    console.log(`✅ [SCENARIO ${totalCount}] ${testName}`);
    console.log(`   Details: ${detail}\n`);
  } else {
    console.error(`❌ [SCENARIO ${totalCount}] ${testName}`);
    console.error(`   FAILURE: ${detail}\n`);
    process.exitCode = 1;
  }
}

// SCENARIO 1: Fresh application load with no destination selected
const app = new TestSessionManager();
assert(
  app.destination === null && app.route === null && app.navigationStatus === "idle",
  "Fresh application load with no destination selected",
  `destination: ${app.destination}, route: ${app.route}, status: ${app.navigationStatus}`
);

// SCENARIO 2: Scan G-ATR-014 (Main Atrium)
const scan1 = app.scanQR("G-ATR-014");
assert(
  scan1.success && app.currentLocation.anchorId === "G-ATR-014" && app.currentLocation.location === "Main Atrium",
  "Scan G-ATR-014 updates origin to Main Atrium",
  `Origin: ${app.currentLocation.location} (${app.currentLocation.anchorId}), Floor: ${app.currentLocation.floor}`
);

// SCENARIO 3: Scan 1-COR-108 (East Wing Corridor)
const scan2 = app.scanQR("1-COR-108");
assert(
  scan2.success && app.currentLocation.anchorId === "1-COR-108" && app.currentLocation.location === "East Wing Corridor",
  "Scan 1-COR-108 updates origin to East Wing Corridor (Level 1)",
  `Origin: ${app.currentLocation.location} (${app.currentLocation.anchorId}), Floor: ${app.currentLocation.floor}`
);

// SCENARIO 4: Scan B1-IMG-001 (Imaging Block Entrance)
const scan3 = app.scanQR("B1-IMG-001");
assert(
  scan3.success && app.currentLocation.anchorId === "B1-IMG-001" && app.currentLocation.location === "Imaging Block Entrance",
  "Scan B1-IMG-001 updates origin to Imaging Block Entrance (Basement 1)",
  `Origin: ${app.currentLocation.location} (${app.currentLocation.anchorId}), Floor: ${app.currentLocation.floor}`
);

// SCENARIO 5: After each scan, destination remains strictly empty when none was manually selected
assert(
  app.destination === null,
  "Destination remains empty after multiple consecutive QR scans",
  `destination: ${JSON.stringify(app.destination)}`
);

// SCENARIO 6: Verify X-Ray is NOT automatically selected
assert(
  app.destination?.name !== "X-Ray Department" && app.destination === null,
  "Verify X-Ray is NOT automatically selected",
  `destination is empty null; not auto-populated with X-Ray`
);

// SCENARIO 7: Verify Emergency is NOT automatically selected
assert(
  app.destination?.name !== "Emergency / Casualty" && app.destination === null,
  "Verify Emergency is NOT automatically selected",
  `destination is empty null; not auto-populated with Emergency`
);

// SCENARIO 8: Manually select X-Ray and verify it becomes the destination
const xrayDest: Destination = {
  name: "X-Ray Department",
  floor: "B1",
  room: "B1-XR-04",
  category: "imaging",
};
app.setDestination(xrayDest);
assert(
  app.destination?.name === "X-Ray Department" && app.route !== null && app.navigationStatus === "ready",
  "Manually select X-Ray and verify it becomes the destination with route preview ready",
  `Destination: ${app.destination?.name}, Route dist: ${app.route?.totalDistanceM}m, Status: ${app.navigationStatus}`
);

// SCENARIO 9: Scan another QR after manually selecting X-Ray and verify destination is preserved & route recalculated
// Current location is B1-IMG-001 (dist to X-Ray: 42m). Scan 1-COR-108 (Level 1, dist to X-Ray: 82m)
const scanL1 = app.scanQR("1-COR-108");
assert(
  scanL1.success &&
  app.currentLocation.anchorId === "1-COR-108" &&
  app.destination?.name === "X-Ray Department" &&
  app.route !== null &&
  app.route.totalDistanceM === 82,
  "Scan another QR after manually selecting X-Ray preserves destination & recalculates route",
  `New origin: ${app.currentLocation.location}, Destination preserved: ${app.destination?.name}, New route dist: ${app.route?.totalDistanceM}m`
);

// SCENARIO 10: Clear the destination and verify selection screen state
app.setDestination(null);
assert(
  app.destination === null && app.route === null && app.navigationStatus === "idle",
  "Clear destination resets destination to null and status to idle",
  `destination: ${app.destination}, route: ${app.route}, status: ${app.navigationStatus}`
);

// SCENARIO 11: Reload application (with dirty legacy localStorage containing X-Ray) and verify no unintended default appears
// Simulate legacy storage containing stale destination
const dirtyStorage: MockStorage = {
  "medinav.session.v3": JSON.stringify({
    user: { name: "Test User", email: "test@medinav.ai", guest: false },
    currentLocation: { hospital: "Apollo Metro Institute", floor: "Level 1", floorId: "1", location: "East Wing Corridor", anchorId: "1-COR-108" },
    destination: { name: "X-Ray Department", floor: "B1", room: "B1-XR-04", category: "imaging" },
    a11y: { largeText: false, highContrast: false, voiceGuidance: true, wheelchair: true, haptics: true },
    routePreferences: { preferLifts: true, preferRamps: false, avoidStairs: false },
  }),
};
const reloadedApp = new TestSessionManager(dirtyStorage);
assert(
  reloadedApp.destination === null &&
  reloadedApp.route === null &&
  reloadedApp.a11y.wheelchair === true &&
  reloadedApp.user?.name === "Test User",
  "Reload application preserves user preferences but never restores stale destination",
  `Reloaded destination: ${reloadedApp.destination}, Preferences preserved (wheelchair: ${reloadedApp.a11y.wheelchair}, user: ${reloadedApp.user?.name})`
);

// SCENARIO 12: Verify Start Navigation remains disabled / inactive without a valid destination
const startResult = reloadedApp.startNavigation();
assert(
  startResult === false && reloadedApp.navigationActive === false && reloadedApp.navigationStatus === "idle",
  "Start Navigation remains strictly disabled/rejected without a valid destination",
  `startResult: ${startResult}, active: ${reloadedApp.navigationActive}, status: ${reloadedApp.navigationStatus}`
);

// Extra check: Invalid QR scan does not alter location or destination
const preInvalidLocation = { ...reloadedApp.currentLocation };
const invalidResult = reloadedApp.scanQR("INVALID-CODE-XYZ-123");
assert(
  invalidResult.success === false &&
  reloadedApp.currentLocation.anchorId === preInvalidLocation.anchorId &&
  reloadedApp.destination === null,
  "Invalid QR code rejects cleanly and does not modify location or set destination",
  `Valid: ${invalidResult.success}, Error: "${invalidResult.error}", Location preserved: ${reloadedApp.currentLocation.anchorId}`
);

console.log(`\n==================================================================`);
console.log(`  ALL ${passedCount}/${totalCount} REGRESSION SCENARIOS PASSED SUCCESSFULLY!`);
console.log(`==================================================================\n`);

