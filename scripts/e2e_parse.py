"""F1.6: сквозная проверка парсинга через /api-v2 (без выдачи секретов).
usage: python3 e2e_parse.py <account_url> [after_date YYYY-MM-DD] [timeout_s]
Регистрирует владельца, заводит креатора через инвайт (POST /creators в API нет),
привязывает аккаунт, запускает задачу и ждёт ролики в /analytics/content."""
import json, sys, time, uuid, urllib.request, urllib.error, http.cookiejar
BASE = "http://localhost:8000/api-v2"
jar = http.cookiejar.CookieJar()
op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))

def call(method, path, body=None, token=None, headers=None):
    h = {"Content-Type": "application/json", **(headers or {})}
    if token: h["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(BASE + path, data=json.dumps(body).encode() if body is not None else None, headers=h, method=method)
    try:
        with op.open(req, timeout=30) as r:
            raw = r.read(); return r.status, (json.loads(raw) if raw else None)
    except urllib.error.HTTPError as e:
        raw = e.read(); 
        try: return e.code, json.loads(raw)
        except Exception: return e.code, raw.decode()[:300]

url = sys.argv[1]; after = sys.argv[2] if len(sys.argv) > 2 else None; timeout = int(sys.argv[3]) if len(sys.argv) > 3 else 600
ts = int(time.time())
s, r = call("POST", "/auth/register", {"workspace_name": f"E2E {ts}", "email": f"owner+{ts}@smip-demo.ru", "password": "DemoPass123!"})
assert s == 201, (s, r); owner = r["access_token"]; print("owner registered")
s, inv = call("POST", "/team/invites", {"role": "creator", "email": f"creator+{ts}@smip-demo.ru", "expires_in_days": 7, "tags": ["e2e"]}, owner, {"Idempotency-Key": str(uuid.uuid4())})
assert s == 201, (s, inv)
s, r = call("POST", "/team/invites/accept", {"token": inv["token"], "name": "E2E Creator", "email": f"creator+{ts}@smip-demo.ru", "password": "DemoPass123!"})
assert s == 201, (s, r); print("creator accepted")
s, lst = call("GET", "/creators", token=owner); assert s == 200 and lst["total"] == 1, (s, lst)
cid = lst["items"][0]["id"]
s, acc = call("POST", f"/creators/{cid}/accounts", {"url": url, "is_search_articles": False}, owner)
assert s in (200, 201, 202), (s, acc); ub = acc["id"]; print("account", acc.get("platform"), acc.get("username"), "user_blogger", ub)
if after:
    s, r = call("PATCH", f"/bloggers/{ub}/parsing", {"first_parsing_date": after}, owner); print("first_parsing_date", s)
s, job = call("POST", "/parsing-jobs", {"user_blogger_id": ub}, owner, {"Idempotency-Key": str(uuid.uuid4())})
assert s == 202, (s, job); jid = job.get("job_id") or job.get("id"); print("job", jid)
t0 = time.time(); last = None
while time.time() - t0 < timeout:
    s, j = call("GET", f"/parsing-jobs/{jid}", token=owner)
    st = (j or {}).get("status")
    if st != last: print(f"{int(time.time()-t0):>4}s status={st} saved={j.get('saved_items_count')} tokens={j.get('tokens_spent')} err={j.get('error_code')} {(j.get('error_message') or '')[:160]}"); last = st
    if st in ("finished", "failed"): break
    time.sleep(5)
s, c = call("GET", f"/analytics/content?blogger_ids={ub}&limit=5", token=owner)
print("analytics/content", s, "total=", (c or {}).get("total"))
for it in (c or {}).get("items", [])[:5]: print("  ", it["content_date"], it["views"], it["likes"], it["link"][:60], "|", (it.get("description") or "—")[:50])
s, q = call("GET", "/me/quota", token=owner); print("quota", s, q)
s, d = call("GET", f"/creators/{cid}", token=owner); print("account parsing_status:", [(a.get("platform"), a.get("parsing_status"), a.get("status")) for a in (d or {}).get("accounts", [])])
