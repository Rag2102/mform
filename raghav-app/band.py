"""Reads steps, sleep, heart rate and weight from the Google Health app, for a Fitbit or other band connected to it.

You sign in on Google's own page. The keys Google gives back stay in data/band.json on this computer, readable only by
your account here, and never go into backups or to the page. This app can only read; it can't change anything in Google Health.
"""
import base64, datetime as D, hashlib, json, os, re, secrets, threading, time
import urllib.error, urllib.parse, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
KEYS = os.path.join(os.environ.get("RAGHAV_DATA") or os.path.join(HERE, "data"), "band.json")
AUTH = os.environ.get("BAND_AUTH", "https://accounts.google.com/o/oauth2/v2/auth")
TOKEN = os.environ.get("BAND_TOKEN", "https://oauth2.googleapis.com/token")
REVOKE = os.environ.get("BAND_REVOKE", "https://oauth2.googleapis.com/revoke")
API = os.environ.get("BAND_API", "https://health.googleapis.com/v4")
SCOPE = "https://www.googleapis.com/auth/googlehealth.%s.readonly"
SCOPES = [SCOPE % s for s in ("activity_and_fitness", "sleep", "health_metrics_and_measurements")]
FAMILY = "users/me/dataSourceFamilies/all-sources"
lock, waiting = threading.RLock(), {}


class Trouble(Exception):
    """Something to tell the person, in words. again: they need to sign in once more."""
    def __init__(self, text, again=False):
        super().__init__(text)
        self.again = again


def load():
    try:
        with open(KEYS, encoding="utf-8") as f:
            return json.load(f)
    except (FileNotFoundError, ValueError):
        return {}


def store(k):
    fd = os.open(KEYS + ".tmp", os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump(k, f)
    os.replace(KEYS + ".tmp", KEYS)


def status():
    k = load()
    return {"setup": bool(k.get("id")), "on": bool(k.get("refresh")), "again": bool(k.get("again")), "last": k.get("last"),
            "sees": [s for s in SCOPES if s in k.get("scopes", [])] and {"moving": SCOPES[0] in k.get("scopes", []), "sleep": SCOPES[1] in k.get("scopes", []), "heart": SCOPES[2] in k.get("scopes", [])}}


def setup(client, secret):
    client, secret = str(client).strip(), str(secret).strip()
    if not re.fullmatch(r"[\w-]{6,120}\.apps\.googleusercontent\.com", client):
        raise Trouble("The client ID should end in .apps.googleusercontent.com. Copy it again.")
    if not re.fullmatch(r"[\w-]{10,120}", secret):
        raise Trouble("The client secret doesn't look right. Copy it again.")
    with lock:
        store({"id": client, "secret": secret})


def start(home):
    k = load()
    if not k.get("id"):
        raise Trouble("Add your client ID and secret first.")
    state, proof = secrets.token_urlsafe(24), secrets.token_urlsafe(48)
    waiting.clear()
    waiting[state] = (time.time(), proof, home + "/band/done")
    ask = {"client_id": k["id"], "redirect_uri": home + "/band/done", "response_type": "code", "scope": " ".join(SCOPES), "access_type": "offline", "prompt": "consent",
           "state": state, "code_challenge_method": "S256", "code_challenge": base64.urlsafe_b64encode(hashlib.sha256(proof.encode()).digest()).decode().rstrip("=")}
    return AUTH + "?" + urllib.parse.urlencode(ask)


def post_form(url, form):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, urllib.parse.urlencode(form).encode()), timeout=25) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        try:
            why = json.load(e).get("error", "")
        except ValueError:
            why = ""
        if why == "invalid_grant":
            raise Trouble("Google has ended the connection. Sign in again.", True)
        if why in ("invalid_client", "unauthorized_client"):
            raise Trouble("Google didn't accept the client ID and secret. Check both and save them again.")
        raise Trouble("Google said no (%s). Try again in a minute." % (why or e.code))
    except OSError:
        raise Trouble("Google couldn't be reached. Check your internet.")


