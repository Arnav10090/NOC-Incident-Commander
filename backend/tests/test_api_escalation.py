# ABOUTME: TDD tests for escalation API endpoints (engineers, shifts, config).
# ABOUTME: Covers CRUD operations, validation, and shift coverage checks.

from datetime import datetime

import pytest
from httpx import AsyncClient


VALID_ENGINEER = {
    "name": "Ravi Kumar",
    "phone": "+919876543210",
    "email": "ravi@example.com",
    "expertise": ["routing", "switching"],
    "emergency_contact": "+919999999999",
}


@pytest.fixture
async def engineer_id(client: AsyncClient) -> str:
    """Create a test engineer and return its id."""
    resp = await client.post("/api/escalation/engineers", json=VALID_ENGINEER)
    assert resp.status_code == 201
    return resp.json()["id"]


class TestEngineerCRUD:
    @pytest.mark.asyncio
    async def test_create_engineer(self, client: AsyncClient):
        """POST /api/escalation/engineers with valid data → 201."""
        resp = await client.post("/api/escalation/engineers", json=VALID_ENGINEER)
        assert resp.status_code == 201
        data = resp.json()
        assert "id" in data
        assert data["name"] == "Ravi Kumar"
        assert data["expertise"] == ["routing", "switching"]
        assert data["is_active"] is True

    @pytest.mark.asyncio
    async def test_create_engineer_invalid_expertise(self, client: AsyncClient):
        """POST with expertise=['pizza'] → 422."""
        invalid = {**VALID_ENGINEER, "expertise": ["pizza"]}
        resp = await client.post("/api/escalation/engineers", json=invalid)
        assert resp.status_code == 422

    @pytest.mark.asyncio
    async def test_list_engineers(self, client: AsyncClient, engineer_id: str):
        """GET /api/escalation/engineers returns list with created engineer."""
        resp = await client.get("/api/escalation/engineers")
        assert resp.status_code == 200
        data = resp.json()
        assert len(data) >= 1
        assert any(e["id"] == engineer_id for e in data)

    @pytest.mark.asyncio
    async def test_get_engineer(self, client: AsyncClient, engineer_id: str):
        """GET /api/escalation/engineers/{id} returns correct engineer."""
        resp = await client.get(f"/api/escalation/engineers/{engineer_id}")
        assert resp.status_code == 200
        assert resp.json()["id"] == engineer_id
        assert resp.json()["name"] == "Ravi Kumar"

    @pytest.mark.asyncio
    async def test_get_engineer_not_found(self, client: AsyncClient):
        """GET /api/escalation/engineers/nonexistent → 404."""
        resp = await client.get("/api/escalation/engineers/nonexistent")
        assert resp.status_code == 404

    @pytest.mark.asyncio
    async def test_update_engineer(self, client: AsyncClient, engineer_id: str):
        """PUT /api/escalation/engineers/{id} updates name → 200."""
        resp = await client.put(
            f"/api/escalation/engineers/{engineer_id}",
            json={"name": "Ravi K. Updated"},
        )
        assert resp.status_code == 200
        assert resp.json()["name"] == "Ravi K. Updated"

    @pytest.mark.asyncio
    async def test_delete_engineer(self, client: AsyncClient, engineer_id: str):
        """DELETE /api/escalation/engineers/{id} soft deletes → 200."""
        resp = await client.delete(f"/api/escalation/engineers/{engineer_id}")
        assert resp.status_code == 200

        list_resp = await client.get("/api/escalation/engineers")
        ids = [e["id"] for e in list_resp.json()]
        assert engineer_id not in ids


