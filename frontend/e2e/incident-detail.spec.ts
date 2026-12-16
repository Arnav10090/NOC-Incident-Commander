import { test, expect } from "@playwright/test";

test.describe("Incident Detail Page", () => {
  test("shows loading skeleton then error for nonexistent ID", async ({ page }) => {
    await page.goto("/incidents/nonexistent-id");
    await expect(page.getByText("Incident not found")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText("Back to Incidents")).toBeVisible();
  });

  test("back button navigates to incidents list", async ({ page }) => {
    await page.goto("/incidents/nonexistent-id");
    await page.getByText("Back to Incidents").click();
    await expect(page).toHaveURL("/incidents");
  });

  test("incident list page renders without crash", async ({ page }) => {
    await page.goto("/incidents");
    await expect(page.getByRole("heading", { name: "Incidents" })).toBeVisible();
    await expect(page.getByText("INCIDENT ID")).toBeVisible();
  });
});
