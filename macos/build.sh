#!/bin/bash
# Run on a Mac with the Xcode Command Line Tools. The installed game ships its own runtime.
set -euo pipefail
[[ "$(uname -s)" == Darwin ]] || { echo 'A macOS build machine is required.' >&2; exit 1; }
root="$(cd "$(dirname "$0")/.." && pwd)"
output="${1:-$root/.bubble-build-macos}"
mkdir -p "$output"
work="$(mktemp -d "${TMPDIR:-/tmp}/bubble-arcade.XXXXXXXX")"
trap 'rm -rf "$work"' EXIT
app="$work/image/Bubble Arcade.app"
contents="$app/Contents"
resources="$contents/Resources"
game="$resources/game"
mkdir -p "$contents/MacOS" "$contents/Helpers" "$game" "$work/BubbleArcade.iconset"

# This distribution contains the upstream-signed universal executable and its license.
node_version=v24.22.3
pkg="node-$node_version.pkg"
pkg_sha256=0924690f44874cd8eff3ea0d436564c006fba207a76b567d6d4f3dbfdba9fd04
curl -fLsS --retry 3 "https://nodejs.org/dist/$node_version/$pkg" -o "$work/$pkg"
(cd "$work" && printf '%s  %s\n' "$pkg_sha256" "$pkg" | shasum -a 256 -c -)
pkgutil --expand-full "$work/$pkg" "$work/node-package"
cp "$work/node-package/$pkg/Payload/usr/local/bin/node" "$contents/Helpers/node"
chmod 755 "$contents/Helpers/node"
cp "$work/node-package/Resources/license.rtf" "$resources/Node-LICENSE.rtf"
lipo "$contents/Helpers/node" -verify_arch arm64 x86_64
codesign --verify --strict "$contents/Helpers/node"
"$contents/Helpers/node" --version

cp "$root/macos/Info.plist" "$contents/Info.plist"
cp "$root"/*.js "$root"/*.css "$root"/{index.html,server.cjs,room-stream.cjs,static.cjs,client-ip.cjs,lan-origins.cjs,泡泡大作战.html,LICENSE} "$game/"
cp "$root/mac-host.cjs" "$game/host.cjs"
cp -R "$root/assets" "$game/"
xcrun swift "$root/macos/Icon.swift" "$game/assets/art/water.png" "$work/BubbleArcade.iconset"
iconutil -c icns "$work/BubbleArcade.iconset" -o "$resources/BubbleArcade.icns"

minimum=$(/usr/libexec/PlistBuddy -c 'Print :LSMinimumSystemVersion' "$contents/Info.plist")
sdk="$(xcrun --sdk macosx --show-sdk-path)"
# With several Swift files, top-level application statements belong in main.swift.
cp "$root/macos/App.swift" "$work/main.swift"
for arch in arm64 x86_64; do
    xcrun swiftc -O -swift-version 5 -target "${arch}-apple-macosx${minimum}" -sdk "$sdk" \
        "$work/main.swift" "$root/macos/LANInvite.swift" -framework AppKit -framework WebKit \
        -framework CoreImage -framework SystemConfiguration -o "$work/launcher-$arch"
done
lipo -create "$work/launcher-arm64" "$work/launcher-x86_64" -output "$contents/MacOS/BubbleArcade"
lipo "$contents/MacOS/BubbleArcade" -verify_arch arm64 x86_64
# Sign the outer application without replacing the Node Foundation's signature.
codesign --force --sign - --timestamp=none "$app"
codesign --verify --deep --strict --verbose=2 "$app"
ln -s /Applications "$work/image/Applications"
hdiutil create -quiet -volname 'Bubble Arcade' -srcfolder "$work/image" -fs HFS+ -format UDZO "$work/installer.dmg"
hdiutil verify -quiet "$work/installer.dmg"
mv -f "$work/installer.dmg" "$output/Bubble-Arcade-macOS.dmg"
echo "$output/Bubble-Arcade-macOS.dmg"
