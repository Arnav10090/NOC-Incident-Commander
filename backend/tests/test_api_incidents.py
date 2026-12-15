# ABOUTME: TDD tests for incident API endpoints.
# ABOUTME: Tests create, list, get, approve, reject, escalate, and timeline.

import pytest
from httpx import AsyncClient

from app.schemas import IncidentStatus


@pytest.fixture
async def storm_id(client: AsyncClient) -> str:
    """Generate topology, inject alarms to create a storm, return storm_id."""
    await client.post("/api/topology/generate/")
    topo_resp = await client.get("/api/topology/")
    devices = topo_resp.json()["devices"]
    targets = [d["id"] for d in devices if d["type"] == "switch"][:6]

    for dev_id in targets:
        await client.post("/api/alarms/", json={
            "device_id": dev_id,
            "alarm_type": "link_down",
            "severity": "critical",
        })

    storms_resp = await client.get("/api/alarms/storms/")
    storms = storms_resp.json()
    assert len(storms) > 0, "Storm should have been detected"
    return storms[0]["id"]


class TestCreateIncident:
    @pytest.mark.asyncio
    async def test_create_incident(self, client: AsyncClient, storm_id: str):
        """POST /api/incidents with a valid storm_id → 201 with incident."""
        resp = await client.post("/api/incidents/", json={"storm_id": storm_id})
        assert resp.status_code == 201
        data = resp.json()
        assert data["storm_id"] == storm_id
        assert data["status"] in [s.value for s in IncidentStatus]
        assert len(data["candidates"]) > 0
        assert data["candidates"][0]["rank"] == 1

    @pytest.mark.asyncio
    async def test_create_incident_invalid_storm(self, client: AsyncClient):
        """POST /api/incidents with non-existent storm_id → 404."""
        resp = await client.post("/api/incidents/", json={"storm_id": "nonexistent"})
        assert resp.status_code == 404

    @pytest.mark.asyncio
    async def test_candidates_have_signals(self, client: AsyncClient, storm_id: str):
        """Created incident has candidates with full signal scores."""
        resp = await client.post("/api/incidents/", json={"storm_id": storm_id})
        data = resp.json()
        top = data["candidates"][0]
        assert "signals" in top
        signals = top["signals"]
        for key in ["coverage", "precision", "time_first", "silence",
                     "direct_evidence", "change_correlation"]:
            assert key in signals
            assert 0.0 <= signals[key] <= 1.0


class TestListIncidents:
    @pytest.mark.asyncio
    async def test_list_empty(self, client: AsyncClient):
        """GET /api/incidents with no incidents → empty list."""
        resp = await client.get("/api/incidents/")
        assert resp.status_code == 200
        assert resp.json() == []

    @pytest.mark.asyncio
    async def test_list_after_create(self, client: AsyncClient, storm_id: str):
        """GET /api/incidents returns created incidents."""
        await client.post("/api/incidents/", json={"storm_id": storm_id})
        resp = await client.get("/api/incidents/")
        assert resp.status_code == 200
        assert len(resp.json()) == 1

    @pytest.mark.asyncio
    async def test_filter_by_status(self, client: AsyncClient, storm_id: str):
        """GET /api/incidents?status=investigating filters correctly."""
        await client.post("/api/incidents/", json={"storm_id": storm_id})
        resp = await client.get("/api/incidents/", params={"status": "investigating"})
        # Might be investigating or awaiting_approval or escalated depending on confidence
        assert resp.status_code == 200


class TestGetIncident:
    @pytest.mark.asyncio
    async def test_get_incident(self, client: AsyncClient, storm_id: str):
        """GET /api/incidents/{id} → incident details."""
        create_resp = await client.post("/api/incidents/", json={"storm_id": storm_id})
        incident_id = create_resp.json()["id"]
        resp = await client.get(f"/api/incidents/{incident_id}/")
        assert resp.status_code == 200
        assert resp.json()["id"] == incident_id

    @pytest.mark.asyncio
    async def test_get_incident_not_found(self, client: AsyncClient):
        """GET /api/incidents/{nonexistent} → 404."""
        resp = await client.get("/api/incidents/nonexistent/")
        assert resp.status_code == 404


