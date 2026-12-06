import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  query,
  where,
  orderBy,
  onSnapshot,
  serverTimestamp,
} from "firebase/firestore";
import { db, isFirebaseConfigured } from "./firebase";
import {
  HOSPITAL_INFO,
  DEPARTMENTS,
  ROOMS_AND_FACILITIES,
  QR_ANCHORS,
  DOCTORS,
  SERVICES,
  HISTORY,
  type HospitalInformation,
  type Department,
  type RoomAndFacility,
  type QRAnchorData,
  type Doctor,
  type HospitalService,
  type HistoryEntry,
} from "./hospital-data";
import { DEMO_NODES, DEMO_EDGES, hospitalGraph, HospitalSpatialGraph } from "./navigation/graph";
import type { SpatialNode, SpatialEdge } from "./navigation/types";

export interface FeedbackSubmission {
  id?: string;
  rating: number;
  comment: string;
  userEmail?: string;
  timestamp?: string;
}

export type WelcomeEmailStatus =
  | "sent"
  | "queued"
  | "already_sent"
  | "not_configured"
  | "failed";

export interface WelcomeEmailResult {
  isNewUser: boolean;
  triggered: boolean;
  status: WelcomeEmailStatus;
  message: string;
}

export interface UserProfile {
  uid: string;
  email?: string;
  displayName?: string;
  provider?: "google" | "anonymous";
  role?: "visitor" | "patient" | "staff" | "admin";
  routePreference?: string;
  welcomeEmailSent?: boolean;
  welcomeEmailStatus?: WelcomeEmailStatus;
  createdAt?: any;
  lastLoginAt?: any;
  updatedAt?: any;
}

export interface SeedingResult {
  success: boolean;
  counts: {
    hospitalInfo: number;
    departments: number;
    roomsAndFacilities: number;
    navigationNodes: number;
    navigationEdges: number;
    qrAnchors: number;
    doctors: number;
    services: number;
  };
  message: string;
}

const LOCAL_STORAGE_HISTORY_KEY = "medinav_local_history";
const LOCAL_STORAGE_FEEDBACK_KEY = "medinav_local_feedback";

/**
 * Fetch hospital overview information with local fallback
 */
export async function fetchHospitalInfo(): Promise<HospitalInformation> {
  if (!db || !isFirebaseConfigured) {
    return HOSPITAL_INFO;
  }
  try {
    const docRef = doc(db, "hospital_information", HOSPITAL_INFO.id);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      return { id: snap.id, ...snap.data() } as HospitalInformation;
    }
    // Attempt fallback to first doc in collection
    const allSnap = await getDocs(collection(db, "hospital_information"));
    if (!allSnap.empty && allSnap.docs.length > 0) {
      const first = allSnap.docs[0];
      if (first) {
        return { id: first.id, ...first.data() } as HospitalInformation;
      }
    }
  } catch (err) {
    console.warn("Firestore fetchHospitalInfo failed, falling back to static dataset:", err);
  }
  return HOSPITAL_INFO;
}

/**
 * Fetch departments from Firestore with fallback to default hospital data
 */
export async function fetchDepartments(): Promise<Department[]> {
  if (!db || !isFirebaseConfigured) {
    return DEPARTMENTS;
  }
  try {
    const snap = await getDocs(collection(db, "departments"));
    if (snap.empty) {
      void seedAllHospitalData();
      return DEPARTMENTS;
    }
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Department);
  } catch (err) {
    console.warn("Firestore fetchDepartments failed, falling back to static dataset:", err);
    return DEPARTMENTS;
  }
}

/**
 * Real-time subscription to departments
 */
export function subscribeDepartments(callback: (depts: Department[]) => void): () => void {
  if (!db || !isFirebaseConfigured) {
    callback(DEPARTMENTS);
    return () => {};
  }

  let seedAttempted = false;

  return onSnapshot(
    collection(db, "departments"),
    (snap) => {
      if (!snap.empty) {
        callback(
          snap.docs.map((d) => ({
            id: d.id,
            ...d.data(),
          })) as Department[],
        );
      } else {
        callback(DEPARTMENTS);
        if (!seedAttempted) {
          seedAttempted = true;
          console.log("MediNav: Departments collection is empty. Seeding Firestore dataset...");
          void seedAllHospitalData();
        }
      }
    },
    (err) => {
      console.error("Firestore department subscription failed:", err);
      callback(DEPARTMENTS);
    },
  );
}

