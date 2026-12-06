import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AlertCircle, ArrowRight, Loader2, Lock, ShieldCheck, UserRound } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { GoogleGlyph } from "@/components/primitives";
import { Button } from "@/components/ui/button";
import { getPostAuthFeedback, signInAsGuest, signInWithGoogle } from "@/lib/firebase";
import { useAppState } from "@/lib/app-state";
import { toast } from "sonner";

export const Route = createFileRoute("/auth")({
  validateSearch: (search: Record<string, unknown>): { redirect?: string } => {
    const r = search["redirect"];
    if (typeof r === "string" && r.startsWith("/")) {
      return { redirect: r };
    }
    return {};
  },
  head: () => ({
    meta: [
      { title: "Sign in — MediNav AI" },
      {
        name: "description",
        content: "Sign in with Google or continue as a guest to start navigating the hospital with MediNav AI.",
      },
      { property: "og:title", content: "Sign in — MediNav AI" },
      { property: "og:description", content: "Google Sign-In or one-tap guest access, secured by role-based access control." },
    ],
  }),
  component: AuthScreen,
});

function AuthScreen() {
  const { user, authReady, signIn } = useAppState();
  const { redirect } = Route.useSearch();
  const navigate = useNavigate();
  const [pending, setPending] = useState<"google" | "guest" | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const redirectTarget = redirect || "/home";

  // Returning Google users are forwarded automatically without re-registering
  useEffect(() => {
    if (authReady && user && !user.guest) {
      navigate({ to: redirectTarget as "/home" | "/navigate" });
    }
  }, [authReady, user, navigate, redirectTarget]);

  async function enter(kind: "google" | "guest") {
    if (pending !== null) return;
    setAuthError(null);
    setPending(kind);
    try {
      const signedUser = kind === "google" ? await signInWithGoogle() : await signInAsGuest();
      signIn(signedUser);
      const feedback = getPostAuthFeedback(signedUser);
      toast.success(feedback.title, feedback.description ? { description: feedback.description } : undefined);
      navigate({ to: redirectTarget as "/home" | "/navigate" });
    } catch (err: unknown) {
      console.error("Auth error:", err);
      const message =
        err instanceof Error
          ? err.message
          : "Authentication failed. Please check your Firebase configuration and try again.";
      setAuthError(message);
      toast.error(message);
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col justify-center bg-background px-4 py-8 sm:px-6 sm:py-10">
      <div className="mx-auto w-full max-w-md">
        <BrandMark className="size-12 sm:size-14" />
        <h1 className="mt-5 font-display text-2xl font-semibold tracking-tight sm:mt-6 sm:text-3xl">Welcome to MediNav AI</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Sign in to sync your navigation history, appointment reminders and accessibility preferences across devices.
        </p>

        <div className="surface-card mt-8 space-y-3 p-5">
          {authError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-destructive/30 bg-destructive-container/60 p-3 text-xs text-destructive"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <p className="leading-relaxed font-medium">{authError}</p>
            </div>
          )}

          <Button
            size="lg"
            variant="outline"
            className="ripple h-auto min-h-12 w-full justify-start gap-3 rounded-2xl py-3 text-sm sm:min-h-13 sm:text-base"
            onClick={() => enter("google")}
            disabled={pending !== null}
          >
            {pending === "google" ? (
              <Loader2 className="size-5 shrink-0 animate-spin text-primary" />
            ) : (
              <GoogleGlyph className="size-5 shrink-0" />
            )}
            <span className="truncate">{pending === "google" ? "Signing in with Google…" : "Continue with Google"}</span>
            <ArrowRight className="ml-auto size-4 shrink-0 opacity-50" />
          </Button>

          <Button
            size="lg"
            className="ripple h-auto min-h-12 w-full justify-start gap-3 rounded-2xl py-3 text-sm sm:min-h-13 sm:text-base"
            onClick={() => enter("guest")}
            disabled={pending !== null}
          >
            {pending === "guest" ? (
              <Loader2 className="size-5 shrink-0 animate-spin" />
            ) : (
              <UserRound className="size-5 shrink-0" />
            )}
            <span className="truncate">{pending === "guest" ? "Preparing guest session…" : "Continue as guest"}</span>
            <ArrowRight className="ml-auto size-4 shrink-0 opacity-70" />
          </Button>

          <p className="pt-1 text-xs leading-relaxed text-muted-foreground">
            Guests get full navigation. Personal health context and saved routes require a signed-in account.
          </p>
        </div>

        <ul className="mt-6 space-y-2.5">
          {[
            { icon: ShieldCheck, text: "Role-based access control with Firebase Security Rules" },
            { icon: Lock, text: "All traffic encrypted over HTTPS — no location data leaves the hospital tenant" },
          ].map(({ icon: Icon, text }) => (
            <li key={text} className="flex gap-2.5 text-xs leading-relaxed text-muted-foreground">
              <Icon className="mt-0.5 size-4 shrink-0 text-accent" />
              {text}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
