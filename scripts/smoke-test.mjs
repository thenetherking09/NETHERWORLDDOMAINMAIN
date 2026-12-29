import assert from "node:assert/strict";
import { spawn } from "node:child_process";

const port = 3173;
const host = "127.0.0.1";
const baseUrl = `http://${host}:${port}`;
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", host, "--port", String(port)], {
  cwd: process.cwd(),
  env: {
    ...process.env, PORT: String(port), HOSTNAME: host, NEXT_PUBLIC_SITE_URL: baseUrl,
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "ci-only-anon-key",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "", SUPABASE_SECRET_KEY: "", SUPABASE_SERVICE_ROLE_KEY: "",
    TELEGRAM_TOKEN: "ci-only-telegram-bot-token", TELEGRAM_WEBHOOK_SECRET: "ci-only-webhook-secret", NEXT_TELEMETRY_DISABLED: "1",
  },
  stdio: ["ignore", "pipe", "pipe"],
});
let serverOutput = "";
server.stdout.on("data", chunk => { serverOutput += chunk.toString(); });
server.stderr.on("data", chunk => { serverOutput += chunk.toString(); });

async function waitForServer() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (server.exitCode !== null) throw new Error(`Next.js server exited early.\n${serverOutput}`);
    try { const response = await fetch(`${baseUrl}/signet`); if (response.status === 200) return; } catch {}
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  throw new Error(`Next.js server did not become ready.\n${serverOutput}`);
}
function redirectPath(response) {
  const location = response.headers.get("location");
  assert.ok(location, "Expected a redirect Location header.");
  return new URL(location, baseUrl).pathname;
}
async function run() {
  await waitForServer();
  const signet = await fetch(`${baseUrl}/signet`);
  assert.equal(signet.status, 200, "The Signet account page must render.");
  assert.equal(signet.headers.get("x-content-type-options"), "nosniff");
  assert.equal(signet.headers.get("x-frame-options"), "DENY");
  assert.equal(signet.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
  assert.equal(signet.headers.get("permissions-policy"), "camera=(), microphone=(self), geolocation=()");
  assert.equal(signet.headers.get("content-security-policy"), "frame-ancestors 'none'");
  const signetHtml = await signet.text();
  assert.match(signetHtml, /Your account\./);
  assert.match(signetHtml, /Signet name/);
  assert.match(signetHtml, /signet-account-name/);
  assert.match(signetHtml, /Enter the Signet name and password you registered with/);

  const repositoryImage = await fetch(
    `${baseUrl}/api/gallery/repository-media/gallery/Images/Otm%201-1000/1.jpg`,
    { redirect: "manual" },
  );
  assert.equal(repositoryImage.status, 307, "Public repository images must redirect to GitHub media.");
  assert.match(repositoryImage.headers.get("location") ?? "", /^https:\/\/raw\.githubusercontent\.com\//);
  assert.match(repositoryImage.headers.get("cache-control") ?? "", /public/);
  assert.match(repositoryImage.headers.get("cache-control") ?? "", /s-maxage=3600/);

  const home = await fetch(baseUrl, { redirect: "manual" });
  assert.equal(home.status, 307, "Unauthenticated visitors must be redirected to Signet.");
  assert.equal(redirectPath(home), "/signet");

  const legacyRealm = await fetch(`${baseUrl}/realm`, { redirect: "manual" });
  assert.equal(legacyRealm.status, 307, "The legacy realm URL must redirect to Signet.");
  assert.equal(redirectPath(legacyRealm), "/signet");

  const retiredCastleRoute = await fetch(`${baseUrl}/castle`, { redirect: "manual" });
  assert.equal(retiredCastleRoute.status, 404, "Castle routes must be removed.");

  const invalidConfirmation = await fetch(
    `${baseUrl}/auth/callback?next=https%3A%2F%2Fevil.example`, { redirect: "manual" },
  );
  assert.equal(invalidConfirmation.status, 307, "An invalid auth confirmation must return to Signet.");
  assert.equal(redirectPath(invalidConfirmation), "/signet", "The auth callback must never redirect to an external next URL.");

  const retiredTelegramSignIn = await fetch(`${baseUrl}/api/auth/telegram`, {
    method: "POST", headers: { origin: baseUrl, "content-type": "application/json" },
    body: JSON.stringify({ id: 12345, first_name: "CI Visitor", auth_date: Math.floor(Date.now()/1000), hash: "a".repeat(64) }),
  });
  assert.equal(retiredTelegramSignIn.status, 404, "Telegram must not be a standalone sign-in method.");

  const optionalTelegramLink = await fetch(`${baseUrl}/api/auth/telegram/link`, {
    method: "POST", headers: { origin: baseUrl, "content-type": "application/json" },
    body: JSON.stringify({ id: 12345, first_name: "CI Visitor" }),
  });
  assert.ok([401, 503].includes(optionalTelegramLink.status), "Telegram linking must reject unauthenticated requests.");

  const unauthenticatedContactRelay = await fetch(`${baseUrl}/api/contacts/send-to-owner`, {
    method: "POST", headers: { origin: baseUrl }, body: new FormData(),
  });
  assert.equal(unauthenticatedContactRelay.status, 401, "The Contacts owner relay must reject unauthenticated requests.");

  const unauthenticatedContactNotification = await fetch(`${baseUrl}/api/contacts/telegram-notify`, {
    method: "POST", headers: { origin: baseUrl, "content-type": "application/json" },
    body: JSON.stringify({ messageId: "00000000-0000-4000-8000-000000000001" }),
  });
  assert.equal(unauthenticatedContactNotification.status, 401, "Telegram message notifications must reject unauthenticated requests.");

  const unauthorizedTelegramWebhook = await fetch(`${baseUrl}/api/telegram/webhook`, {
    method: "POST", headers: { origin: baseUrl, "content-type": "application/json" },
    body: JSON.stringify({ update_id: 1 }),
  });
  assert.equal(unauthorizedTelegramWebhook.status, 401, "The Telegram webhook must reject requests without its shared secret.");

  const malformedTelegramWebhook = await fetch(`${baseUrl}/api/telegram/webhook`, {
    method: "POST",
    headers: {
      origin: baseUrl,
      "content-type": "application/json",
      "x-telegram-bot-api-secret-token": "ci-only-webhook-secret",
    },
    body: JSON.stringify({ update_id: "not-an-integer" }),
  });
  assert.equal(malformedTelegramWebhook.status, 400, "The Telegram webhook must validate update payloads after authenticating the shared secret.");

  const retiredBootstrap = await fetch(`${baseUrl}/api/bootstrap/emperor/register`, {
    method: "POST", headers: { origin: baseUrl, "content-type": "application/json" },
    body: JSON.stringify({ signet: "NETHERWORLD DOMAIN EMPEROR" }),
  });
  assert.equal(retiredBootstrap.status, 404, "The founder bootstrap endpoint must be removed.");
  process.stdout.write("HTTP smoke tests passed: security headers, GitHub media caching, Signet-first routing, callback guard, Telegram account linking, Contacts relays and webhook authentication.\n");
}
try { await run(); }
finally {
  server.kill("SIGTERM");
  if (server.exitCode === null) await Promise.race([
    new Promise(resolve => server.once("exit", resolve)),
    new Promise(resolve => setTimeout(resolve, 5000)),
  ]);
  if (server.exitCode === null) server.kill("SIGKILL");
}
