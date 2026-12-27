import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { hasSupabasePublicConfig } from "@/lib/supabase/env";
import { signOutAction } from "./actions";
import { SignetPortal } from "@/components/auth/SignetPortal";
import { LinkTelegramAccount } from "@/components/auth/LinkTelegramAccount";

export const metadata = { title: "Signet access" };
type PageProps = { searchParams: Promise<{ message?: string; error?: string }> };

const messages: Record<string, string> = {
  welcome: "Your account is ready.",
  "confirm-email": "A confirmation message has been sent.",
  "account-created": "Your account has been created.",
  "signed-out": "You have signed out.",
};
const errors: Record<string, string> = {
  "portal-not-configured": "Secure account access is not configured yet.",
  "session-revoked": "This device session has been revoked. Sign in again to create a new session.",
  "account-restricted": "This account is restricted. Contact support.",
};

export default async function SignetPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const message = params.message ? messages[params.message] : undefined;
  const error = params.error ? errors[params.error] : undefined;

  if (!hasSupabasePublicConfig()) {
    return (
      <main className="threshold-page"><div className="threshold-content">
        <p className="eyebrow">NETHERWORLD DOMAIN · SIGNET</p>
        <h1>Your account.<br /><em>Sign in.</em></h1>
        <div className="threshold-panel">
          <h2>Account service unavailable</h2>
          <p>Configure the Supabase project URL and publishable key to activate registration and sign-in. This preview does not authenticate members.</p>
        </div>
      </div></main>
    );
  }

  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const memberId = claimsData?.claims?.sub;

  if (memberId) {
    const { data: profile } = await supabase.from("profiles")
      .select("display_name, signet, account_status").eq("id", memberId).maybeSingle();
    const active = profile?.account_status === "ACTIVE";
    if (active) {
      const { data: sessions, error: sessionError } = await supabase.rpc("list_my_sessions");
      if (sessionError || !sessions?.some((session: { is_current: boolean }) => session.is_current)) {
        return (
          <main className="threshold-page threshold-auth-page"><div className="threshold-content threshold-auth-content">
            <p className="eyebrow">NETHERWORLD DOMAIN · SIGNET ACCESS</p>
            <h1>Sign in<br /><em>again.</em></h1>
            <p className="threshold-intro">This device session is no longer active. Sign in to establish a new secure session.</p>
            <SignetPortal />
          </div></main>
        );
      }
      const { data: assurance } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (assurance?.nextLevel === "aal2" && assurance.currentLevel !== "aal2") {
        return (
          <main className="threshold-page threshold-auth-page"><div className="threshold-content threshold-auth-content">
            <p className="eyebrow">NETHERWORLD DOMAIN · ADDITIONAL VERIFICATION</p>
            <h1>Verify<br /><em>your identity.</em></h1>
            <p className="threshold-intro">Your account has two-factor authentication enabled. Verify your authenticator before entering.</p>
            <SignetPortal forceMfa />
          </div></main>
        );
      }
      redirect("/");
    }
    return (
      <main className="threshold-page"><div className="threshold-content">
        <p className="eyebrow">NETHERWORLD DOMAIN · SIGNET</p>
        <h1>{active ? <>Welcome<br /><em>back.</em></> : <>Account<br /><em>restricted.</em></>}</h1>
        <div className="threshold-panel threshold-member-card">
          <h2>{profile?.display_name ?? "Account verified"}</h2>
          <p className="member-signet">{profile?.signet ?? "Signet not available"}</p>
          <p>{!profile ? "Your session is verified, but your account profile is unavailable." : active ? "Your account is active." : "This account is suspended or restricted. Contact support."}</p>
          {active ? <Link className="gate-action castle-enter-room" href="/">
            <span>Enter the Site</span><span className="action-arrow" aria-hidden="true">↗</span>
          </Link> : null}
          {active ? <div id="telegram" className="optional-telegram-link">
            <h3>Telegram connection</h3>
            <p className="auth-note">Link Telegram to connect supported bot services. This is optional.</p>
            <LinkTelegramAccount botUsername={(process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME ?? "").replace(/^@/, "")} />
          </div> : null}
          <form action={signOutAction}><button className="auth-button auth-button-secondary" type="submit">Sign out</button></form>
        </div>
        {message ? <p className="auth-message" role="status">{message}</p> : null}
      </div></main>
    );
  }

  return (
    <main className="threshold-page threshold-auth-page"><div className="threshold-content threshold-auth-content">
      <p className="eyebrow">NETHERWORLD DOMAIN · SIGNET ACCESS</p>
      <h1>Your account.<br /><em>Your identity.</em></h1>
      <p className="threshold-intro">Create a Signet account or sign in. Telegram can be connected later.</p>
      {message ? <p className="auth-message" role="status">{message}</p> : null}
      {error ? <p className="auth-error" role="alert">{error}</p> : null}
      <SignetPortal />
    </div></main>
  );
}
