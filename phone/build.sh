#!/usr/bin/env bash
# Builds the app and opens it: build.sh simulator|iphone <name or id of the device> [address of a server to try it with]
set -euo pipefail
kind=$1 device=$2 server=${3:-https://api.iproject.app} bundle=app.iproject.phone
export LANG=en_US.UTF-8 CI=1 EXPO_NO_GIT_STATUS=1 EXPO_PUBLIC_SERVER="$server"
cd "$(dirname "$0")"

# The Xcode project comes from app.json. It is made again when one of these files changes.
made=ios/.made-from
now=$(cat app.json share-team.js package-lock.json assets/icon.png | shasum)
if [[ ! -f $made || $(cat "$made") != "$now" ]]; then
  npx expo prebuild --platform ios --clean --no-install
  (cd ios && pod install)
  echo "$now" > "$made"
fi

build=(xcodebuild -workspace ios/iproject.xcworkspace -scheme iproject -configuration Release -derivedDataPath "ios/build.noindex/$kind" -quiet) # Spotlight skips .noindex
if [[ $kind == simulator ]]; then
  "${build[@]}" -destination 'generic/platform=iOS Simulator' ARCHS=arm64 build
  app=ios/build.noindex/simulator/Build/Products/Release-iphonesimulator/iproject.app
else
  "${build[@]}" -destination "id=$device" -allowProvisioningUpdates build
  app=ios/build.noindex/iphone/Build/Products/Release-iphoneos/iproject.app
fi
# The address is built into the app. A cached bundle could carry the address of the other build.
LC_ALL=C grep -qa "$server" "$app/main.jsbundle" || { echo "The app does not have the address $server" >&2; exit 1; }

if [[ $kind == simulator ]]; then
  xcrun simctl boot "$device" 2>/dev/null || true
  xcrun simctl install "$device" "$app"
  xcrun simctl launch "$device" "$bundle"
else
  xcrun devicectl device install app --device "$device" "$app"
  xcrun devicectl device process launch --device "$device" "$bundle" || echo "Installed. If the phone is locked, unlock it and open iproject." >&2
fi