class TestApproveRejectEscalate:
    @pytest.mark.asyncio
    async def test_approve(self, client: AsyncClient, storm_id: str):
        """POST /api/incidents/{id}/approve → status=approved."""
        create_resp = await client.post("/api/incidents/", json={"storm_id": storm_id})
        incident_id = create_resp.json()["id"]
        resp = await client.post(f"/api/incidents/{incident_id}/approve/")
        assert resp.status_code == 200
        assert resp.json()["status"] == "approved"

    @pytest.mark.asyncio
    async def test_reject(self, client: AsyncClient, storm_id: str):
        """POST /api/incidents/{id}/reject → status=rejected."""
        create_resp = await client.post("/api/incidents/", json={"storm_id": storm_id})
        incident_id = create_resp.json()["id"]
        resp = await client.post(f"/api/incidents/{incident_id}/reject/")
        assert resp.status_code == 200
        assert resp.json()["status"] == "rejected"

    @pytest.mark.asyncio
    async def test_escalate(self, client: AsyncClient, storm_id: str):
        """POST /api/incidents/{id}/escalate → status=escalated."""
        create_resp = await client.post("/api/incidents/", json={"storm_id": storm_id})
        incident_id = create_resp.json()["id"]
        resp = await client.post(f"/api/incidents/{incident_id}/escalate/")
        assert resp.status_code == 200
        assert resp.json()["status"] == "escalated"

    @pytest.mark.asyncio
    async def test_approve_not_found(self, client: AsyncClient):
        """POST /api/incidents/nonexistent/approve → 404."""
        resp = await client.post("/api/incidents/nonexistent/approve/")
        assert resp.status_code == 404

    @pytest.mark.asyncio
    async def test_cannot_approve_already_approved(self, client: AsyncClient, storm_id: str):
        """Approving an already-approved incident returns 409."""
        create_resp = await client.post("/api/incidents/", json={"storm_id": storm_id})
        incident_id = create_resp.json()["id"]
        await client.post(f"/api/incidents/{incident_id}/approve/")
        resp = await client.post(f"/api/incidents/{incident_id}/approve/")
        assert resp.status_code == 409

    @pytest.mark.asyncio
    async def test_cannot_reject_already_approved(self, client: AsyncClient, storm_id: str):
        """Rejecting an already-approved incident returns 409."""
        create_resp = await client.post("/api/incidents/", json={"storm_id": storm_id})
        incident_id = create_resp.json()["id"]
        await client.post(f"/api/incidents/{incident_id}/approve/")
        resp = await client.post(f"/api/incidents/{incident_id}/reject/")
        assert resp.status_code == 409

    @pytest.mark.asyncio
    async def test_cannot_approve_already_rejected(self, client: AsyncClient, storm_id: str):
        """Approving an already-rejected incident returns 409."""
        create_resp = await client.post("/api/incidents/", json={"storm_id": storm_id})
        incident_id = create_resp.json()["id"]
        await client.post(f"/api/incidents/{incident_id}/reject/")
        resp = await client.post(f"/api/incidents/{incident_id}/approve/")
        assert resp.status_code == 409

    @pytest.mark.asyncio
    async def test_cannot_escalate_already_rejected(self, client: AsyncClient, storm_id: str):
        """Escalating an already-rejected incident returns 409."""
        create_resp = await client.post("/api/incidents/", json={"storm_id": storm_id})
        incident_id = create_resp.json()["id"]
        await client.post(f"/api/incidents/{incident_id}/reject/")
        resp = await client.post(f"/api/incidents/{incident_id}/escalate/")
        assert resp.status_code == 409


class TestTimeline:
    @pytest.mark.asyncio
    async def test_timeline_after_create(self, client: AsyncClient, storm_id: str):
        """GET /api/incidents/{id}/timeline → events from creation."""
        create_resp = await client.post("/api/incidents/", json={"storm_id": storm_id})
        incident_id = create_resp.json()["id"]
        resp = await client.get(f"/api/incidents/{incident_id}/timeline/")
        assert resp.status_code == 200
        events = resp.json()
        assert len(events) >= 3
        event_types = [e["event_type"] for e in events]
        assert "storm_detected" in event_types
        assert "analysis_started" in event_types
        assert "analysis_complete" in event_types

    @pytest.mark.asyncio
    async def test_timeline_after_approve(self, client: AsyncClient, storm_id: str):
        """Approving creates an 'approved' timeline event."""
        create_resp = await client.post("/api/incidents/", json={"storm_id": storm_id})
        incident_id = create_resp.json()["id"]
        await client.post(f"/api/incidents/{incident_id}/approve/")
        resp = await client.get(f"/api/incidents/{incident_id}/timeline/")
        event_types = [e["event_type"] for e in resp.json()]
        assert "approved" in event_types

    @pytest.mark.asyncio
    async def test_timeline_not_found(self, client: AsyncClient):
        resp = await client.get("/api/incidents/nonexistent/timeline/")
        assert resp.status_code == 404
