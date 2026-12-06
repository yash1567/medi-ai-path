import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  FLOORS,
  HOSPITAL_STATUS,
  getUnavailableFacilityKeys,
  type Appointment,
  type FloorId,
  type HospitalStatusItem,
} from "./hospital-data";
import { hospitalGraph } from "./navigation/graph";
import { buildSpatialRouteWithDiagnostics, resolveNode } from "./navigation/route-builder";
import type { RouteDiagnostics, SpatialEdge, SpatialNode, StepTurn } from "./navigation/types";
import {
  completeGoogleRedirectSignIn,
  signOutUser,
  subscribeToAuthState,
} from "./firebase";
import { recordNavigationHistory, type WelcomeEmailStatus } from "./firestore-service";

export interface Destination {
  name: string;
  floor: FloorId;
  room?: string;
  category?: "department" | "doctor" | "pharmacy" | "laboratory" | "imaging" | "billing" | "emergency" | "service";
  description?: string;
  hours?: string;
  doctorSpeciality?: string;
  services?: string[];
  open?: boolean;
}

export type LocationSource = "qr" | "manual" | "arrival" | "unverified";

export interface CurrentLocation {
  hospital: string;
  floor: string;
  floorId: FloorId;
  location: string;
  anchorId: string;
  locationSource?: LocationSource | undefined;
}

export interface RouteStep {
  id: number;
  text: string;
  dist: string;
  floor: FloorId;
  nodeId?: string | undefined;
  turn?: StepTurn | undefined;
}

export interface NavigationRoute {
  steps: RouteStep[];
  totalDistanceM: number;
  estimatedMinutes: number;
  targetFloor: FloorId;
  pathNodes?: SpatialNode[];
  pathEdges?: SpatialEdge[];
  floorsTraversed?: FloorId[];
}

export type NavigationStatus = "idle" | "ready" | "navigating" | "paused" | "arrived" | "rerouting" | "error";

export interface RoutePreferences {
  preferLifts: boolean;
  preferRamps: boolean;
  avoidStairs: boolean;
}

export interface NavigationSession {
  currentLocation: CurrentLocation;
  destination: Destination | null;
  accessibilityMode: boolean;
  route: NavigationRoute | null;
  navigationActive: boolean;
  navigationStatus: NavigationStatus;
  routePreferences: RoutePreferences;
}

export interface A11ySettings {
  largeText: boolean;
  highContrast: boolean;
  voiceGuidance: boolean;
  wheelchair: boolean;
  haptics: boolean;
}

export interface SessionUser {
  uid?: string | undefined;
  name: string;
  email: string;
  guest: boolean;
  isNewUser?: boolean | undefined;
  welcomeEmailStatus?: WelcomeEmailStatus | undefined;
  welcomeEmailMessage?: string | undefined;
}

export interface AppState {
  user: SessionUser | null;
  authReady: boolean;
  signIn: (user: SessionUser) => void;
  signOut: () => void;

  // Session Model
  session: NavigationSession;
  currentLocation: CurrentLocation;
  currentLocationNodeId: string | undefined;
  hasVerifiedLocation: boolean;
  setCurrentLocation: (loc: CurrentLocation) => void;
  clearCurrentLocation: () => void;
  destination: Destination | null;
  destinationNodeId: string | undefined;
  destinationSeq: number;
  setDestination: (d: Destination | null) => void;
  accessibilityMode: boolean;
  setAccessibilityMode: (enabled: boolean) => void;
  route: NavigationRoute | null;
  routeDiagnostics: RouteDiagnostics | null;
  setRoute: (r: NavigationRoute | null) => void;
  navigationActive: boolean;
  setNavigationActive: (active: boolean) => void;
  navigationStatus: NavigationStatus;
  setNavigationStatus: (status: NavigationStatus) => void;

  routePreferences: RoutePreferences;
  setRoutePreferences: (patch: Partial<RoutePreferences>) => void;

  facilityStatus: HospitalStatusItem[];
  setFacilityOperationalStatus: (idOrKey: string, status: HospitalStatusItem["status"]) => void;
  facilityChangeNotice: string | null;
  dismissFacilityChangeNotice: () => void;

