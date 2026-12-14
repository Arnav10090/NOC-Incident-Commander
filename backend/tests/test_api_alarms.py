# ABOUTME: Integration tests for alarm API and metrics endpoints.
# ABOUTME: Tests alarm CRUD, storm listing, severity filtering, and dashboard metrics.

import pytest
from httpx import AsyncClient


async def _generate_topology(client: AsyncClient):
    """Generate topology so alarm device references are valid."""
    await client.post("/api/topology/generate")


async def _create_alarm(client: AsyncClient, device_id: str = "CR-01",
                         alarm_type: str = "link_down",
                         severity: str = "critical") -> dict:
    response = await client.post("/api/alarms", json={
        "device_id": device_id,
        "alarm_type": alarm_type,
        "severity": severity,
        "description": f"Test alarm on {device_id}",
    })
    return response


class TestAlarmsAPI:
    async def test_create_alarm(self, client: AsyncClient):
        await _generate_topology(client)
        response = await _create_alarm(client)
        assert response.status_code == 201
        data = response.json()
        assert data["device_id"] == "CR-01"
        assert data["alarm_type"] == "link_down"
        assert data["severity"] == "critical"
        assert data["cleared"] is False

    async def test_create_alarm_dedup(self, client: AsyncClient):
        await _generate_topology(client)
        first = await _create_alarm(client)
        assert first.status_code == 201

        second = await _create_alarm(client)
        assert second.status_code == 200

    async def test_list_alarms(self, client: AsyncClient):
        await _generate_topology(client)
        await _create_alarm(client)
        response = await client.get("/api/alarms")
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)
        assert len(data) >= 1

    async def test_filter_by_severity(self, client: AsyncClient):
        await _generate_topology(client)
        await _create_alarm(client, severity="critical")
        await _create_alarm(client, alarm_type="high_cpu", severity="major")

        response = await client.get("/api/alarms?severity=critical")
        assert response.status_code == 200
        data = response.json()
        for alarm in data:
            assert alarm["severity"] == "critical"

    async def test_filter_by_device_id(self, client: AsyncClient):
        await _generate_topology(client)
        await _create_alarm(client, device_id="CR-01")
        await _create_alarm(client, device_id="CR-02", alarm_type="high_cpu")

        response = await client.get("/api/alarms?device_id=CR-01")
        assert response.status_code == 200
        data = response.json()
        for alarm in data:
            assert alarm["device_id"] == "CR-01"

    async def test_clear_alarm(self, client: AsyncClient):
        await _generate_topology(client)
        create_resp = await _create_alarm(client)
        alarm_id = create_resp.json()["id"]

        response = await client.post(f"/api/alarms/{alarm_id}/clear")
        assert response.status_code == 200
        data = response.json()
        assert data["cleared"] is True

    async def test_clear_alarm_not_found(self, client: AsyncClient):
        response = await client.post("/api/alarms/nonexistent/clear")
        assert response.status_code == 404

    async def test_list_storms_empty(self, client: AsyncClient):
        response = await client.get("/api/alarms/storms")
        assert response.status_code == 200
        assert response.json() == []

    async def test_get_storm_not_found(self, client: AsyncClient):
        response = await client.get("/api/alarms/storms/nonexistent")
        assert response.status_code == 404


class TestDashboardMetrics:
    async def test_dashboard_metrics_empty(self, client: AsyncClient):
        response = await client.get("/api/metrics/dashboard")
        assert response.status_code == 200
        data = response.json()
        assert data["active_storms"] == 0
        assert data["total_alarms"] == 0
        assert data["affected_devices"] == 0
        assert data["alarm_rate"] == 0.0
        assert isinstance(data["alarm_rate_history"], list)
        assert data["mean_duration_seconds"] == 0

    async def test_dashboard_metrics_with_alarms(self, client: AsyncClient):
        await _generate_topology(client)
        await _create_alarm(client, device_id="CR-01")
        await _create_alarm(client, device_id="CR-02", alarm_type="high_cpu")

        response = await client.get("/api/metrics/dashboard")
        assert response.status_code == 200
        data = response.json()
        assert data["total_alarms"] >= 2
        assert data["affected_devices"] >= 2
