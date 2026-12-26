# mform

A personal daily app for Mac and iPhone: timetable, attendance, tasks, habits, fitness, money, cricket, hackathons, travel and a bucket list in one place, with voice commands.

It runs entirely on your own computer or phone. There is no account and no server elsewhere, and what you type is saved only on that device.

## Run it on a Mac

You need Python 3. There is nothing else to install.

```
python3 raghav-app/server.py
```

Then open http://127.0.0.1:4817. You can also double-click `raghav-app/Start.command`. Keep the window open while you use the app.

The first time it starts, it takes a little while to collect the cricket, football, Formula 1 and hackathon listings.

## Build the iPhone app

You need Xcode, and iOS 17 or later on the iPhone.

```
python3 raghav-iphone/prepare.py
```

This copies the screens from `raghav-app` into the iPhone project. Then open `raghav-iphone/Raghav.xcodeproj` in Xcode, choose your own team under Signing & Capabilities, and press Run.

To start the iPhone app with a copy of your Mac data, run `python3 raghav-iphone/prepare.py data` instead. That packs your data into `start.zip`, so don't share that file or an app built with it.

## What's where

- `raghav-app/server.py`: serves the app and saves your data
- `raghav-app/refresh.py`, `cricket.py`, `photos.py`, `band.py`: listings, scorecards, photo search and fitness band
- `raghav-app/static/`: the screens
- `raghav-iphone/Raghav/Engine/`: the same work done in Swift, so the phone doesn't need the Mac
- `raghav-iphone/Raghav/Shell/`: the iPhone app itself, with reminders, the microphone and the IMS page

## Your data

Everything you save goes in `raghav-app/data/`, which git ignores. The photos, backups and sign-in keys are in there too.

## Credits

- Avatars: DiceBear and Avataaars. Icons: Lucide and Feather. Their licences are in `raghav-app/static/vendor/LICENSE.txt`.
- Wallpapers: photographers on Wikimedia Commons, credited in the app and in `raghav-app/static/wallpapers.js`.
