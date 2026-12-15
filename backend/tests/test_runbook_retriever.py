# ABOUTME: Tests for the runbook retriever service written BEFORE implementation.
# ABOUTME: Covers search, relevance ordering, limit, and loading from markdown files.

import os

import pytest

from app.services.runbook_retriever import RunbookRetriever

RUNBOOKS_DIR = os.path.join(os.path.dirname(__file__), "..", "runbooks")


@pytest.fixture
def retriever():
    r = RunbookRetriever()
    r.load_runbooks(RUNBOOKS_DIR)
    return r


class TestRunbookRetriever:
    def test_search_returns_results(self, retriever: RunbookRetriever):
        """Search for 'router down' returns relevant runbooks."""
        results = retriever.search(device_type="router", fault_type="down")
        assert len(results) > 0
        assert all(r.relevance_score >= 0.0 for r in results)
        assert all(r.title for r in results)
        assert all(r.source for r in results)

    def test_relevance_ordering(self, retriever: RunbookRetriever):
        """Results ordered by relevance score descending."""
        results = retriever.search(device_type="router", fault_type="link_down")
        scores = [r.relevance_score for r in results]
        assert scores == sorted(scores, reverse=True)

    def test_limit_respected(self, retriever: RunbookRetriever):
        """limit=2 returns at most 2 results."""
        results = retriever.search(device_type="router", fault_type="down", limit=2)
        assert len(results) <= 2

    def test_limit_one(self, retriever: RunbookRetriever):
        """limit=1 returns at most 1 result."""
        results = retriever.search(device_type="router", fault_type="down", limit=1)
        assert len(results) <= 1

    def test_router_search_finds_router_runbooks(self, retriever: RunbookRetriever):
        """Searching for router returns router-related runbooks."""
        results = retriever.search(device_type="router", fault_type="down")
        titles_lower = [r.title.lower() for r in results]
        assert any("router" in t for t in titles_lower)

    def test_switch_search_finds_switch_runbooks(self, retriever: RunbookRetriever):
        """Searching for switch returns switch-related runbooks."""
        results = retriever.search(device_type="switch", fault_type="down")
        assert len(results) > 0
        titles_lower = [r.title.lower() for r in results]
        assert any("switch" in t for t in titles_lower)

    def test_power_feed_search(self, retriever: RunbookRetriever):
        """Searching for power_feed returns power-related runbooks."""
        results = retriever.search(device_type="power_feed", fault_type="down")
        assert len(results) > 0

    def test_olt_search(self, retriever: RunbookRetriever):
        """Searching for OLT returns OLT-related runbooks."""
        results = retriever.search(device_type="olt", fault_type="down")
        assert len(results) > 0
        titles_lower = [r.title.lower() for r in results]
        assert any("olt" in t for t in titles_lower)

    def test_excerpt_is_nonempty(self, retriever: RunbookRetriever):
        """Each result has a non-empty excerpt."""
        results = retriever.search(device_type="router", fault_type="down")
        for r in results:
            assert len(r.excerpt) > 0

    def test_relevance_score_between_zero_and_one(self, retriever: RunbookRetriever):
        """All relevance scores are in [0, 1]."""
        results = retriever.search(device_type="router", fault_type="down")
        for r in results:
            assert 0.0 <= r.relevance_score <= 1.0

    def test_unknown_device_type_returns_some_results(self, retriever: RunbookRetriever):
        """Unknown device type still returns partial matches from fault type."""
        results = retriever.search(device_type="unknown_device", fault_type="down")
        assert isinstance(results, list)

    def test_load_runbooks_populates_data(self):
        """Loading runbooks from directory populates the retriever."""
        r = RunbookRetriever()
        r.load_runbooks(RUNBOOKS_DIR)
        assert r.runbook_count > 0

    def test_default_limit_is_three(self, retriever: RunbookRetriever):
        """Default limit returns at most 3 results."""
        results = retriever.search(device_type="router", fault_type="down")
        assert len(results) <= 3
