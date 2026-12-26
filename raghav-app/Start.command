#!/bin/bash
# Double-click to open the app in your browser. Keep this window open while you use it.
# If you have the Mac app, use that instead: it needs no window like this one.
cd "$(dirname "$0")" || exit 1
(sleep 1; open "http://127.0.0.1:4817") &
exec python3 server.py --shared
