"""Check for undelivered updates independently of dashboard refreshes."""
import json
import sys
from watch import DATA, update, brief

# The last release verified when this watch was set up.
BASELINE = {"eia": ["2026-12-18", "80b23f6903ac24af"]}
SENT = DATA / "notified.json"


def pending(state, sent):
    out = {}
    for source in ("eia", "api"):
        r = state.get(source, {})
        week, fingerprint = sent.get(source, ("", ""))
        if r and (r["week"] > week or (r["week"] == week and r["id"] != fingerprint)):
            out[source] = {**r, "revision": r["week"] == week}
    return out


if __name__ == "__main__":
    sent = json.loads(SENT.read_text()) if SENT.exists() else BASELINE.copy()
    if sys.argv[1:] and sys.argv[1] == "ack":
        from watch import read
        for name, r in pending(brief(read()), sent).items():
            if r["id"] in sys.argv[2:]:
                sent[name] = [r["week"], r["id"]]
        tmp = SENT.with_suffix(".tmp")
        tmp.write_text(json.dumps(sent))
        tmp.replace(SENT)
    else:
        state = brief(update(True))
        print(json.dumps(dict(updates=pending(state, sent), review=state["apiLinks"],
                              issues=state["eiaIssues"] + state["apiIssues"],
                              checked=state["checked"]), indent=2))
