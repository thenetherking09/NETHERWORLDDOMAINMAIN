"use client";

import { useEffect, useState } from "react";

declare global {
  interface Window {
    onTelegramAuth?: (user: {
      id: number;
      first_name: string;
      last_name?: string;
      username?: string;
      photo_url?: string;
      auth_date: number;
      hash: string;
    }) => void;
  }
}

const BOT_USERNAME = "NetherSpirit_bot";

export function TelegramAccountLink() {
  const [linked, setLinked] = useState<{ linked: boolean; username?: string } | null>(null);
  const [status, setStatus] = useState("Checking Telegram connection…");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/telegram/link", { cache: "no-store" })
      .then((response) => response.json())
      .then((data) => {
        if (!active) return;
        if (data.linked) {
          setLinked({ linked: true, username: data.username });
          setStatus(data.username ? "Connected as @" + data.username : "Telegram account connected.");
        } else {
          setLinked({ linked: false });
          setStatus("Telegram is not linked to this Signet yet.");
        }
      })
      .catch(() => { if (active) setStatus("Telegram connection status is unavailable."); });

    window.onTelegramAuth = async (user) => {
      setBusy(true);
      setStatus("Verifying your Telegram account…");
      try {
        const response = await fetch("/api/auth/telegram/link", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(user),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Telegram linking failed.");
        if (!active) return;
        setLinked({ linked: true, username: user.username });
        setStatus(user.username ? "Connected as @" + user.username : "Telegram account connected.");
      } catch (cause) {
        if (active) setStatus(cause instanceof Error ? cause.message : "Telegram linking failed.");
      } finally {
        if (active) setBusy(false);
      }
    };

    const script = document.createElement("script");
    script.src = "https://telegram.org/js/telegram-widget.js?22";
    script.async = true;
    script.dataset.telegramLogin = BOT_USERNAME;
    script.dataset.size = "large";
    script.dataset.userpic = "false";
    script.dataset.onauth = "onTelegramAuth(user)";
    script.dataset.requestAccess = "write";
    script.dataset.radius = "6";
    document.getElementById("telegram-login-widget")?.appendChild(script);

    return () => {
      active = false;
      delete window.onTelegramAuth;
      script.remove();
    };
  }, []);

  return (
    <section className="contacts-telegram-link" aria-label="Telegram account connection">
      <div>
        <p className="eyebrow">TELEGRAM CONNECTION</p>
        <h2>Connect your Telegram</h2>
        <p>Link the Telegram account you use with the NetherSpirit bot. Once linked, Contacts can send you private message notifications.</p>
        <p className="contacts-telegram-status" role="status">{status}</p>
      </div>
      <div className="contacts-telegram-actions">
        {linked?.linked ? <span className="contacts-telegram-connected">CONNECTED</span> : (
          <div id="telegram-login-widget" aria-busy={busy} />
        )}
        <a href={`https://t.me/${BOT_USERNAME}?start=contacts`} target="_blank" rel="noreferrer">Open @{BOT_USERNAME} ↗</a>
      </div>
    </section>
  );
}
