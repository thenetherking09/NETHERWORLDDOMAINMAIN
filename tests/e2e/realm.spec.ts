import { expect, test } from "@playwright/test";

test("the Signet account access page explains when Supabase is not configured", async ({ page }) => {
  await page.goto("/realm");
  await expect(page.getByRole("heading", { name: /secure sign in/i })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Account service unavailable" })).toBeVisible();
  await expect(page.getByText(/configure the supabase project url and publishable key/i)).toBeVisible();
});

test("the old castle routes are removed", async ({ request }) => {
  expect((await request.get("/castle")).status()).toBe(404);
  expect((await request.get("/castle/locations/THIRD_IMPERIAL_SANCTUM")).status()).toBe(404);
});

test("the OGCODE-style portal shows its four entry points", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: /gallery/i })).toBeVisible();
  await expect(page.getByRole("link", { name: /oracle/i })).toBeVisible();
  await expect(page.getByRole("link", { name: /contacts/i })).toBeVisible();
  await expect(page.getByRole("link", { name: /telegram/i })).toBeVisible();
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

test("the Signet account page fits a narrow mobile viewport without horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/realm");
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }));
  expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport);
});

test("the admin panel requires an authenticated admin session", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\\/realm$/);
});
