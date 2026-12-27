import { expect, test } from "@playwright/test";

test("the Signet access page explains when Supabase is not configured", async ({ page }) => {
  await page.goto("/signet");
  await expect(page.getByRole("heading", { name: /your account/i })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Account service unavailable" })).toBeVisible();
  await expect(page.getByText(/configure the supabase project url and publishable key/i)).toBeVisible();
});

test("the legacy realm route redirects to Signet", async ({ page }) => {
  await page.goto("/realm");
  await expect(page).toHaveURL(/\/signet$/);
});

test("unauthenticated visitors are sent to Signet instead of the protected portal", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/signet$/);
  await expect(page.getByRole("heading", { name: /your account/i })).toBeVisible();
});

test("the old castle routes are removed", async ({ request }) => {
  expect((await request.get("/castle")).status()).toBe(404);
  expect((await request.get("/castle/locations/THIRD_IMPERIAL_SANCTUM")).status()).toBe(404);
});

test("the retired founder bootstrap endpoint is removed", async ({ request }) => {
  const response = await request.post("/api/bootstrap/emperor/register", {
    headers: {
      origin: "http://127.0.0.1:3174",
      "content-type": "application/json",
    },
    data: {
      signet: "NETHERWORLD DOMAIN EMPEROR",
      bootstrapKey: "not-the-founder-secret",
    },
  });
  expect(response.status()).toBe(404);
});

test("the founder bootstrap route does not exist", async ({ request }) => {
  const response = await request.get("/api/bootstrap/emperor/register");
  expect(response.status()).toBe(404);
});

test("the Signet access page fits a narrow mobile viewport without horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/signet");
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }));
  expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport);
});

test("the admin panel requires an authenticated admin session", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/signet(?:\?.*)?$/);
});