/**
 * Fetch rooms and facilities with fallback to default static dataset
 */
export async function fetchRoomsAndFacilities(): Promise<RoomAndFacility[]> {
  if (!db || !isFirebaseConfigured) {
    return ROOMS_AND_FACILITIES;
  }
  try {
    const snap = await getDocs(collection(db, "rooms_and_facilities"));
    if (snap.empty) return ROOMS_AND_FACILITIES;
    return snap.docs.map((d) => ({ roomId: d.id, ...d.data() }) as RoomAndFacility);
  } catch (err) {
    console.warn("Firestore fetchRoomsAndFacilities failed, falling back to static dataset:", err);
    return ROOMS_AND_FACILITIES;
  }
}

/**
 * Fetch navigation nodes from Firestore with fallback to DEMO_NODES
 */
export async function fetchNavigationNodes(): Promise<SpatialNode[]> {
  if (!db || !isFirebaseConfigured) {
    return DEMO_NODES;
  }
  try {
    const snap = await getDocs(collection(db, "navigation_nodes"));
    if (snap.empty) return DEMO_NODES;
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as SpatialNode);
  } catch (err) {
    console.warn("Firestore fetchNavigationNodes failed, falling back to DEMO_NODES:", err);
    return DEMO_NODES;
  }
}

/**
 * Fetch navigation edges from Firestore with fallback to DEMO_EDGES
 */
export async function fetchNavigationEdges(): Promise<SpatialEdge[]> {
  if (!db || !isFirebaseConfigured) {
    return DEMO_EDGES;
  }
  try {
    const snap = await getDocs(collection(db, "navigation_edges"));
    if (snap.empty) return DEMO_EDGES;
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as SpatialEdge);
  } catch (err) {
    console.warn("Firestore fetchNavigationEdges failed, falling back to DEMO_EDGES:", err);
    return DEMO_EDGES;
  }
}

/**
 * Fetch QR anchors with fallback to static QR_ANCHORS
 */
export async function fetchQRAnchors(): Promise<QRAnchorData[]> {
  if (!db || !isFirebaseConfigured) {
    return QR_ANCHORS;
  }
  try {
    const snap = await getDocs(collection(db, "qr_anchors"));
    if (snap.empty) return QR_ANCHORS;
    return snap.docs.map((d) => ({ qrAnchorId: d.id, ...d.data() }) as QRAnchorData);
  } catch (err) {
    console.warn("Firestore fetchQRAnchors failed, falling back to static anchors:", err);
    return QR_ANCHORS;
  }
}

/**
 * Fetch doctors from Firestore with fallback
 */
export async function fetchDoctors(): Promise<Doctor[]> {
  if (!db || !isFirebaseConfigured) {
    return DOCTORS;
  }
  try {
    const snap = await getDocs(collection(db, "doctors"));
    if (snap.empty) return DOCTORS;
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Doctor);
  } catch (err) {
    console.warn("Firestore fetchDoctors failed:", err);
    return DOCTORS;
  }
}

/**
 * Real-time subscription to doctors
 */
export function subscribeDoctors(callback: (docs: Doctor[]) => void): () => void {
  if (!db || !isFirebaseConfigured) {
    callback(DOCTORS);
    return () => {};
  }
  return onSnapshot(
    collection(db, "doctors"),
    (snap) => {
      if (!snap.empty) {
        callback(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Doctor));
      } else {
        callback(DOCTORS);
      }
    },
    (err) => {
      console.warn("Firestore doctor snapshot error:", err);
      callback(DOCTORS);
    },
  );
}

/**
 * Fetch hospital services
 */
