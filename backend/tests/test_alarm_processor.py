# ABOUTME: TDD tests for alarm processor service.
# ABOUTME: Validates dedup, flapping suppression, and storm detection logic.

from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.alarm import AlarmModel, AlarmStormModel
from app.models.topology import DeviceModel
from app.schemas import AlarmSeverity
from app.schemas.alarm import AlarmCreate
from app.services.alarm_processor import AlarmProcessor


async def _seed_devices(db: AsyncSession, count: int = 6):
    """Insert test devices so alarm foreign-key-like references are valid."""
    for i in range(1, count + 1):
        db.add(DeviceModel(
            id=f"DEV-{i:02d}",
            name=f"DEV-{i:02d}",
            type="router",
            status="healthy",
        ))
    await db.flush()


class TestAlarmDedup:
    async def test_first_alarm_accepted(self, db_session: AsyncSession):
        await _seed_devices(db_session)
        processor = AlarmProcessor()
        alarm_in = AlarmCreate(
            device_id="DEV-01",
            alarm_type="link_down",
            severity=AlarmSeverity.CRITICAL,
        )
        result = await processor.process_alarm(alarm_in, db_session)
        assert result is not None
        assert result.device_id == "DEV-01"
        assert result.alarm_type == "link_down"

    async def test_duplicate_within_window_rejected(self, db_session: AsyncSession):
        await _seed_devices(db_session)
        processor = AlarmProcessor()
        alarm_in = AlarmCreate(
            device_id="DEV-01",
            alarm_type="link_down",
            severity=AlarmSeverity.CRITICAL,
        )
        first = await processor.process_alarm(alarm_in, db_session)
        assert first is not None

        second = await processor.process_alarm(alarm_in, db_session)
        assert second is None

    async def test_duplicate_after_window_accepted(self, db_session: AsyncSession):
        await _seed_devices(db_session)
        processor = AlarmProcessor(dedup_window_seconds=1)
        alarm_in = AlarmCreate(
            device_id="DEV-01",
            alarm_type="link_down",
            severity=AlarmSeverity.CRITICAL,
        )
        first = await processor.process_alarm(alarm_in, db_session)
        assert first is not None

        # Manipulate the dedup tracker to simulate time passing
        key = ("DEV-01", "link_down")
        processor._recent_alarms[key] = datetime.now(timezone.utc) - timedelta(seconds=2)

        second = await processor.process_alarm(alarm_in, db_session)
        assert second is not None

    async def test_different_type_accepted(self, db_session: AsyncSession):
        await _seed_devices(db_session)
        processor = AlarmProcessor()
        alarm1 = AlarmCreate(
            device_id="DEV-01",
            alarm_type="link_down",
            severity=AlarmSeverity.CRITICAL,
        )
        alarm2 = AlarmCreate(
            device_id="DEV-01",
            alarm_type="high_cpu",
            severity=AlarmSeverity.MAJOR,
        )
        first = await processor.process_alarm(alarm1, db_session)
        second = await processor.process_alarm(alarm2, db_session)
        assert first is not None
        assert second is not None


class TestFlappingSuppression:
    async def test_normal_clear_raise_allowed(self, db_session: AsyncSession):
        await _seed_devices(db_session)
        processor = AlarmProcessor()
        alarm_in = AlarmCreate(
            device_id="DEV-01",
            alarm_type="link_down",
            severity=AlarmSeverity.CRITICAL,
        )
        # 2 raise cycles should be fine
        result1 = await processor.process_alarm(alarm_in, db_session)
        assert result1 is not None
        processor.record_flap("DEV-01", "link_down")
        processor.record_flap("DEV-01", "link_down")
        # Clear the dedup window to allow re-raising
        processor._recent_alarms.pop(("DEV-01", "link_down"), None)
        result2 = await processor.process_alarm(alarm_in, db_session)
        assert result2 is not None

    async def test_flapping_suppressed(self, db_session: AsyncSession):
        await _seed_devices(db_session)
        processor = AlarmProcessor()
        alarm_in = AlarmCreate(
            device_id="DEV-01",
            alarm_type="link_down",
            severity=AlarmSeverity.CRITICAL,
        )
        # Simulate 4 flap events within 5 minutes
        now = datetime.now(timezone.utc)
        for _ in range(4):
            processor.record_flap("DEV-01", "link_down", timestamp=now)
        # Should be suppressed
        processor._recent_alarms.pop(("DEV-01", "link_down"), None)
        result = await processor.process_alarm(alarm_in, db_session)
        assert result is None


class TestStormDetection:
    async def test_no_storm_below_threshold(self, db_session: AsyncSession):
        await _seed_devices(db_session)
        processor = AlarmProcessor()
        # Only 4 alarms on 2 devices — below threshold
        for i in range(4):
            device_id = f"DEV-{(i % 2) + 1:02d}"
            alarm_in = AlarmCreate(
                device_id=device_id,
                alarm_type=f"alarm_{i}",
                severity=AlarmSeverity.MAJOR,
            )
            await processor.process_alarm(alarm_in, db_session)

        storm = await processor.detect_storm(db_session)
        assert storm is None

    async def test_storm_detected_above_threshold(self, db_session: AsyncSession):
        await _seed_devices(db_session)
        processor = AlarmProcessor()
        # 6 alarms on 4 different devices — above threshold
        for i in range(6):
            device_id = f"DEV-{(i % 4) + 1:02d}"
            alarm_in = AlarmCreate(
                device_id=device_id,
                alarm_type=f"alarm_{i}",
                severity=AlarmSeverity.CRITICAL,
            )
            await processor.process_alarm(alarm_in, db_session)

        storm = await processor.detect_storm(db_session)
        assert storm is not None
        assert len(storm.alarm_ids) >= 6
        assert len(storm.device_ids) >= 4

    async def test_storm_has_correct_alarm_ids(self, db_session: AsyncSession):
        await _seed_devices(db_session)
        processor = AlarmProcessor()
        created_ids = []
        for i in range(6):
            device_id = f"DEV-{(i % 4) + 1:02d}"
            alarm_in = AlarmCreate(
                device_id=device_id,
                alarm_type=f"alarm_{i}",
                severity=AlarmSeverity.CRITICAL,
            )
            result = await processor.process_alarm(alarm_in, db_session)
            if result:
                created_ids.append(result.id)

        storm = await processor.detect_storm(db_session)
        assert storm is not None
        for aid in created_ids:
            assert aid in storm.alarm_ids

    async def test_storm_persisted_to_db(self, db_session: AsyncSession):
        await _seed_devices(db_session)
        processor = AlarmProcessor()
        for i in range(6):
            device_id = f"DEV-{(i % 4) + 1:02d}"
            alarm_in = AlarmCreate(
                device_id=device_id,
                alarm_type=f"alarm_{i}",
                severity=AlarmSeverity.CRITICAL,
            )
            await processor.process_alarm(alarm_in, db_session)

        storm = await processor.detect_storm(db_session)
        assert storm is not None

        result = await db_session.execute(
            select(AlarmStormModel).where(AlarmStormModel.id == storm.id)
        )
        db_storm = result.scalar_one_or_none()
        assert db_storm is not None
        assert len(db_storm.alarm_ids) >= 6
