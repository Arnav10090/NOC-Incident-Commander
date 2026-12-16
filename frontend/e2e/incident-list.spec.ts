import { test, expect } from "@playwright/test";

test.describe("Incident List Page", () => {
  test("renders page title and filter tabs", async ({ page }) => {
    await page.goto("/incidents");
    await expect(page.getByRole("heading", { name: "Incidents" })).toBeVisible();
    await expect(page.getByTestId("filter-all")).toBeVisible();
    await expect(page.getByTestId("filter-escalated")).toBeVisible();
    await expect(page.getByTestId("filter-approved")).toBeVisible();
    await expect(page.getByTestId("filter-rejected")).toBeVisible();
  });

  test("shows table headers", async ({ page }) => {
    await page.goto("/incidents");
    await expect(page.getByText("INCIDENT ID")).toBeVisible();
    await expect(page.getByText("STATUS")).toBeVisible();
    await expect(page.getByText("TOP CANDIDATE")).toBeVisible();
    await expect(page.getByText("SCORE")).toBeVisible();
  });

  test("navigates from War Room to Incidents via nav", async ({ page }) => {
    await page.goto("/");
    await page.getByTitle("Incidents").click();
    await expect(page).toHaveURL("/incidents");
    await expect(page.getByRole("heading", { name: "Incidents" })).toBeVisible();
  });
});