  appointment: Appointment | null;
  setAppointment: (apt: Appointment | null) => void;

  startNavigation: (destination?: Destination) => void;
  pauseNavigation: () => void;
  resumeNavigation: () => void;
  cancelNavigation: () => void;
  stopNavigation: () => void;
  reachDestination: () => void;

  // Accessibility
  a11y: A11ySettings;
  setA11y: (patch: Partial<A11ySettings>) => void;
}

export const DEFAULT_CURRENT_LOCATION: CurrentLocation = {
  hospital: "Apollo Metro Institute",
  floor: "Ground Floor",
  floorId: "G",
  location: "Main Atrium",
  anchorId: "G-ATR-014",
  locationSource: "qr",
};

export const UNVERIFIED_CURRENT_LOCATION: CurrentLocation = {
  hospital: "Apollo Metro Institute",
  floor: "Location Not Set",
  floorId: "G",
  location: "Select starting location or scan QR",
  anchorId: "UNVERIFIED",
  locationSource: "unverified",
};

export function isLocationVerified(loc: CurrentLocation | null | undefined): boolean {
  if (!loc) return false;
  if (loc.locationSource === "unverified" || loc.anchorId === "UNVERIFIED") return false;
  return Boolean(loc.locationSource || (loc.anchorId && loc.anchorId !== "UNVERIFIED"));
}

const DEFAULT_A11Y: A11ySettings = {
  largeText: false,
  highContrast: false,
  voiceGuidance: true,
  wheelchair: false,
  haptics: true,
};

const DEFAULT_ROUTE_PREFS: RoutePreferences = {
  preferLifts: true,
  preferRamps: false,
  avoidStairs: false,
};

const MAPPABLE_CATEGORY_DEPARTMENTS = new Set(["pharmacy", "laboratory", "billing", "emergency"]);

export function buildNavigationRouteWithDiagnostics(
  current: CurrentLocation,
  dest: Destination,
  accessible: boolean = false,
  prefs?: RoutePreferences,
  unavailableFacilities?: string[],
): { route: NavigationRoute | null; diagnostics: RouteDiagnostics } {
  if (!isLocationVerified(current)) {
    return {
      route: null,
      diagnostics: {
        ok: false,
        reason: "unverified_origin",
        userMessage: "Please scan a hospital QR code or choose a verified starting location before routing.",
        developerReason: "Origin location is unverified (locationSource='unverified' or anchorId='UNVERIFIED').",
        targetFloor: dest.floor,
      },
    };
  }

  const departmentId =
    dest.category && MAPPABLE_CATEGORY_DEPARTMENTS.has(dest.category)
      ? dest.category
      : undefined;

  const { route: spatialRoute, diagnostics } = buildSpatialRouteWithDiagnostics(
    {
      location: current.location,
      anchorId: current.anchorId,
      floorId: current.floorId,
    },
    {
      name: dest.name,
      floor: dest.floor,
      room: dest.room,
      departmentId,
    },
    {
      accessibleOnly: accessible,
      avoidStairs: prefs?.avoidStairs,
      preferLifts: prefs?.preferLifts,
      preferRamps: prefs?.preferRamps,
      unavailableFacilities,
    },
  );

  if (spatialRoute && spatialRoute.steps.length > 0) {
    return {
      route: {
        steps: spatialRoute.steps,
        totalDistanceM: spatialRoute.totalDistanceM,
        estimatedMinutes: spatialRoute.estimatedMinutes,
        targetFloor: spatialRoute.targetFloor,
        pathNodes: spatialRoute.pathNodes,
        pathEdges: spatialRoute.pathEdges,
        floorsTraversed: spatialRoute.floorsTraversed,
      },
      diagnostics,
    };
  }

  // Never return fabricated routes when a destination cannot be resolved or reached
  return { route: null, diagnostics };
}

