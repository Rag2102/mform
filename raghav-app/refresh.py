"""Collects cricket, F1, football and hackathon listings into data/feed.json.

Only public listing pages are read. Nothing personal is sent. If a source fails,
the items it gave last time are kept and the failure is recorded in feed["sources"].
"""
import gzip, html, json, os, re, ssl, sys, tempfile, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
FEED = os.path.join(os.environ.get("RAGHAV_DATA") or os.path.join(HERE, "data"), "feed.json")
IST = timezone(timedelta(hours=5, minutes=30))
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/140 Safari/537.36"
CRICKET = "https://site.web.api.espn.com/apis/personalized/v2/scoreboard/header?sport=cricket&region=in&lang=en"
NCR = re.compile(r"\b(new delhi|delhi|noida|gurugram|gurgaon|faridabad|ghaziabad|sonipat|sonepat|dwarka|iiit-?d|dtu|nsut|igdtuw|ggsipu|jamia)\b", re.I)
DAYS_AHEAD, DAYS_BACK = 75, 5
# Men's internationals: the ten highest-ranked Test nations. Women's: only when one of these four is playing.
MEN = re.compile(r"India|Australia|England|South Africa|New Zealand|Pakistan|Sri Lanka|West Indies|Bangladesh|Afghanistan")
WOMEN = re.compile(r"(India|South Africa|Australia|England) Women")
# The four leagues, by the source's number and name. Nothing else domestic, no A teams and no under-19s.
CUPS = {"ipl": ("8048", "Indian Premier League"), "bbl": ("8044", "Big Bash League"), "wpl": ("21282", "Women's Premier League"), "sa20": ("21275", "SA20")}
# Python from python.org ships without certificates, so also trust the list macOS provides.
TLS = ssl.create_default_context()
if os.path.exists("/etc/ssl/cert.pem"):
    TLS.load_verify_locations("/etc/ssl/cert.pem")


def get(url, body=None):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "*/*", "Accept-Encoding": "gzip"})
    if body is not None:
        req.data = json.dumps(body).encode()
        req.add_header("Content-Type", "application/json")
    with urllib.request.urlopen(req, timeout=20, context=TLS) as r:
        raw = r.read()
        if r.headers.get("Content-Encoding") == "gzip":
            raw = gzip.decompress(raw)
        return raw.decode("utf-8", "replace")


def iso(s):
    """Any ISO timestamp to IST, or None."""
    if not s:
        return None
    try:
        d = datetime.fromisoformat(re.sub(r"\.\d+", "", str(s)).replace("Z", "+00:00"))
    except ValueError:
        return None
    if d.tzinfo is None:
        d = d.replace(tzinfo=IST)
    return d.astimezone(IST).isoformat(timespec="minutes")


def text(s, n=140):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", str(s or "")))).strip()[:n]


# Why play has stopped, in the source's own words. "Live" and anything else that isn't a stoppage is left out.
STOPPED = re.compile(r"rain|delay|light|wet|stump|lunch|\btea\b|dinner|drinks|break|stopp|suspend|interrupt|time ?out", re.I)


def pause(status):
    kind = status.get("type") or {}
    said = text(kind.get("description"), 60)
    return said if kind.get("state") == "in" and STOPPED.search(said) else ""


