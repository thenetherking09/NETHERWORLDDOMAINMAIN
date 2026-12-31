"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { createClient } from "@/lib/supabase/client";

type TotpFactor = { id: string; friendly_name?: string | null; status: "verified" | "unverified" };
type SessionRow = { session_id: string; created_at: string; updated_at: string; user_agent: string | null; ip_address: string | null; assurance_level: string | null; is_current: boolean };

export function AccountSecurityPanel() {
  const [supabase] = useState(() => createClient());
  const [factors, setFactors] = useState<TotpFactor[]>([]);
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [factorId, setFactorId] = useState("");
  const [challengeId, setChallengeId] = useState("");
  const [qrCode, setQrCode] = useState("");
  const [secret, setSecret] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const refreshFactors = useCallback(async () => {
    const { data, error: factorError } = await supabase.auth.mfa.listFactors();
    if (factorError) {
      setError("Two-factor settings could not be loaded.");
      return;
    }
    setFactors((data?.totp ?? []) as TotpFactor[]);
  }, [supabase]);

  const refreshSessions = useCallback(async () => {
    const { data, error: sessionError } = await supabase.rpc("list_my_sessions");
    if (sessionError) {
      setError("Signed-in devices could not be loaded. Apply the session management migration.");
      return;
    }
    setSessions((data ?? []) as SessionRow[]);
  }, [supabase]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refreshFactors();
      void refreshSessions();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [refreshFactors, refreshSessions]);

  async function beginEnrollment() {
    setBusy(true); setError(""); setMessage("");
    const { data, error: enrollError } = await supabase.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: "Netherworld Domain authenticator",
    });
    if (enrollError || !data) {
      setError(enrollError?.message ?? "Authenticator setup could not begin.");
      setBusy(false);
      return;
    }
    setFactorId(data.id);
    setQrCode(data.totp.qr_code);
    setSecret(data.totp.secret);
    const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({ factorId: data.id });
    if (challengeError || !challenge) {
      setError(challengeError?.message ?? "A verification challenge could not be created.");
    } else {
      setChallengeId(challenge.id);
      setMessage("Scan the QR code with your authenticator app, then enter its current six-digit code.");
    }
    setBusy(false);
  }

  async function verifyEnrollment() {
    if (!factorId || !challengeId || !/^\d{6}$/.test(code.trim())) {
      setError("Enter the six-digit code from your authenticator app.");
      return;
    }
    setBusy(true); setError(""); setMessage("");
    const { error: verifyError } = await supabase.auth.mfa.verify({
      factorId,
      challengeId,
      code: code.trim(),
    });
    if (verifyError) {
      setError("That code could not be verified. Check your device clock and try again.");
      setBusy(false);
      return;
    }
    setQrCode(""); setSecret(""); setFactorId(""); setChallengeId(""); setCode("");
    setMessage("Two-factor authentication is enabled. Other active sessions may need to sign in again.");
    await refreshFactors();
    await refreshSessions();
    setBusy(false);
  }

  async function disableFactor(id: string) {
    if (!window.confirm("Disable this authenticator factor? Your account will have less sign-in protection.")) return;
    setBusy(true); setError(""); setMessage("");
    const { error: disableError } = await supabase.auth.mfa.unenroll({ factorId: id });
    if (disableError) setError("The authenticator could not be removed. Verify your current session and try again.");
    else setMessage("Authenticator factor removed.");
    await refreshFactors();
    await refreshSessions();
    setBusy(false);
  }

  async function revokeSession(sessionId: string) {
    if (!window.confirm("Revoke this device session? It will need to sign in again.")) return;
    setBusy(true); setError(""); setMessage("");
    const { data, error: revokeError } = await supabase.rpc("revoke_my_session", { p_session_id: sessionId });
    if (revokeError || data !== true) setError("That device session could not be revoked.");
    else setMessage("Device session revoked. Its next protected request will require a new sign-in.");
    await refreshSessions();
    setBusy(false);
  }

  async function revokeOtherSessions() {
    if (!window.confirm("Sign out all other active sessions? This keeps the current device signed in.")) return;
    setBusy(true); setError(""); setMessage("");
    const { error: revokeError } = await supabase.auth.signOut({ scope: "others" });
    if (revokeError) setError("Other sessions could not be revoked. Please try again.");
    else { setMessage("Other sessions have been revoked."); await refreshSessions(); }
    setBusy(false);
  }

  return (
    <section className="account-security-panel" aria-labelledby="account-security-title">
      <div className="admin-section-heading">
        <div><p className="eyebrow">ACCOUNT PROTECTION</p><h2 id="account-security-title">Security and sessions</h2></div>
      </div>
      <p>Protect this account with an authenticator app and end sessions on other devices.</p>
      <div className="account-security-sessions">
        <h3>Signed-in devices</h3>
        {sessions.length ? sessions.map((session) => <article className="account-security-session" key={session.session_id}>
          <div><strong>{session.user_agent || "Unknown browser or device"}</strong><span>{session.ip_address || "IP unavailable"} · {session.assurance_level || "AAL unknown"}</span><small>Last refreshed {new Date(session.updated_at || session.created_at).toLocaleString()} · Started {new Date(session.created_at).toLocaleString()}</small></div>
          {session.is_current ? <span className="account-security-current">This device</span> : <button type="button" disabled={busy} onClick={() => void revokeSession(session.session_id)}>Revoke</button>}
        </article>) : <p>No active sessions were returned.</p>}
      </div>
      <div className="account-security-actions">
        <div>
          <h3>Two-factor authentication</h3>
          {factors.filter((factor) => factor.status === "verified").length ? (
            <div>
              <p className="auth-message">Authenticator protection is enabled.</p>
              {factors.filter((factor) => factor.status === "verified").map((factor) => (
                <div className="account-security-factor" key={factor.id}>
                  <span>{factor.friendly_name || "Authenticator app"}</span>
                  <button type="button" disabled={busy} onClick={() => void disableFactor(factor.id)}>Remove factor</button>
                </div>
              ))}
            </div>
          ) : (
            <><p>No authenticator factor is currently verified.</p><button type="button" disabled={busy || Boolean(factorId)} onClick={() => void beginEnrollment()}>{busy ? "Please wait…" : "Set up authenticator"}</button></>
          )}
          {qrCode ? <div className="account-security-enrollment">
            {/* Supabase returns an SVG data URL for the TOTP enrollment QR code. */}
            <Image src={qrCode} alt="Authenticator enrollment QR code" width={256} height={256} unoptimized />
            <p>Can’t scan? Enter this setup key manually:</p>
            <code>{secret}</code>
            <label>Six-digit authenticator code<input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} /></label>
            <button type="button" disabled={busy || code.length !== 6} onClick={() => void verifyEnrollment()}>Verify and enable</button>
          </div> : null}
        </div>
        <div>
          <h3>Other signed-in devices</h3>
          <p>End all other refresh-token sessions while keeping this device signed in. You can also revoke individual devices above.</p>
          <button type="button" className="contact-record-cancel" disabled={busy} onClick={() => void revokeOtherSessions()}>Sign out other devices</button>
        </div>
      </div>
      {error ? <p className="auth-error" role="alert">{error}</p> : null}
      {message ? <p className="auth-message" role="status">{message}</p> : null}
    </section>
  );
}
