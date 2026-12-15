# ABOUTME: Integration tests for the /api/scenarios REST endpoints.
# ABOUTME: Written before implementation following TDD red-green-refactor.

import pytest


class TestScenariosAPI:
    async def test_list_scenarios(self, client):
        """GET /api/scenarios returns all 30 scenarios."""
        resp = await client.get("/api/scenarios")
        assert resp.status_code == 200
        data = resp.json()
        assert len(data) == 30
        for s in data:
            assert "id" in s
            assert "name" in s
            assert "category" in s
            assert "difficulty" in s

    async def test_get_scenario(self, client):
        """GET /api/scenarios/{id} returns a single scenario with full details."""
        resp = await client.get("/api/scenarios/sf-01")
        assert resp.status_code == 200
        data = resp.json()
        assert data["id"] == "sf-01"
        assert data["category"] == "single_fault"
        assert "faults" in data
        assert len(data["faults"]) > 0
        assert "ground_truth" in data
        assert len(data["ground_truth"]) > 0

    async def test_get_scenario_not_found(self, client):
        """GET /api/scenarios/{id} returns 404 for unknown ID."""
        resp = await client.get("/api/scenarios/nonexistent-99")
        assert resp.status_code == 404

    async def test_run_scenario(self, client):
        """POST /api/scenarios/{id}/run executes one scenario."""
        resp = await client.post("/api/scenarios/sf-01/run")
        assert resp.status_code == 200
        data = resp.json()
        assert data["scenario_id"] == "sf-01"
        assert "top1_match" in data
        assert "top3_match" in data
        assert "mrr" in data
        assert isinstance(data["mrr"], float)
        assert "time_ms" in data
        assert "candidates" in data
        assert len(data["candidates"]) > 0

    async def test_run_scenario_not_found(self, client):
        """POST /api/scenarios/{id}/run returns 404 for unknown ID."""
        resp = await client.post("/api/scenarios/nonexistent-99/run")
        assert resp.status_code == 404

    async def test_run_all_scenarios(self, client):
        """POST /api/scenarios/run-all executes all 30 scenarios."""
        resp = await client.post("/api/scenarios/run-all")
        assert resp.status_code == 200
        data = resp.json()
        assert len(data) == 30
        for r in data:
            assert "scenario_id" in r
            assert "top1_match" in r
            assert "top3_match" in r
            assert "mrr" in r
            assert "candidates" in r
