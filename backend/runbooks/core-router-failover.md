# Core Router Failover Procedure

**Device type:** router
**Fault type:** down, link_down, bgp_peer_loss

## Symptoms

- Multiple BGP peer loss alarms from downstream switches
- Complete loss of traffic through the affected router
- Alarm storm originating from devices connected to this router
- SNMP unreachable on the router management interface

## Root Cause

Core router hardware failure, power supply failure, or software crash causing complete device outage. May also result from a fiber cut on all uplinks.

## Steps to Resolve

1. Verify the router is unreachable via SNMP and SSH
2. Check if the standby/backup router has taken over (VRRP/HSRP state)
3. If failover did not occur automatically, trigger manual failover
4. Contact the data center team to perform physical inspection
5. If hardware failure confirmed, initiate RMA process
6. Once replacement arrives, restore configuration from backup
7. Verify BGP sessions re-establish with all peers
8. Monitor for 30 minutes to confirm stability

## Escalation Path

If failover does not resolve within 15 minutes, escalate to Network Architecture team and open a P1 bridge call.
