#!/usr/bin/env bash
# Run from the repository root against one already staged APK. No live flags,
# credentials, fixture files from another device or model calls are needed.
set -euo pipefail
build=${1:?Pass the directory printed by android/build.sh}
test -f "$build/assets/index.html" && test -d "$build/classes" || exit 2
unset XG_FROM_PC XG_PHONE XG_FIXTURE
export APK_TOOLS=${APK_TOOLS:-../.apk-tools}
export NODE_PATH="$PWD/.android-build/tests/node_modules${NODE_PATH:+:$NODE_PATH}"
node --test android/blueprint-test.mjs
node android/folder-test.mjs
node android/folder-sync-test.mjs
node android/studio-store-test.mjs
for test in favorites-store-test releases-test readme-path-test research-test hardware-test discovery-test reports-test trials-test briefing-test appearance-test knowledge-test \
  atlas-test probe-test relations-test peers-test column-test intent-test lens-test shape-test skill-test search-api-test account-read-test retain-login-test finder-test author-match-test versions-test versionview-test refread-test; do
  node "android/$test.mjs"
done
node android/enrich-test.mjs --dom
XG_HORIZON_BROWSER=1 node android/horizon-test.mjs
node desktop/github-test.cjs
node android/trending-test.mjs --build="$build"
classes=$(mktemp -d "$build/checks.XXXXXXXX")
json=${XG_ANDROID_JSON:-/usr/share/java/com.android.json.jar}
if [[ ! -s "$json" ]]; then echo 'Set XG_ANDROID_JSON to the local Android org.json runtime JAR.' >&2; exit 2; fi
# GistTransport uses String.repeat. Base64 is the host JVM test facade; the
# Android APK still builds for Java 8 and never includes test sources.
javac --release 11 -encoding UTF-8 -cp "$build/classes:$APK_TOOLS/android.jar" -d "$classes" android/tests/{Base64,PublicTransport,GistTransport}.java
for test in PublicTransport GistTransport; do
  java -ea -cp "$classes:$build/classes:$json:$APK_TOOLS/android.jar" "local.xiaogit.reader.$test"
done
javac --release 8 -encoding UTF-8 -d "$classes" android/{ProjectUrl,ChatTransport,BackupFile}.java android/tests/{ProjectUrlTest,ChatTransportTest,BackupFileTest}.java
java -cp "$classes" local.xiaogit.reader.BackupFileTest
java -cp "$classes" local.xiaogit.reader.ProjectUrlTest
java -cp "$classes" local.xiaogit.reader.ChatTransportTest
for test in test recommend-test favorites-test studio-test inbox-test bookshelf-test resume-test covers-test backup-test journey-test transfer-test assistant-test atlasview-test skill-ui-test compact-test navigator-test auth-nav-test answers-test reader-save-test card-stars-test star-actions-test author-search-test creator-test smart-search-test immersive-test sync-test; do
  printf '\n== %s ==\n' "$test"
  node "android/$test.mjs" "$build"
done
if [[ -n ${XG_UPGRADE_STAGES:-} ]]; then node android/upgrade-test.mjs "$build"; fi
printf '\nOffline regression passed: %s\n' "$build"
