export HOME=$PWD/.home
C=$PWD/capture.sh; R=$PWD
run() { ( cd $D; $C "$@" ) 2>&1 | grep -vE 'IPv[46]|Saving packet' | tail -22; }
off="env EXPO_NO_TELEMETRY=1"
offline="env EXPO_NO_TELEMETRY=1 EXPO_OFFLINE=1"
D=$R/app-default
run 08-prebuild-default-nodetach env EXPO_NO_TELEMETRY_DETACH=1 npx expo prebuild --platform android --no-install --clean
D=$R/app
run 09-prebuild-notelemetry $off EXPO_NO_TELEMETRY_DETACH=1 npx expo prebuild --platform android --no-install
# dev server: start, request the manifest and the bundle like a device would, stop
cat > $R/dev.sh <<'S'
npx expo start --port 8099 > /tmp/expo-dev.log 2>&1 & p=$!
sleep 25
node -e '
(async()=>{const r=await fetch("http://localhost:8099/index.bundle?platform=android&dev=true");console.log("bundle",r.status,(await r.text()).length);
const m=await fetch("http://localhost:8099/",{headers:{"expo-platform":"android",accept:"application/expo+json"}});console.log("manifest",m.status)})()'
sleep 8; kill -INT $p; sleep 4; kill $p 2>/dev/null; tail -8 /tmp/expo-dev.log
S
D=$R/app-default; run 10-start-default env EXPO_NO_TELEMETRY_DETACH=1 bash $R/dev.sh
D=$R/app; run 11-start-notelemetry $off bash $R/dev.sh
D=$R/app; run 12-start-offline $offline bash $R/dev.sh
D=$R/app; run 13-install-npm-offline-nocheck $offline EXPO_NO_NEW_ARCH_COMPAT_CHECK=1 npx expo install expo-print
for d in app app-default; do cp $d/captures/* captures/ 2>/dev/null; rm -rf $d/captures; done
