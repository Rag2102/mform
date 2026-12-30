"""Builds the Mac app.

  python3 build.py            makes build/Raghav.app
  python3 build.py install    also puts it in Applications. The first time, your data comes along too

It needs Apple's free command line tools (xcode-select --install). It doesn't need Xcode.
The screens come from ../raghav-app and the engine from ../raghav-iphone, so all three stay the same.
"""
import os, plistlib, re, shutil, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
PHONE, OLD = os.path.join(HERE, "..", "raghav-iphone"), os.path.join(HERE, "..", "raghav-app", "data")
sys.dont_write_bytecode = True
sys.path.insert(0, PHONE)
import prepare

OUT, TO = os.path.join(HERE, "build", "Raghav.app"), "/Applications/Raghav.app"
MINE = os.path.expanduser("~/Library/Application Support/Raghav")
ID, VERSION = "app.dailyplanner.k7c46e05.mac", "1.0"

# Where the Mac needs other words than the iPhone: {what the browser version says: what the Mac app says}
WORDS = {
    '<link rel="stylesheet" href="app.css">': '<link rel="stylesheet" href="app.css">\n<link rel="stylesheet" href="mac.css">\n<script src="early.js"></script>',
    "Open the downloaded file to add it to Calendar.": "Calendar is opening. Pick a calendar there to add it to.",
    "Everything is saved on this computer, in the app's data folder, with a copy kept for each of the last 14 days you used it. If you connect a fitness band, this app reads its days from Google Health and keeps them here too. The sign-in keys stay in a private file and are left out of backups.":
        "Everything is saved on this Mac, with a copy kept for each of the last 14 days you used it. Save a backup somewhere else now and then, in case something happens to this Mac.",
    "The microphone is blocked. Allow it for this page, or type instead.": "The microphone is off for this app. In System Settings, open Privacy & Security and turn on Raghav under Microphone and under Speech Recognition. Or type instead.",
    "Speech isn't allowed in this browser. Type instead, or open the app in Chrome or Safari.": "Dictation is off. Turn it on in System Settings, under Keyboard, or type instead.",
}


def words():
    """The iPhone's list, with "Mac" for "iPhone" and the lines above in place of its own."""
    left, out = set(WORDS), {}
    for name, swaps in prepare.CHANGES.items():
        out[name] = []
        for old, new in swaps:
            if old in WORDS:
                left.discard(old)
                new = WORDS[old]
            new = new.replace("It opens inside this app.", "It opens in a window of its own.")
            out[name].append((old, re.sub(r"\b(this|your|This) iPhone\b", r"\1 Mac", new)))
    if left:
        sys.exit("Stopped, nothing changed. These are no longer in prepare.py: %s" % sorted(left))
    return out


def run(*cmd):
    if subprocess.call(cmd):
        sys.exit("Stopped: %s didn't work. What went wrong is above." % os.path.basename(cmd[0]))


def build(out=OUT, ident=ID, name="Raghav", swift=None):
    new = out + ".new"
    shutil.rmtree(new, ignore_errors=True)
    box = os.path.join(new, "Contents")
    res = os.path.join(box, "Resources")
    os.makedirs(os.path.join(res, "mac"))
    os.makedirs(os.path.join(box, "MacOS"))
    prepare.screens(os.path.join(res, "web"), words())
    for f in ("early.js", "phone.js"):
        shutil.copy(os.path.join(PHONE, "Raghav", "phone", f), os.path.join(res, "mac"))
    shutil.copy(os.path.join(HERE, "page", "mac.css"), os.path.join(res, "mac"))
    os.makedirs(os.path.join(res, "watch"))  # kept out of mac/, because those files are given to the app's own page
    shutil.copy(os.path.join(HERE, "page", "watch.js"), os.path.join(res, "watch"))
    shutil.copy(os.path.join(HERE, "Raghav.icns"), res)
    with open(os.path.join(box, "Info.plist"), "wb") as f:
        plistlib.dump({
            "CFBundleDevelopmentRegion": "en", "CFBundleExecutable": "Raghav", "CFBundleIconFile": "Raghav", "CFBundleIdentifier": ident,
            "CFBundleInfoDictionaryVersion": "6.0", "CFBundleName": name, "CFBundleDisplayName": name, "CFBundlePackageType": "APPL",
            "CFBundleShortVersionString": VERSION, "CFBundleVersion": "1", "LSMinimumSystemVersion": "14.0", "LSApplicationCategoryType": "public.app-category.productivity",
            "NSHighResolutionCapable": True, "NSPrincipalClass": "NSApplication", "NSSupportsAutomaticTermination": False, "NSSupportsSuddenTermination": False,
            "NSMicrophoneUsageDescription": "So you can add things by saying them.", "NSSpeechRecognitionUsageDescription": "To turn what you say into tasks, spending and workouts.",
        }, f)
    code = swift or sources()
    sdk = subprocess.check_output(["xcrun", "--sdk", "macosx", "--show-sdk-path"], text=True).strip()
    run("swiftc", "-O", "-swift-version", "5", "-module-name", "Raghav", "-target", "arm64-apple-macosx14.0", "-sdk", sdk, "-o", os.path.join(box, "MacOS", "Raghav"), *code)
    run("codesign", "--force", "--sign", "-", new)
    shutil.rmtree(out, ignore_errors=True)
    os.rename(new, out)
    print("Built %s" % out)


def sources():
    theirs, mine = os.path.join(PHONE, "Raghav"), os.path.join(HERE, "Shell")
    engine = [os.path.join(theirs, "Engine", f) for f in sorted(os.listdir(os.path.join(theirs, "Engine"))) if f.endswith(".swift")]
    return engine + [os.path.join(theirs, "Shell", f) for f in ("Screens.swift", "Reminders.swift", "Listener.swift")] + [os.path.join(mine, f) for f in sorted(os.listdir(mine)) if f.endswith(".swift")]


def bring(old=OLD, mine=MINE):
    """Copies your data for the app, once. What is already there is never replaced, and the old folder isn't changed."""
    if os.path.exists(os.path.join(mine, "my-data.json")):
        return print("Your data is already in the app. Left as it is.")
    if not os.path.exists(os.path.join(old, "my-data.json")):
        return print("No data to bring over. The app starts empty.")
    os.makedirs(mine, mode=0o700, exist_ok=True)
    for d in ("photos", "backups"):
        if os.path.isdir(os.path.join(old, d)):
            shutil.copytree(os.path.join(old, d), os.path.join(mine, d), dirs_exist_ok=True)
    for f in ("feed.json", "my-data.json"):  # my-data.json last, because the app looks for it to know the rest is there
        if os.path.exists(os.path.join(old, f)):
            shutil.copy2(os.path.join(old, f), os.path.join(mine, f + ".part"))
            os.replace(os.path.join(mine, f + ".part"), os.path.join(mine, f))
    print("Your data is in the app: %s" % mine)


def install():
    if subprocess.call(["pgrep", "-f", "^" + TO + "/"], stdout=subprocess.DEVNULL) == 0:
        sys.exit("Raghav is open. Quit it (Command and Q), then run this again.")
    if os.path.exists(TO):
        with open(os.path.join(TO, "Contents", "Info.plist"), "rb") as f:
            if plistlib.load(f).get("CFBundleIdentifier") != ID:
                sys.exit("There is a different app called Raghav in Applications. Nothing was changed.")
    bring()
    run("ditto", OUT, TO + ".new")
    shutil.rmtree(TO, ignore_errors=True)
    os.rename(TO + ".new", TO)
    print("Installed %s" % TO)


if __name__ == "__main__":
    build()
    if "install" in sys.argv[1:]:
        install()
