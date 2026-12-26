import { expect, test } from "@playwright/test";

test("public homepage and key pages render", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Find the Right Teacher for Your Child." })).toBeVisible();
  await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "How It Works" }).click();
  await expect(page.getByRole("heading", { name: "How It Works" })).toBeVisible();
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Login" })).toBeVisible();
  await page.goto("/register");
  await expect(page.getByText("Administrator accounts cannot be registered publicly.")).toBeVisible();
});

test("unauthenticated users cannot open dashboards", async ({ page }) => {
  await page.goto("/parent");
  await expect(page).toHaveURL(/login/);
  await page.goto("/teacher");
  await expect(page).toHaveURL(/login/);
  await page.goto("/admin");
  await expect(page).toHaveURL(/login/);
});