export function buildNavigationRoute(
  current: CurrentLocation,
  dest: Destination,
  accessible: boolean = false,
  prefs?: RoutePreferences,
  unavailableFacilities?: string[],
): NavigationRoute | null {
  return buildNavigationRouteWithDiagnostics(current, dest, accessible, prefs, unavailableFacilities).route;
}

const AppStateContext = createContext<AppState | null>(null);

const STORAGE_KEY = "medinav.session.v3";

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [currentLocation, setCurrentLocation] = useState<CurrentLocation>(UNVERIFIED_CURRENT_LOCATION);
  const [destination, setDestinationState] = useState<Destination | null>(null);
  const [destinationSeq, setDestinationSeq] = useState<number>(0);
  const [route, setRoute] = useState<NavigationRoute | null>(null);
  const [routeDiagnostics, setRouteDiagnostics] = useState<RouteDiagnostics | null>(null);
  const [graphVersion, setGraphVersion] = useState<number>(0);
  const [navigationActive, setNavigationActive] = useState<boolean>(false);
  const [navigationStatus, setNavigationStatus] = useState<NavigationStatus>("idle");
  const [routePreferences, setRoutePreferencesState] = useState<RoutePreferences>(DEFAULT_ROUTE_PREFS);
  const [facilityStatus, setFacilityStatus] = useState<HospitalStatusItem[]>(HOSPITAL_STATUS);
  const [facilityChangeNotice, setFacilityChangeNotice] = useState<string | null>(null);
  const [appointment, setAppointment] = useState<Appointment | null>(null);
  const [a11y, setA11yState] = useState<A11ySettings>(DEFAULT_A11Y);

  const accessibilityMode = a11y.wheelchair;
  const hasVerifiedLocation = isLocationVerified(currentLocation);
  const unavailableFacilities = useMemo(
    () => getUnavailableFacilityKeys(facilityStatus),
    [facilityStatus],
  );

  const currentLocationNodeId = useMemo(() => {
    if (!hasVerifiedLocation) return undefined;
    return resolveNode({
      location: currentLocation.location,
      anchorId: currentLocation.anchorId,
      floorId: currentLocation.floorId,
    })?.id;
  }, [hasVerifiedLocation, currentLocation, graphVersion]);

  const destinationNodeId = useMemo(() => {
    if (route?.pathNodes && route.pathNodes.length > 0) {
      return route.pathNodes[route.pathNodes.length - 1]?.id;
    }
    if (!destination) return undefined;
    const deptId =
      destination.category && MAPPABLE_CATEGORY_DEPARTMENTS.has(destination.category)
        ? destination.category
        : undefined;
    return resolveNode({
      name: destination.name,
      floor: destination.floor,
      room: destination.room,
      departmentId: deptId,
    })?.id;
  }, [route, destination, graphVersion]);

  useEffect(() => {
    return hospitalGraph.subscribe(() => {
      setGraphVersion((v) => v + 1);
    });
  }, []);

  // Hydrate user preferences and persistent profile after mount.
  // CRITICAL: Destination is an ephemeral active-session state. It must NEVER be hydrated
  // from a previous session to prevent stale destinations (e.g. X-Ray or Emergency) from auto-appearing.
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<{
        user: SessionUser | null;
        currentLocation: CurrentLocation;
        destination: Destination | null;
        a11y: A11ySettings;
        navigationActive: boolean;
        navigationStatus: NavigationStatus;
        routePreferences: RoutePreferences;
        appointment: Appointment | null;
      }>;
      if (parsed.user) setUser(parsed.user);
      if (parsed.currentLocation && isLocationVerified(parsed.currentLocation)) {
        setCurrentLocation(parsed.currentLocation);
      }
      if (parsed.appointment) setAppointment(parsed.appointment);
      if (parsed.routePreferences) {
        setRoutePreferencesState({
          preferLifts: typeof parsed.routePreferences.preferLifts === "boolean" ? parsed.routePreferences.preferLifts : DEFAULT_ROUTE_PREFS.preferLifts,
          preferRamps: typeof parsed.routePreferences.preferRamps === "boolean" ? parsed.routePreferences.preferRamps : DEFAULT_ROUTE_PREFS.preferRamps,
          avoidStairs: typeof parsed.routePreferences.avoidStairs === "boolean" ? parsed.routePreferences.avoidStairs : DEFAULT_ROUTE_PREFS.avoidStairs,
        });
      }
      if (parsed.a11y) setA11yState({ ...DEFAULT_A11Y, ...parsed.a11y });
    } catch {
      /* ignore corrupt storage */
    }
  }, []);

  // Persist user preferences, account, and current position to localStorage.
  // Ephemeral destination, route, and active navigation status are intentionally excluded
  // so that reloading the application or starting a new session always starts with an empty destination.
  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          user,
          currentLocation,
          a11y,
          routePreferences,
          appointment,
        }),
      );
    } catch {
      /* storage unavailable */
    }
  }, [user, currentLocation, a11y, routePreferences, appointment]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("a11y-large", a11y.largeText);
    root.classList.toggle("a11y-contrast", a11y.highContrast);
  }, [a11y.largeText, a11y.highContrast]);

  const setA11y = useCallback((patch: Partial<A11ySettings>) => {
    setA11yState((prev) => ({ ...prev, ...patch }));
  }, []);

  const setAccessibilityMode = useCallback((enabled: boolean) => {
    setA11yState((prev) => ({ ...prev, wheelchair: enabled }));
  }, []);

  const setRoutePreferences = useCallback((patch: Partial<RoutePreferences>) => {
    setRoutePreferencesState((prev) => ({ ...prev, ...patch }));
  }, []);

  const setFacilityOperationalStatus = useCallback(
    (idOrKey: string, nextStatus: HospitalStatusItem["status"]) => {
      setFacilityStatus((prev) =>
        prev.map((item) => {
          if (item.id === idOrKey || item.facilityKey === idOrKey) {
            const nextDetail =
              nextStatus === "maintenance"
                ? "Under maintenance — excluded from routing"
                : nextStatus === "closed"
                  ? "Temporarily closed — excluded from routing"
                  : item.facilityKey === "lift-2"
                    ? "Running · Wheelchair accessible · Connected B1 ↔ G ↔ L1"
                    : "Running · Operational";
            return { ...item, status: nextStatus, detail: nextDetail };
          }
          return item;
        }),
      );
      setFacilityChangeNotice(
        `Facility status updated (${idOrKey} -> ${nextStatus}). Route availability recalculated.`,
      );
    },
    [],
  );

  const dismissFacilityChangeNotice = useCallback(() => {
    setFacilityChangeNotice(null);
  }, []);

  // Setting destination stages it for preview ("ready"), but does NOT automatically start active navigation
  const setDestination = useCallback(
    (d: Destination | null) => {
      const nextDest = d ? { ...d } : null;
      setDestinationState(nextDest);
      setDestinationSeq((s) => s + 1);
      if (nextDest) {
        const result = buildNavigationRouteWithDiagnostics(
          currentLocation,
          nextDest,
          accessibilityMode,
          routePreferences,
          unavailableFacilities,
        );
        setRouteDiagnostics(result.diagnostics);
        if (!isLocationVerified(currentLocation)) {
          setRoute(null);
          setNavigationActive(false);
          setNavigationStatus("idle");
          return;
        }
        setRoute(result.route);
        setNavigationActive(false);
        setNavigationStatus(result.route ? "ready" : "error");
        if (!result.route) {
          console.info("[MediNav Route Diagnostics]", result.diagnostics.reason, result.diagnostics.developerReason);
        }
      } else {
        setRoute(null);
        setRouteDiagnostics(null);
        setNavigationActive(false);
        setNavigationStatus("idle");
      }
    },
    [currentLocation, accessibilityMode, routePreferences, unavailableFacilities],
  );

  const startNavigation = useCallback(
    (dest?: Destination) => {
      const target = dest ? { ...dest } : destination;
      if (target) {
        setDestinationState(target);
        setDestinationSeq((s) => s + 1);
        const result = buildNavigationRouteWithDiagnostics(
          currentLocation,
          target,
          accessibilityMode,
          routePreferences,
          unavailableFacilities,
        );
        setRouteDiagnostics(result.diagnostics);
        if (!isLocationVerified(currentLocation)) {
          setRoute(null);
          setNavigationActive(false);
          setNavigationStatus("idle");
          return;
        }
        setRoute(result.route);
        if (result.route) {
          setNavigationActive(true);
          setNavigationStatus("navigating");
        } else {
          setNavigationActive(false);
          setNavigationStatus("error");
          console.info("[MediNav Route Diagnostics]", result.diagnostics.reason, result.diagnostics.developerReason);
        }
      }
    },
    [currentLocation, destination, accessibilityMode, routePreferences, unavailableFacilities],
  );

  // Sync with Firebase Auth state & handle any pending redirect sign-in
  useEffect(() => {
    let active = true;

    void completeGoogleRedirectSignIn()
      .then((redirectUser) => {
        if (active && redirectUser) {
          setUser(redirectUser);
        }
      })
      .catch((err) => {
        console.warn("MediNav: Redirect sign-in completion check failed:", err);
      });

    const unsub = subscribeToAuthState((fbUser) => {
      if (!active) return;
      if (fbUser) {
        setUser((prev) => {
          // Preserve welcome email telemetry attached during interactive signIn
          if (prev && prev.uid === fbUser.uid && prev.welcomeEmailStatus) {
            return {
              ...fbUser,
              isNewUser: prev.isNewUser,
              welcomeEmailStatus: prev.welcomeEmailStatus,
              welcomeEmailMessage: prev.welcomeEmailMessage,
            };
          }
          return fbUser;
        });
      } else {
        // Clear stale non-guest cached users if Firebase Auth reports signed out
        setUser((prev) => (prev?.guest ? prev : null));
      }
      setAuthReady(true);
    });

    return () => {
      active = false;
      unsub();
    };
  }, []);

  const pauseNavigation = useCallback(() => {
    setNavigationStatus((prev) => (prev === "navigating" ? "paused" : prev));
  }, []);

  const resumeNavigation = useCallback(() => {
    if (destination && route) {
      setNavigationActive(true);
      setNavigationStatus("navigating");
    }
  }, [destination, route]);

  const cancelNavigation = useCallback(() => {
    setNavigationActive(false);
    setNavigationStatus(destination && route ? "ready" : "idle");
  }, [destination, route]);

  const stopNavigation = useCallback(() => {
    setDestination(null);
  }, [setDestination]);

  const reachDestination = useCallback(() => {
    setNavigationActive(false);
    setNavigationStatus("arrived");
    if (destination && route) {
      recordNavigationHistory(
        {
          destination: destination.name,
          floor: destination.floor,
          date: new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" }),
          durationMin: route.estimatedMinutes || 2,
          distanceM: route.totalDistanceM || 45,
          mode: accessibilityMode ? "wheelchair" : "standard",
        },
        user?.email || "guest@medinav.ai",
      );

      // Separate current location from destination upon confirmed arrival
      const floorObj = FLOORS.find((f) => f.id === destination.floor);
      const floorLabel = floorObj
        ? floorObj.label.split("—")[0]?.trim() ?? `Level ${destination.floor}`
        : `Level ${destination.floor}`;

      setCurrentLocation({
        hospital: currentLocation.hospital || "Apollo Metro Institute",
        floor: floorLabel,
        floorId: destination.floor,
        location: destination.name,
        anchorId: destination.room ? destination.room : (destination.floor === "G" ? "G-ATR-014" : `${destination.floor}-${destination.name.slice(0, 3).toUpperCase()}`),
        locationSource: "arrival",
      });
    }
  }, [destination, route, accessibilityMode, user, currentLocation.hospital]);

  // Recalculate route if currentLocation, destination, accessibilityMode, routePreferences, facilityStatus, or spatial graph changes
  useEffect(() => {
    if (destination && navigationStatus !== "arrived") {
      const result = buildNavigationRouteWithDiagnostics(
        currentLocation,
        destination,
        accessibilityMode,
        routePreferences,
        unavailableFacilities,
      );
      setRouteDiagnostics(result.diagnostics);
      if (!isLocationVerified(currentLocation)) {
        setRoute(null);
        setNavigationActive(false);
        setNavigationStatus("idle");
        return;
      }
      setRoute(result.route);
      if (!result.route) {
        if (navigationActive) {
          setNavigationActive(false);
        }
        setNavigationStatus("error");
      } else if (!navigationActive && navigationStatus === "error") {
        setNavigationStatus("ready");
      }
    } else if (!destination) {
      setRouteDiagnostics(null);
    }
  }, [
    currentLocation,
    destination,
    accessibilityMode,
    routePreferences,
    unavailableFacilities,
    navigationActive,
    navigationStatus,
    graphVersion,
  ]);

  const handleSetCurrentLocation = useCallback((loc: CurrentLocation) => {
    const normalized: CurrentLocation = {
      ...loc,
      locationSource: loc.locationSource ?? "manual",
    };
    setCurrentLocation(normalized);
    // If the user had already arrived at a prior destination and is now setting a new origin
    // (e.g. scanning a QR anchor for a new journey), reset destination and status cleanly.
    setNavigationStatus((prev) => {
      if (prev === "arrived") {
        setDestinationState(null);
        setRoute(null);
        setNavigationActive(false);
        return "idle";
      }
      return prev;
    });
  }, []);

  const clearCurrentLocation = useCallback(() => {
    setCurrentLocation(UNVERIFIED_CURRENT_LOCATION);
    setRoute(null);
    setNavigationActive(false);
    setNavigationStatus("idle");
  }, []);

  const session = useMemo<NavigationSession>(
    () => ({
      currentLocation,
      destination,
      accessibilityMode,
      route,
      navigationActive,
      navigationStatus,
      routePreferences,
    }),
    [currentLocation, destination, accessibilityMode, route, navigationActive, navigationStatus, routePreferences],
  );

  const handleSignOut = useCallback(() => {
    setUser(null);
    signOutUser();
  }, []);

  const value = useMemo<AppState>(
    () => ({
      user,
      authReady,
      signIn: setUser,
      signOut: handleSignOut,

      session,
      currentLocation,
      currentLocationNodeId,
      hasVerifiedLocation,
      setCurrentLocation: handleSetCurrentLocation,
      clearCurrentLocation,
      destination,
      destinationNodeId,
      destinationSeq,
      setDestination,
      accessibilityMode,
      setAccessibilityMode,
      route,
      routeDiagnostics,
      setRoute,
      navigationActive,
      setNavigationActive,
      navigationStatus,
      setNavigationStatus,
      routePreferences,
      setRoutePreferences,

      facilityStatus,
      setFacilityOperationalStatus,
      facilityChangeNotice,
      dismissFacilityChangeNotice,

      appointment,
      setAppointment,

      startNavigation,
      pauseNavigation,
      resumeNavigation,
      cancelNavigation,
      stopNavigation,
      reachDestination,

      a11y,
      setA11y,
    }),
    [
      user,
      authReady,
      session,
      currentLocation,
      currentLocationNodeId,
      hasVerifiedLocation,
      destination,
      destinationNodeId,
      destinationSeq,
      setDestination,
      accessibilityMode,
      setAccessibilityMode,
      route,
      routeDiagnostics,
      navigationActive,
      navigationStatus,
      routePreferences,
      setRoutePreferences,
      facilityStatus,
      setFacilityOperationalStatus,
      facilityChangeNotice,
      dismissFacilityChangeNotice,
      appointment,
      startNavigation,
      pauseNavigation,
      resumeNavigation,
      cancelNavigation,
      stopNavigation,
      reachDestination,
      handleSignOut,
      handleSetCurrentLocation,
      clearCurrentLocation,
      a11y,
      setA11y,
    ],
  );

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useAppState() {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error("useAppState must be used inside <AppStateProvider>");
  return ctx;
}

/** Speech synthesis helper used by voice guidance across navigation screens. */
export function speak(text: string, enabled = true) {
  if (!enabled || typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 0.98;
  utterance.pitch = 1;
  window.speechSynthesis.speak(utterance);
}
