# ABOUTME: Shared enums used across all feature schemas.
# ABOUTME: Defines device types, statuses, link types, alarm severity, and incident status.

from enum import Enum


class DeviceType(str, Enum):
    ROUTER = "router"
    SWITCH = "switch"
    OLT = "olt"
    SERVER = "server"
    POWER_FEED = "power_feed"
    DUCT = "duct"


class DeviceStatus(str, Enum):
    HEALTHY = "healthy"
    ALARMING = "alarming"
    SILENT = "silent"
    MAINTENANCE = "maintenance"


class LinkType(str, Enum):
    PHYSICAL = "physical"
    LOGICAL = "logical"
    POWER = "power"
    SHARED_RISK = "shared_risk"


class AlarmSeverity(str, Enum):
    CRITICAL = "critical"
    MAJOR = "major"
    MINOR = "minor"
    WARNING = "warning"


class IncidentStatus(str, Enum):
    INVESTIGATING = "investigating"
    AWAITING_APPROVAL = "awaiting_approval"
    APPROVED = "approved"
    REJECTED = "rejected"
    ESCALATED = "escalated"
