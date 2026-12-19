/**
 * Turn Supabase auth errors into messages a member can act on.
 *
 * Supabase returns terse, technical strings ("Invalid login credentials",
 * "Failed to fetch"). When the backend is unreachable members used to see
 * "Failed to fetch", which reads like their own fault.
 */
export type AuthErrorKind =
  | "invalid_credentials"
  | "email_not_confirmed"
  | "rate_limited"
  | "network"
  | "weak_password"
  | "same_password"
  | "unknown";

type AuthLikeError = { message?: string; status?: number; code?: string; name?: string } | null;

export function authErrorKind(e: unknown): AuthErrorKind {
  const err = e as AuthLikeError;
  const msg = (err?.message ?? "").toLowerCase();
  const code = (err?.code ?? "").toLowerCase();
  if (code === "invalid_credentials" || msg.includes("invalid login credentials")) {
    return "invalid_credentials";
  }
  if (code === "email_not_confirmed" || msg.includes("email not confirmed")) {
    return "email_not_confirmed";
  }
  if (code === "same_password" || msg.includes("should be different from the old password")) {
    return "same_password";
  }
  if (code === "weak_password" || msg.includes("password should be")) return "weak_password";
  if (err?.status === 429 || code.includes("rate_limit") || msg.includes("rate limit")) {
    return "rate_limited";
  }
  if (
    err?.name === "AuthRetryableFetchError" ||
    err?.status === 0 ||
    msg.includes("failed to fetch") ||
    msg.includes("network") ||
    msg.includes("load failed")
  ) {
    return "network";
  }
  return "unknown";
}

export function friendlyAuthError(e: unknown): string {
  switch (authErrorKind(e)) {
    case "invalid_credentials":
      return 'That email and password don\'t match. Check for typos, or tap "Forgot password?".';
    case "email_not_confirmed":
      return "Please confirm your email first — check your inbox (and spam) for the link.";
    case "rate_limited":
      return "Too many attempts. Please wait a minute and try again.";
    case "network":
      return "We can't reach So Love right now. Check your internet connection and try again.";
    case "weak_password":
      return "Please choose a stronger password (at least 6 characters).";
    case "same_password":
      return "Your new password must be different from your old one.";
    default:
      return (e as AuthLikeError)?.message || "Something went wrong. Please try again.";
  }
}

/** Emails are stored lower-case; normalise what members type (spaces, capitals). */
export function normalizeEmail(raw: string) {
  return raw.trim().toLowerCase();
}
