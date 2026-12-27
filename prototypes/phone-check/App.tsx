// PROTOTYPE - throwaway. Answers "Does the Expo stack hold up on a real phone?"
import DateTimePicker from '@react-native-community/datetimepicker';
import { Directory, File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Button, ScrollView, Text, View } from 'react-native';

const BACKUP = 'hodinoid-check.json';
const CZECH = 'Příliš žluťoučký kůň úpěl ďábelské ódy – ŘŠČŽÝÁÍÉ';
type Doc = { counter: number; entries: string[] };
type Mode = 'write' | 'truncate';

// App-private: remembers the picked folder. Gone after an uninstall.
const settings = new File(Paths.document, 'folder.txt');
const savedFolder = () => (settings.exists ? new Directory(settings.textSync()) : null);
const findBackup = (dir: Directory) =>
  dir.list().find((f): f is File => f instanceof File && f.name === BACKUP) ?? null;

async function writeBackup(dir: Directory, doc: Doc, mode: Mode) {
  const file = findBackup(dir) ?? dir.createFile(BACKUP, 'application/json');
  const json = JSON.stringify(doc);
  if (mode === 'write') {
    await file.write(json);
  } else {
    const h = file.open('wt' as never);
    try {
      h.writeBytesSync(new TextEncoder().encode(json));
    } finally {
      h.close();
    }
  }
  const back = await file.text();
  return back === json
    ? `OK, ${json.length} chars`
    : `CORRUPT: wrote ${json.length} chars, file has ${back.length}`;
}

const html = `<html><head><meta charset="utf-8"><style>
@page { size: A4; margin: 18mm } body { font-family: sans-serif }
table { width: 100%; border-collapse: collapse } thead { display: table-header-group }
td, th { border-bottom: 1px solid #ccc; padding: 6px; text-align: left }
.we td { background: #fde8e8; -webkit-print-color-adjust: exact }
</style></head><body><h1>Výkaz práce, říjen</h1><p>${CZECH}</p>
<table><thead><tr><th>Datum</th><th>Od–do</th><th>Popis</th><th>Doba</th></tr></thead><tbody>
${Array.from({ length: 60 }, (_, i) =>
  `<tr class="${i % 7 > 4 ? 'we' : ''}"><td>${(i % 31) + 1}. 10.</td><td>9:00–11:30</td><td>návštěva továrny č. ${i + 1}</td><td>2:30</td></tr>`
).join('')}
</tbody></table><p><b>Částka k fakturaci 30 764,50 Kč</b></p></body></html>`;

export default function App() {
  const [doc, setDoc] = useState<Doc>({ counter: 0, entries: [] });
  const [log, setLog] = useState<string[]>([]);
  const [folder, setFolder] = useState<Directory | null>(savedFolder);
  const [mode, setMode] = useState<Mode>('write');
  const [picker, setPicker] = useState<'clock' | 'spinner' | null>(null);
  const say = (s: string) => setLog((l) => [s, ...l]);
  const run = (name: string, f: () => Promise<string | void>) => async () => {
    try {
      say(`${name}: ${(await f()) ?? 'done'}`);
    } catch (e) {
      say(`${name}: ERROR ${e}`);
    }
  };
  const change = (next: Doc) => async () => {
    setDoc(next);
    if (!folder) return 'no folder picked';
    return `${await writeBackup(folder, next, mode)} (counter ${next.counter}, ${mode})`;
  };
  const n = doc.counter + 1;

  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 60, gap: 10 }}>
      <Text>Folder: {folder ? decodeURIComponent(folder.uri) : 'none'}</Text>
      <Text>Counter: {doc.counter}, entries: {doc.entries.length}, write mode: {mode}</Text>
      <Button title="1 Pick folder" onPress={run('pick', async () => {
        const dir = await Directory.pickDirectoryAsync();
        settings.write(dir.uri);
        setFolder(dir);
        return findBackup(dir) ? 'backup found' : 'no backup there';
      })} />
      <Button title="2 Restore" onPress={run('restore', async () => {
        const file = folder && findBackup(folder);
        if (!file) return 'nothing to restore';
        const d: Doc = JSON.parse(await file.text());
        setDoc(d);
        return `counter ${d.counter}, ${d.entries.length} entries`;
      })} />
      <Button title="3 Add entry (file grows)" onPress={run('add',
        change({ counter: n, entries: [...doc.entries, `${n}: ${CZECH}`] }))} />
      <Button title="4 Drop entries (file shrinks)" onPress={run('shrink', change({ counter: n, entries: [] }))} />
      <Button title="Switch write mode" onPress={() => setMode(mode === 'write' ? 'truncate' : 'write')} />
      <View style={{ height: 10 }} />
      <Button title="5 Clock picker" onPress={() => setPicker('clock')} />
      <Button title="6 Wheel picker" onPress={() => setPicker('spinner')} />
      <Button title="7 Czech PDF + share" onPress={run('pdf', async () => {
        const { uri, numberOfPages } = await Print.printToFileAsync({ html, width: 595, height: 842 });
        const named = new File(Paths.cache, 'vykaz-2026-10.pdf');
        if (named.exists) named.delete();
        await new File(uri).move(named);
        await Sharing.shareAsync(named.uri, { mimeType: 'application/pdf' });
        return `${numberOfPages} pages`;
      })} />
      {picker && (
        <DateTimePicker mode="time" is24Hour display={picker} value={new Date()}
          onChange={(e, d) => {
            setPicker(null);
            say(`${picker}: ${e.type} ${d?.getHours()}:${d?.getMinutes()}`);
          }} />
      )}
      {log.map((l, i) => <Text key={log.length - i}>{l}</Text>)}
    </ScrollView>
  );
}
