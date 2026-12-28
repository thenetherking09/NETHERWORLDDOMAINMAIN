"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Mode = "login" | "register" | "recover";

export function SignetPortal({ forceMfa = false }: { forceMfa?: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("login");
  const [signet, setSignet] = useState("");
  const [password, setPassword] = useState("");
  const [recoveryKey, setRecoveryKey] = useState("");
  const [bootstrapKey, setBootstrapKey] = useState("");
  const [newRecoveryKey, setNewRecoveryKey] = useState("");
  const isFounderSignet = signet.trim().toLocaleLowerCase("en-US") === "netherworld domain";
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [mfaRequired, setMfaRequired] = useState(forceMfa);
  const [mfaFactorId, setMfaFactorId] = useState("");
  const [mfaChallengeId, setMfaChallengeId] = useState("");
  const [mfaCode, setMfaCode] = useState("");

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true); setStatus(""); setError(""); setNewRecoveryKey("");
    try {
      const response = await fetch("/api/auth/signet", {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ mode, signet: signet.trim(), password, ...(mode === "recover" ? { recoveryKey } : {}), ...(mode === "register" && isFounderSignet ? { bootstrapKey } : {}) }),
      });
      const result = await response.json().catch(() => ({})) as { error?: string; recoveryKey?: string; recoveryKeyNotice?: string; mfaRequired?: boolean };
      if (!response.ok) throw new Error(result.error || "Account authentication failed.");
      if (result.recoveryKey) {
        setNewRecoveryKey(result.recoveryKey);
        setStatus(result.recoveryKeyNotice || "Save this recovery key securely.");
        setPassword(""); setRecoveryKey(""); setBootstrapKey("");
        return;
      }
      if (result.mfaRequired) {
        const supabase = createClient();
        const { data: factors, error: factorsError } = await supabase.auth.mfa.listFactors();
        const factor = factors?.totp.find((item) => item.status === "verified");
        if (factorsError || !factor) throw new Error("Your account requires an authenticator, but no verified factor is available. Contact support before retrying.");
        const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({ factorId: factor.id });
        if (challengeError || !challenge) throw new Error("A two-factor challenge could not be started. Try signing in again.");
        setMfaFactorId(factor.id);
        setMfaChallengeId(challenge.id);
        setMfaRequired(true);
        setStatus("Enter the current six-digit code from your authenticator app to finish signing in.");
        return;
      }
      router.replace("/workspace");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Account authentication failed.");
    } finally { setBootstrapKey(""); setBusy(false); }
  };

  const verifyMfa = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!/^\d{6}$/.test(mfaCode)) {
      setError("Enter the six-digit authenticator code.");
      return;
    }
    setBusy(true); setError("");
    const supabase = createClient();
    const { error: verifyError } = await supabase.auth.mfa.verify({
      factorId: mfaFactorId,
      challengeId: mfaChallengeId,
      code: mfaCode,
    });
    if (verifyError) {
      setError("The authenticator code was not accepted. Check the code and try again.");
      setBusy(false);
      return;
    }
    router.replace("/workspace");
  };

  useEffect(() => {
    if (!forceMfa || mfaChallengeId) return;
    let cancelled = false;
    async function beginExistingSessionChallenge() {
      const supabase = createClient();
      const { data: factors, error: factorsError } = await supabase.auth.mfa.listFactors();
      const factor = factors?.totp.find((item) => item.status === "verified");
      if (cancelled) return;
      if (factorsError || !factor) {
        setError("Your account requires an authenticator, but no verified factor is available. Contact support.");
        return;
      }
      const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({ factorId: factor.id });
      if (cancelled) return;
      if (challengeError || !challenge) {
        setError("A two-factor challenge could not be started. Refresh and try again.");
        return;
      }
      setMfaFactorId(factor.id);
      setMfaChallengeId(challenge.id);
      setStatus("Enter the current six-digit code from your authenticator app to finish signing in.");
    }
    void beginExistingSessionChallenge();
    return () => { cancelled = true; };
  }, [forceMfa, mfaChallengeId]);

  const copyRecoveryKey = async () => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard access is unavailable.");
      await navigator.clipboard.writeText(newRecoveryKey);
      setStatus("Recovery key copied. Store it somewhere private and safe.");
      setError("");
    } catch {
      setError("Automatic copy is unavailable. Select the recovery key above and copy it manually.");
    }
  };
  const changeMode = (next: Mode) => {
    setMode(next); setStatus(""); setError(""); setNewRecoveryKey(""); setRecoveryKey(""); setPassword(""); setBootstrapKey(""); setMfaRequired(false); setMfaFactorId(""); setMfaChallengeId(""); setMfaCode("");
  };

  return (
    <section className="auth-card signet-auth-card" aria-labelledby="signet-auth-title">
      <span className="panel-status">SIGNET · SECURE ACCOUNT ACCESS</span>
      <h2 id="signet-auth-title">{mode === "register" ? "Create an account" : mode === "recover" ? "Recover your account" : "Sign in"}</h2>
      <p className="auth-note">
        {mode === "register" ? "Choose a unique Signet name and password. A one-time recovery key will be generated." :
          mode === "recover" ? "Use your Signet name and saved recovery key to choose a new password. Telegram access is not required." :
          "Enter the Signet name and password you registered with."}
      </p>
      <div className="signet-mode-switch" role="group" aria-label="Account operation" hidden={mfaRequired}>
        <button type="button" className={mode === "login" ? "is-active" : ""} onClick={() => changeMode("login")} disabled={busy || Boolean(newRecoveryKey)}>Sign in</button>
        <button type="button" className={mode === "register" ? "is-active" : ""} onClick={() => changeMode("register")} disabled={busy || Boolean(newRecoveryKey)}>Create account</button>
        <button type="button" className={mode === "recover" ? "is-active" : ""} onClick={() => changeMode("recover")} disabled={busy || Boolean(newRecoveryKey)}>Recover</button>
      </div>
      <form className="signet-form" onSubmit={submit} hidden={mfaRequired}>
        <label className="auth-label" htmlFor="signet-account-name">Signet name</label>
        <input id="signet-account-name" className="auth-input" name="signet" value={signet} onChange={event => setSignet(event.target.value)} minLength={2} maxLength={40} autoComplete="username" placeholder="Your unique Signet name" required disabled={busy || Boolean(newRecoveryKey)} />
        {mode === "recover" ? <>
          <label className="auth-label" htmlFor="signet-recovery-key">Recovery key</label>
          <input id="signet-recovery-key" className="auth-input" name="recoveryKey" value={recoveryKey} onChange={event => setRecoveryKey(event.target.value)} autoComplete="off" placeholder="Your saved recovery key" required disabled={busy} />
        </> : null}
        {mode === "register" && isFounderSignet ? <>
          <label className="auth-label" htmlFor="signet-bootstrap-key">Founder verification key</label>
          <input id="signet-bootstrap-key" className="auth-input" type="password" name="bootstrapKey" value={bootstrapKey} onChange={event => setBootstrapKey(event.target.value)} autoComplete="off" placeholder="Your one-time founder key" required disabled={busy || Boolean(newRecoveryKey)} />
          <p className="auth-note">This key is verified by the server and is never stored in your account.</p>
        </> : null}
        <label className="auth-label" htmlFor="signet-password">{mode === "recover" ? "New password" : "Password"}</label>
        <input id="signet-password" className="auth-input" type="password" name="password" value={password} onChange={event => setPassword(event.target.value)} minLength={mode === "login" ? 1 : 12} maxLength={128} autoComplete={mode === "login" ? "current-password" : "new-password"} placeholder={mode === "login" ? "Your password" : "At least 12 characters"} required disabled={busy || Boolean(newRecoveryKey)} />
        <button className="auth-button" type="submit" disabled={busy || Boolean(newRecoveryKey)}>{busy ? "Please wait…" : mode === "register" ? "Create account" : mode === "recover" ? "Reset password" : "Sign in"}</button>
      </form>
      {mfaRequired ? (
        <form className="signet-form signet-mfa-form" onSubmit={verifyMfa}>
          <label className="auth-label" htmlFor="signet-mfa-code">Authenticator code</label>
          <input id="signet-mfa-code" className="auth-input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={mfaCode} onChange={(event) => setMfaCode(event.target.value.replace(/\D/g, "").slice(0, 6))} required />
          <button className="auth-button" type="submit" disabled={busy || mfaCode.length !== 6}>{busy ? "Verifying…" : "Verify and continue"}</button>
        </form>
      ) : null}
      {error ? <p className="auth-error" role="alert">{error}</p> : null}
      {status ? <p className="auth-message" role="status">{status}</p> : null}
      {newRecoveryKey ? <div className="recovery-key-panel">
        <strong>Your recovery key</strong><code>{newRecoveryKey}</code>
        <p>Copy and store this key privately. It will not be shown again.</p>
        <button type="button" className="auth-button auth-button-secondary" onClick={copyRecoveryKey}>Copy recovery key</button>
        <button type="button" className="auth-button" onClick={() => router.push("/signet?message=welcome")}>I have saved it — continue</button>
      </div> : null}
    </section>
  );
}