export async function fetchServices(): Promise<HospitalService[]> {
  if (!db || !isFirebaseConfigured) {
    return SERVICES;
  }
  try {
    const snap = await getDocs(collection(db, "services"));
    if (snap.empty) return SERVICES;
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as HospitalService);
  } catch (err) {
    console.warn("Firestore fetchServices failed:", err);
    return SERVICES;
  }
}

/**
 * Initializes the in-memory spatial graph from Firestore without blocking navigation.
 * A* pathfinding queries always run against the in-memory graph instantaneously.
 */
export async function initializeNavigationGraph(): Promise<{
  success: boolean;
  source: "firestore" | "local_fallback";
  nodeCount: number;
  edgeCount: number;
}> {
  // If not configured, graph already has DEMO_NODES and DEMO_EDGES
  if (!db || !isFirebaseConfigured) {
    return {
      success: true,
      source: "local_fallback",
      nodeCount: hospitalGraph.getAllNodes().length,
      edgeCount: DEMO_EDGES.length,
    };
  }

  try {
    const [nodes, edges] = await Promise.all([fetchNavigationNodes(), fetchNavigationEdges()]);
    if (nodes.length >= DEMO_NODES.length && edges.length >= DEMO_EDGES.length) {
      const candidate = new HospitalSpatialGraph(nodes, edges);
      const connectivity = candidate.validateDemoConnectivity();
      const hasValidLift2FacilityTag = edges
        .filter((e) => e.hasLift && (e.from.includes("lift2") || e.to.includes("lift2")))
        .every((e) => e.facilityId === "lift-2");

      if (connectivity.valid && hasValidLift2FacilityTag) {
        hospitalGraph.loadGraphData(nodes, edges);
        return {
          success: true,
          source: "firestore",
          nodeCount: nodes.length,
          edgeCount: edges.length,
        };
      }
      console.warn(
        "MediNav: Firestore navigation graph failed integrity/connectivity check; retaining verified local graph.",
        { valid: connectivity.valid, unreachable: connectivity.unreachable, hasValidLift2FacilityTag },
      );
    }
  } catch (err) {
    console.warn("Failed to load navigation graph from Firestore, keeping local verified graph:", err);
  }

  return {
    success: true,
    source: "local_fallback",
    nodeCount: hospitalGraph.getAllNodes().length,
    edgeCount: DEMO_EDGES.length,
  };
}

/**
 * Save user profile to Firestore
 */
