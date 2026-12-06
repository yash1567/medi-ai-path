import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Camera,
  CameraOff,
  CheckCircle2,
  Flashlight,
  Keyboard,
  Loader2,
  Navigation,
  QrCode,
  RefreshCw,
  ShieldCheck,
  UserRound,
  Zap,
} from "lucide-react";
import confetti from "canvas-confetti";
import { motion } from "framer-motion";
import { Html5Qrcode } from "html5-qrcode";
import { toast } from "sonner";
import { GoogleGlyph } from "@/components/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { speak, useAppState, type CurrentLocation } from "@/lib/app-state";
import { getPostAuthFeedback, signInAsGuest, signInWithGoogle } from "@/lib/firebase";
import { parseAndValidateQRPayload } from "@/lib/navigation/qr-resolver";

export const Route = createFileRoute("/scan")({
  head: () => ({
    meta: [
      { title: "Scan QR Anchor — MediNav AI" },
      {
        name: "description",
        content: "Scan any MediNav QR anchor placed across the hospital to pinpoint your indoor position instantly.",
      },
      { property: "og:title", content: "Scan QR Anchor — MediNav AI" },
      { property: "og:description", content: "QR-based indoor positioning that launches the PWA in under a second." },
    ],
  }),
  component: ScanScreen,
});

type CameraState = "idle" | "requesting" | "scanning" | "error" | "locked";

