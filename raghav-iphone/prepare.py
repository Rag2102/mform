"""Gets the iPhone app ready to build.

  python3 prepare.py          copies the screens from ../raghav-app and rewords what only makes sense on a computer
                              (run this once after downloading the code, before opening the project in Xcode)
  python3 prepare.py data     also packs a copy of your data, which the app opens with the first time

Your Mac app and its data are only read, never changed.
"""
import os, re, shutil, sys, time, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
MAC, APP = os.path.join(HERE, "..", "raghav-app"), os.path.join(HERE, "Raghav")
WEB = os.path.join(APP, "web")
SKIP = {"app.webmanifest", ".DS_Store"}

# file: [(what it says in the browser, what it says on the iPhone), ...]. Each one has to be found, or this stops.
# ../raghav-mac/build.py starts from the same list.
CHANGES = {
    "index.html": [
        ('<link rel="manifest" href="app.webmanifest">\n', ""),
        ('<link rel="stylesheet" href="app.css">', '<link rel="stylesheet" href="app.css">\n<link rel="stylesheet" href="phone.css">\n<script src="early.js"></script>'),
        ('<script type="module" src="app.js"></script>', '<script type="module" src="app.js"></script>\n<script type="module" src="phone.js"></script>'),
        ("The app has lost its connection to this computer's server and will keep trying. Check that the Start window is open.", "The app will keep trying. If this message stays, free some space on your iPhone."),
    ],
    "ui.js": [
        ('  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();\n  setTimeout(() => URL.revokeObjectURL(a.href), 5000);', "  window.phone.share(text, name);"),
    ],
    "app.js": [
        ("A copy of what you have now is kept in the app's data/backups folder first.", "A copy of what you have now is kept on this iPhone first."),
        ("Open the downloaded file to add it to Calendar.", "Press Add All to put it in Calendar."),
        ("Spreadsheet downloaded.", "Choose where to save it."),
    ],
    "views.js": [
        ("Notifications are on. They arrive while the app is open in your browser.", "Reminders are on, and arrive even when the app is closed."),
        ("\"Notifications are blocked. Allow them for this page in your browser's site settings.\"", '`Reminders are turned off for this app. ${link("Open Settings", "phone-settings")}`'),
        ('"Notifications are off."', '"Reminders are off."'),
        (" To be reminded when it's closed, use Export to Calendar on College.", ""),
        ("In Chrome, speech may be turned into text by Google unless on-device speech is available. What you type stays on this computer,", "Your speech is turned into text on this iPhone when it can be, and by Apple when it can't. What you type stays on this iPhone,"),
        ("Everything is saved on this computer, in the app's data folder, with a copy kept for each of the last 14 days you used it. If you connect a fitness band, this app reads its days from Google Health and keeps them here too. The sign-in keys stay in a private file and are left out of backups.", "Everything is saved on this iPhone, with a copy kept for each of the last 14 days you used it. The app on your Mac has its own copy, so a change on one doesn't show on the other. To move everything across, save a backup on one and restore it on the other. Restoring replaces what was there."),
        ("Download a backup", "Save a backup"),
    ],
    "voice.js": [
        ("The microphone is blocked. Allow it for this page, or type instead.", "The microphone is off for this app. In Settings, open this app and turn on Microphone and Speech Recognition. Or type instead."),
        ("Speech isn't allowed in this browser. Type instead, or open the app in Chrome or Safari.", "Dictation is off. Turn it on in Settings, under General and Keyboard, or type instead."),
        ("Speech isn't available in this window. Type instead, or open the app in Chrome or Safari.", "Speech isn't available right now. Try again in a moment, or type instead."),
        ("This browser doesn't know Indian English. Type instead.", "This iPhone can't listen in Indian English yet. Type instead."),
        ("fail: m => { heard(m); mode(\"trouble\"); $(\"#talk input\")?.focus(); }", "fail: m => { heard(m); mode(\"trouble\"); if (/Settings/.test(m)) $(\"#reply\").innerHTML = `<button class=\"link\" data-do=\"phone-settings\" data-what=\"app\">Open Settings</button>`; else $(\"#talk input\")?.focus(); }"),
        ("This browser can't listen. Type instead, or open the app in Chrome or Safari.", "This iPhone can't listen right now. Type instead."),
    ],
    "band.js": [
        ("  return `${connect()}<section class=\"panel by-hand\">", "  return `<section class=\"panel by-hand\">"),
        ("No band, or don't want to set that up?", "Bring in your sleep and steps"),
        ("Or type a day in.", "Or type a day in, or say \"slept 7 hours\"."),
        ("Type today's number in, or let the band do it.", "Type today's number in, or bring in a file."),
        ("export function bandLine(now) {\n", "export function bandLine(now) {\n  return \"\"; /* connecting a band only works in the browser version for now */\n"),
    ],
    "fitness.js": [("Sleep and band", "Sleep and steps")],
    "attend.js": [
        ("This app never sees either of them.", "This app looks only for the attendance table, never at what you type."),
        ("const how = () => {", 'const how = () => `<ol class="steps"><li><button type="button" class="btn main" data-do="phone-ims">${icon("college")}Open IMS</button><span>It opens inside this app. Sign in, then open My Activities and your attendance. Pick the year and semester.</span></li><li><span>When the table is on screen, press Bring in attendance.</span></li></ol>`;\nconst onMac = () => {'),
        ("weren't copied, so these are counted from the days that were. Copy the whole page to be sure.", "weren't there, so these are counted from the days on the page."),
    ],
    "register.js": [("Open the page on IMS that lists the days, with a column for each subject, and copy all of it.", "Open the page on IMS that lists the days, with a column for each subject.")],
}


def screens(out=WEB, changes=CHANGES):
    tmp = out + ".new"
    shutil.rmtree(tmp, ignore_errors=True)
    shutil.copytree(os.path.join(MAC, "static"), tmp, ignore=lambda d, names: [n for n in names if n in SKIP])
    for name, swaps in changes.items():
        path = os.path.join(tmp, name)
        with open(path, encoding="utf-8") as f:
            s = f.read()
        for old, new in swaps:
            if old not in s:
                shutil.rmtree(tmp)
                sys.exit("Stopped, nothing changed. %s no longer says: %s" % (name, old[:90]))
            s = s.replace(old, new)
        with open(path, "w", encoding="utf-8") as f:
            f.write(s)
    shutil.rmtree(out, ignore_errors=True)
    os.rename(tmp, out)
    print("Screens copied: %d files" % sum(len(f) for _, _, f in os.walk(out)))


def data():
    src, out = os.path.join(MAC, "data"), os.path.join(APP, "start.zip")
    shots = sorted(n for n in os.listdir(os.path.join(src, "photos")) if re.fullmatch(r"[0-9a-f]{12}\.jpg", n))
    with zipfile.ZipFile(out + ".new", "w", zipfile.ZIP_STORED) as z:
        z.write(os.path.join(src, "my-data.json"), "my-data.json")
        for n in shots:
            z.write(os.path.join(src, "photos", n), "photos/" + n)
    os.replace(out + ".new", out)
    print("Your data packed: %d photos, %s" % (len(shots), time.strftime("%d %B, %H:%M")))


def blank():
    """The project needs a start.zip. Without packed data this one holds only a note, and the app opens empty."""
    out = os.path.join(APP, "start.zip")
    if not os.path.exists(out):
        with zipfile.ZipFile(out, "w") as z:
            z.writestr("note.txt", "No data packed. The app starts empty.\n")
        print("Made an empty start.zip")


if __name__ == "__main__":
    screens()
    blank()
    if "data" in sys.argv[1:]:
        data()