export async function saveUserProfile(profile: UserProfile): Promise<void> {
  if (!db || !isFirebaseConfigured || !profile.uid) return;
  try {
    await setDoc(
      doc(db, "user_profiles", profile.uid),
      {
        ...profile,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  } catch (err) {
    console.warn("Firestore saveUserProfile error:", err);
  }
}

/**
 * Fetch user profile from Firestore
 */
export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  if (!db || !isFirebaseConfigured || !uid) return null;
  try {
    const snap = await getDoc(doc(db, "user_profiles", uid));
    if (snap.exists()) {
      return { uid: snap.id, ...snap.data() } as UserProfile;
    }
  } catch (err) {
    console.warn("Firestore fetchUserProfile error:", err);
  }
  return null;
}

const processedWelcomeUids = new Set<string>();

/**
 * Triggers a welcome email ONLY via a configured server-side email endpoint
 * or the official Firebase Trigger Email Firestore extension.
 * Never embeds email service API keys in frontend code and never fakes delivery.
 */
export async function dispatchWelcomeEmail(params: {
  uid: string;
  email: string;
  name: string;
  idToken?: string;
}): Promise<{ triggered: boolean; status: WelcomeEmailStatus; message: string }> {
  const emailEndpoint = (import.meta.env["VITE_WELCOME_EMAIL_ENDPOINT"] as string | undefined)?.trim();
  const triggerEmailEnabled =
    ((import.meta.env["VITE_FIREBASE_TRIGGER_EMAIL_ENABLED"] as string | undefined) || "").toLowerCase() === "true";

  const subject = "Welcome to MediNav AI — Your Smart Indoor Hospital Navigation Assistant";
  const textBody = `Hello ${params.name},\n\nWelcome to MediNav AI! Your account (${params.email}) is now registered with MediNav AI for turn-by-turn indoor hospital wayfinding, QR anchor positioning, and accessibility-aware navigation.\n\nWarm regards,\nThe MediNav AI Team`;

  // Option 1: Configured server-side backend endpoint / Cloud Function (no secrets in frontend)
  if (emailEndpoint) {
    try {
      const response = await fetch(emailEndpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(params.idToken ? { Authorization: `Bearer ${params.idToken}` } : {}),
        },
        body: JSON.stringify({
          uid: params.uid,
          email: params.email,
          name: params.name,
          appName: "MediNav AI",
          subject,
          text: textBody,
        }),
      });

      if (!response.ok) {
        return {
          triggered: false,
          status: "failed",
          message: `Welcome email endpoint returned HTTP ${response.status}. Google sign-in succeeded.`,
        };
      }

      return {
        triggered: true,
        status: "sent",
        message: "Welcome email sent via MediNav server email endpoint.",
      };
    } catch (err: any) {
      return {
        triggered: false,
        status: "failed",
        message: `Welcome email delivery failed (${err?.message || "network error"}). Google sign-in succeeded.`,
      };
    }
  }

  // Option 2: Official Firebase Extension (Trigger Email from Firestore -> `mail` collection)
  if (triggerEmailEnabled && db && isFirebaseConfigured) {
    try {
      await addDoc(collection(db, "mail"), {
        uid: params.uid,
        to: [params.email],
        message: {
          subject,
          text: textBody,
          html: `<div style="font-family:sans-serif;line-height:1.6;"><h2>Welcome to MediNav AI</h2><p>Hello ${params.name},</p><p>Welcome to <strong>MediNav AI</strong>! Your Google account is now registered for indoor hospital wayfinding, QR positioning, and accessible navigation.</p><p>Warm regards,<br/>MediNav AI Team</p></div>`,
        },
        createdAt: serverTimestamp(),
      });

      return {
        triggered: true,
        status: "queued",
        message: "Welcome email queued via Firebase Trigger Email extension.",
      };
    } catch (err: any) {
      return {
        triggered: false,
        status: "failed",
        message: `Could not queue welcome email (${err?.message || "permission or network error"}). Google sign-in succeeded.`,
      };
    }
  }

  // Neither backend service nor Firebase Trigger Email extension is configured
  return {
    triggered: false,
    status: "not_configured",
    message:
      "First-time MediNav AI registration recorded. No server-side email service is configured yet (set VITE_WELCOME_EMAIL_ENDPOINT or enable Firebase Trigger Email extension).",
  };
}

/**
 * Detects first-time Google registration vs returning login, creates/updates user_profiles/{uid},
 * and dispatches a welcome email strictly once on first registration without breaking authentication.
 */
