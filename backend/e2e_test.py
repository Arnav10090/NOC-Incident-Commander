"""End-to-end test of the full incident lifecycle against the live server."""
import json
import sys
import urllib.request

BASE = "http://localhost:8000/api"
PASS = 0
FAIL = 0


class SmartRedirectHandler(urllib.request.HTTPRedirectHandler):
    """Follow redirects while preserving method and body."""
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        m = req.get_method()
        data = req.data
        newreq = urllib.request.Request(
            newurl, data=data, method=m,
            headers={k: v for k, v in req.header_items()
                     if k.lower() not in ("host", "content-length")},
        )
        return newreq


opener = urllib.request.build_opener(SmartRedirectHandler)


def req(method, path, body=None):
    url = f"{BASE}{path}"
    data = json.dumps(body).encode() if body else None
    r = urllib.request.Request(url, data=data, method=method)
    if data:
        r.add_header("Content-Type", "application/json")
    try:
        resp = opener.open(r)
        raw = resp.read()
        return resp.status, json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        raw = e.read()
        try:
            return e.code, json.loads(raw) if raw else {}
        except Exception:
            return e.code, {"_raw": raw.decode(errors="replace")}


def check(label, condition):
    global PASS, FAIL
    if condition:
        PASS += 1
        print(f"  PASS  {label}")
    else:
        FAIL += 1
        print(f"  FAIL  {label}")


print("=" * 60)
print("E2E TEST: Full Incident Lifecycle")
print("=" * 60)

# Step 1: Health check
print("\n--- Step 1: Health check ---")
status, data = req("GET", "/health")
check("Server is healthy", status == 200 and data.get("status") == "ok")

# Step 2: Generate topology
print("\n--- Step 2: Generate topology ---")
status, topo = req("POST", "/topology/generate")
check("Topology generated", status == 200)
if status != 200:
    print(f"  ERROR: status={status}, body={json.dumps(topo)[:200]}")
    sys.exit(1)
devices = topo["devices"]
switches = [d for d in devices if d["type"] == "switch"]
check(f"Has switches ({len(switches)})", len(switches) > 5)
target_switches = switches[:6]
print(f"  Target devices: {[d['id'] for d in target_switches]}")

# Step 3: Inject alarms to trigger a storm
print("\n--- Step 3: Inject alarms (trigger storm) ---")
for dev in target_switches:
    status, alarm = req("POST", "/alarms", {
        "device_id": dev["id"],
        "alarm_type": "link_down",
        "severity": "critical",
    })
    check(f"Alarm on {dev['id']}", status in (200, 201))

# Step 4: Verify storm detected
print("\n--- Step 4: Verify storm ---")
status, storms = req("GET", "/alarms/storms")
check("Storm list OK", status == 200)
check(f"Storm detected ({len(storms)} storms)", len(storms) > 0)
storm_id = storms[0]["id"] if storms else None
if storm_id:
    print(f"  Storm ID: {storm_id}")
    print(f"  Alarm count: {len(storms[0]['alarm_ids'])}")

# Step 5: Create incident from storm
print("\n--- Step 5: Create incident ---")
if storm_id:
    status, incident = req("POST", "/incidents", {"storm_id": storm_id})
    check("Incident created (201)", status == 201)
    if status != 201:
        print(f"  ERROR: status={status}, body={json.dumps(incident)[:300]}")
        sys.exit(1)
    candidates = incident.get("candidates", [])
    check(f"Has candidates ({len(candidates)})", len(candidates) > 0)
    check("Status is valid", incident["status"] in ("awaiting_approval", "escalated"))
    check("Has alarm_count", incident["alarm_count"] > 0)
    check("Has affected_device_count", incident["affected_device_count"] > 0)

    incident_id = incident["id"]
    top = candidates[0]
    print(f"  Incident ID: {incident_id}")
    print(f"  Status: {incident['status']}")
    print(f"  Top candidate: {top['device_id']} (rank {top['rank']}, "
          f"score {top['score']:.4f}, conf {top['confidence']:.4f})")
    sigs = top["signals"]
    print(f"  Signals: coverage={sigs['coverage']:.2f} precision={sigs['precision']:.2f} "
          f"time_first={sigs['time_first']:.2f} silence={sigs['silence']:.2f} "
          f"direct={sigs['direct_evidence']:.2f} change={sigs['change_correlation']:.2f}")

    # Step 6: Get incident by ID
    print("\n--- Step 6: Get incident by ID ---")
    status, got = req("GET", f"/incidents/{incident_id}")
    check("GET incident OK", status == 200)
    check("ID matches", got["id"] == incident_id)

    # Step 7: List incidents
    print("\n--- Step 7: List incidents ---")
    status, all_inc = req("GET", "/incidents")
    check("List OK", status == 200)
    check("Has our incident", any(i["id"] == incident_id for i in all_inc))

    # Step 8: Get timeline
    print("\n--- Step 8: Timeline ---")
    status, timeline = req("GET", f"/incidents/{incident_id}/timeline")
    check("Timeline OK", status == 200)
    event_types = [e["event_type"] for e in timeline]
    check("Has storm_detected event", "storm_detected" in event_types)
    check("Has analysis_started event", "analysis_started" in event_types)
    check("Has analysis_complete event", "analysis_complete" in event_types)
    print(f"  Events: {event_types}")

    # Step 9: Approve incident
    print("\n--- Step 9: Approve ---")
    status, approved = req("POST", f"/incidents/{incident_id}/approve")
    check("Approve OK", status == 200)
    check("Status is approved", approved["status"] == "approved")
    check("Has resolved_at", approved["resolved_at"] is not None)

    # Step 10: Verify approve timeline event
    print("\n--- Step 10: Verify approve timeline ---")
    status, timeline2 = req("GET", f"/incidents/{incident_id}/timeline")
    event_types2 = [e["event_type"] for e in timeline2]
    check("Has approved event", "approved" in event_types2)

    # Step 11: Create a second incident and reject it
    print("\n--- Step 11: Reject flow ---")
    status2, inc2 = req("POST", "/incidents", {"storm_id": storm_id})
    if status2 == 201:
        inc2_id = inc2["id"]
        status, rejected = req("POST", f"/incidents/{inc2_id}/reject")
        check("Reject OK", status == 200)
        check("Status is rejected", rejected["status"] == "rejected")

    # Step 12: Create a third incident and escalate it
    print("\n--- Step 12: Escalate flow ---")
    status3, inc3 = req("POST", "/incidents", {"storm_id": storm_id})
    if status3 == 201:
        inc3_id = inc3["id"]
        status, escalated = req("POST", f"/incidents/{inc3_id}/escalate")
        check("Escalate OK", status == 200)
        check("Status is escalated", escalated["status"] == "escalated")

    # Step 13: 404 on nonexistent incident
    print("\n--- Step 13: Error handling ---")
    status, _ = req("GET", "/incidents/nonexistent")
    check("404 on bad ID", status == 404)
    status, _ = req("POST", "/incidents/nonexistent/approve")
    check("404 on bad approve", status == 404)
    status, _ = req("POST", "/incidents", {"storm_id": "nonexistent"})
    check("404 on bad storm_id", status == 404)

else:
    print("  SKIP: No storm detected, cannot test incidents")

# Summary
print("\n" + "=" * 60)
print(f"RESULTS: {PASS} passed, {FAIL} failed out of {PASS + FAIL}")
print("=" * 60)
sys.exit(1 if FAIL else 0)
