import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  getAdditionalUserInfo,
  signInAnonymously,
  signOut,
  onAuthStateChanged,
  setPersistence,
  browserLocalPersistence,
  type Auth,
  type User as FirebaseUser,
  type UserCredential,
} from "firebase/auth";
import { getFirestore, collection, getDocs, limit, query, type Firestore } from "firebase/firestore";
import type { SessionUser } from "./app-state";

export interface FirebaseHealthStatus {
  isConfigured: boolean;
  appInitialized: boolean;
  firestoreConnected: boolean;
  authConnected: boolean;
  mode: "live" | "offline_fallback";
  error?: string | undefined;
  projectId?: string | undefined;
}

// Environment variables or fallback
const firebaseConfig = {
  apiKey: (import.meta.env["VITE_FIREBASE_API_KEY"] as string | undefined) || "",
  authDomain: (import.meta.env["VITE_FIREBASE_AUTH_DOMAIN"] as string | undefined) || "",
  projectId: (import.meta.env["VITE_FIREBASE_PROJECT_ID"] as string | undefined) || "",
  storageBucket: (import.meta.env["VITE_FIREBASE_STORAGE_BUCKET"] as string | undefined) || "",
  messagingSenderId: (import.meta.env["VITE_FIREBASE_MESSAGING_SENDER_ID"] as string | undefined) || "",
  appId: (import.meta.env["VITE_FIREBASE_APP_ID"] as string | undefined) || "",
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
  firebaseConfig.projectId &&
  firebaseConfig.apiKey !== "your-api-key" &&
  !firebaseConfig.apiKey.includes("your-api-key")
);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;

if (typeof window !== "undefined") {
  if (isFirebaseConfigured) {
    try {
      app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0]!;
      auth = getAuth(app);
      db = getFirestore(app);
      void setPersistence(auth, browserLocalPersistence).catch((persistErr) => {
        console.warn("MediNav: Could not enforce browserLocalPersistence:", persistErr);
      });
    } catch (err) {
      console.warn("MediNav: Firebase initialization failed, falling back to local simulation.", err);
    }
  } else {
    console.info("MediNav: Firebase environment keys not detected or using placeholder. Running in local fallback mode. See .env.example to configure live Firebase.");
  }
}

export { app, auth, db };

/**
 * Checks Firestore and Firebase connection health safely without throwing exceptions.
 */
export async function checkFirestoreConnection(): Promise<FirebaseHealthStatus> {
  if (!isFirebaseConfigured || !db) {
    return {
      isConfigured: false,
      appInitialized: Boolean(app),
      firestoreConnected: false,
      authConnected: Boolean(auth),
      mode: "offline_fallback",
      error: "Firebase environment keys are not configured or empty. MediNav is operating safely in offline local-fallback mode.",
      projectId: firebaseConfig.projectId || undefined,
    };
  }

  try {
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("Firestore connection probe timed out after 3000ms")), 3000)
    );
    const probePromise = getDocs(query(collection(db, "hospital_information"), limit(1)));
    await Promise.race([probePromise, timeoutPromise]);

    return {
      isConfigured: true,
      appInitialized: true,
      firestoreConnected: true,
      authConnected: Boolean(auth),
      mode: "live",
      projectId: firebaseConfig.projectId,
    };
  } catch (err: any) {
    return {
      isConfigured: true,
      appInitialized: true,
      firestoreConnected: false,
      authConnected: Boolean(auth),
      mode: "offline_fallback",
      error: err?.message || "Could not query Firestore database. Running in local fallback mode.",
      projectId: firebaseConfig.projectId,
    };
  }
}

let googleSignInInFlight: Promise<SessionUser> | null = null;
let redirectChecked = false;

export function formatFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || "";
  const message = (err as { message?: string })?.message || "";

  if (code === "auth/unauthorized-domain") {
    return "This domain is not authorized for Google Sign-In. Add your domain (e.g. localhost) in Firebase Console -> Authentication -> Settings -> Authorized domains.";
  }
  if (code === "auth/operation-not-allowed") {
    return "Google Sign-In is disabled in Firebase Console. Enable Google under Authentication -> Sign-in method.";
  }
  if (code === "auth/popup-closed-by-user") {
    return "Google Sign-In popup was closed before completing authentication.";
  }
  if (code === "auth/cancelled-popup-request") {
    return "A Google Sign-In request is already in progress. Please wait or try again.";
  }
  if (code === "auth/popup-blocked") {
    return "Popup was blocked by your browser. Redirecting to Google Sign-In...";
  }
  if (code === "auth/network-request-failed") {
    return "Network error while contacting Firebase Authentication. Please check your internet connection.";
  }
  if (code === "auth/invalid-api-key" || code === "auth/api-key-not-valid.-please-pass-a-valid-api-key.") {
    return "Invalid Firebase API key. Please check VITE_FIREBASE_API_KEY in .env.";
  }
  return message || "Google Sign-In failed. Check your Firebase project configuration.";
}