export async function processPostLoginRegistration(params: {
  uid: string;
  email: string;
  name: string;
  authIsNewUser?: boolean;
  idToken?: string;
}): Promise<WelcomeEmailResult> {
  if (!params.uid || !params.email) {
    return {
      isNewUser: false,
      triggered: false,
      status: "failed",
      message: "Missing user UID or email for registration tracking.",
    };
  }

  // Session-level guard against duplicate invocations during the same auth flow
  if (processedWelcomeUids.has(params.uid)) {
    return {
      isNewUser: false,
      triggered: false,
      status: "already_sent",
      message: "Registration already processed in this session.",
    };
  }
  processedWelcomeUids.add(params.uid);

  if (!db || !isFirebaseConfigured) {
    return {
      isNewUser: Boolean(params.authIsNewUser),
      triggered: false,
      status: "not_configured",
      message: "Firestore not configured for registration profile tracking.",
    };
  }

  try {
    const profileRef = doc(db, "user_profiles", params.uid);
    const snap = await getDoc(profileRef);
    const existing = snap.exists() ? (snap.data() as UserProfile) : null;

    // Duplicate prevention: if Firestore profile already exists and recorded welcome email or prior login
    if (existing && (existing.welcomeEmailSent === true || !params.authIsNewUser)) {
      await setDoc(
        profileRef,
        {
          uid: params.uid,
          email: params.email,
          displayName: params.name,
          lastLoginAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );

      return {
        isNewUser: false,
        triggered: false,
        status: existing.welcomeEmailSent ? "already_sent" : (existing.welcomeEmailStatus ?? "already_sent"),
        message: "Returning user login — welcome email skipped to prevent duplicates.",
      };
    }

    // First-time registration detected
    await setDoc(
      profileRef,
      {
        uid: params.uid,
        email: params.email,
        displayName: params.name,
        provider: "google",
        role: "patient",
        welcomeEmailSent: false,
        welcomeEmailStatus: "not_configured",
        createdAt: existing?.createdAt ?? serverTimestamp(),
        lastLoginAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );

    const emailResult = await dispatchWelcomeEmail({
      uid: params.uid,
      email: params.email,
      name: params.name,
      ...(params.idToken ? { idToken: params.idToken } : {}),
    });

    const sentOrQueued = emailResult.status === "sent" || emailResult.status === "queued";

    await setDoc(
      profileRef,
      {
        welcomeEmailSent: sentOrQueued,
        welcomeEmailStatus: emailResult.status,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );

    return {
      isNewUser: true,
      triggered: emailResult.triggered,
      status: emailResult.status,
      message: emailResult.message,
    };
  } catch (err: any) {
    console.warn("MediNav: Post-login profile/welcome check failed without blocking login:", err);
    return {
      isNewUser: Boolean(params.authIsNewUser),
      triggered: false,
      status: "failed",
      message: err?.message || "Could not update user profile or trigger welcome email.",
    };
  }
}

/**
 * Save user navigation history record to Firestore & localStorage
 */
export async function recordNavigationHistory(
  entry: Omit<HistoryEntry, "id">,
  userEmail: string = "guest@medinav.ai",
): Promise<string> {
  const localId = `hist-${Date.now()}`;
  const fullEntry: HistoryEntry = { id: localId, ...entry };

  // Save to localStorage
  try {
    if (typeof window !== "undefined") {
      const existing = JSON.parse(localStorage.getItem(LOCAL_STORAGE_HISTORY_KEY) || "[]") as HistoryEntry[];
      localStorage.setItem(LOCAL_STORAGE_HISTORY_KEY, JSON.stringify([fullEntry, ...existing]));
    }
  } catch (e) {
    console.error("Local history save error:", e);
  }

  // Save to Firestore if available
  if (db && isFirebaseConfigured) {
    try {
      const docRef = await addDoc(collection(db, "navigation_history"), {
        ...entry,
        userEmail,
        createdAt: serverTimestamp(),
      });
      return docRef.id;
    } catch (err) {
      console.warn("Could not save history to Firestore:", err);
    }
  }

  return localId;
}

/**
 * Fetch user navigation history
 */
export async function fetchUserHistory(userEmail: string = "guest@medinav.ai"): Promise<HistoryEntry[]> {
  let localEntries: HistoryEntry[] = [];
  try {
    if (typeof window !== "undefined") {
      localEntries = JSON.parse(localStorage.getItem(LOCAL_STORAGE_HISTORY_KEY) || "[]") as HistoryEntry[];
    }
  } catch {
    localEntries = [];
  }

  if (!db || !isFirebaseConfigured) {
    return [...localEntries, ...HISTORY];
  }

  try {
    const q = query(
      collection(db, "navigation_history"),
      where("userEmail", "==", userEmail),
      orderBy("createdAt", "desc"),
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
      const remote = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as HistoryEntry);
      return [...remote, ...localEntries];
    }
  } catch (err) {
    console.warn("Firestore fetchUserHistory error:", err);
  }

  return [...localEntries, ...HISTORY];
}

/**
 * Submit user feedback to Firestore
 */
export async function submitUserFeedback(feedback: FeedbackSubmission): Promise<string> {
  const localId = `fb-${Date.now()}`;

  // Persist locally
  try {
    if (typeof window !== "undefined") {
      const existing = JSON.parse(localStorage.getItem(LOCAL_STORAGE_FEEDBACK_KEY) || "[]");
      localStorage.setItem(
        LOCAL_STORAGE_FEEDBACK_KEY,
        JSON.stringify([{ id: localId, timestamp: new Date().toISOString(), ...feedback }, ...existing]),
      );
    }
  } catch (e) {
    console.error("Local feedback save error:", e);
  }

  // Persist to Cloud Firestore
  if (db && isFirebaseConfigured) {
    try {
      const ref = await addDoc(collection(db, "feedback"), {
        ...feedback,
        createdAt: serverTimestamp(),
      });
      return ref.id;
    } catch (err) {
      console.warn("Firestore feedback submission failed:", err);
    }
  }

  return localId;
}

/**
 * Complete database seeding function that uploads the full verified hospital dataset:
 * 1. hospital_information (1 doc)
 * 2. departments (12 docs)
 * 3. rooms_and_facilities (27 docs)
 * 4. navigation_nodes (18 docs)
 * 5. navigation_edges (44 docs)
 * 6. qr_anchors (3 docs)
 * 7. doctors (8 docs)
 * 8. services (8 docs)
 */
export async function seedAllHospitalData(): Promise<SeedingResult> {
  if (!db || !isFirebaseConfigured) {
    return {
      success: false,
      counts: {
        hospitalInfo: 0,
        departments: 0,
        roomsAndFacilities: 0,
        navigationNodes: 0,
        navigationEdges: 0,
        qrAnchors: 0,
        doctors: 0,
        services: 0,
      },
      message: "Firebase is not configured. Seeding was skipped.",
    };
  }

  try {
    // 1. Hospital Information
    await setDoc(doc(db, "hospital_information", HOSPITAL_INFO.id), HOSPITAL_INFO, { merge: true });

    // 2. Departments
    for (const d of DEPARTMENTS) {
      await setDoc(doc(db, "departments", d.id), d, { merge: true });
    }

    // 3. Rooms and Facilities
    for (const r of ROOMS_AND_FACILITIES) {
      await setDoc(doc(db, "rooms_and_facilities", r.roomId), r, { merge: true });
    }

    // 4. Navigation Nodes
    for (const node of DEMO_NODES) {
      await setDoc(doc(db, "navigation_nodes", node.id), node, { merge: true });
    }

    // 5. Navigation Edges
    for (const edge of DEMO_EDGES) {
      await setDoc(doc(db, "navigation_edges", edge.id), edge, { merge: true });
    }

    // 6. QR Anchors
    for (const anchor of QR_ANCHORS) {
      await setDoc(doc(db, "qr_anchors", anchor.qrAnchorId), anchor, { merge: true });
    }

    // 7. Doctors
    for (const doctor of DOCTORS) {
      await setDoc(doc(db, "doctors", doctor.id), doctor, { merge: true });
    }

    // 8. Services
    for (const service of SERVICES) {
      await setDoc(doc(db, "services", service.id), service, { merge: true });
    }

    console.log("MediNav: All 8 Firestore collections successfully seeded with demonstration dataset.");

    return {
      success: true,
      counts: {
        hospitalInfo: 1,
        departments: DEPARTMENTS.length,
        roomsAndFacilities: ROOMS_AND_FACILITIES.length,
        navigationNodes: DEMO_NODES.length,
        navigationEdges: DEMO_EDGES.length,
        qrAnchors: QR_ANCHORS.length,
        doctors: DOCTORS.length,
        services: SERVICES.length,
      },
      message: "Successfully seeded all 8 hospital collections into Firestore.",
    };
  } catch (err: any) {
    console.warn("MediNav: Firestore seeding failed:", err);
    return {
      success: false,
      counts: {
        hospitalInfo: 0,
        departments: 0,
        roomsAndFacilities: 0,
        navigationNodes: 0,
        navigationEdges: 0,
        qrAnchors: 0,
        doctors: 0,
        services: 0,
      },
      message: `Firestore seeding error: ${err?.message || "Unknown error"}`,
    };
  }
}

/**
 * Backward compatibility alias for seedAllHospitalData
 */
export async function seedFirestoreDefaults(): Promise<void> {
  await seedAllHospitalData();
}
