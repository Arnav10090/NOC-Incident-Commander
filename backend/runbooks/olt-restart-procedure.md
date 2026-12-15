# OLT Restart and Recovery Procedure

**Device type:** olt
**Fault type:** down, software_crash, service_degradation

## Symptoms

- OLT management interface unreachable or unresponsive
- Mass ONT/ONU disconnect alarms from subscribers
- PON port errors or optical signal loss on multiple ports
- Service degradation affecting FTTH/FTTP subscribers

## Root Cause

OLT software crash, memory leak causing process failure, or firmware bug triggered by specific traffic patterns. Hardware failure of control card is less common but possible.

## Steps to Resolve

1. Attempt SSH/Telnet access to the OLT management interface
2. If accessible, check system logs for crash or error indicators
3. If software crash, perform a warm restart of the affected line card
4. If full OLT restart needed, schedule with change management
5. After restart, verify all PON ports come back online
6. Check ONT/ONU registration status across all ports
7. Verify subscriber services (internet, voice, IPTV) are restored
8. Monitor error counters for 60 minutes post-recovery

## Escalation Path

If OLT does not recover after restart, escalate to vendor TAC with diagnostic logs. If subscriber impact exceeds 1000 users, escalate to Service Assurance.
