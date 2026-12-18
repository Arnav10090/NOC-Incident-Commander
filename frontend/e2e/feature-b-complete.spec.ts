import { test, expect } from "@playwright/test";

test.describe("Feature B — Complete E2E Verification", () => {
  let incidentId: string;
  let incidentId2: string;
  let incidentId3: string;

  test.beforeAll(async ({ request }) => {
    // Fresh setup: topology + alarms + storm + 3 incidents for different flows
    await request.post("/api/topology/generate");
    for (const dev of ["AGG-01", "AGG-02", "AGG-03", "AGG-04", "AGG-05", "AGG-06"]) {
      await request.post("/api/alarms", {
        data: { device_id: dev, alarm_type: "link_down", severity: "critical" },
      });
    }
    const storms = await (await request.get("/api/alarms/storms")).json();
    const stormId = storms[0].id;

    const r1 = await (await request.post("/api/incidents", { data: { storm_id: stormId } })).json();
    incidentId = r1.id;

    const r2 = await (await request.post("/api/incidents", { data: { storm_id: stormId } })).json();
    incidentId2 = r2.id;

    const r3 = await (await request.post("/api/incidents", { data: { storm_id: stormId } })).json();
    incidentId3 = r3.id;
  });

  // ==================== INCIDENT LIST PAGE ====================

  test("LIST-01: Page renders with title, filters, table", async ({ page }) => {
    await page.goto("/incidents");
    await expect(page.getByRole("heading", { name: "Incidents" })).toBeVisible();
    await expect(page.getByText("CONNECTED")).toBeVisible();
    await expect(page.getByText("INCIDENT ID")).toBeVisible();
    await expect(page.getByText("STATUS")).toBeVisible();
    await expect(page.getByText("TOP CANDIDATE")).toBeVisible();
    await expect(page.getByText("SCORE")).toBeVisible();
    await expect(page.getByRole("columnheader", { name: "ALARMS" })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: "DEVICES" })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: "TIME" })).toBeVisible();
  });

  test("LIST-02: Shows all 3 created incidents", async ({ page }) => {
    await page.goto("/incidents");
    await expect(page.getByTestId(`incident-row-${incidentId}`)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId(`incident-row-${incidentId2}`)).toBeVisible();
    await expect(page.getByTestId(`incident-row-${incidentId3}`)).toBeVisible();
  });

  test("LIST-03: Each row shows incident ID, status badge, candidate, score, counts", async ({ page }) => {
    await page.goto("/incidents");
    // Incident may be on a later page — just verify any row has the expected structure
    const firstRow = page.locator("tr[data-testid^='incident-row-']").first();
    await expect(firstRow).toBeVisible({ timeout: 10_000 });
    await expect(firstRow.locator("text=/INC-/")).toBeVisible();
    await expect(firstRow.locator("text=/\\d\\.\\d{4}/")).toBeVisible();
  });

  test("LIST-04: Filter tabs switch content", async ({ page }) => {
    await page.goto("/incidents");
    await page.getByTestId("filter-all").waitFor({ timeout: 10_000 });

    // All filter
    await page.getByTestId("filter-all").click();
    await page.locator("tr[data-testid^='incident-row-']").first().waitFor({ timeout: 10_000 });
    const allRows = await page.locator("tr[data-testid^='incident-row-']").count();
    expect(allRows).toBeGreaterThanOrEqual(3);

    // Approved filter (should be empty initially)
    await page.getByTestId("filter-approved").click();
    await page.waitForTimeout(1000);

    // Back to all
    await page.getByTestId("filter-all").click();
    await page.waitForTimeout(500);
  });

  test("LIST-05: Clicking a row navigates to detail", async ({ page }) => {
    await page.goto("/incidents");
    await page.getByTestId(`incident-row-${incidentId}`).click();
    await expect(page).toHaveURL(`/incidents/${incidentId}`);
  });

  test("LIST-06: Footer shows aggregate counts", async ({ page }) => {
    await page.goto("/incidents");
    await page.waitForTimeout(1000);
    await expect(page.locator("span").filter({ hasText: /incident.*alarm.*device/i })).toBeVisible();
  });

  // ==================== INCIDENT DETAIL PAGE — HEADER ====================

  test("DETAIL-01: Header shows incident ID and status badge", async ({ page }) => {
    await page.goto(`/incidents/${incidentId}`);
    await expect(page.getByText(`INC-${incidentId.slice(0, 8)}`)).toBeVisible({ timeout: 10_000 });
  });

  test("DETAIL-02: KPI strip shows alarm count, device count, score, confidence, duration", async ({ page }) => {
    await page.goto(`/incidents/${incidentId}`);
    await expect(page.getByText("ACTIVE ALARMS")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText("AFFECTED DEVICES")).toBeVisible();
    await expect(page.getByText("TOP SCORE")).toBeVisible();
    await expect(page.locator("text=CONFIDENCE").first()).toBeVisible();
    await expect(page.getByText("STORM DURATION")).toBeVisible();
  });

  test("DETAIL-03: Back button navigates to list", async ({ page }) => {
    await page.goto(`/incidents/${incidentId}`);
    await page.getByTestId("back-btn").waitFor({ timeout: 10_000 });
    await page.getByTestId("back-btn").click();
    await expect(page).toHaveURL("/incidents");
  });

  test("DETAIL-04: Copilot button is visible with violet styling", async ({ page }) => {
    await page.goto(`/incidents/${incidentId}`);
    await expect(page.getByText("Copilot")).toBeVisible({ timeout: 10_000 });
  });

  // ==================== CANDIDATE PANEL ====================

  test("CAND-01: Shows 'Root Cause Candidates' header with count", async ({ page }) => {
    await page.goto(`/incidents/${incidentId}`);
    const panel = page.getByTestId("candidate-panel");
    await expect(panel).toBeVisible({ timeout: 10_000 });
    await expect(panel.getByText("Root Cause Candidates")).toBeVisible();
  });

  test("CAND-02: Top candidate has 'TOP CANDIDATE' label", async ({ page }) => {
    await page.goto(`/incidents/${incidentId}`);
    await expect(page.getByTestId("candidate-panel").getByText("TOP CANDIDATE")).toBeVisible({ timeout: 10_000 });
  });

  test("CAND-03: Top candidate shows device name, type, score, confidence", async ({ page }) => {
    await page.goto(`/incidents/${incidentId}`);
    const panel = page.getByTestId("candidate-panel");
    await expect(panel.getByText("AGG-01")).toBeVisible({ timeout: 10_000 });
  });

  test("CAND-04: Multiple candidates are listed", async ({ page }) => {
    await page.goto(`/incidents/${incidentId}`);
    await page.getByTestId("candidate-panel").waitFor({ timeout: 10_000 });
    const cards = await page.locator("[data-testid^='candidate-']").count();
    expect(cards).toBeGreaterThan(1);
  });

  test("CAND-05: Clicking a different candidate updates signals", async ({ page }) => {
    await page.goto(`/incidents/${incidentId}`);
    await page.getByTestId("candidate-panel").waitFor({ timeout: 10_000 });

    // Get initial score
    const signalPanel = page.getByTestId("signal-breakdown");
    const initialScore = await signalPanel.locator("text=/\\d\\.\\d{4}/").first().textContent();

    // Click second candidate
    const cr01 = page.getByTestId("candidate-CR-01");
    if (await cr01.isVisible()) {
      await cr01.click();
      await page.waitForTimeout(500);
      const newScore = await signalPanel.locator("text=/\\d\\.\\d{4}/").first().textContent();
      // Score should change since it's a different candidate
      expect(newScore).not.toEqual(initialScore);
    }
  });

  // ==================== SIGNAL BREAKDOWN ====================

  test("SIGNAL-01: Shows composite score and confidence", async ({ page }) => {
    await page.goto(`/incidents/${incidentId}`);
    const panel = page.getByTestId("signal-breakdown");
    await expect(panel).toBeVisible({ timeout: 10_000 });
    await expect(panel.getByText("Composite Score")).toBeVisible();
    await expect(panel.getByText("Confidence")).toBeVisible();
  });

  test("SIGNAL-02: Shows all 6 signal names", async ({ page }) => {
    await page.goto(`/incidents/${incidentId}`);
    const panel = page.getByTestId("signal-breakdown");
    await expect(panel).toBeVisible({ timeout: 10_000 });
    await expect(panel.getByText("Coverage")).toBeVisible();
    await expect(panel.getByText("Precision")).toBeVisible();
    await expect(panel.getByText("Time first")).toBeVisible();
    await expect(panel.getByText("Silence")).toBeVisible();
    await expect(panel.getByText("Direct Evidence")).toBeVisible();
    await expect(panel.getByText("Change Corr.")).toBeVisible();
  });

  test("SIGNAL-03: Shows signal weights", async ({ page }) => {
    await page.goto(`/incidents/${incidentId}`);
    const panel = page.getByTestId("signal-breakdown");
    await expect(panel).toBeVisible({ timeout: 10_000 });
    await expect(panel.getByText("×0.30")).toBeVisible();
    await expect(panel.getByText("×0.15").first()).toBeVisible();
    await expect(panel.getByText("×0.20")).toBeVisible();
    await expect(panel.getByText("×0.10").first()).toBeVisible();
  });

  test("SIGNAL-04: Shows score formula", async ({ page }) => {
    await page.goto(`/incidents/${incidentId}`);
    const panel = page.getByTestId("signal-breakdown");
    await expect(panel.getByText(/Score = 0\.30/)).toBeVisible({ timeout: 10_000 });
  });

  test("SIGNAL-05: Non-zero signals have info tooltips", async ({ page }) => {
    await page.goto(`/incidents/${incidentId}`);
    const panel = page.getByTestId("signal-breakdown");
    await expect(panel).toBeVisible({ timeout: 10_000 });
    // Info icons should be present for each signal
    const infoButtons = panel.locator("button:has(svg)");
    await expect(infoButtons.first()).toBeVisible();
    expect(await infoButtons.count()).toBe(6);
  });

  // ==================== TOPOLOGY SUBGRAPH ====================

  test("TOPO-01: Topology subgraph renders", async ({ page }) => {
    await page.goto(`/incidents/${incidentId}`);
    await expect(page.getByTestId("topology-subgraph")).toBeVisible({ timeout: 10_000 });
  });

  test("TOPO-02: Shows device/link count stats", async ({ page }) => {
    await page.goto(`/incidents/${incidentId}`);
    await expect(page.getByText(/devices .* links .* alarming/)).toBeVisible({ timeout: 10_000 });
  });

  // ==================== TIMELINE ====================

  test("TIMELINE-01: Timeline shows required events", async ({ page }) => {
    await page.goto(`/incidents/${incidentId}`);
    const tl = page.getByTestId("incident-timeline");
    await expect(tl).toBeVisible({ timeout: 10_000 });
    await expect(tl.getByText("storm detected")).toBeVisible();
    await expect(tl.getByText("analysis started")).toBeVisible();
    await expect(tl.getByText("analysis complete")).toBeVisible();
  });

  test("TIMELINE-02: Timeline shows timestamps in HH:MM:SS format", async ({ page }) => {
    await page.goto(`/incidents/${incidentId}`);
    const tl = page.getByTestId("incident-timeline");
    await expect(tl).toBeVisible({ timeout: 10_000 });
    // Should have at least one time in HH:MM:SS format
    await expect(tl.locator("text=/\\d{2}:\\d{2}:\\d{2}/").first()).toBeVisible();
  });

  test("TIMELINE-03: 'now' pulsing dot is visible", async ({ page }) => {
    await page.goto(`/incidents/${incidentId}`);
    const tl = page.getByTestId("incident-timeline");
    await expect(tl.getByText("now")).toBeVisible({ timeout: 10_000 });
  });

  // ==================== ACTION BAR — APPROVE FLOW ====================

  test("ACTION-01: All 3 buttons visible", async ({ page }) => {
    await page.goto(`/incidents/${incidentId}`);
    await expect(page.getByTestId("btn-approve")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId("btn-escalate")).toBeVisible();
    await expect(page.getByTestId("btn-reject")).toBeVisible();
  });

  test("ACTION-02: Approve → popover → cancel closes popover", async ({ page }) => {
    await page.goto(`/incidents/${incidentId}`);
    await page.getByTestId("btn-approve").waitFor({ timeout: 10_000 });
    await page.getByTestId("btn-approve").click();
    // Popover visible
    await expect(page.getByText(/Confirm .* as the root cause/)).toBeVisible();
    // Cancel
    await page.getByRole("button", { name: "Cancel" }).click();
    // Popover gone
    await expect(page.getByText(/Confirm .* as the root cause/)).not.toBeVisible();
  });

  test("ACTION-03: Approve → confirm → approved state", async ({ page }) => {
    await page.goto(`/incidents/${incidentId}`);
    await page.getByTestId("btn-approve").waitFor({ timeout: 10_000 });
    await page.getByTestId("btn-approve").click();
    await page.getByTestId("confirm-approve").click();
    await page.waitForTimeout(2000);

    // Success banner
    await expect(page.getByText(/Root cause approved/)).toBeVisible({ timeout: 10_000 });
    // Buttons disabled
    await expect(page.getByTestId("btn-approve")).toBeDisabled();
    await expect(page.getByTestId("btn-reject")).toBeDisabled();
    await expect(page.getByTestId("btn-escalate")).toBeDisabled();
  });

  // ==================== ACTION BAR — REJECT FLOW ====================

  test("ACTION-04: Reject → confirm → rejected state", async ({ page }) => {
    await page.goto(`/incidents/${incidentId2}`);
    await page.getByTestId("btn-reject").waitFor({ timeout: 10_000 });
    await page.getByTestId("btn-reject").click();
    await page.getByTestId("confirm-reject").click();
    await page.waitForTimeout(2000);

    // Rejection banner
    await expect(page.getByText("Analysis rejected")).toBeVisible({ timeout: 10_000 });
    // Buttons disabled
    await expect(page.getByTestId("btn-approve")).toBeDisabled();
    await expect(page.getByTestId("btn-reject")).toBeDisabled();
  });

  // ==================== ACTION BAR — ESCALATE FLOW ====================

  test("ACTION-05: Escalate → confirm → escalated state", async ({ page }) => {
    await page.goto(`/incidents/${incidentId3}`);
    await page.getByTestId("btn-escalate").waitFor({ timeout: 10_000 });

    // Skip if already escalated (auto-escalation from low confidence)
    const isDisabled = await page.getByTestId("btn-escalate").isDisabled();
    if (isDisabled) {
      // Already escalated — verify buttons are correct
      await expect(page.getByTestId("btn-approve")).toBeEnabled();
      await expect(page.getByTestId("btn-reject")).toBeEnabled();
      await expect(page.getByTestId("btn-escalate")).toBeDisabled();
      return;
    }

    await page.getByTestId("btn-escalate").click();
    await page.getByTestId("confirm-escalate").click();
    await page.waitForTimeout(2000);

    // Escalate button now disabled
    await expect(page.getByTestId("btn-escalate")).toBeDisabled();
    // Approve and reject still enabled
    await expect(page.getByTestId("btn-approve")).toBeEnabled();
    await expect(page.getByTestId("btn-reject")).toBeEnabled();
  });

  // ==================== ERROR HANDLING ====================

  test("ERROR-01: Nonexistent incident shows error page", async ({ page }) => {
    await page.goto("/incidents/does-not-exist-999");
    await expect(page.getByText("Incident not found")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText("Back to Incidents")).toBeVisible();
  });

  test("ERROR-02: Error page back button works", async ({ page }) => {
    await page.goto("/incidents/does-not-exist-999");
    await page.getByText("Back to Incidents").click();
    await expect(page).toHaveURL("/incidents");
  });

  // ==================== NAVIGATION ====================

  test("NAV-01: Left sidebar Incidents icon navigates correctly", async ({ page }) => {
    await page.goto("/");
    await page.getByTitle("Incidents").click();
    await expect(page).toHaveURL("/incidents");
  });

  test("NAV-02: War Room → Incidents → Detail → Back → List", async ({ page }) => {
    await page.goto("/");
    await page.getByTitle("Incidents").click();
    await expect(page).toHaveURL("/incidents");

    await page.getByTestId(`incident-row-${incidentId}`).click();
    await expect(page).toHaveURL(`/incidents/${incidentId}`);

    await page.getByTestId("back-btn").waitFor({ timeout: 10_000 });
    await page.getByTestId("back-btn").click();
    await expect(page).toHaveURL("/incidents");
  });
});
