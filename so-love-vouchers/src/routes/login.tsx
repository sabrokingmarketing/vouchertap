import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { isMemberDisabled } from "@/lib/member-status";
import { authErrorKind, friendlyAuthError, normalizeEmail } from "@/lib/auth-errors";
import { toast } from "sonner";
import { ArrowLeft, Loader2, MailCheck } from "lucide-react";
import { BrandHeart } from "@/components/brand-heart";

const schema = z.object({
  email: z.string().trim().email("Enter a valid email"),
  password: z.string().min(1, "Enter your password"),
});

async function checkIsAdmin(): Promise<boolean> {
  const { data, error } = await supabase.rpc("is_admin");
  if (!error) return !!data;
  const { data: hasRole, error: roleErr } = await supabase.rpc("has_role", {
    _user_id: (await supabase.auth.getUser()).data.user?.id ?? "",
    _role: "admin",
  });
  return !roleErr && !!hasRole;
}

export const Route = createFileRoute("/login")({
  // `?admin=1` opens the admin flavour of the sign-in screen. Read through
  // the router (not window.location) so the server and the browser render the
  // same heading — reading window here caused a hydration mismatch.
  validateSearch: (search: Record<string, unknown>): { admin?: boolean } =>
    search.admin === 1 || search.admin === "1" || search.admin === true ? { admin: true } : {},
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const { session, loading } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  // "signin" | "forgot" (request a reset link) | "sent" (link requested)
  const [mode, setMode] = useState<"signin" | "forgot" | "sent">("signin");
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [resending, setResending] = useState(false);

  const isAdminLogin = Route.useSearch().admin === true;

  useEffect(() => {
    if (loading || !session) return;
    void (async () => {
      const admin = isAdminLogin || (await checkIsAdmin());
      navigate({ to: admin ? "/admin" : "/app/events" });
    })();
  }, [session, loading, navigate, isAdminLogin]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = schema.safeParse({ email, password });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0].message);
      return;
    }
    setSubmitting(true);
    setUnconfirmed(false);
    const { data: authData, error } = await supabase.auth.signInWithPassword({
      email: normalizeEmail(parsed.data.email),
      password: parsed.data.password,
    });
    if (error) {
      setSubmitting(false);
      if (authErrorKind(error) === "email_not_confirmed") setUnconfirmed(true);
      toast.error(friendlyAuthError(error));
      return;
    }
    if (authData.user) {
      try {
        if (await isMemberDisabled(authData.user.id)) {
          await supabase.auth.signOut();
          setSubmitting(false);
          toast.error("Your account has been disabled. Contact an admin.");
          return;
        }
      } catch {
        await supabase.auth.signOut();
        setSubmitting(false);
        toast.error("Could not verify account status. Try again.");
        return;
      }
    }
    setSubmitting(false);
    toast.success("Welcome back!");
    const admin = isAdminLogin || (await checkIsAdmin());
    navigate({ to: admin ? "/admin" : "/app/events" });
  }

  async function resendConfirmation() {
    const value = normalizeEmail(email);
    if (!z.string().email().safeParse(value).success) {
      toast.error("Enter your email address first");
      return;
    }
    setResending(true);
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: value,
      options: { emailRedirectTo: `${window.location.origin}/app/events` },
    });
    setResending(false);
    if (error) {
      toast.error(friendlyAuthError(error));
      return;
    }
    toast.success("Confirmation email sent — check your inbox and spam folder.");
  }

  async function requestReset(e: React.FormEvent) {
    e.preventDefault();
    const value = normalizeEmail(email);
    if (!z.string().email().safeParse(value).success) {
      toast.error("Enter a valid email");
      return;
    }
    setSubmitting(true);
    const { error } = await supabase.auth.resetPasswordForEmail(value, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setSubmitting(false);
    // Only connection/rate-limit problems are surfaced: confirming whether an
    // address has an account would let anyone probe who is a member.
    const kind = error ? authErrorKind(error) : null;
    if (kind === "network" || kind === "rate_limited") {
      toast.error(friendlyAuthError(error));
      return;
    }
    setMode("sent");
  }

  return (
    <main className="min-h-dvh flex flex-col items-center justify-center bg-background px-6 pt-[max(2.5rem,calc(env(safe-area-inset-top)+1rem))] pb-[max(2.5rem,calc(env(safe-area-inset-bottom)+1rem))]">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center text-center mb-8">
          <div className="size-14 rounded-2xl bg-primary text-primary-foreground flex items-center justify-center mb-4">
            <BrandHeart className="size-7" />
          </div>
          <h1 className="text-2xl font-bold">
            {mode === "signin"
              ? isAdminLogin
                ? "Admin sign in"
                : "Welcome back"
              : mode === "forgot"
                ? "Reset your password"
                : "Check your email"}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {mode === "signin"
              ? isAdminLogin
                ? "Sign in to manage the portal."
                : "Sign in to view your vouchers."
              : mode === "forgot"
                ? "Enter your email and we'll send you a link to choose a new password."
                : "If that email has a So Love account, a reset link is on its way."}
          </p>
        </div>

        {mode === "signin" && (
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <Label htmlFor="password">Password</Label>
                <button
                  type="button"
                  onClick={() => setMode("forgot")}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  Forgot password?
                </button>
              </div>
              <PasswordInput
                id="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <Button type="submit" size="lg" className="w-full" disabled={submitting}>
              {submitting ? <Loader2 className="size-4 animate-spin" /> : "Sign in"}
            </Button>
            {unconfirmed && (
              <div className="rounded-xl border border-border bg-muted/40 p-3 text-center">
                <p className="text-xs text-muted-foreground">Didn't get the confirmation email?</p>
                <Button
                  type="button"
                  variant="link"
                  className="h-auto p-0 mt-1 text-xs font-semibold"
                  onClick={resendConfirmation}
                  disabled={resending}
                >
                  {resending ? <Loader2 className="size-3.5 animate-spin" /> : "Resend it"}
                </Button>
              </div>
            )}
          </form>
        )}

        {mode === "forgot" && (
          <form onSubmit={requestReset} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="reset-email">Email</Label>
              <Input
                id="reset-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <Button type="submit" size="lg" className="w-full" disabled={submitting}>
              {submitting ? <Loader2 className="size-4 animate-spin" /> : "Send reset link"}
            </Button>
          </form>
        )}

        {mode === "sent" && (
          <div className="rounded-2xl border border-border bg-card p-5 text-center">
            <MailCheck className="size-8 mx-auto text-primary" />
            <p className="text-sm text-muted-foreground mt-3">
              Open the link in the email on this phone to choose a new password. Check your spam
              folder if it hasn't arrived in a few minutes.
            </p>
          </div>
        )}

        {mode === "signin" ? (
          <p className="text-sm text-muted-foreground text-center mt-6">
            New member?{" "}
            <Link to="/signup" className="text-primary font-semibold hover:underline">
              Create an account
            </Link>
          </p>
        ) : (
          <button
            type="button"
            onClick={() => setMode("signin")}
            className="mt-6 flex w-full items-center justify-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" /> Back to sign in
          </button>
        )}
      </div>
    </main>
  );
}
