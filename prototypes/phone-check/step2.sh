export HOME=$PWD/.home
C=$PWD/capture.sh
run() { ( cd $D; $C "$@" ) 2>&1 | grep -vE 'pasta|IPv[46]|Saving packet' | tail -25; }
P="expo-file-system expo-print expo-sharing @react-native-community/datetimepicker"
off="env EXPO_NO_TELEMETRY=1"
offline="env EXPO_NO_TELEMETRY=1 EXPO_OFFLINE=1"
rm -rf app-off
( $C 03-create-no-telemetry $off npx --yes create-expo-app@latest app-off --template blank-typescript@sdk-58 --no-install --no-agents-md ) 2>&1 | tail -6
D=$PWD/app
cp -r app app-default
D=$PWD/app-default; run 04-expo-install-default npx expo install $P
D=$PWD/app; run 05-expo-install-offline $offline npx expo install $P
cp App.tsx app/App.tsx
node -e '
const f="app/app.json",j=require("./"+f);const e=j.expo;
e.name="Hodinoid check";e.slug="hodinoid-check";e.android.package="dev.hodinoid.phonecheck";
require("fs").writeFileSync(f,JSON.stringify(j,null,2))'
cp app/app.json app-default/app.json
D=$PWD/app-default; run 06-prebuild-default npx expo prebuild --platform android --no-install
D=$PWD/app; run 07-prebuild-offline $offline npx expo prebuild --platform android --no-install
for d in app app-default; do cp $d/captures/* captures/ 2>/dev/null; rm -rf $d/captures; done
rm -rf app-off
cat app/package.json app/app.json; ls app app/android
cd app && npx tsc --noEmit
