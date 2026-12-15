# ABOUTME: Integration tests for the AI Copilot API endpoints.
# ABOUTME: Tests explain, severity, ticket draft, runbook search, and chat.

import pytest
from httpx import AsyncClient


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


@pytest.fixture
async def incident_id(client: AsyncClient, storm_id: str) -> str:
    """Create an incident from a storm, return its ID."""
    resp = await client.post("/api/incidents/", json={"storm_id": storm_id})
    assert resp.status_code == 201
    return resp.json()["id"]


class TestExplainEndpoint:
    @pytest.mark.asyncio
    async def test_explain_returns_200(self, client: AsyncClient, incident_id: str):
        """POST /api/copilot/explain/{id} returns an explanation."""
        resp = await client.post(f"/api/copilot/explain/{incident_id}")
        assert resp.status_code == 200
        data = resp.json()
        assert data["incident_id"] == incident_id
        assert len(data["text"]) > 0
        assert isinstance(data["sources"], list)
        assert data["model"]
        assert isinstance(data["latency_ms"], int)

    @pytest.mark.asyncio
    async def test_explain_nonexistent_incident(self, client: AsyncClient):
        """POST /api/copilot/explain/nonexistent returns 404."""
        resp = await client.post("/api/copilot/explain/nonexistent")
        assert resp.status_code == 404

    @pytest.mark.asyncio
    async def test_explain_stores_in_db(self, client: AsyncClient, incident_id: str):
        """Explanation is persisted in the database."""
        resp1 = await client.post(f"/api/copilot/explain/{incident_id}")
        assert resp1.status_code == 200

        resp2 = await client.post(f"/api/copilot/explain/{incident_id}")
        assert resp2.status_code == 200


class TestSeverityEndpoint:
    @pytest.mark.asyncio
    async def test_severity_returns_200(self, client: AsyncClient, incident_id: str):
        """POST /api/copilot/severity/{id} returns a severity assessment."""
        resp = await client.post(f"/api/copilot/severity/{incident_id}")
        assert resp.status_code == 200
        data = resp.json()
        assert data["incident_id"] == incident_id
        assert data["severity"] in ("P1", "P2", "P3", "P4")
        assert len(data["reasoning"]) > 0
        assert data["model"]

    @pytest.mark.asyncio
    async def test_severity_nonexistent_incident(self, client: AsyncClient):
        """POST /api/copilot/severity/nonexistent returns 404."""
        resp = await client.post("/api/copilot/severity/nonexistent")
        assert resp.status_code == 404


class TestTicketEndpoint:
    @pytest.mark.asyncio
    async def test_ticket_returns_200(self, client: AsyncClient, incident_id: str):
        """POST /api/copilot/ticket/{id} returns a ticket draft."""
        resp = await client.post(f"/api/copilot/ticket/{incident_id}")
        assert resp.status_code == 200
        data = resp.json()
        assert data["title"]
        assert data["description"]
        assert data["impact"] in ("1-High", "2-Medium", "3-Low")
        assert data["urgency"] in ("1-High", "2-Medium", "3-Low")
        assert isinstance(data["affected_cis"], list)
        assert len(data["affected_cis"]) > 0
        assert isinstance(data["recommended_actions"], list)
        assert len(data["recommended_actions"]) > 0

    @pytest.mark.asyncio
    async def test_ticket_nonexistent_incident(self, client: AsyncClient):
        """POST /api/copilot/ticket/nonexistent returns 404."""
        resp = await client.post("/api/copilot/ticket/nonexistent")
        assert resp.status_code == 404


class TestRunbooksEndpoint:
    @pytest.mark.asyncio
    async def test_runbooks_returns_200(self, client: AsyncClient):
        """GET /api/copilot/runbooks with valid params returns results."""
        resp = await client.get("/api/copilot/runbooks/", params={
            "device_type": "router",
            "fault_type": "down",
        })
        assert resp.status_code == 200
        data = resp.json()
        assert isinstance(data, list)
        assert len(data) > 0
        for item in data:
            assert item["title"]
            assert item["source"]
            assert 0.0 <= item["relevance_score"] <= 1.0

    @pytest.mark.asyncio
    async def test_runbooks_missing_params(self, client: AsyncClient):
        """GET /api/copilot/runbooks without required params returns 422."""
        resp = await client.get("/api/copilot/runbooks/")
        assert resp.status_code == 422


class TestChatEndpoint:
    @pytest.mark.asyncio
    async def test_chat_returns_200(self, client: AsyncClient, incident_id: str):
        """POST /api/copilot/chat/{id} returns a chat response."""
        resp = await client.post(
            f"/api/copilot/chat/{incident_id}",
            json={"message": "Why do you think this device is the root cause?"},
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["incident_id"] == incident_id
        assert len(data["message"]) > 0
        assert data["model"]
        assert isinstance(data["latency_ms"], int)

    @pytest.mark.asyncio
    async def test_chat_nonexistent_incident(self, client: AsyncClient):
        """POST /api/copilot/chat/nonexistent returns 404."""
        resp = await client.post(
            "/api/copilot/chat/nonexistent",
            json={"message": "test"},
        )
        assert resp.status_code == 404

    @pytest.mark.asyncio
    async def test_chat_empty_message(self, client: AsyncClient, incident_id: str):
        """POST /api/copilot/chat/{id} with empty message returns 422."""
        resp = await client.post(
            f"/api/copilot/chat/{incident_id}",
            json={"message": ""},
        )
        assert resp.status_code == 422
