import { expect, test } from "@playwright/test";

test("parent can open children and request screens after login", async ({ page }) => {
  const email = `parent.ui.${Date.now()}@example.com`;
  await page.goto("/register");
  await page.getByLabel("Full name").fill("UI Parent");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("ParentPass1");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/parent/);
  await page.getByRole("link", { name: "My Children" }).click();
  await expect(page.getByRole("heading", { name: "My Children" })).toBeVisible();
  await page.getByLabel("Full name").fill("UI Student");
  await page.getByRole("button", { name: "Add student" }).click();
  await expect(page.getByRole("heading", { name: "UI Student" })).toBeVisible();
  await page.getByRole("button", { name: "Logout" }).click();
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("ParentPass1");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/parent/);
  await page.getByRole("link", { name: "Class Schedule" }).click();
  await expect(page.getByRole("heading", { name: "Class Schedule" })).toBeVisible();
});

test("login form stays on the page when credentials are missing", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Enter a valid email address.")).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});