def parse_match(league, e):
    teams = [{"name": c.get("displayName", ""), "abbr": c.get("abbreviation", ""),
              "score": text(c.get("score"), 40)} for c in e.get("competitors", [])[:2]]
    names = [t["name"] for t in teams]
    series = league.get("name", "")
    cup = next((k for k, (n, name) in CUPS.items() if str(league.get("id")) == n or series == name), "")
    kind = str((e.get("class") or {}).get("internationalClassId"))  # 1 to 3: men's Test, ODI, T20I. 8 to 10: women's.
    women = kind in ("8", "9", "10") or any(n.endswith(" Women") for n in names) or cup == "wpl"
    top = any(WOMEN.fullmatch(n) for n in names) and kind in ("8", "9", "10") if women else any(MEN.fullmatch(n) for n in names) and kind in ("1", "2", "3")
    if not (cup or top) or re.search(r"Under-19|\bA vs\b", " vs ".join(names) + " " + series):
        return None
    india = top and any(n in ("India", "India Women") for n in names)
    status = e.get("fullStatus", {})
    return {"id": "cricket-%s" % e["id"], "sport": "cricket", "title": e.get("name", "").replace(" v ", " vs "),
            "series": series, "detail": text(e.get("description"), 120), "start": iso(e.get("date")),
            "end": iso(e.get("endDate")), "venue": e.get("location") or "", "url": e.get("link") or "",
            "state": e.get("status"), "summary": text(status.get("longSummary") or status.get("summary"), 160), "pause": pause(status),
            "teams": teams, "india": india, "top": bool(top), "cup": cup, "women": women, "event": str(e["id"]), "league": str(league.get("id") or "")}


def cricket_page(day=None):
    d = json.loads(get(CRICKET + ("&dates=" + day if day else "")))
    out = []
    for sport in d.get("sports", []):
        for league in sport.get("leagues", []):
            for e in league.get("events", []):
                m = parse_match(league, e)
                if m and m["start"]:
                    out.append(m)
    return out


def cricket():
    today = datetime.now(IST).date()
    days = [(today + timedelta(days=i)).strftime("%Y%m%d") for i in range(-DAYS_BACK, DAYS_AHEAD)]
    found, failed = {}, 0

    def one(day):
        try:
            return cricket_page(day)
        except Exception:
            return None
    with ThreadPoolExecutor(6) as ex:
        for page in ex.map(one, days):
            if page is None:
                failed += 1
            for m in page or []:
                found[m["id"]] = m
    if failed > DAYS_AHEAD // 4:
        raise RuntimeError("%d of %d days could not be read" % (failed, DAYS_AHEAD))
    return list(found.values())


def seasons():
    """When each league's season runs, so its page has something to say between seasons."""
    out = {}
    for k, (n, _) in CUPS.items():
        try:
            s = json.loads(get("https://site.web.api.espn.com/apis/v2/sports/cricket/%s/standings?region=in&lang=en" % n)).get("season") or {}
            a, b = iso(s.get("startDate")), iso(s.get("endDate"))
            if a and b:
                out[k] = {"start": a[:10], "end": b[:10]}
        except Exception:
            pass
    return out


def f1():
    out = []
    now = datetime.now(IST)
    for year in (now.year, now.year + 1):
        d = json.loads(get("https://site.api.espn.com/apis/site/v2/sports/racing/f1/scoreboard?dates=%d" % year))
        for c in d["leagues"][0].get("calendar", []):
            if c.get("startDate"):
                out.append({"id": "f1-%s-%s" % (year, c["startDate"][:10]), "sport": "f1", "title": c["label"],
                            "series": "Formula 1 %d" % year, "detail": "Race weekend", "start": iso(c["startDate"]),
                            "end": iso(c.get("endDate")), "venue": "", "url": "https://www.formula1.com/en/racing/%d" % year,
                            "teams": [], "weekend": True})
    return out


def football():
    now = datetime.now(IST)
    after = (now.replace(day=1) + timedelta(days=32)).replace(day=1)
    out = []
    for month in (now, after):  # this feed only accepts whole months
        d = json.loads(get("https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/scoreboard?limit=100&dates="
                           + month.strftime("%Y%m")))
        for e in d.get("events", []):
            comp = e["competitions"][0]
            teams = sorted(comp.get("competitors", []), key=lambda c: c.get("homeAway") != "home")
            names = [c["team"]["displayName"] for c in teams]
            out.append({"id": "epl-" + e["id"], "sport": "football", "title": " vs ".join(names) or e["name"],
                        "series": "Premier League", "detail": "", "start": iso(e["date"]), "end": None,
                        "venue": (comp.get("venue") or {}).get("fullName", ""),
                        "url": "https://www.espn.in/football/match/_/gameId/" + e["id"], "teams": []})
    return out


