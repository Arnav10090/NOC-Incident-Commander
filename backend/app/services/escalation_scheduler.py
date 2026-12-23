# ABOUTME: APScheduler setup for the escalation window recurring job.
# ABOUTME: Provides setup, shutdown, and runtime rescheduling of the escalation interval.

import logging

from apscheduler.schedulers.asyncio import AsyncIOScheduler

from app.services.escalation_window import run_escalation_window

logger = logging.getLogger(__name__)

_scheduler: AsyncIOScheduler | None = None


def setup_scheduler(config) -> AsyncIOScheduler:
    """Create and configure the scheduler with the escalation window job."""
    global _scheduler
    _scheduler = AsyncIOScheduler()
    _scheduler.add_job(
        run_escalation_window,
        trigger="interval",
        minutes=config.window_interval_min,
        id="escalation_window",
        max_instances=1,
    )
    logger.info("Escalation scheduler configured: window every %d min", config.window_interval_min)
    return _scheduler


def get_scheduler() -> AsyncIOScheduler | None:
    return _scheduler


def reschedule_window(minutes: int):
    """Update the escalation window interval at runtime."""
    if _scheduler:
        _scheduler.reschedule_job("escalation_window", trigger="interval", minutes=minutes)
        logger.info("Escalation window rescheduled to every %d min", minutes)
    else:
        logger.warning("Cannot reschedule — scheduler not initialized")
