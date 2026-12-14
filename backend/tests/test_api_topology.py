# ABOUTME: Integration tests for topology API endpoints.
# ABOUTME: Tests GET /topology, GET /topology/devices/{id}, GET /topology/subgraph, POST /topology/generate.

import pytest
from httpx import AsyncClient


class TestTopologyAPI:
    async def test_health_check(self, client: AsyncClient):
        response = await client.get("/api/health")
        assert response.status_code == 200
        assert response.json() == {"status": "ok"}

    async def test_generate_topology(self, client: AsyncClient):
        response = await client.post("/api/topology/generate")
        assert response.status_code == 200
        data = response.json()
        assert "devices" in data
        assert "links" in data
        assert len(data["devices"]) > 0
        assert len(data["links"]) > 0

    async def test_get_topology(self, client: AsyncClient):
        # Generate first
        await client.post("/api/topology/generate")
        response = await client.get("/api/topology")
        assert response.status_code == 200
        data = response.json()
        assert "devices" in data
        assert "links" in data
        assert len(data["devices"]) > 0

    async def test_get_topology_empty(self, client: AsyncClient):
        response = await client.get("/api/topology")
        assert response.status_code == 200
        data = response.json()
        assert data["devices"] == []
        assert data["links"] == []

    async def test_get_device(self, client: AsyncClient):
        await client.post("/api/topology/generate")
        response = await client.get("/api/topology/devices/CR-01")
        assert response.status_code == 200
        data = response.json()
        assert data["id"] == "CR-01"
        assert data["type"] == "router"
        assert data["name"] == "CR-01"

    async def test_get_device_not_found(self, client: AsyncClient):
        response = await client.get("/api/topology/devices/nonexistent")
        assert response.status_code == 404

    async def test_get_subgraph(self, client: AsyncClient):
        await client.post("/api/topology/generate")
        response = await client.get("/api/topology/subgraph?center=CR-01&hops=2")
        assert response.status_code == 200
        data = response.json()
        assert "devices" in data
        assert "links" in data
        # Subgraph should be smaller than full topology
        full = await client.get("/api/topology")
        full_data = full.json()
        assert len(data["devices"]) <= len(full_data["devices"])
        # Center device should be in the subgraph
        device_ids = [d["id"] for d in data["devices"]]
        assert "CR-01" in device_ids

    async def test_get_subgraph_center_not_found(self, client: AsyncClient):
        response = await client.get("/api/topology/subgraph?center=nonexistent&hops=2")
        assert response.status_code == 404

    async def test_device_has_correct_schema(self, client: AsyncClient):
        await client.post("/api/topology/generate")
        response = await client.get("/api/topology/devices/CR-01")
        data = response.json()
        assert "id" in data
        assert "name" in data
        assert "type" in data
        assert "status" in data
        assert data["status"] == "healthy"

    async def test_generate_creates_expected_device_types(self, client: AsyncClient):
        response = await client.post("/api/topology/generate")
        data = response.json()
        device_types = {d["type"] for d in data["devices"]}
        assert "router" in device_types
        assert "switch" in device_types
        assert "server" in device_types
        assert "olt" in device_types