def devfolio():
    out = []
    for start in (0, 20, 40):
        hits = json.loads(get("https://api.devfolio.co/api/search/hackathons",
                              {"type": "application_open", "from": start, "size": 20}))["hits"]["hits"]
        for h in hits:
            s = h["_source"]
            where = ", ".join(x for x in (s.get("city"), s.get("state")) if x)
            out.append({"id": "devfolio-" + s["slug"], "title": text(s["name"]), "source": "Devfolio",
                        "url": "https://%s.devfolio.co/" % s["slug"], "online": bool(s.get("is_online")),
                        "place": where, "start": iso(s.get("starts_at")), "end": iso(s.get("ends_at")),
                        "deadline": iso((s.get("hackathon_setting") or {}).get("reg_ends_at")),
                        "note": text(s.get("tagline")), "ncr": bool(NCR.search(where + " " + s["name"]))})
        if len(hits) < 20:
            break
    return out


def unstop():
    out = []
    for page in (1, 2, 3, 4):
        d = json.loads(get("https://unstop.com/api/public/opportunity/search-result?opportunity=hackathons"
                           "&oppstatus=open&per_page=30&page=%d" % page))["data"]["data"]
        for x in d:
            a = x.get("address_with_country_logo") or {}
            org = text((x.get("organisation") or {}).get("name"), 90)
            where = ", ".join(v for v in (a.get("city"), a.get("state")) if v)
            out.append({"id": "unstop-%s" % x["id"], "title": text(x["title"]), "source": "Unstop",
                        "url": x.get("seo_url") or "https://unstop.com/" + x["public_url"],
                        "online": x.get("region") == "online", "place": where, "start": None, "end": iso(x.get("end_date")),
                        "deadline": iso((x.get("regnRequirements") or {}).get("end_regn_dt")), "note": org,
                        "ncr": x.get("region") != "online" and bool(NCR.search(" ".join((where, org, x["title"]))))})
        if len(d) < 30:
            break
    return out


SOURCES = {"cricket": ("matches", cricket), "f1": ("matches", f1), "football": ("matches", football),
           "devfolio": ("hackathons", devfolio), "unstop": ("hackathons", unstop)}


def still_on(x, today):
    last = max(filter(None, (x.get("start"), x.get("end"), x.get("deadline"))), default=None)
    return last is None or last[:10] >= today


def refresh():
    try:
        with open(FEED, encoding="utf-8") as f:
            old = json.load(f)
    except (OSError, ValueError):
        old = {}
    now = datetime.now(IST)
    today = now.date().isoformat()
    feed = {"updated": now.isoformat(timespec="minutes"), "sources": {}, "matches": [], "hackathons": []}
    with ThreadPoolExecutor(len(SOURCES) + 1) as ex:
        jobs = {k: ex.submit(fn) for k, (_, fn) in SOURCES.items()}
        cups = ex.submit(seasons)
    feed["seasons"] = cups.result() or old.get("seasons") or {}
    for key, (bucket, _) in SOURCES.items():
        prev = (old.get("sources") or {}).get(key, {})
        try:
            items = jobs[key].result()
            if not items:
                raise RuntimeError("no items returned")
            state = {"ok": True, "at": feed["updated"]}
        except Exception as err:
            items = [x for x in old.get(bucket, []) if x.get("from") == key]
            state = {"ok": False, "at": prev.get("at"), "error": str(err)[:160]}
        items = [dict(x, **{"from": key}) for x in items if still_on(x, today)]
        feed[bucket] += items
        feed["sources"][key] = dict(state, count=len(items))
    os.makedirs(os.path.dirname(FEED), exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=os.path.dirname(FEED))
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump(feed, f, ensure_ascii=False)
    os.replace(tmp, FEED)
    return feed


if __name__ == "__main__":
    result = refresh()
    for name, s in result["sources"].items():
        print("%-10s %4d  %s" % (name, s["count"], "ok" if s["ok"] else "FAILED: " + s["error"]))
    sys.exit(0 if any(s["ok"] for s in result["sources"].values()) else 1)
