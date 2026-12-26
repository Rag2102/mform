"""Finds a freely licensed photo for a few words, from Wikimedia Commons and Wikipedia.

Only the search words are sent. Returns the picture with its author, licence and page, so
the app can always show where it came from.
"""
import html, json, re, threading, time, urllib.error, urllib.parse, urllib.request
from refresh import TLS

UA = "PersonalPlanner/1.0 (personal desktop app)"
COMMONS, WIKI = "commons.wikimedia.org", "en.wikipedia.org"
HOSTS = ("https://upload.wikimedia.org/", "https://thumb.wikimedia.org/")
BEST = " haswbstatement:P6731=Q63348069|P6731=Q63348049"  # featured and quality pictures, as judged by Commons
FREE = re.compile(r"^(cc0|cc.by(.sa)?\b|public domain|pd\b|no restrictions|fal\b|gfdl)", re.I)
DULL = re.compile(r"\b(map|maps|logo|diagram|chart|plan|flag|coat of arms|seal|poster|stamp|banknote|screenshot|graph|icon|drawing|painting|engraving|lithograph|manuscript|scan|newspaper|cover|cemetery|grave|funeral|corpse|accident|crash|crime|wreckage|satellite|landsat|sentinel|view of earth|iss\d+|1[78]\d\d|19[0-6]\d)\b", re.I)
NOT_IT = re.compile(r"\((?!.*(sport|mountain|lake|city|music)).*\)$|^list of|^history of|^outline of|\b(discography|filmography|video game|album)\b", re.I)
RUDE = re.compile(r"nud(e|ity|ist)|naked|topless|erotic|porn|sex|fetish|genital|penis|vulva|breasts?\b|lingerie|bdsm", re.I)
lock, last = threading.Lock(), [0.0]


class Busy(Exception):
    """The photo library asked us to come back later."""


def fetch(url, limit=12_000_000, tries=3):
    for i in range(tries):
        time.sleep(max(0, last[0] + 1.1 - time.time()))  # one request at a time, about a second apart
        last[0] = time.time()
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=20, context=TLS) as r:
                raw = r.read(limit + 1)
                if len(raw) > limit:
                    raise ValueError("too large")
                return raw
        except urllib.error.HTTPError as err:
            if err.code not in (429, 503) or i == tries - 1:
                raise Busy() if err.code in (429, 503) else err
            wait = err.headers.get("Retry-After") or ""
            time.sleep(min(8, int(wait) if wait.isdigit() else 3 * (i + 1)))


def ask(host, tries=3, **q):
    q.update(action="query", format="json", formatversion=2)
    d = json.loads(fetch("https://%s/w/api.php?%s" % (host, urllib.parse.urlencode(q)), tries=tries))
    if "error" in d:
        raise Busy()  # their search is overloaded now and then, and says so here
    return sorted((d.get("query") or {}).get("pages") or [], key=lambda p: p.get("index", 0))


INFO = {"prop": "imageinfo", "iiprop": "url|size|mime|extmetadata", "iiurlwidth": 1280,
        "iiextmetadatafilter": "LicenseShortName|Artist|Categories|Assessments"}


def plain(s, n=80):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", str(s or "")))).strip()[:n]


def name_of(s):
    """The photographer's name, without the notes some people write around it."""
    s = plain(s, 400)
    s = re.sub(r"^(this |the )?(photo|picture|image|file)( was| is|graph)?( taken| made| shot)?( by|:)\s*", "", s, flags=re.I)
    s = re.sub(r"\s+([.,;])", r"\1", re.split(r"\s*(?: \. |(?<=[a-z]{2})\. (?=[A-Z])|\(|https?:|, (?:please|licen[cs]ed)|\| )", s)[0])
    return s.strip(" .,;:")[:70].strip()


def usable(p):
    """The picture's details if it is a large, free, landscape photograph, or None."""
    i = (p.get("imageinfo") or [{}])[0]
    meta = {k: v.get("value") for k, v in (i.get("extmetadata") or {}).items()}
    w, h, name, licence = i.get("width") or 0, i.get("height") or 1, p.get("title", "").replace("File:", ""), plain(meta.get("LicenseShortName"), 40)
    if i.get("mime") != "image/jpeg" or w < 1200 or not 1.15 <= w / h <= 2.6 or not FREE.match(licence):
        return None
    words = re.sub(r"[_\-.,()]+", " ", name)
    if DULL.search(words) or RUDE.search(words + " " + str(meta.get("Categories") or "")) or not str(i.get("thumburl")).startswith(HOSTS):
        return None
    return {"src": i["thumburl"], "title": re.sub(r"\.jpe?g$", "", name, flags=re.I)[:120], "by": name_of(meta.get("Artist")) or "Wikimedia Commons",
            "licence": licence, "page": i.get("descriptionurl") or "", "key": name,
            "rank": (3 if "featured" in str(meta.get("Assessments")) else 2 if "quality" in str(meta.get("Assessments")) else 0) + (1 if 1.3 <= w / h <= 1.9 else 0) + (1 if w >= 2400 else 0)}


def stems(s):
    return {w[:5] for w in re.findall(r"[^\W\d_]{3,}", s.lower())}


def judged(words):
    """Photos that Commons editors voted the best, if any match."""
    return search(words, BEST, 1)


def search(words, extra="", tries=2):
    found = [x for x in map(usable, ask(COMMONS, tries, generator="search", gsrsearch=words + " filetype:bitmap" + extra, gsrnamespace=6, gsrlimit=30, **INFO)) if x]
    return sorted(found[:12], key=lambda x: -x["rank"])


def article(words):
    """Photos used in the Wikipedia articles that match best."""
    hits, want = ask(WIKI, generator="search", gsrsearch=words, gsrlimit=6, prop="info"), stems(words)
    names = [p["title"] for n, p in enumerate(hits) if not NOT_IT.search(p["title"]) and (n == 0 or stems(p["title"]) & want)][:2]
    out = []
    for name in names:
        found = [x for x in map(usable, ask(WIKI, titles=name, generator="images", gimlimit=60, **INFO)) if x]
        out += sorted(found, key=lambda x: -(x["rank"] + 2 * len(stems(x["title"]) & (want | stems(name)))))
    return out


def find(queries, seen=()):
    """The first good photo for any of the queries that isn't in `seen`: (details, jpeg) or None."""
    with lock:
        busy, stop = 0, time.time() + 40
        for q in queries:
            for how in (judged, article, search):
                if busy > 1 and how is not article:
                    continue  # their search is overloaded, so go straight to the articles
                if time.time() > stop:
                    raise Busy()
                try:
                    for x in how(q):
                        if x["key"] in seen:
                            continue
                        raw = fetch(x["src"])
                        if raw[:3] == b"\xff\xd8\xff":
                            return {k: v for k, v in x.items() if k not in ("src", "rank")}, raw
                except (Busy, OSError, ValueError):
                    busy += 1
        if busy:
            raise Busy()
        return None
