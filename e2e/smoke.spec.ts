import { test, expect } from "@playwright/test";

test("marketing home loads with a clear entry point", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/Pocket Wardrobe|Garderobe/i);
  await expect(page.getByRole("link", { name: /sign in|get started|try/i }).first()).toBeVisible();
});

test("sign-in page exposes an understandable authentication form", async ({ page }) => {
  await page.goto("/sign-in");
  await expect(page.getByPlaceholder("you@example.com").first()).toBeVisible();
  await expect(page.getByRole("button", { name: /sign in|continue/i })).toBeVisible();
});

test("a failed sign-in link explains itself", async ({ page }) => {
  await page.goto("/sign-in?error=link_expired");
  await expect(page.getByText("That link has expired or was already used", { exact: false })).toBeVisible();
});

test("forgot your password opens the reset form and keeps the requested page", async ({ page }) => {
  await page.goto("/sign-in?next=%2Foutfits");
  await page.getByRole("link", { name: "Forgot your password?" }).click();
  await expect(page.getByRole("button", { name: "Email password reset link" })).toBeVisible();
  await expect(page).toHaveURL(/mode=reset.*next=%2Foutfits/);
});

test("an unsafe return path is dropped", async ({ page }) => {
  await page.goto("/sign-in?next=%2F%2Fevil.com");
  await expect(page.locator('input[name="next"]').first()).toHaveValue("");
});

test("signed-out onboarding goes to sign-in", async ({ page }) => {
  await page.goto("/onboarding");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fonboarding/);
});

test("protected wardrobe entry does not expose private data to signed-out users", async ({ page }) => {
  await page.goto("/wardrobe");
  await expect(page.getByRole("link", { name: /^sign in$/i }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "sign in to see this page" })).toBeVisible();
  await expect(page.getByRole("main").getByRole("img")).toHaveCount(0);
});

test("signed-out users cannot enqueue private photo processing", async ({ request }) => {
  const response = await request.post("/api/pipeline/batch", {
    multipart: { photos: { name: "coat.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not-an-image") } }
  });

  expect(response.status()).toBe(401);
  await expect(response.json()).resolves.toMatchObject({ error: "Unauthorized." });
});
