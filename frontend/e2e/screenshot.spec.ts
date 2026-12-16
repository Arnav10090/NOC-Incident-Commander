import { test } from "@playwright/test";

test.describe("UI Screenshots", () => {
  let incidentId: string;

  test.beforeAll(async ({ request }) => {
    await request.post("/api/topology/generate");
    for (const dev of ["AGG-01", "AGG-02", "AGG-03", "AGG-04", "AGG-05", "AGG-06"]) {
      await request.post("/api/alarms", {
        data: { device_id: dev, alarm_type: "link_down", severity: "critical" },
      });
    }
    const storms = await (await request.get("/api/alarms/storms")).json();
    const r = await (await request.post("/api/incidents", { data: { storm_id: storms[0].id } })).json();
    incidentId = r.id;
  });

  test("Screenshot: Incidents List", async ({ page }) => {
    await page.goto("/incidents");
    await page.waitForTimeout(2000);
    await page.screenshot({ path: "screenshots/01-incident-list.png", fullPage: false });
  });

  test("Screenshot: Incident Detail", async ({ page }) => {
    await page.goto(`/incidents/${incidentId}`);
    await page.waitForTimeout(3000);
    await page.screenshot({ path: "screenshots/02-incident-detail.png", fullPage: false });
  });

  test("Screenshot: Approve Popover", async ({ page }) => {
    await page.goto(`/incidents/${incidentId}`);
    await page.waitForTimeout(2000);
    await page.getByTestId("btn-approve").click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: "screenshots/03-approve-popover.png", fullPage: false });
  });
});
