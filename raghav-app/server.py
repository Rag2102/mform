"""Runs Raghav's app on this computer only: http://127.0.0.1:4817

Everything you type is saved in data/my-data.json, photos in data/photos, and the last
14 days of older copies in data/backups. With --shared, as Start.command runs it, it uses the
Mac app's folder instead once there is one, so the app and the browser show the same things.
"""
import io, json, os, re, secrets, shutil, sys, tempfile, threading, time, urllib.parse, zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

APP = os.path.expanduser("~/Library/Application Support/Raghav")
if "--shared" in sys.argv[1:] and os.path.exists(os.path.join(APP, "my-data.json")):
    os.environ["RAGHAV_DATA"] = APP
import band, cricket, photos, refresh as feedlib  # after the lines above, because they look for the folder too

HERE = os.path.dirname(os.path.abspath(__file__))
STATIC, DATA = os.path.join(HERE, "static"), os.environ.get("RAGHAV_DATA") or os.path.join(HERE, "data")
MINE, PHOTOS, BACKUPS = os.path.join(DATA, "my-data.json"), os.path.join(DATA, "photos"), os.path.join(DATA, "backups")
PHOTO_NAME = re.compile(r"[0-9a-f]{12}\.jpg")
STATE_MAX, PHOTO_MAX, BACKUP_MAX = 20_000_000, 15_000_000, 600_000_000
PORT = int(os.environ.get("PORT", 4817))
HOSTS = {"127.0.0.1:%d" % PORT, "localhost:%d" % PORT}
TYPES = {".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
         ".json": "application/json", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json", ".txt": "text/plain; charset=utf-8"}
CSP = ("default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; manifest-src 'self'; font-src 'self'; "
       "img-src 'self' data: blob: https://thumb.wikimedia.org https://upload.wikimedia.org; form-action 'self'; base-uri 'none'; frame-ancestors 'none'")
STALE = 6 * 3600
save_lock, refresh_lock = threading.Lock(), threading.Lock()
live, tables = {"at": 0, "items": []}, {}


def write(path, raw):
    fd, tmp = tempfile.mkstemp(dir=os.path.dirname(path))
    with os.fdopen(fd, "wb") as f:
        f.write(raw)
    os.replace(tmp, path)


def read_mine():
    try:
        with open(MINE, encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return {"rev": 0, "state": None}


def keep_copy(label=None):
    """Copies the saved data before it changes: once a day, or under a name of its own."""
    if not os.path.exists(MINE):
        return
    name = "my-data-%s.json" % (label or time.strftime("%Y-%m-%d"))
    path = os.path.join(BACKUPS, name)
    if label or not os.path.exists(path):
        shutil.copyfile(MINE, path + ".tmp")
        os.replace(path + ".tmp", path)
    daily = sorted(f for f in os.listdir(BACKUPS) if re.fullmatch(r"my-data-\d{4}-\d\d-\d\d\.json", f))
    for old in daily[:-14]:
        os.remove(os.path.join(BACKUPS, old))


def make_zip():
    out = tempfile.TemporaryFile()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_STORED) as z:
        with save_lock:
            z.writestr("my-data.json", json.dumps(read_mine(), ensure_ascii=False, indent=1))
        for name in sorted(os.listdir(PHOTOS)):
            if PHOTO_NAME.fullmatch(name):
                z.write(os.path.join(PHOTOS, name), "photos/" + name)
    return out


def read_zip(raw):
    """Returns (state, photos) from a backup, or raises ValueError. Nothing is written here."""
    try:
        with zipfile.ZipFile(raw) as z:
            info = {i.filename: i for i in z.infolist()}
            if "my-data.json" not in info or info["my-data.json"].file_size > STATE_MAX:
                raise ValueError
            state = json.loads(z.read("my-data.json"))["state"]
            if not isinstance(state, dict):
                raise ValueError
            photos, total = {}, 0
            for name, i in info.items():
                if name.startswith("photos/") and PHOTO_NAME.fullmatch(name[7:]):
                    total += i.file_size
                    if i.file_size > PHOTO_MAX or total > BACKUP_MAX:
                        raise ValueError
                    data = z.read(name)
                    if data[:3] == b"\xff\xd8\xff":
                        photos[name[7:]] = data
            return state, photos
    except (zipfile.BadZipFile, KeyError, TypeError, AttributeError, RuntimeError, NotImplementedError, EOFError, zipfile.zlib.error) as err:
        raise ValueError(str(err))


def run_refresh():
    if not refresh_lock.acquire(blocking=False):
        return False
    try:
        feedlib.refresh()
        return True
    finally:
        refresh_lock.release()


def keep_fresh():
    while True:
        try:
            age = time.time() - os.path.getmtime(feedlib.FEED)
        except OSError:
            age = STALE + 1
        if age > STALE:
            try:
                run_refresh()
            except Exception as err:
                print("Refresh failed:", err)
        time.sleep(600)


class App(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def headers_for_safety(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Security-Policy", CSP)
        self.send_header("Referrer-Policy", "same-origin")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("Permissions-Policy", "microphone=(self), camera=(), geolocation=()")

    def send(self, code, body, ctype="application/json", keep=False):
        raw = body if isinstance(body, bytes) else json.dumps(body, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "private, max-age=31536000, immutable" if keep else "no-store")
        self.headers_for_safety()
        self.end_headers()
        self.wfile.write(raw)

    def allowed(self, writing=False):
        """Only this app's own pages may read or change the data."""
        if self.headers.get("Host") not in HOSTS:
            return False
        origin = self.headers.get("Origin")
        if origin and origin.split("://", 1)[-1] not in HOSTS:
            return False
        return not writing or self.headers.get("X-App") == "raghav"

    def body(self, limit):
        n = int(self.headers.get("Content-Length") or 0)
        if not 0 < n <= limit:
            raise ValueError("size")
        return self.rfile.read(n)

    def file(self, root, name):
        path = os.path.realpath(os.path.join(root, name))
        if not path.startswith(os.path.realpath(root) + os.sep) or not os.path.isfile(path):
            return self.send(404, {"error": "not found"})
        with open(path, "rb") as f:
            self.send(200, f.read(), TYPES.get(os.path.splitext(path)[1], "application/octet-stream"), keep=root == PHOTOS)

    def do_GET(self):
        if not self.allowed():
            return self.send(403, {"error": "blocked"})
        path = self.path.split("?")[0]
        if path == "/api/state":
            try:
                return self.send(200, read_mine())
            except ValueError:
                return self.send(500, {"error": "data/my-data.json is damaged. Fix or move that file, then reload."})
        if path == "/api/feed":
            try:
                with open(feedlib.FEED, "rb") as f:
                    return self.send(200, f.read())
            except OSError:
                return self.send(200, {"updated": None, "sources": {}, "matches": [], "hackathons": []})
        if path == "/api/live":
            if time.time() - live["at"] > 20:
                try:
                    live["items"] = feedlib.cricket_page()
                    live["at"] = time.time()
                except Exception:
                    return self.send(502, {"error": "scores unavailable"})
            return self.send(200, live["items"])
        m = re.fullmatch(r"/api/match/(\d{1,9})/(\d{1,9})", path)
        if m:
            try:
                return self.send(200, cricket.match(m.group(1), m.group(2)))
            except Exception:
                return self.send(502, {"error": "The scorecard couldn't be loaded. Try again in a moment."})
        m = re.fullmatch(r"/api/table/(ipl|bbl|wpl|sa20)", path)
        if m:
            at, rows = tables.get(m.group(1), (0, []))
            if time.time() - at > 600:
                try:
                    rows = cricket.table(feedlib.CUPS[m.group(1)][0])
                    tables[m.group(1)] = (time.time(), rows)
                except Exception:
                    return self.send(502, {"error": "The points table couldn't be loaded."})
            return self.send(200, rows)
        if path == "/api/band":
            return self.send(200, band.status())
        if path == "/band/done":
            try:
                band.done(self.path.partition("?")[2])
                go, note = "ok", ""
            except band.Trouble as err:
                go, note = "no", str(err)
            self.send_response(302)
            self.send_header("Location", "/?band=%s%s#fitness/sleep" % (go, "&why=" + urllib.parse.quote(note) if note else ""))
            self.send_header("Content-Length", "0")
            self.headers_for_safety()
            return self.end_headers()
        if path == "/api/photos":
            return self.send(200, sorted(f for f in os.listdir(PHOTOS) if PHOTO_NAME.fullmatch(f)))
        if path == "/api/backup":
            try:
                out = make_zip()
            except (ValueError, OSError):
                return self.send(500, {"error": "Couldn't make the backup."})
            with out:
                self.send_response(200)
                self.send_header("Content-Type", "application/zip")
                self.send_header("Content-Length", str(out.seek(0, 2)))
                self.send_header("Content-Disposition", 'attachment; filename="raghav-app-backup-%s.zip"' % time.strftime("%Y-%m-%d"))
                self.send_header("Cache-Control", "no-store")
                self.headers_for_safety()
                self.end_headers()
                out.seek(0)
                shutil.copyfileobj(out, self.wfile)
            return
        if path.startswith("/photos/"):
            return self.file(PHOTOS, path[8:])
        self.file(STATIC, path.lstrip("/") or "index.html")

    def do_PUT(self):
        if not self.allowed(True) or self.path != "/api/state":
            return self.send(403, {"error": "blocked"})
        try:
            new = json.loads(self.body(STATE_MAX))
            if not isinstance(new["state"], dict):
                raise ValueError
        except (ValueError, KeyError, TypeError, RecursionError):
            return self.send(400, {"error": "bad data"})
        with save_lock:
            try:
                now = read_mine()
            except ValueError:
                return self.send(500, {"error": "data/my-data.json is damaged. Fix or move that file, then reload."})
            if new.get("rev") != now["rev"]:
                return self.send(409, now)
            keep_copy()
            now = {"rev": now["rev"] + 1, "state": new["state"]}
            write(MINE, json.dumps(now, ensure_ascii=False, indent=1).encode())
        self.send(200, {"rev": now["rev"]})

    def do_POST(self):
        if not self.allowed(True):
            return self.send(403, {"error": "blocked"})
        if self.path == "/api/refresh":
            try:
                return self.send(200, {"ran": run_refresh()})
            except Exception as err:
                return self.send(502, {"error": str(err)[:200]})
        if self.path == "/api/photos":
            try:
                raw = self.body(PHOTO_MAX)
            except ValueError:
                return self.send(400, {"error": "Photo is too large."})
            if raw[:3] != b"\xff\xd8\xff":
                return self.send(400, {"error": "Not a photo."})
            name = secrets.token_hex(6) + ".jpg"
            write(os.path.join(PHOTOS, name), raw)
            return self.send(200, {"name": name})
        if self.path.startswith("/api/band/"):
            try:
                ask = json.loads(self.body(20_000))
                what = self.path[10:]
                if what == "setup":
                    band.setup(ask["id"], ask["secret"])
                    return self.send(200, band.status())
                if what == "start":
                    return self.send(200, {"url": band.start("http://localhost:%d" % PORT)})
                if what == "sync":
                    return self.send(200, band.sync(int(ask.get("days", 30))))
                if what == "forget":
                    band.forget()
                    return self.send(200, band.status())
            except band.Trouble as err:
                return self.send(409, {"error": str(err), "again": err.again})
            except (ValueError, KeyError, TypeError, AttributeError):
                return self.send(400, {"error": "Google Health sent something this app doesn't understand."})
            return self.send(404, {"error": "not found"})
        if self.path == "/api/find-photo":
            try:
                ask = json.loads(self.body(20_000))
                words = [re.sub(r"[^\w\s'-]+", " ", q)[:80].strip() for q in ask["q"][:4]]
                hit = photos.find([q for q in words if q], [str(x) for x in ask.get("seen", [])][-60:])
            except photos.Busy:
                return self.send(503, {"error": "The photo library is busy."})
            except (ValueError, KeyError, TypeError, AttributeError):
                return self.send(400, {"error": "bad data"})
            except Exception:
                return self.send(502, {"error": "The photo library couldn't be reached."})
            if not hit:
                return self.send(404, {"error": "No photo found."})
            name = secrets.token_hex(6) + ".jpg"
            write(os.path.join(PHOTOS, name), hit[1])
            return self.send(200, dict(hit[0], f=name))
        if self.path == "/api/restore":
            try:
                state, shots = read_zip(io.BytesIO(self.body(BACKUP_MAX)))
            except ValueError:
                return self.send(400, {"error": "That file isn't a backup from this app."})
            with save_lock:
                try:
                    rev = read_mine()["rev"]
                except ValueError:
                    rev = 0
                keep_copy("before-restore-" + time.strftime("%Y-%m-%d-%H%M%S"))
                for name, data in shots.items():
                    write(os.path.join(PHOTOS, name), data)
                write(MINE, json.dumps({"rev": rev + 1, "state": state}, ensure_ascii=False, indent=1).encode())
            return self.send(200, {"photos": len(shots)})
        self.send(404, {"error": "not found"})

    def do_DELETE(self):
        m = re.fullmatch(r"/api/photos/([0-9a-f]{12}\.jpg)", self.path)
        if not self.allowed(True) or not m:
            return self.send(403, {"error": "blocked"})
        try:
            os.remove(os.path.join(PHOTOS, m.group(1)))
        except FileNotFoundError:
            pass
        self.send(200, {"ok": True})


if __name__ == "__main__":
    os.makedirs(PHOTOS, exist_ok=True)
    os.makedirs(BACKUPS, exist_ok=True)
    try:
        server = ThreadingHTTPServer(("127.0.0.1", PORT), App)
    except OSError:
        sys.exit("The app is already running at http://127.0.0.1:%d" % PORT)
    threading.Thread(target=keep_fresh, daemon=True).start()
    print("Raghav's app is running at http://127.0.0.1:%d  (Control-C stops it)" % PORT, flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
