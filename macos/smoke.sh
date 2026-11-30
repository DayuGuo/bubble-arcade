#!/bin/bash
# Exercise the DMG a player downloads, including Finder-style launch and quit.
set -euo pipefail
if [[ $# != 1 || ! -f "$1" || $(uname -s) != Darwin ]]; then
  echo "Usage (on macOS): bash macos/smoke.sh /path/to/Bubble-Arcade-macOS.dmg" >&2
  exit 2
fi
script_dir=$(cd "$(dirname "$0")" && pwd)
tmp=$(mktemp -d "${TMPDIR:-/tmp}/bubble-mac-smoke.XXXXXX")
mount="$tmp/image"
install="$tmp/Test Applications"
log="$tmp/launch.log"
mounted=false
gui_pid=
server_pid=
cleanup() {
  status=$?
  [[ $status == 0 || ! -f "$log" ]] || cat "$log" >&2
  if [[ -n "$gui_pid" ]]; then kill "$gui_pid" 2>/dev/null || true; fi
  if [[ -n "$server_pid" ]]; then kill "$server_pid" 2>/dev/null || true; fi
  if $mounted; then hdiutil detach "$mount" >/dev/null; fi
  rm -rf "$tmp"
  exit "$status"
}
trap cleanup EXIT
mkdir -p "$mount" "$install"
hdiutil attach -readonly -nobrowse -mountpoint "$mount" "$1"
mounted=true
bundles=("$mount"/*.app)
[[ ${#bundles[@]} == 1 && -d "${bundles[0]}" && -L "$mount/Applications" ]]
app="$install/$(basename "${bundles[0]}")"
ditto "${bundles[0]}" "$app"
hdiutil detach "$mount"
mounted=false
codesign --verify --strict --deep --verbose=2 "$app"

xcrun swiftc -swift-version 5 "$script_dir/LANInvite.swift" "$script_dir/CheckInvites.swift" \
  -framework SystemConfiguration -o "$tmp/check-invites"
"$tmp/check-invites"

executable=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleExecutable' "$app/Contents/Info.plist")
runtime="$app/Contents/Helpers/node"
[[ -x "$runtime" && -x "$app/Contents/MacOS/$executable" ]]
touch "$log"
/usr/bin/open -n --stderr "$log" "$app"
for ((i=0; i<120; i++)); do
  if [[ -z "$gui_pid" ]]; then
    gui_pid=$(/usr/sbin/lsof -t "$app/Contents/MacOS/$executable" 2>/dev/null | head -1 || true)
  fi
  if [[ -n "$gui_pid" ]] && grep -Fq 'Bubble Arcade: game window loaded' "$log"; then break; fi
  sleep 0.5
done
[[ -n "$gui_pid" ]] || { echo "LaunchServices did not start the installed executable" >&2; exit 1; }
grep -Fq 'Bubble Arcade: game window loaded' "$log" || { echo "WKWebView did not load the game" >&2; exit 1; }
port=$(sed -nE 's/.*Bubble Arcade: local server ready on port ([0-9]+).*/\1/p' "$log" | tail -1)
[[ "$port" =~ ^[0-9]+$ ]] || { echo "Application did not report its server port" >&2; exit 1; }
server_pid=$(/usr/sbin/lsof -nP -t -iTCP:"$port" -sTCP:LISTEN)
/usr/sbin/lsof -a -p "$server_pid" "$runtime" >/dev/null
/usr/sbin/lsof -nP -a -p "$server_pid" -iTCP:"$port" -sTCP:LISTEN | grep -F "*:$port (LISTEN)"
"$runtime" "$script_dir/smoke-room.cjs" "http://127.0.0.1:$port"

# Ask this specific installed copy to quit via AppKit, without driving the UI
# through Accessibility or sending Apple Events to another application.
/usr/bin/swift - "$gui_pid" <<'SWIFT'
import AppKit
guard let pid = Int32(CommandLine.arguments[1]),
      let app = NSRunningApplication(processIdentifier: pid), app.terminate() else {
    fatalError("Could not quit the installed application")
}
SWIFT
for ((i=0; i<80; i++)); do
  if ! kill -0 "$gui_pid" 2>/dev/null && ! kill -0 "$server_pid" 2>/dev/null; then break; fi
  sleep 0.25
done
if kill -0 "$gui_pid" 2>/dev/null || kill -0 "$server_pid" 2>/dev/null; then
  echo "Application or bundled server remained alive after Quit" >&2
  exit 1
fi
gui_pid=
server_pid=
echo "Installed app loaded its WebKit window, hosted a match and released its server on Quit."
