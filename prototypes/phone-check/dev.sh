npx expo start --port 8099 > /tmp/expo-dev.log 2>&1 & p=$!
sleep 25
node -e '
(async()=>{const r=await fetch("http://localhost:8099/index.bundle?platform=android&dev=true");console.log("bundle",r.status,(await r.text()).length);
const m=await fetch("http://localhost:8099/",{headers:{"expo-platform":"android",accept:"application/expo+json"}});console.log("manifest",m.status)})()'
sleep 8; kill -INT $p; sleep 4; kill $p 2>/dev/null; tail -8 /tmp/expo-dev.log
