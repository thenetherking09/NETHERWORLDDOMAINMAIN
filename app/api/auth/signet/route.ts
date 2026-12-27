import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

const SIGNET_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 ._-]{1,39}$/;
const RECOVERY_KEY_PATTERN = /^[A-Za-z0-9_-]{32}$/;
const PASSWORD_MIN = 12;
const NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
  Pragma: "no-cache",
};

function digest(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function rateLimitDigest(secret: string, scope: string, value: string): string {
  return createHmac("sha256", secret).update(`${scope}:${value}`, "utf8").digest("hex");
}

function accountEmail(signet: string): string {
  return `signet-${digest(signet.toLocaleLowerCase("en-US"))}@accounts.netherworld.invalid`;
}

function safeEqualHex(left: string, right: string): boolean {
  if (!/^[a-f0-9]{64}$/i.test(left) || !/^[a-f0-9]{64}$/i.test(right)) return false;
  const a = Buffer.from(left, "hex");
  const b = Buffer.from(right, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

function safeEqualSecret(supplied: string, expected: string): boolean {
  const a = Buffer.from(supplied, "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length > 0 && a.length === b.length && timingSafeEqual(a, b);
}

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
}

function jsonError(message: string, status = 400) {
  return jsonResponse({ error: message }, status);
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character] ?? character);
}

async function notifyAccountOwner(signet: string, event: "NEW MEMBER" | "SIGN-IN" | "PASSWORD RECOVERED") {
  const token = process.env.TELEGRAM_TOKEN;
  const chatId = process.env.TELEGRAM_PERSONAL_CHAT_ID || process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return;
  try {
    const response = await fetch("https://api.telegram.org/bot" + token + "/sendMessage", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: [
          event === "NEW MEMBER" ? "👤 <b>New Netherworld Domain member registered</b>" :
            event === "PASSWORD RECOVERED" ? "🔐 <b>A member recovered their Signet password</b>" :
              "🔑 <b>A member signed in to Netherworld Domain</b>",
          "Signet: " + escapeHtml(signet),
          "Event: " + event,
          "Time: " + new Date().toISOString(),
        ].join("\n"),
        parse_mode: "HTML",
        disable_web_page_preview: true,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) console.error("Signet Telegram account notification failed:", response.status);
  } catch (error) {
    console.error("Signet Telegram account notification could not be delivered:", error);
  }
}

function validateOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    const requestOrigin = request.nextUrl.origin;
    const configured = process.env.NEXT_PUBLIC_SITE_URL;
    const allowedOrigins = new Set([requestOrigin]);
    if (configured) allowedOrigins.add(new URL(configured).origin);
    return allowedOrigins.has(new URL(origin).origin);
  } catch {
    return false;
  }
}

async function openMemberSession(email: string, password: string): Promise<boolean> {
  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) console.error("Signet session could not be opened:", error.message);
    return !error;
  } catch (error) {
    console.error("Signet session could not be opened:", error);
    return false;
  }
}

