import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { friendlyAuthError } from "@/lib/auth-errors";
import { toast } from "sonner";
import { KeyRound, Loader2, TriangleAlert } from "lucide-react";

export const Route = createFileRoute("/reset-password")({
  component: ResetPasswordPage,
});

/**
 * Landing page for the "reset your password" email. Supabase puts a one-time
 * recovery session in the link; the client picks it up on load, and the
 * member then chooses a new password here.
 */
function ResetPasswordPage() {
  const navigate = useNavigate();
  const { session, loading } = useAuth();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [waited, setWaited] = useState(false);

  useEffect(() => {
    // Expired or already-used links come back with an error in the URL.
    const params = new URLSearchParams(
      window.location.hash.replace(/^#/, "") || window.location.search,
    );
    const err = params.get("error_description") || params.get("error");
    if (err) setLinkError(err.replace(/\+/g, " "));
    // Give the client a moment to read the recovery session from the link.
    const t = setTimeout(() => setWaited(true), 2500);
    return () => clearTimeout(t);
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 6) {
      toast.error("Use at least 6 characters");
      return;
    }
    if (password !== confirm) {
      toast.error("The two passwords don't match");
      return;
    }
    setSaving(true);
    const { error } = await supabase.auth.updateUser({ password });
    setSaving(false);
    if (error) {
      toast.error(friendlyAuthError(error));
      return;
    }
    toast.success("Password updated — you're signed in.");
    navigate({ to: "/app/events", replace: true });
  }

  const ready = !!session;
  const expired = !ready && (!!linkError || (waited && !loading));

  return (
    <main className="min-h-dvh flex flex-col items-center justify-center bg-background px-6 pt-[max(2.5rem,calc(env(safe-area-inset-top)+1rem))] pb-[max(2.5rem,calc(env(safe-area-inset-bottom)+1rem))]">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center text-center mb-8">
          <div className="size-14 rounded-2xl bg-primary text-primary-foreground flex items-center justify-center mb-4">
            {expired ? <TriangleAlert className="size-7" /> : <KeyRound className="size-7" />}
          </div>
          <h1 className="text-2xl font-bold">
            {expired ? "This link has expired" : "Choose a new password"}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {expired
              ? "Reset links work once and only for a short time. Request a new one below."
              : "Pick something you'll remember — at least 6 characters."}
          </p>
        </div>

        {expired ? (
          <Button asChild size="lg" className="w-full">
            <Link to="/login">Back to sign in</Link>
          </Button>
        ) : !ready ? (
          <div className="py-8 grid place-items-center">
            <Loader2 className="size-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="new-password">New password</Label>
              <PasswordInput
                id="new-password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="confirm-password">Confirm new password</Label>
              <PasswordInput
                id="confirm-password"
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                required
              />
            </div>
            <Button type="submit" size="lg" className="w-full" disabled={saving}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : "Save new password"}
            </Button>
          </form>
        )}
      </div>
    </main>
  );
}
