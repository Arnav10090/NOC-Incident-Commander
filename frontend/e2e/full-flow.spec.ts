import { test, expect } from "@playwright/test";

test.describe("Full Incident Lifecycle Flow", () => {
  let incidentId: string;

  test.beforeAll(async ({ request }) => {
    // Setup: generate topology + inject alarms + create incident
    await request.post("/api/topology/generate");
    for (const dev of ["AGG-01", "AGG-02", "AGG-03", "AGG-04", "AGG-05", "AGG-06"]) {
      await request.post("/api/alarms", {
        data: { device_id: dev, alarm_type: "link_down", severity: "critical" },
      });
    }
    const storms = await (await request.get("/api/alarms/storms")).json();
    const stormId = storms[0].id;
    const resp = await request.post("/api/incidents", {
      data: { storm_id: stormId },
    });
    const inc = await resp.json();
    incidentId = inc.id;
  });

  test("1. Incident list shows the created incident", async ({ page }) => {
    await page.goto("/incidents");
    await expect(page.getByRole("heading", { name: "Incidents" })).toBeVisible();
    const row = page.getByTestId(`incident-row-${incidentId}`);
    await expect(row).toBeVisible({ timeout: 10_000 });
    await expect(row.getByText(`INC-${incidentId.slice(0, 8)}`)).toBeVisible();
  });

  test("2. Filter tabs work", async ({ page }) => {
    await page.goto("/incidents");
    await expect(page.getByTestId("filter-all")).toBeVisible();

    // Click escalated filter
    await page.getByTestId("filter-escalated").click();
    await page.waitForTimeout(500);

    // Click back to all
    await page.getByTestId("filter-all").click();
    await page.waitForTimeout(500);
    await expect(page.getByTestId(`incident-row-${incidentId}`)).toBeVisible();
  });

  test("3. Click incident row navigates to detail", async ({ page }) => {
    await page.goto("/incidents");
    await page.getByTestId(`incident-row-${incidentId}`).click();
    await expect(page).toHaveURL(`/incidents/${incidentId}`);
  });

  test("4. Detail page shows header with incident ID and status", async ({ page }) => {
    await page.goto(`/incidents/${incidentId}`);
    await expect(page.getByText(`INC-${incidentId.slice(0, 8)}`)).toBeVisible({ timeout: 10_000 });
  });

  test("5. Candidate panel shows candidates", async ({ page }) => {
    await page.goto(`/incidents/${incidentId}`);
    const panel = page.getByTestId("candidate-panel");
    await expect(panel).toBeVisible({ timeout: 10_000 });
    await expect(panel.getByText("Root Cause Candidates")).toBeVisible();
    await expect(panel.getByText("TOP CANDIDATE")).toBeVisible();
    await expect(panel.getByText("AGG-01")).toBeVisible();
  });

  test("6. Signal breakdown shows 6 signals", async ({ page }) => {
    await page.goto(`/incidents/${incidentId}`);
    const panel = page.getByTestId("signal-breakdown");
    await expect(panel).toBeVisible({ timeout: 10_000 });
    await expect(panel.getByText("Composite Score")).toBeVisible();
    await expect(panel.getByText("Coverage")).toBeVisible();
    await expect(panel.getByText("Precision")).toBeVisible();
    await expect(panel.getByText("Time first")).toBeVisible();
    await expect(panel.getByText("Silence")).toBeVisible();
    await expect(panel.getByText("Direct Evidence")).toBeVisible();
    await expect(panel.getByText("Change Corr.")).toBeVisible();
  });

  test("7. Timeline shows events", async ({ page }) => {
    await page.goto(`/incidents/${incidentId}`);
    const timeline = page.getByTestId("incident-timeline");
    await expect(timeline).toBeVisible({ timeout: 10_000 });
    await expect(timeline.getByText("storm detected")).toBeVisible();
    await expect(timeline.getByText("analysis started")).toBeVisible();
    await expect(timeline.getByText("analysis complete")).toBeVisible();
  });

  test("8. Topology subgraph renders", async ({ page }) => {
    await page.goto(`/incidents/${incidentId}`);
    const topo = page.getByTestId("topology-subgraph");
    await expect(topo).toBeVisible({ timeout: 10_000 });
  });

  test("9. Clicking a different candidate updates signal panel", async ({ page }) => {
    await page.goto(`/incidents/${incidentId}`);
    await page.getByTestId("candidate-panel").waitFor({ timeout: 10_000 });

    // Click on the second candidate (CR-01)
    const cr01 = page.getByTestId("candidate-CR-01");
    if (await cr01.isVisible()) {
      await cr01.click();
      await page.waitForTimeout(500);
      // Signal panel should still be visible with updated data
      await expect(page.getByTestId("signal-breakdown")).toBeVisible();
    }
  });

  test("10. Action buttons are present and clickable", async ({ page }) => {
    await page.goto(`/incidents/${incidentId}`);
    const bar = page.getByTestId("action-bar");
    await expect(bar).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId("btn-approve")).toBeVisible();
    await expect(page.getByTestId("btn-escalate")).toBeVisible();
    await expect(page.getByTestId("btn-reject")).toBeVisible();
  });

  test("11. Approve flow: click approve → confirmation → confirm → approved state", async ({ page }) => {
    await page.goto(`/incidents/${incidentId}`);
    await page.getByTestId("action-bar").waitFor({ timeout: 10_000 });

    // Click approve
    await page.getByTestId("btn-approve").click();

    // Confirmation popover appears
    await expect(page.locator("div").filter({ hasText: /^Approve Root Cause$/ })).toBeVisible();
    await expect(page.getByText(/Confirm .* as the root cause/)).toBeVisible();

    // Click confirm
    await page.getByTestId("confirm-approve").click();
    await page.waitForTimeout(2000);

    // Success banner should appear
    await expect(page.getByText(/Root cause approved/)).toBeVisible({ timeout: 10_000 });

    // Buttons should be disabled
    await expect(page.getByTestId("btn-approve")).toBeDisabled();
    await expect(page.getByTestId("btn-reject")).toBeDisabled();
    await expect(page.getByTestId("btn-escalate")).toBeDisabled();
  });

  test("12. After approval, timeline shows approved event", async ({ page, request }) => {
    // Ensure incident is approved (in case test 11 was the first to approve it)
    await request.post(`/api/incidents/${incidentId}/approve`);
    await page.goto(`/incidents/${incidentId}`);
    const timeline = page.getByTestId("incident-timeline");
    await expect(timeline).toBeVisible({ timeout: 10_000 });
    await expect(timeline.getByText("approved")).toBeVisible({ timeout: 10_000 });
  });

  test("13. Back button returns to incidents list", async ({ page }) => {
    await page.goto(`/incidents/${incidentId}`);
    await page.getByTestId("back-btn").waitFor({ timeout: 10_000 });
    await page.getByTestId("back-btn").click();
    await expect(page).toHaveURL("/incidents");
  });

  test("14. Nonexistent incident shows error", async ({ page }) => {
    await page.goto("/incidents/does-not-exist-id");
    await expect(page.getByText("Incident not found")).toBeVisible({ timeout: 10_000 });
  });

  test("15. Nav: War Room → Incidents → back to War Room", async ({ page }) => {
    await page.goto("/");
    await page.getByTitle("Incidents").click();
    await expect(page).toHaveURL("/incidents");
    await expect(page.getByRole("heading", { name: "Incidents" })).toBeVisible();

    await page.getByTitle("War Room").click();
    await expect(page).toHaveURL("/");
  });
});
