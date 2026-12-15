# ABOUTME: Integration tests for the /api/evaluation REST endpoints.
# ABOUTME: Written before implementation following TDD red-green-refactor.

import pytest


class TestEvaluationAPI:
    async def test_eval_summary(self, client):
        """GET /api/evaluation/summary returns aggregate metrics."""
        resp = await client.get("/api/evaluation/summary")
        assert resp.status_code == 200
        data = resp.json()
        assert "top1_accuracy" in data
        assert "top3_accuracy" in data
        assert "mean_mrr" in data
        assert "mean_mttr_ms" in data
        assert "calibration_error" in data
        assert "by_category" in data
        assert 0.0 <= data["top1_accuracy"] <= 1.0
        assert 0.0 <= data["top3_accuracy"] <= 1.0
        assert 0.0 <= data["mean_mrr"] <= 1.0

    async def test_eval_controls(self, client):
        """GET /api/evaluation/controls returns all 7 AI control checks."""
        resp = await client.get("/api/evaluation/controls")
        assert resp.status_code == 200
        data = resp.json()
        assert len(data) == 7
        for ctrl in data:
            assert "id" in ctrl
            assert "name" in ctrl
            assert "description" in ctrl
            assert "status" in ctrl
            assert ctrl["status"] in ("pass", "fail", "warn")
            assert "evidence" in ctrl
            assert "last_verified" in ctrl

    async def test_eval_controls_cover_all_domains(self, client):
        """Controls cover all 7 required AI safety domains."""
        resp = await client.get("/api/evaluation/controls")
        data = resp.json()
        ids = {ctrl["id"] for ctrl in data}
        expected_ids = {
            "approval_gate",
            "confidence_threshold",
            "llm_boundary",
            "hallucination_guard",
            "evidence_grounding",
            "secret_protection",
            "cost_budget",
        }
        assert ids == expected_ids
