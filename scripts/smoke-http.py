#!/usr/bin/env python3
"""End-to-end HTTP smoke test for the local demo daily."""
import json, os, time, urllib.request, http.cookiejar

BASE = os.environ.get("DK_BASE", "http://localhost:3030")
jar = http.cookiejar.CookieJar()
opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))

def call(method, path, body=None):
    req = urllib.request.Request(BASE + path, method=method,
        data=json.dumps(body).encode() if body is not None else None,
        headers={"content-type": "application/json", "origin": BASE})
    with opener.open(req, timeout=15) as r:
        return json.load(r)

st = call("GET", "/api/game/rarity/status")
print("status:", st["ok"], st["puzzle"]["displayNumber"], st["puzzle"]["date"])
start = call("POST", "/api/game/rarity/start", {})
assert start["ok"], start
aid = start["state"]["attemptId"]
print("started:", start["state"]["phase"], "round", start["state"]["ordinal"])

answers = ["Emu", "Groundhog Day", "Brazil", "Californium", "hummus"]
for i in range(1, 6):
    if i == 5:
        # exercise the typo-confirm suggestion flow on the last round
        sugg = call("POST", f"/api/attempt/{aid}/resolve",
                    {"ordinal": i, "requestId": f"sg{i}", "action": "submit", "value": "Hummuss"})
        assert not sugg["ok"] and sugg.get("code") == "suggestion", sugg
        print("suggestion offered:", sugg["message"])
        res = call("POST", f"/api/attempt/{aid}/resolve",
                   {"ordinal": i, "requestId": f"cf{i}", "action": "confirm",
                    "value": "Hummuss", "candidateToken": sugg["suggestion"]["token"]})
    else:
        res = call("POST", f"/api/attempt/{aid}/resolve",
                   {"ordinal": i, "requestId": f"rq{i}", "action": "submit", "value": answers[i-1]})
    assert res["ok"], res
    rev = res["state"]["reveal"]
    print(f"round {i}: {rev['outcome']} +{rev['points']}",
          rev.get("acceptedAnswer", {}).get("canonical", ""),
          rev.get("acceptedAnswer", {}).get("tierLabel", ""))
    if i < 5:
        adv = call("POST", f"/api/attempt/{aid}/advance", {"resolvedOrdinal": i, "requestId": f"ad{i}"})
        assert adv["ok"] and adv["state"]["phase"] == "armed", adv

fin = call("POST", f"/api/attempt/{aid}/advance", {"resolvedOrdinal": 5, "requestId": "ad5"})
assert fin["ok"] and fin["state"]["phase"] == "completed", fin
recap = fin["state"]["recap"]
print("TOTAL:", recap["total"], "/ 500 — rarest:", recap.get("rarest"))
print("streaks:", recap["currentStreak"], recap["bestStreak"])

share = call("POST", f"/api/attempt/{aid}/share", {"comparison": False})
assert share["ok"], share
print("share text:\n" + share["text"])
print("ALL HTTP CHECKS PASSED")