export function ScanScreen() {
  const navigate = useNavigate();
  const { user, signIn, setCurrentLocation, destination } = useAppState();

  const [cameraState, setCameraState] = useState<CameraState>("idle");
  const [errorDetails, setErrorDetails] = useState<string | null>(null);
  const [lockedLocation, setLockedLocation] = useState<CurrentLocation | null>(null);
  const [flashlight, setFlashlight] = useState<boolean>(false);
  const [code, setCode] = useState<string>("");
  const [authPending, setAuthPending] = useState<"google" | "guest" | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const handleScanAuth = async (kind: "google" | "guest", navigateAfterAuth: boolean) => {
    if (authPending !== null) return;
    setAuthError(null);
    setAuthPending(kind);
    try {
      const signedUser = kind === "google" ? await signInWithGoogle() : await signInAsGuest();
      signIn(signedUser);
      // Ensure locked QR position stays intact after authentication
      if (lockedLocation) {
        setCurrentLocation(lockedLocation);
      }
      const feedback = getPostAuthFeedback(signedUser);
      toast.success(feedback.title, feedback.description ? { description: feedback.description } : undefined);
      if (navigateAfterAuth) {
        navigate({ to: "/navigate" });
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : "Authentication failed. Please check your Firebase configuration and try again.";
      setAuthError(message);
      toast.error(message);
    } finally {
      setAuthPending(null);
    }
  };

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const isProcessingRef = useRef<boolean>(false);
  const readerElementId = "medinav-qr-reader";

  const stopCamera = useCallback(async () => {
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        scannerRef.current.clear();
      } catch (err) {
        console.warn("Error stopping scanner instance:", err);
      }
    }
    setCameraState((prev) => (prev === "scanning" || prev === "requesting" ? "idle" : prev));
  }, []);

  const handleScannedPayload = useCallback(
    async (decodedText: string) => {
      // Guard against repeated scan events while the same QR code is held in frame
      if (isProcessingRef.current) return;
      isProcessingRef.current = true;

      const result = parseAndValidateQRPayload(decodedText);

      if (!result.valid || !result.location) {
        const errorMsg = result.error || "Unknown QR code scanned.";
        toast.error(errorMsg);
        // Cool down for 2 seconds before accepting another scan frame
        setTimeout(() => {
          isProcessingRef.current = false;
        }, 2000);
        return;
      }

      // 1. Stop the camera immediately after successful recognition
      await stopCamera();

      // 2. Set validated location in persistent global app state
      setCurrentLocation(result.location);
      setLockedLocation(result.location);
      setCameraState("locked");

      // 3. Audio & Haptic Feedback
      speak(`Anchor ${result.location.anchorId} locked. Current location fixed to ${result.location.location}, ${result.location.floor}.`);
      toast.success(`Anchor ${result.location.anchorId} locked: ${result.location.location}`);

      try {
        confetti({
          particleCount: 40,
          spread: 60,
          origin: { y: 0.5 },
          colors: ["#2563EB", "#06B6D4", "#10B981"],
        });
      } catch {
        /* ignore confetti if unsupported */
      }
    },
    [setCurrentLocation, stopCamera],
  );

  const startCamera = useCallback(async () => {
    try {
      setErrorDetails(null);
      setCameraState("requesting");
      isProcessingRef.current = false;

      // 1. Verify browser supports mediaDevices
      if (typeof window === "undefined" || !navigator?.mediaDevices?.getUserMedia) {
        throw new Error("Camera API is not supported in this browser or context.");
      }

      // 2. Clean up any previous instance
      if (scannerRef.current) {
        try {
          if (scannerRef.current.isScanning) {
            await scannerRef.current.stop();
          }
          scannerRef.current.clear();
        } catch {
          // ignore
        }
      }

      const scanner = new Html5Qrcode(readerElementId);
      scannerRef.current = scanner;

      const config = {
        fps: 10,
        qrbox: (viewfinderWidth: number, viewfinderHeight: number) => {
          const edge = Math.min(viewfinderWidth, viewfinderHeight) * 0.72;
          return { width: Math.floor(edge), height: Math.floor(edge) };
        },
        aspectRatio: 1.0,
      };

      await scanner.start(
        { facingMode: "environment" },
        config,
        (decodedText: string) => {
          handleScannedPayload(decodedText);
        },
        () => {
          // Scan cycle frame without QR detection - no action needed
        },
      );

      setCameraState("scanning");
    } catch (err: unknown) {
      console.warn("Camera start error:", err);
      const errorObj = err as { name?: string; message?: string };
      let msg = "Failed to access camera.";

      if (errorObj?.name === "NotAllowedError" || errorObj?.name === "PermissionDeniedError") {
        msg = "Camera permission was denied. Please allow camera access in your browser settings or enter the code manually below.";
      } else if (errorObj?.name === "NotFoundError" || errorObj?.name === "DevicesNotFoundError") {
        msg = "No video input camera detected on this device. Please enter the anchor code manually below.";
      } else if (errorObj?.name === "NotReadableError" || errorObj?.name === "TrackStartError") {
        msg = "Camera is currently in use by another application. Please close other camera apps and retry.";
      } else if (errorObj?.message) {
        msg = errorObj.message;
      }

      setErrorDetails(msg);
      setCameraState("error");
      toast.error(msg);
    }
  }, [handleScannedPayload]);

  const handleToggleFlashlight = async () => {
    const next = !flashlight;
    setFlashlight(next);
    if (scannerRef.current && cameraState === "scanning") {
      try {
        await scannerRef.current.applyVideoConstraints({
          advanced: [{ torch: next } as unknown as MediaTrackConstraintSet],
        });
      } catch {
        // Flashlight/torch unsupported on this hardware
      }
    }
  };

  const handleManualCodeSubmit = async () => {
    if (!code.trim()) {
      toast.error("Please enter an anchor code (e.g. G-ATR-014).");
      return;
    }

    const result = parseAndValidateQRPayload(code);
    if (!result.valid || !result.location) {
      toast.error(result.error || "Invalid anchor code. Please try again.");
      return;
    }

    // Valid code entered manually
    await stopCamera();
    setCurrentLocation(result.location);
    setLockedLocation(result.location);
    setCameraState("locked");

    speak(`Anchor code confirmed. Location set to ${result.location.location}, ${result.location.floor}.`);
    toast.success(`Anchor ${result.location.anchorId} confirmed!`);

    try {
      confetti({
        particleCount: 40,
        spread: 60,
        origin: { y: 0.5 },
        colors: ["#2563EB", "#06B6D4", "#10B981"],
      });
    } catch {
      // ignore
    }
  };

  // Automatically request and start camera on mount in client browser
  useEffect(() => {
    startCamera();

    return () => {
      if (scannerRef.current) {
        if (scannerRef.current.isScanning) {
          scannerRef.current.stop().catch(() => {});
        }
        scannerRef.current.clear();
      }
    };
  }, [startCamera]);

  const isLocked = cameraState === "locked";
  const isScanning = cameraState === "scanning";

  return (
    <div className="flex min-h-dvh flex-col bg-slate-950 px-3.5 py-4 text-slate-100 sm:px-5 sm:py-6">
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col">
      {/* Top Scanner Bar */}
      <header className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-2xl bg-primary/20 text-primary border border-primary/30 sm:size-10">
            <QrCode className="size-5" />
          </span>
          <div className="min-w-0">
            <h1 className="truncate font-display text-sm font-bold tracking-tight text-white sm:text-base">Scan QR Anchor</h1>
            <p className="truncate text-[11px] text-slate-400 sm:text-xs">Point phone camera at wall or pillar anchor sticker</p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {/* Close Camera button when live */}
          {isScanning && (
            <Button
              size="sm"
              variant="outline"
              onClick={stopCamera}
              className="h-10 rounded-2xl border-white/10 bg-red-500/10 text-red-300 hover:bg-red-500/20 hover:border-red-500/40 text-xs gap-1.5"
            >
              <CameraOff className="size-4 text-red-400" />
              <span>Close Camera</span>
            </Button>
          )}

          {/* Start Camera button when idle or after error */}
          {(cameraState === "idle" || cameraState === "error") && (
            <Button
              size="sm"
              variant="outline"
              onClick={startCamera}
              className="h-10 rounded-2xl border-primary/40 bg-primary/20 text-primary hover:bg-primary/30 text-xs gap-1.5 font-medium"
            >
              <Camera className="size-4" />
              <span>Scan QR</span>
            </Button>
          )}

          {/* Torch / Flashlight Toggle */}
          <Button
            size="icon"
            variant="outline"
            onClick={handleToggleFlashlight}
            className={`size-10 rounded-2xl border-white/10 ${flashlight ? "bg-amber-500/20 text-amber-300 border-amber-500/40" : "bg-white/5 text-slate-300"}`}
            aria-label="Toggle Flashlight"
          >
            <Flashlight className="size-4" />
          </Button>
        </div>
      </header>

      {/* Main Viewfinder Box */}
      <div
        className={`relative mx-auto mt-5 aspect-square w-full max-w-sm overflow-hidden rounded-3xl border sm:mt-8 ${
          isLocked
            ? "border-emerald-500/50 shadow-[0_0_30px_rgba(16,185,129,0.2)]"
            : isScanning
              ? flashlight
                ? "border-amber-400/50 shadow-glow"
                : "border-cyan-400/50 shadow-[0_0_24px_rgba(6,182,212,0.15)]"
              : "border-white/15 bg-white/5"
        }`}
      >
        {/* Real html5-qrcode video viewport */}
        <div id={readerElementId} className="absolute inset-0 w-full h-full" />

        {/* Blueprint background when camera not active */}
        {!isScanning && !isLocked && (
          <div className="grid-blueprint absolute inset-0 opacity-15" aria-hidden="true" />
        )}

        {/* Corner Viewfinder Target Brackets */}
        {[
          "left-5 top-5 border-l-4 border-t-4 rounded-tl-2xl",
          "right-5 top-5 border-r-4 border-t-4 rounded-tr-2xl",
          "left-5 bottom-5 border-b-4 border-l-4 rounded-bl-2xl",
          "right-5 bottom-5 border-b-4 border-r-4 rounded-br-2xl",
        ].map((c) => (
          <span
            key={c}
            className={`absolute size-14 z-10 pointer-events-none transition-colors duration-300 ${
              isLocked
                ? "border-emerald-400"
                : isScanning
                  ? "border-cyan-400"
                  : "border-slate-600"
            } ${c}`}
            aria-hidden="true"
          />
        ))}

        {/* Live Scanning State */}
        {isScanning && !isLocked && (
          <>
            <div
              className="animate-scanline absolute inset-x-8 top-1/2 h-1 rounded-full bg-cyan-400 shadow-cyan-glow z-10 pointer-events-none"
              aria-hidden="true"
            />
            {/* Viewfinder Floating Controls */}
            <div className="absolute inset-x-0 bottom-4 flex justify-center z-20">
              <Button
                size="sm"
                variant="outline"
                onClick={stopCamera}
                className="rounded-full bg-slate-950/80 px-4 text-xs font-semibold backdrop-blur-md border-white/20 text-slate-300 hover:bg-slate-900 gap-1.5 shadow-lg"
              >
                <CameraOff className="size-3.5 text-red-400" /> Close Camera
              </Button>
            </div>
          </>
        )}

        {/* Requesting State */}
        {cameraState === "requesting" && (
          <div className="absolute inset-0 grid place-items-center bg-slate-950/80 backdrop-blur-sm z-20 p-6 text-center">
            <div className="flex flex-col items-center gap-3">
              <RefreshCw className="size-8 text-cyan-400 animate-spin" />
              <p className="font-display text-sm font-semibold text-white">Opening Camera Preview...</p>
              <p className="text-xs text-slate-400">Please grant camera permission if prompted</p>
            </div>
          </div>
        )}

        {/* Error / Permission Denied State */}
        {cameraState === "error" && (
          <div className="absolute inset-0 grid place-items-center bg-slate-950/90 backdrop-blur-md z-20 p-6 text-center">
            <div className="flex flex-col items-center gap-3">
              <span className="grid size-12 place-items-center rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
                <AlertCircle className="size-6" />
              </span>
              <p className="font-display text-sm font-bold text-white">Camera Access Required</p>
              <p className="text-xs leading-relaxed text-slate-300 max-w-xs">{errorDetails}</p>
              <Button
                size="sm"
                onClick={startCamera}
                className="mt-2 rounded-xl bg-primary px-4 font-semibold text-xs gap-1.5"
              >
                <RefreshCw className="size-3.5" /> Try Again
              </Button>
            </div>
          </div>
        )}

        {/* Idle / Camera Off State */}
        {cameraState === "idle" && (
          <div className="absolute inset-0 grid place-items-center bg-slate-950/70 backdrop-blur-sm z-20 p-6 text-center">
            <div className="flex flex-col items-center gap-3">
              <span className="grid size-12 place-items-center rounded-2xl bg-white/10 text-slate-300 border border-white/15">
                <Camera className="size-6 text-cyan-300" />
              </span>
              <div>
                <p className="font-display text-sm font-bold text-white">Camera Scanner Ready</p>
                <p className="text-xs text-slate-400 mt-1">Tap below to open camera and scan hospital anchors</p>
              </div>
              <Button
                size="sm"
                onClick={startCamera}
                className="mt-2 rounded-2xl bg-primary px-5 py-2 font-semibold text-xs gap-2 shadow-glow"
              >
                <Camera className="size-4" /> Start Camera Scanner
              </Button>
            </div>
          </div>
        )}

        {/* Success / Position Locked State */}
        {isLocked && lockedLocation && (
          <motion.div
            initial={{ scale: 0.85, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="absolute inset-0 flex items-start justify-center overflow-y-auto bg-slate-950/95 p-4 text-center backdrop-blur-xl z-30 sm:p-5"
          >
            <div className="my-auto flex w-full max-w-xs flex-col items-center gap-2">
              <span className="grid size-14 place-items-center rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 shadow-glow">
                <CheckCircle2 className="size-8" />
              </span>
              <p className="font-display text-lg font-bold text-white">
                Anchor {lockedLocation.anchorId} Locked
              </p>
              <p className="text-xs text-slate-300">
                {lockedLocation.floor} · {lockedLocation.location}
              </p>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-3 py-1 text-[11px] font-bold text-emerald-300">
                <ShieldCheck className="size-3.5" /> ±0.4m Precision Fixed
              </span>

              {authError && (
                <div
                  role="alert"
                  className="mt-1 flex w-full items-start gap-2 rounded-xl border border-red-400/40 bg-red-500/15 p-2.5 text-left text-[11px] text-red-200"
                >
                  <AlertCircle className="mt-0.5 size-3.5 shrink-0 text-red-300" />
                  <span>{authError}</span>
                </div>
              )}

              {user ? (
                <>
                  <p className="mt-1 text-[11px] text-slate-400">
                    Signed in as <strong className="text-slate-200">{user.name}</strong>
                  </p>
                  <Button
                    size="lg"
                    onClick={() => navigate({ to: "/navigate" })}
                    className="ripple mt-1 h-11 w-full rounded-2xl bg-primary text-primary-foreground font-semibold shadow-glow"
                  >
                    <Navigation className="size-4" />{" "}
                    {destination ? `View Route to ${destination.name}` : "Select Destination & Navigate"}
                  </Button>
                </>
              ) : (
                <div className="mt-2 w-full space-y-2">
                  <Button
                    size="lg"
                    variant="outline"
                    disabled={authPending !== null}
                    onClick={() => handleScanAuth("google", true)}
                    className="ripple h-11 w-full justify-center gap-2 rounded-2xl border-white/20 bg-white text-slate-900 font-semibold hover:bg-slate-100"
                  >
                    {authPending === "google" ? (
                      <Loader2 className="size-4 animate-spin text-primary" />
                    ) : (
                      <GoogleGlyph className="size-4" />
                    )}
                    {authPending === "google" ? "Signing in with Google…" : "Continue with Google"}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={authPending !== null}
                    onClick={() => handleScanAuth("guest", true)}
                    className="ripple h-10 w-full justify-center gap-2 rounded-2xl bg-white/10 text-white hover:bg-white/20 font-semibold"
                  >
                    {authPending === "guest" ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <UserRound className="size-4" />
                    )}
                    {authPending === "guest" ? "Preparing guest session…" : "Continue as guest"}
                  </Button>
                </div>
              )}

              <Button
                variant="ghost"
                size="sm"
                onClick={startCamera}
                disabled={authPending !== null}
                className="text-xs text-slate-400 hover:text-white"
              >
                <RefreshCw className="size-3.5 mr-1" /> Scan Another Anchor
              </Button>
            </div>
          </motion.div>
        )}
      </div>

      {/* Consistent Account / Google Sign-In Bar for QR Onboarding Path */}
      <div className="mt-5 rounded-2xl border border-white/10 bg-white/5 p-3.5 text-xs backdrop-blur-md">
        {authError && !isLocked && (
          <div
            role="alert"
            className="mb-2.5 flex items-start gap-2 rounded-xl border border-red-400/40 bg-red-500/15 p-2.5 text-[11px] text-red-200"
          >
            <AlertCircle className="mt-0.5 size-3.5 shrink-0 text-red-300" />
            <span>{authError}</span>
          </div>
        )}
        {user ? (
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="size-4 shrink-0 text-emerald-400" />
              <span className="truncate text-slate-200">
                Signed in as <strong>{user.name}</strong>
                {user.guest ? " (Guest)" : ""}
              </span>
            </div>
            {user.guest && (
              <Button
                size="sm"
                variant="outline"
                disabled={authPending !== null}
                onClick={() => handleScanAuth("google", false)}
                className="h-8 shrink-0 rounded-xl border-white/20 bg-white text-slate-900 hover:bg-slate-100 text-[11px] font-semibold gap-1.5"
              >
                {authPending === "google" ? (
                  <Loader2 className="size-3.5 animate-spin text-primary" />
                ) : (
                  <GoogleGlyph className="size-3.5" />
                )}
                {authPending === "google" ? "Signing in…" : "Sign in with Google"}
              </Button>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div>
              <p className="font-semibold text-slate-200">Sign in to sync routes & preferences</p>
              <p className="text-[11px] text-slate-400">Your scanned QR location is saved automatically.</p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={authPending !== null}
                onClick={() => handleScanAuth("google", false)}
                className="h-9 rounded-xl border-white/20 bg-white text-slate-900 hover:bg-slate-100 text-xs font-semibold gap-1.5"
              >
                {authPending === "google" ? (
                  <Loader2 className="size-3.5 animate-spin text-primary" />
                ) : (
                  <GoogleGlyph className="size-3.5" />
                )}
                {authPending === "google" ? "Signing in…" : "Continue with Google"}
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Telemetry Status Card */}
      <div className="mt-4 rounded-2xl border border-white/10 bg-white/5 p-3.5 text-xs backdrop-blur-md sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex min-w-0 flex-1 items-center gap-2 font-bold text-slate-200">
            <Zap className="size-4 shrink-0 text-cyan-400" />
            <span className="truncate">
              {isLocked
                ? `Position Fixed (${lockedLocation?.anchorId}) — Sensor Fusion Active`
                : isScanning
                  ? "Live Camera Active — Align QR Code in Target"
                  : cameraState === "requesting"
                    ? "Initializing Camera Stream..."
                    : "Detecting Anchor & Inertial Odometry..."}
            </span>
          </p>
          <span className="shrink-0 rounded-full bg-cyan-500/20 px-2 py-0.5 text-[10px] font-bold text-cyan-300">
            VIO Engine
          </span>
        </div>
        <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
          Visual Inertial Odometry + Extended Kalman Filter track your position seamlessly between hospital QR anchors.
        </p>
      </div>

      {/* Manual Code Input Fallback */}
      <div className="mt-auto space-y-2.5 pt-5 sm:space-y-3 sm:pt-6">
        <label htmlFor="manual-code" className="flex items-center gap-2 text-xs font-semibold text-slate-300">
          <Keyboard className="size-4 shrink-0 text-primary" /> Can&apos;t scan? Enter the anchor code manually
        </label>
        <div className="flex flex-col gap-2 min-[360px]:flex-row">
          <Input
            id="manual-code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                handleManualCodeSubmit();
              }
            }}
            placeholder="e.g. G-ATR-014, 1-COR-108, B1-IMG-001"
            className="h-11 min-w-0 flex-1 rounded-2xl border-white/15 bg-white/10 text-white placeholder:text-slate-500 font-mono text-xs sm:h-12 sm:text-sm"
          />
          <Button
            className="ripple h-11 rounded-2xl bg-primary px-6 font-semibold shadow-glow sm:h-12"
            onClick={handleManualCodeSubmit}
          >
            Go <ArrowRight className="ml-1 size-4" />
          </Button>
        </div>
      </div>
      </div>
    </div>
  );
}
