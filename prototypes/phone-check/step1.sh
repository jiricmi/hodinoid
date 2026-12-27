# baseline: no opt-outs, to see what is contacted by default
export HOME=$PWD/.home; mkdir -p $HOME
./capture.sh 01-create-default npx --yes create-expo-app@latest app --template blank-typescript@sdk-58 --no-install --no-agents-md
ls -a app
cd app && ../capture.sh 02-npm-install npm install --no-audit --no-fund
mv captures/* ../captures/ 2>/dev/null; rmdir captures; ls ../captures
