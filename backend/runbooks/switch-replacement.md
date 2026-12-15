# Access Switch Replacement Procedure

**Device type:** switch
**Fault type:** down, hardware_failure

## Symptoms

- Switch unreachable via management network
- All ports on the switch showing down state
- Connected end devices losing network connectivity
- Upstream router reporting neighbor loss for this switch

## Root Cause

Access switch hardware failure, typically power supply or main board. May also be caused by environmental factors such as overheating or power surge.

## Steps to Resolve

1. Confirm switch is unreachable from management network
2. Verify power status at the switch location
3. If power issue, check UPS and power distribution unit
4. If hardware failure, prepare replacement switch from spare inventory
5. Copy the running configuration from backup system
6. Physically replace the switch and cable all ports identically
7. Apply saved configuration and verify VLAN assignments
8. Test connectivity from representative end devices on each VLAN

## Escalation Path

If replacement switch is not available in spare inventory, escalate to Procurement with priority order. If more than 50 users affected, escalate to Service Desk for user communication.