def done(query):
    q = {k: v[0] for k, v in urllib.parse.parse_qs(query).items()}
    at, proof, back = waiting.pop(q.get("state", ""), (0, "", ""))
    if time.time() - at > 900:
        raise Trouble("That sign-in is no longer valid. Start it again from the app.")
    if q.get("error") or not q.get("code"):
        raise Trouble("Sign-in was cancelled, so nothing was connected.")
    with lock:
        k = load()
        t = post_form(TOKEN, {"client_id": k["id"], "client_secret": k["secret"], "code": q["code"], "code_verifier": proof, "redirect_uri": back, "grant_type": "authorization_code"})
        if not t.get("refresh_token"):
            raise Trouble("Google didn't give a lasting connection. Start again and allow everything it asks.")
        scopes = [s for s in t.get("scope", " ".join(SCOPES)).split() if s in SCOPES]
        if not scopes:
            raise Trouble("Nothing was allowed, so there is nothing to read. Start again and tick the boxes.")
        store({"id": k["id"], "secret": k["secret"], "refresh": t["refresh_token"], "access": t["access_token"], "until": time.time() + int(t.get("expires_in", 3600)) - 90, "scopes": scopes})


def access(force=False):
    with lock:
        k = load()
        if not k.get("refresh"):
            raise Trouble("The band isn't connected yet.")
        if force or time.time() > k.get("until", 0):
            try:
                t = post_form(TOKEN, {"client_id": k["id"], "client_secret": k["secret"], "refresh_token": k["refresh"], "grant_type": "refresh_token"})
            except Trouble as err:
                if err.again:
                    store(dict(k, again=True))
                raise
            k.update(access=t["access_token"], until=time.time() + int(t.get("expires_in", 3600)) - 90, again=False)
            k["refresh"] = t.get("refresh_token", k["refresh"])
            store(k)
        return k["access"]