async function finalizeGoogleCredential(result: UserCredential): Promise<SessionUser> {
  const fbUser = result.user;
  const additionalInfo = getAdditionalUserInfo(result);
  const authIsNewUser = Boolean(additionalInfo?.isNewUser);
  const name = fbUser.displayName || "Google User";
  const email = fbUser.email || "";

  let welcomeResult: Awaited<ReturnType<typeof import("./firestore-service")["processPostLoginRegistration"]>> | null = null;

  try {
    const idToken = await fbUser.getIdToken();
    const { processPostLoginRegistration } = await import("./firestore-service");
    welcomeResult = await processPostLoginRegistration({
      uid: fbUser.uid,
      email,
      name,
      authIsNewUser,
      idToken,
    });
  } catch (err) {
    console.warn("MediNav: Post-login registration check failed without blocking auth:", err);
  }

  return {
    uid: fbUser.uid,
    name,
    email,
    guest: false,
    isNewUser: welcomeResult ? welcomeResult.isNewUser : authIsNewUser,
    welcomeEmailStatus: welcomeResult?.status,
    welcomeEmailMessage: welcomeResult?.message,
  };
}

export async function completeGoogleRedirectSignIn(): Promise<SessionUser | null> {
  if (redirectChecked || !auth || !isFirebaseConfigured || typeof window === "undefined") {
    return null;
  }
  redirectChecked = true;
  const result = await getRedirectResult(auth);
  if (!result) return null;
  return finalizeGoogleCredential(result);
}

export async function signInWithGoogle(): Promise<SessionUser> {
  if (!auth || !isFirebaseConfigured) {
    throw new Error(
      "Firebase Authentication is not configured. Add VITE_FIREBASE_* keys to .env and enable Google Sign-In in Firebase Console."
    );
  }

  // Prevent repeated concurrent Google sign-in popups
  if (googleSignInInFlight) {
    return googleSignInInFlight;
  }

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });

  googleSignInInFlight = (async () => {
    try {
      const result = await signInWithPopup(auth!, provider);
      return await finalizeGoogleCredential(result);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === "auth/popup-blocked") {
        // Fallback to redirect when browser blocks popup windows
        await signInWithRedirect(auth!, provider);
        throw new Error(formatFirebaseAuthError(err));
      }
      throw new Error(formatFirebaseAuthError(err));
    } finally {
      googleSignInInFlight = null;
    }
  })();

  return googleSignInInFlight;
}

export async function signInAsGuest(): Promise<SessionUser> {
  if (auth && isFirebaseConfigured) {
    try {
      const result = await signInAnonymously(auth);
      const fbUser = result.user;
      return {
        uid: fbUser.uid,
        name: `Guest (${fbUser.uid.slice(0, 5)})`,
        email: `guest-${fbUser.uid.slice(0, 5)}@medinav.ai`,
        guest: true,
      };
    } catch (err) {
      console.warn("MediNav: Firebase Anonymous sign-in unavailable, continuing with local guest session:", err);
    }
  }

  // Guest visitor access fallback when anonymous provider is disabled or offline
  return new Promise((resolve) => {
    setTimeout(() => {
      resolve({
        name: "Guest Visitor",
        email: "guest@medinav.ai",
        guest: true,
      });
    }, 250);
  });
}

export function getPostAuthFeedback(user: SessionUser): {
  title: string;
  description?: string;
} {
  if (user.guest) {
    return { title: "Continuing as Guest Visitor" };
  }
  if (user.isNewUser) {
    if (user.welcomeEmailStatus === "sent" || user.welcomeEmailStatus === "queued") {
      return {
        title: `Welcome to MediNav AI, ${user.name}!`,
        description: user.welcomeEmailMessage || "Your MediNav AI welcome email has been dispatched.",
      };
    }
    return {
      title: `Welcome to MediNav AI, ${user.name}!`,
      description:
        user.welcomeEmailMessage ||
        "Account registered in MediNav AI. Server-side email delivery is not configured yet.",
    };
  }
  return {
    title: `Welcome back, ${user.name}!`,
  };
}

export async function signOutUser(): Promise<void> {
  if (auth && isFirebaseConfigured) {
    await signOut(auth);
  }
}

export function subscribeToAuthState(callback: (user: SessionUser | null) => void): () => void {
  if (auth && isFirebaseConfigured) {
    return onAuthStateChanged(auth, (fbUser: FirebaseUser | null) => {
      if (fbUser) {
        callback({
          uid: fbUser.uid,
          name: fbUser.displayName || (fbUser.isAnonymous ? `Guest (${fbUser.uid.slice(0, 5)})` : "MediNav User"),
          email: fbUser.email || (fbUser.isAnonymous ? "guest@medinav.ai" : ""),
          guest: fbUser.isAnonymous,
        });
      } else {
        callback(null);
      }
    });
  }

  // If Firebase is not configured, signal authReady with null
  if (typeof window !== "undefined") {
    queueMicrotask(() => callback(null));
  }
  return () => {};
}