export async function POST(request: NextRequest) {
  if (!validateOrigin(request)) return jsonError("Signet origin verification failed.", 403);

  let body: Record<string, unknown>;
  try {
    body = await request.json() as Record<string, unknown>;
  } catch {
    return jsonError("Invalid Signet request.");
  }

  const mode = body.mode;
  const signet = typeof body.signet === "string" ? body.signet.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const suppliedRecoveryKey = typeof body.recoveryKey === "string"
    ? body.recoveryKey.trim()
    : "";
  const suppliedBootstrapKey = typeof body.bootstrapKey === "string"
    ? body.bootstrapKey
    : "";

  if (!SIGNET_PATTERN.test(signet)) {
    return jsonError("Signet names must be 2–40 characters and use letters, numbers, spaces, dots, underscores or hyphens.");
  }

  if ((mode === "register" || mode === "recover") && (password.length < PASSWORD_MIN || password.length > 128)) {
    return jsonError(`Choose a password between ${PASSWORD_MIN} and 128 characters.`);
  }
  if ((mode === "login" || mode === "recover") && !password) {
    return jsonError("Enter your password.");
  }
  if (mode === "recover" && !RECOVERY_KEY_PATTERN.test(suppliedRecoveryKey)) {
    return jsonError("Enter the complete 32-character recovery key.");
  }
  if (!["register", "login", "recover"].includes(String(mode))) {
    return jsonError("Unknown Signet operation.");
  }

  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch (error) {
    console.error("Signet admin client is unavailable:", error);
    return jsonError("Account service unavailable. Please try again later.", 503);
  }

  const normalized = signet.toLocaleLowerCase("en-US");
  const isFounderSignet = normalized === "netherworld domain";
  if (mode === "register" && isFounderSignet) {
    const bootstrapSecret = process.env.NETHERWORLD_FOUNDER_BOOTSTRAP_KEY || process.env.NETHER_EMPEROR_BOOTSTRAP_KEY;
    if (!bootstrapSecret || bootstrapSecret.length < 32) {
      console.error("Founder bootstrap is not configured with a sufficiently strong server secret.");
      return jsonError("Founder setup is temporarily unavailable. Contact the domain operator.", 503);
    }
    if (!safeEqualSecret(suppliedBootstrapKey, bootstrapSecret)) {
      return jsonError("Founder bootstrap verification failed.", 403);
    }
  } else if (suppliedBootstrapKey) {
    return jsonError("A bootstrap key is only accepted for the reserved founder Signet.", 400);
  }

  const rateSecret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!rateSecret) return jsonError("Account service unavailable. Please try again later.", 503);
  const clientIp = request.headers.get("x-real-ip")?.trim()
    || request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim()
    || "unknown";
  try {
    const [ipLimit, signetLimit] = await Promise.all([
      admin.rpc("consume_signet_rate_limit", {
        p_key_hash: rateLimitDigest(rateSecret, "ip", clientIp),
        p_limit: 30,
        p_window_seconds: 900,
      }),
      admin.rpc("consume_signet_rate_limit", {
        p_key_hash: rateLimitDigest(rateSecret, "signet", normalized),
        p_limit: 10,
        p_window_seconds: 900,
      }),
    ]);
    if (ipLimit.error || signetLimit.error) {
      console.error("Signet rate limiter unavailable:", ipLimit.error ?? signetLimit.error);
      return jsonError("Account service temporarily unavailable. Please try again later.", 503);
    }
    if (ipLimit.data !== true || signetLimit.data !== true) {
      return NextResponse.json(
        { error: "Too many Signet attempts. Wait 15 minutes before trying again." },
        { status: 429, headers: { ...NO_STORE_HEADERS, "Retry-After": "900" } },
      );
    }
  } catch (error) {
    console.error("Signet rate limiter failed:", error);
    return jsonError("Account service temporarily unavailable. Please try again later.", 503);
  }

  const email = accountEmail(normalized);
  // Escape SQL LIKE's underscore wildcard while preserving case-insensitive Signet names.
  const signetPattern = signet.replaceAll("_", "\\_");

  try {
    if (mode === "register") {
      const { data: existing, error: lookupError } = await admin
        .from("profiles")
        .select("id")
        .ilike("signet", signetPattern)
        .limit(1)
        .maybeSingle();
      if (lookupError) throw lookupError;
      if (existing) return jsonError("That Signet name is already registered. Choose another.", 409);

      // 192 bits of random entropy; only its SHA-256 digest is stored.
      const recoveryKey = randomBytes(24).toString("base64url");
      const { data: created, error: createError } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          display_name: signet,
          auth_provider: "signet_password",
        },
      });
      if (createError || !created.user) {
        if (createError?.message.toLowerCase().includes("already")) {
          return jsonError("That Signet is already registered. Sign in or recover its password.", 409);
        }
        throw createError ?? new Error("The Signet account could not be created.");
      }

      const { error: profileError } = await admin
        .from("profiles")
        .update({
          display_name: signet,
          signet,
          recovery_key_hash: digest(recoveryKey),
        })
        .eq("id", created.user.id);
      if (profileError) {
        await admin.auth.admin.deleteUser(created.user.id);
        throw profileError;
      }

      if (isFounderSignet) {
        const { data: bootstrapped, error: bootstrapError } = await admin.rpc(
          "bootstrap_netherworld_admin",
          { p_member_id: created.user.id },
        );
        if (bootstrapError || bootstrapped !== true) {
          await admin.auth.admin.deleteUser(created.user.id);
          if (bootstrapError) console.error("Founder bootstrap transaction failed:", bootstrapError);
          return jsonError(
            bootstrapError?.message?.includes("already been created")
              ? "The one-time founder account has already been created."
              : "Founder verification could not complete. No account was retained. Please try again later.",
            bootstrapError?.message?.includes("already been created") ? 409 : 503,
          );
        }
      }

      const sessionOpened = await openMemberSession(email, password);
      await notifyAccountOwner(signet, "NEW MEMBER");

      return jsonResponse({
        ok: true,
        founder: isFounderSignet,
        recoveryKey,
        recoveryKeyNotice: sessionOpened
          ? "Save this recovery key now. It will not be shown again."
          : "Your account was created. Save this recovery key, then sign in with your Signet and password.",
      });
    }

    const { data: profile, error: profileLookupError } = await admin
      .from("profiles")
      .select("id, account_status, recovery_key_hash")
      .ilike("signet", signetPattern)
      .limit(1)
      .maybeSingle();
    if (profileLookupError) throw profileLookupError;
    if (!profile) return jsonError("Signet or credentials are incorrect.", 401);
    if (profile.account_status !== "ACTIVE") return jsonError("This Signet account is restricted. Contact support.", 403);

    if (mode === "recover") {
      if (!profile.recovery_key_hash || !safeEqualHex(profile.recovery_key_hash, digest(suppliedRecoveryKey))) {
        return jsonError("The Signet or recovery key is incorrect.", 401);
      }

      // Claim the key atomically before changing the password. A lease makes
      // concurrent requests serialize and permits retry if a server crashes.
      const { data: claimId, error: claimError } = await admin.rpc("claim_signet_recovery", {
        p_member_id: profile.id,
        p_expected_hash: profile.recovery_key_hash,
      });
      if (claimError) throw claimError;
      if (typeof claimId !== "string" || !claimId) {
        return jsonError("This recovery key is already in use or has expired. Wait briefly and try again.", 409);
      }

      const nextRecoveryKey = randomBytes(24).toString("base64url");
      const { error: passwordError } = await admin.auth.admin.updateUserById(profile.id, { password });
      if (passwordError) {
        const { error: cancelError } = await admin.rpc("cancel_signet_recovery", {
          p_member_id: profile.id,
          p_claim_id: claimId,
        });
        if (cancelError) console.error("Could not release Signet recovery claim:", cancelError);
        throw passwordError;
      }

      const { error: mfaResetError } = await admin.rpc("reset_member_mfa_factors", {
        p_member_id: profile.id,
      });
      if (mfaResetError) {
        console.error("Signet password changed but MFA recovery could not be completed:", mfaResetError);
        const { error: cancelError } = await admin.rpc("cancel_signet_recovery", {
          p_member_id: profile.id,
          p_claim_id: claimId,
        });
        if (cancelError) console.error("Could not release Signet recovery claim after MFA reset failure:", cancelError);
        return jsonError("Your password was updated, but authenticator recovery could not finish. Retry with your recovery key and new password.", 503);
      }

      const { data: completed, error: completeError } = await admin.rpc("complete_signet_recovery", {
        p_member_id: profile.id,
        p_claim_id: claimId,
        p_new_hash: digest(nextRecoveryKey),
      });
      if (completeError || completed !== true) {
        console.error("Signet password changed but recovery-key rotation needs recovery:", completeError);
        return jsonError("Your password reset is being finalized. Wait five minutes, then use your previous recovery key if no new key was shown.", 503);
      }

      // Do not open a password-only session after recovery: an existing TOTP
      // factor must still be completed through the normal Signet MFA challenge.
      await notifyAccountOwner(signet, "PASSWORD RECOVERED");

      return jsonResponse({
        ok: true,
        recoveryKey: nextRecoveryKey,
        recoveryKeyNotice: "Your password was reset and old authenticator factors were cleared. Save your newly rotated recovery key, sign in with your new password, then set up an authenticator again in Account Security.",
      });
    }

    const supabase = await createClient();
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
    if (signInError) return jsonError("Signet or password is incorrect.", 401);
    const { data: assurance, error: assuranceError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (assuranceError) {
      console.error("Could not determine Signet MFA assurance level:", assuranceError);
      return jsonError("Sign-in security verification is temporarily unavailable. Try again.", 503);
    }
    await notifyAccountOwner(signet, "SIGN-IN");
    return jsonResponse({ ok: true, mfaRequired: assurance.currentLevel !== "aal2" && assurance.nextLevel === "aal2" });
  } catch (error) {
    console.error("Signet authentication failed:", error);
    return jsonError("Signet account service could not complete the request. Please try again.", 500);
  }
}
