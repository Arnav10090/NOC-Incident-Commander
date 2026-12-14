# ABOUTME: Processes incoming alarms with dedup, flap detection, and storm detection.
# ABOUTME: Broadcasts events to WebSocket clients and persists to the database.

import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.websockets import WebSocket

from app.models.alarm import AlarmModel, AlarmStormModel
from app.schemas.alarm import Alarm, AlarmCreate, AlarmStorm


class AlarmProcessor:
    def __init__(
        self,
        dedup_window_seconds: int = 60,
        flap_threshold: int = 4,
        flap_window_seconds: int = 300,
        storm_alarm_threshold: int = 5,
        storm_device_threshold: int = 3,
        storm_window_seconds: int = 60,
    ):
        self._recent_alarms: dict[tuple[str, str], datetime] = {}
        self._flap_tracker: dict[tuple[str, str], list[datetime]] = {}
        self.ws_alarm_connections: list[WebSocket] = []
        self.ws_metrics_connections: list[WebSocket] = []

        self._dedup_window = timedelta(seconds=dedup_window_seconds)
        self._flap_threshold = flap_threshold
        self._flap_window = timedelta(seconds=flap_window_seconds)
        self._storm_alarm_threshold = storm_alarm_threshold
        self._storm_device_threshold = storm_device_threshold
        self._storm_window = timedelta(seconds=storm_window_seconds)

    async def process_alarm(
        self, alarm_in: AlarmCreate, db: AsyncSession
    ) -> Alarm | None:
        """
        Process an incoming alarm:
        1. Dedup: if same (device_id, alarm_type) within window, skip
        2. Flap check: if too many clear/raise cycles, suppress
        3. Save to DB
        4. Broadcast via WebSocket
        """
        key = (alarm_in.device_id, alarm_in.alarm_type)
        now = datetime.now(timezone.utc)

        # Dedup check
        if key in self._recent_alarms:
            last_seen = self._recent_alarms[key]
            if now - last_seen < self._dedup_window:
                return None

        # Flap check
        if self._is_flapping(key, now):
            return None

        self._recent_alarms[key] = now

        alarm_id = str(uuid.uuid4())[:8]
        alarm_model = AlarmModel(
            id=alarm_id,
            device_id=alarm_in.device_id,
            alarm_type=alarm_in.alarm_type,
            severity=alarm_in.severity.value,
            timestamp=now,
            cleared=False,
            description=alarm_in.description,
        )
        db.add(alarm_model)
        await db.flush()

        alarm = Alarm(
            id=alarm_model.id,
            device_id=alarm_model.device_id,
            alarm_type=alarm_model.alarm_type,
            severity=alarm_in.severity,
            timestamp=alarm_model.timestamp,
            cleared=alarm_model.cleared,
            description=alarm_model.description,
        )

        await self._broadcast_alarm(alarm)
        return alarm

    def record_flap(
        self,
        device_id: str,
        alarm_type: str,
        timestamp: datetime | None = None,
    ):
        """Record a clear/raise cycle for flap detection."""
        key = (device_id, alarm_type)
        ts = timestamp or datetime.now(timezone.utc)
        if key not in self._flap_tracker:
            self._flap_tracker[key] = []
        self._flap_tracker[key].append(ts)

    def _is_flapping(self, key: tuple[str, str], now: datetime) -> bool:
        if key not in self._flap_tracker:
            return False
        events = self._flap_tracker[key]
        recent = [t for t in events if now - t < self._flap_window]
        self._flap_tracker[key] = recent
        return len(recent) >= self._flap_threshold

    async def detect_storm(self, db: AsyncSession) -> AlarmStorm | None:
        """
        Check if recent alarms form a storm:
        - >storm_alarm_threshold alarms in storm_window_seconds
        - touching >storm_device_threshold distinct devices
        """
        cutoff = datetime.now(timezone.utc) - self._storm_window

        result = await db.execute(
            select(AlarmModel).where(
                AlarmModel.cleared == False,
                AlarmModel.timestamp >= cutoff,
            )
        )
        recent_alarms = result.scalars().all()

        if len(recent_alarms) <= self._storm_alarm_threshold:
            return None

        device_ids = list({a.device_id for a in recent_alarms})
        if len(device_ids) <= self._storm_device_threshold:
            return None

        alarm_ids = [a.id for a in recent_alarms]
        storm_id = str(uuid.uuid4())[:8]
        now = datetime.now(timezone.utc)

        storm_model = AlarmStormModel(
            id=storm_id,
            alarm_ids=alarm_ids,
            device_ids=device_ids,
            start_time=min(a.timestamp for a in recent_alarms),
            end_time=None,
        )
        db.add(storm_model)
        await db.flush()

        storm = AlarmStorm(
            id=storm_model.id,
            alarm_ids=storm_model.alarm_ids,
            device_ids=storm_model.device_ids,
            start_time=storm_model.start_time,
            end_time=storm_model.end_time,
        )

        await self._broadcast_storm(storm)
        return storm

    async def _broadcast_alarm(self, alarm: Alarm):
        msg = {
            "type": "new_alarm",
            "data": alarm.model_dump(mode="json"),
        }
        dead = []
        for ws in self.ws_alarm_connections:
            try:
                await ws.send_json(msg)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.ws_alarm_connections.remove(ws)

    async def _broadcast_storm(self, storm: AlarmStorm):
        msg = {
            "type": "storm_detected",
            "data": storm.model_dump(mode="json"),
        }
        dead = []
        for ws in self.ws_alarm_connections:
            try:
                await ws.send_json(msg)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.ws_alarm_connections.remove(ws)

    async def broadcast_clear(self, alarm_id: str):
        msg = {
            "type": "alarm_cleared",
            "data": {"alarm_id": alarm_id},
        }
        dead = []
        for ws in self.ws_alarm_connections:
            try:
                await ws.send_json(msg)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.ws_alarm_connections.remove(ws)


# Singleton instance shared across the application
alarm_processor = AlarmProcessor()
