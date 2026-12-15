# Power Feed Recovery Procedure

**Device type:** power_feed
**Fault type:** down, power_failure

## Symptoms

- Multiple devices in the same rack or row losing power simultaneously
- UPS alarm indicating transfer to battery
- Environmental monitoring showing power anomalies
- Correlated device-down alarms from co-located equipment

## Root Cause

Utility power failure, UPS failure, PDU failure, or circuit breaker trip affecting a power feed serving multiple network devices.

## Steps to Resolve

1. Check UPS status panel for transfer or battery mode indicators
2. Verify utility power status with facilities management
3. If circuit breaker tripped, identify the cause before resetting
4. Ensure UPS battery has sufficient runtime for extended outage
5. If PDU failure, switch affected devices to redundant power feed
6. Coordinate with facilities for generator startup if extended outage
7. Once power restored, verify all devices have powered back on
8. Check for any devices stuck in boot loop after power restoration

## Escalation Path

Immediate escalation to Facilities Management and Data Center Operations. If more than one rack affected, declare a site-level incident.