class TestShiftCRUD:
    @pytest.mark.asyncio
    async def test_create_shift(self, client: AsyncClient, engineer_id: str):
        """POST /api/escalation/shifts with valid times → 201."""
        resp = await client.post("/api/escalation/shifts", json={
            "engineer_id": engineer_id,
            "day_of_week": 0,
            "start_time": "08:00:00",
            "end_time": "16:00:00",
        })
        assert resp.status_code == 201
        data = resp.json()
        assert "id" in data
        assert data["engineer_id"] == engineer_id
        assert data["day_of_week"] == 0

    @pytest.mark.asyncio
    async def test_create_shift_invalid_times(self, client: AsyncClient, engineer_id: str):
        """POST with start_time > end_time → 422."""
        resp = await client.post("/api/escalation/shifts", json={
            "engineer_id": engineer_id,
            "day_of_week": 0,
            "start_time": "16:00:00",
            "end_time": "08:00:00",
        })
        assert resp.status_code == 422

    @pytest.mark.asyncio
    async def test_list_shifts(self, client: AsyncClient, engineer_id: str):
        """GET /api/escalation/shifts returns list."""
        await client.post("/api/escalation/shifts", json={
            "engineer_id": engineer_id,
            "day_of_week": 0,
            "start_time": "08:00:00",
            "end_time": "16:00:00",
        })
        resp = await client.get("/api/escalation/shifts")
        assert resp.status_code == 200
        assert len(resp.json()) >= 1

    @pytest.mark.asyncio
    async def test_get_current_shifts(self, client: AsyncClient, engineer_id: str):
        """GET /api/escalation/shifts/current returns on-shift engineers."""
        now = datetime.now()
        await client.post("/api/escalation/shifts", json={
            "engineer_id": engineer_id,
            "day_of_week": now.weekday(),
            "start_time": "00:00:00",
            "end_time": "23:59:00",
        })
        resp = await client.get("/api/escalation/shifts/current")
        assert resp.status_code == 200
        data = resp.json()
        assert len(data) >= 1
        assert any(e["id"] == engineer_id for e in data)

    @pytest.mark.asyncio
    async def test_delete_shift(self, client: AsyncClient, engineer_id: str):
        """DELETE /api/escalation/shifts/{id} → 200."""
        create_resp = await client.post("/api/escalation/shifts", json={
            "engineer_id": engineer_id,
            "day_of_week": 0,
            "start_time": "08:00:00",
            "end_time": "16:00:00",
        })
        shift_id = create_resp.json()["id"]
        resp = await client.delete(f"/api/escalation/shifts/{shift_id}")
        assert resp.status_code == 200

        list_resp = await client.get("/api/escalation/shifts")
        ids = [s["id"] for s in list_resp.json()]
        assert shift_id not in ids


class TestConfig:
    @pytest.mark.asyncio
    async def test_get_config_creates_default(self, client: AsyncClient):
        """GET /api/escalation/config creates default row if none exists."""
        resp = await client.get("/api/escalation/config")
        assert resp.status_code == 200
        data = resp.json()
        assert data["id"] == "default"
        assert data["window_interval_min"] == 5
        assert data["retry_interval_min"] == 3
        assert data["max_retries"] == 5
        assert data["is_enabled"] is True

    @pytest.mark.asyncio
    async def test_update_config(self, client: AsyncClient):
        """PUT /api/escalation/config updates interval → 200."""
        await client.get("/api/escalation/config")
        resp = await client.put("/api/escalation/config", json={
            "window_interval_min": 10,
        })
        assert resp.status_code == 200
        assert resp.json()["window_interval_min"] == 10


class TestShiftValidation:
    @pytest.mark.asyncio
    async def test_validate_shifts_with_gaps(self, client: AsyncClient, engineer_id: str):
        """POST /api/escalation/shifts/validate with incomplete coverage reports gaps."""
        await client.post("/api/escalation/shifts", json={
            "engineer_id": engineer_id,
            "day_of_week": 0,
            "start_time": "08:00:00",
            "end_time": "16:00:00",
        })
        resp = await client.post("/api/escalation/shifts/validate")
        assert resp.status_code == 200
        data = resp.json()
        assert data["valid"] is False
        assert len(data["gaps"]) > 0

    @pytest.mark.asyncio
    async def test_validate_shifts_no_gaps(self, client: AsyncClient, engineer_id: str):
        """POST /api/escalation/shifts/validate with full 24/7 coverage → valid: true."""
        for day in range(7):
            for start_h, end_h in [(0, 8), (8, 16), (16, 23)]:
                end_time = "23:59:00" if end_h == 23 else f"{end_h:02d}:00:00"
                await client.post("/api/escalation/shifts", json={
                    "engineer_id": engineer_id,
                    "day_of_week": day,
                    "start_time": f"{start_h:02d}:00:00",
                    "end_time": end_time,
                })
        resp = await client.post("/api/escalation/shifts/validate")
        assert resp.status_code == 200
        data = resp.json()
        assert data["valid"] is True
        assert data["gaps"] == []
