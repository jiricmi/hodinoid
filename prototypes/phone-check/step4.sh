export HOME=$PWD/.home GRADLE_USER_HOME=$PWD/.home/gradle EXPO_NO_TELEMETRY=1 EXPO_OFFLINE=1
cd app/android
time ../../capture.sh 14-gradle-release ./gradlew assembleRelease --no-daemon -PreactNativeArchitectures=arm64-v8a
cp captures/* ../../captures/; rm -rf captures
ls -la app/build/outputs/apk/release
B=$ANDROID_HOME/build-tools/37.0.0
$B/aapt2 dump badging app/build/outputs/apk/release/app-release.apk | grep -E "^package|sdkVersion|targetSdk|uses-permission"
