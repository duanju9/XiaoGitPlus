#!/usr/bin/env bash
# Run from the repository root against one already staged APK. No live flags,
# credentials, fixture files from another device or model calls are needed.
set -euo pipefail
build=${1:?Pass the directory printed by android/build.sh}
test -f "$build/assets/index.html" && test -d "$build/classes" || exit 2
unset XG_FROM_PC XG_PHONE XG_FIXTURE
export APK_TOOLS=${APK_TOOLS:-../.apk-tools}
export NODE_PATH="$PWD/.android-build/tests/node_modules${NODE_PATH:+:$NODE_PATH}"
for test in favorites-store-test releases-test readme-path-test research-test hardware-test discovery-test reports-test trials-test briefing-test appearance-test knowledge-test; do
  node "android/$test.mjs"
done
node desktop/github-test.cjs
node android/trending-test.mjs --build="$build"
classes=$(mktemp -d "$build/checks.XXXXXXXX")
javac --release 8 -encoding UTF-8 -d "$classes" android/{ProjectUrl,ChatTransport,BackupFile}.java android/tests/{ProjectUrlTest,ChatTransportTest,BackupFileTest}.java
java -cp "$classes" local.xiaogit.reader.BackupFileTest
java -cp "$classes" local.xiaogit.reader.ProjectUrlTest
java -cp "$classes" local.xiaogit.reader.ChatTransportTest
for test in test recommend-test favorites-test inbox-test bookshelf-test backup-test journey-test transfer-test assistant-test answers-test immersive-test sync-test; do
  printf '\n== %s ==\n' "$test"
  node "android/$test.mjs" "$build"
done
if [[ -n ${XG_UPGRADE_STAGES:-} ]]; then node android/upgrade-test.mjs "$build"; fi
printf '\nOffline regression passed: %s\n' "$build"