def call(path, body=None, query=None):
    url = "%s/users/me/%s%s" % (API, path, "?" + urllib.parse.urlencode(query) if query else "")
    for turn in range(4):
        r = urllib.request.Request(url, json.dumps(body).encode() if body is not None else None, {"Authorization": "Bearer " + access(turn == 1), "Accept": "application/json", "Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(r, timeout=30) as f:
                return json.load(f)
        except urllib.error.HTTPError as e:
            text = e.read(4000).decode("utf-8", "replace")
            if e.code == 401 and turn == 0:
                continue
            if e.code in (429, 500, 502, 503, 504) and turn < 3:
                time.sleep(min(8, float(e.headers.get("Retry-After") or 0) or 1.5 * 2 ** turn))
                continue
            if "ACCOUNT_NOT_LINKED" in text:
                raise Trouble("This Google account has no Google Health data yet. Open the Google Health app on your phone, sign in with the same account and sync your band.")
            if "SERVICE_DISABLED" in text or "has not been used in project" in text:
                raise Trouble("The Google Health API is switched off in your Google Cloud project. Enable it, wait a minute, then sync.")
            if e.code in (401, 403):
                raise Trouble("Google didn't allow this. Sign in again and tick every box.", True)
            raise Trouble("Google Health answered with an error (%d). Try again later." % e.code)
        except OSError:
            raise Trouble("Google couldn't be reached. Check your internet.")
    raise Trouble("Google Health is busy. Try again in a few minutes.")


day = lambda d: {"year": d.year, "month": d.month, "day": d.day}
key = lambda d: "%04d-%02d-%02d" % (d["year"], d["month"], d["day"])
num = lambda v: float(v or 0)


def daily(kind, first, last, step):
    """One total for each day, asked for in pieces no longer than Google allows."""
    while first < last:
        end, page = min(last, first + D.timedelta(step)), None
        while True:
            body = {"range": {"start": {"date": day(first), "time": {}}, "end": {"date": day(end), "time": {}}}, "windowSizeDays": 1, "dataSourceFamily": FAMILY}
            if page:
                body["pageToken"] = page
            got = call("dataTypes/%s/dataPoints:dailyRollUp" % kind, body)
            for p in got.get("rollupDataPoints", []):
                yield key(p["civilStartTime"]["date"]), p
            page = got.get("nextPageToken")
            if not page:
                break
        first = end


def points(kind, flt, size=25):
    page = None
    while True:
        q = {"dataSourceFamily": FAMILY, "filter": flt, "pageSize": size}
        if page:
            q["pageToken"] = page
        got = call("dataTypes/%s/dataPoints:reconcile" % kind, query=q)
        yield from got.get("dataPoints", [])
        page = got.get("nextPageToken")
        if not page:
            return


def when(text, offset):
    """Google's UTC time and offset ("19800s") as the local clock time where you slept."""
    t = D.datetime.strptime(re.sub(r"(\.\d+)?Z$", "", text), "%Y-%m-%dT%H:%M:%S")
    return t + D.timedelta(seconds=float((offset or "0s").rstrip("s")))


SHORT = {"AWAKE": "w", "RESTLESS": "w", "LIGHT": "l", "ASLEEP": "l", "DEEP": "d", "REM": "r"}


def night(s):
    i = s["interval"]
    a, b, sums = when(i["startTime"], i.get("startUtcOffset")), when(i["endTime"], i.get("endUtcOffset")), s.get("summary") or {}
    segs = []
    for x in sorted(s.get("stages") or [], key=lambda x: x["startTime"]):
        f, t, c = when(x["startTime"], x.get("startUtcOffset") or i.get("startUtcOffset")), when(x["endTime"], x.get("endUtcOffset") or i.get("endUtcOffset")), SHORT.get(x.get("type"))
        n = round((t - f).total_seconds() / 60)
        if c and n > 0:
            segs.append([round((f - a).total_seconds() / 60), n, c])
    by = {k: sum(n for _, n, c in segs if c == k) for k in "wldr"}
    out = {"from": a.strftime("%H:%M"), "to": b.strftime("%H:%M"), "asleep": round(num(sums.get("minutesAsleep"))) or sum(by[k] for k in "ldr") or round((b - a).total_seconds() / 60), "awake": round(num(sums.get("minutesAwake"))) or by["w"]}
    if s.get("type") == "STAGES" and segs:
        out.update(deep=by["d"], light=by["l"], rem=by["r"], segs=segs[:200])
    return b.strftime("%Y-%m-%d"), out, not (s.get("metadata") or {}).get("nap") and (s.get("metadata") or {}).get("mainSleep", True)


def sync(days=30, today=None):
    access()
    k = load()
    today = today or D.date.today()
    first, last, out, sees = today - D.timedelta(max(1, min(90, days)) - 1), today + D.timedelta(1), {}, k.get("scopes", [])
    put = lambda d, **v: out.setdefault(d, {}).update({a: b for a, b in v.items() if b})
    if SCOPES[0] in sees:
        for d, p in daily("steps", first, last, 90):
            put(d, steps=round(num((p.get("steps") or {}).get("countSum"))))
        for d, p in daily("distance", first, last, 90):
            put(d, km=round(num((p.get("distance") or {}).get("millimetersSum")) / 1e6, 1))
        for d, p in daily("total-calories", first, last, 14):
            put(d, kcal=round(num((p.get("totalCalories") or {}).get("kcalSum"))))
        for d, p in daily("active-zone-minutes", first, last, 90):
            z = p.get("activeZoneMinutes") or {}
            put(d, active=round(sum(num(z.get("sumIn%sHeartZone" % n)) for n in ("Cardio", "Peak", "FatBurn"))))
    if SCOPES[1] in sees:
        for p in points("sleep", 'sleep.interval.civil_end_time >= "%s"' % first.isoformat()):
            if p.get("sleep", {}).get("interval"):
                d, s, main = night(p["sleep"])
                old = out.get(d, {}).get("sleep")
                if main and (not old or s["asleep"] > old["asleep"]):
                    put(d, sleep=s)
    if SCOPES[2] in sees:
        for p in points("daily-resting-heart-rate", 'daily_resting_heart_rate.date >= "%s"' % first.isoformat(), 100):
            r = p.get("dailyRestingHeartRate") or {}
            if r.get("date"):
                put(key(r["date"]), rhr=round(num(r.get("beatsPerMinute"))))
        for d, p in daily("weight", first, last, 90):
            put(d, kg=round(num((p.get("weight") or {}).get("weightGramsAvg")) / 1000, 1))
    with lock:
        store(dict(load(), last=int(time.time() * 1000), again=False))
    return {"days": {d: v for d, v in out.items() if v and first.isoformat() <= d <= today.isoformat()}, "last": int(time.time() * 1000)}


def forget():
    with lock:
        k = load()
        if k.get("refresh"):
            try:
                urllib.request.urlopen(urllib.request.Request(REVOKE, urllib.parse.urlencode({"token": k["refresh"]}).encode()), timeout=10).close()
            except OSError:
                pass  # it can also be removed at myaccount.google.com/connections
        if os.path.exists(KEYS):
            os.remove(KEYS)
