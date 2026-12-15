# Link Flap Troubleshooting

**Device type:** router, switch
**Fault type:** link_flap, link_down, interface_error

## Symptoms

- Interface toggling between up and down states rapidly
- Intermittent packet loss reported by monitoring systems
- CRC errors or input errors incrementing on the interface
- Alarm storm with repeated link_down and link_up events

## Root Cause

Faulty SFP transceiver, damaged fiber cable, dirty fiber connector, or auto-negotiation mismatch between connected devices.

## Steps to Resolve

1. Identify the flapping interface from alarm data
2. Check interface error counters (CRC, input errors, output errors)
3. Verify SFP transceiver light levels (Rx/Tx power within range)
4. If light levels are low, clean fiber connectors on both ends
5. If cleaning does not resolve, replace the SFP transceiver
6. If SFP replacement fails, test with a known-good fiber cable
7. If the issue persists, check for auto-negotiation mismatches
8. Disable and re-enable the interface after the fix

## Escalation Path

If link continues flapping after SFP and cable replacement, escalate to vendor support with interface diagnostics output.
