// PROTOTYPE, throwaway (#77): does the Timer's notification hold up on the phone?
import { requireNativeModule } from 'expo';
import { useEffect, useState } from 'react';
import { AppState, PermissionsAndroid, Platform, Pressable, ScrollView, Text, useColorScheme, View } from 'react-native';

type State = { start: number | null; showing: boolean; phone: string; log: string };
type Texts = { description: string; running: string; stop: string; channel: string; importance: string };
const native = requireNativeModule<{
  show(start: number, texts: Texts, why: string): void;
  repost(why: string): void;
  hide(): void;
  takeStop(): number | null;
  state(): State;
  note(text: string): void;
  addListener(event: 'stop', listener: () => void): { remove(): void };
}>('TimerNotification');

const MIN = 60_000;
const LONG = {
  cs: 'návštěva továrny, úprava linky a zaškolení obsluhy na nové verzi',
  en: 'factory visit, line changes and training the operators on the new version',
};
const time = (at: number) => new Date(at).toLocaleTimeString('cs-CZ');

export function Prototype() {
  const dark = useColorScheme() === 'dark';
  const color = dark ? '#eee' : '#1c1a16';
  const [lang, setLang] = useState<'cs' | 'en'>('cs');
  const [importance, setImportance] = useState('low');
  const [description, setDescription] = useState('server backend');
  const [state, setState] = useState(native.state);
  const [stops, setStops] = useState<string[]>([]);

  useEffect(() => {
    const look = (why: string) => {
      const stop = native.takeStop();
      if (stop !== null) {
        native.note(`STOP taken by the app, end ${time(stop)}`);
        setStops((all) => [`end ${time(stop)}, app knew ${time(Date.now())}`, ...all]);
      }
      if (native.state().start !== null) native.repost(why);
      setState(native.state());
    };
    look('app start');
    const app = AppState.addEventListener('change', (next) => next === 'active' && look('return'));
    const stop = native.addListener('stop', () => look('stop event'));
    const tick = setInterval(() => setState(native.state()), 1000);
    return () => { app.remove(); stop.remove(); clearInterval(tick); };
  }, []);

  const show = (start: number, text = description, language = lang, level = importance) => {
    setDescription(text); setLang(language); setImportance(level);
    native.show(start, {
      description: text,
      running: language === 'cs' ? 'Měření běží' : 'Timer running',
      stop: language === 'cs' ? 'Zastavit' : 'Stop',
      importance: level,
      channel: language === 'cs' ? 'Měření' : 'Timer',
    }, 'show');
    setState(native.state());
  };
  const again = (text: string, language = lang) => show(state.start ?? Date.now(), text, language);
  const ask = async () => {
    if (Platform.OS !== 'android' || Platform.Version < 33) return native.note('permission: not asked below API 33');
    native.note(`permission: ${await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS')}`);
    if (native.state().start !== null) native.repost('after asking');
  };
  const button = (label: string, press: () => void) => (
    <Pressable key={label} onPress={press} style={{ borderWidth: 1, borderColor: color, borderRadius: 6, paddingVertical: 10, paddingHorizontal: 12 }}>
      <Text style={{ color }}>{label}</Text>
    </Pressable>
  );
  const row = (title: string, buttons: ReturnType<typeof button>[]) => (
    <View style={{ gap: 6 }}>
      <Text style={{ color, fontWeight: '700' }}>{title}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{buttons}</View>
    </View>
  );
  const elapsed = state.start === null ? null : Math.max(0, Math.floor((Date.now() - state.start) / 1000));

  return (
    <ScrollView style={{ backgroundColor: dark ? '#1c1a16' : '#f4efe4' }} contentContainerStyle={{ padding: 16, paddingTop: 56, paddingBottom: 64, gap: 16 }}>
      <Text style={{ color, fontSize: 18, fontWeight: '700' }}>PROTOTYPE: Timer notification</Text>
      <Text style={{ color }}>
        {state.phone}{'\n'}
        {elapsed === null ? 'no Timer' : `running ${Math.floor(elapsed / 3600)}:${String(Math.floor(elapsed / 60) % 60).padStart(2, '0')}:${String(elapsed % 60).padStart(2, '0')}, since ${new Date(state.start!).toLocaleString('cs-CZ')}`}{'\n'}
        notification {state.showing ? 'showing' : 'NOT showing'}
      </Text>
      {row('1. Permission', [button('Ask', ask)])}
      {row('2. Start', [
        button('now', () => show(Date.now())),
        button('1:47 ago', () => show(Date.now() - 107 * MIN)),
        button('23:59 ago', () => show(Date.now() - 1439 * MIN)),
        button('in 1 h (clock set back)', () => show(Date.now() + 60 * MIN)),
      ])}
      {row('3. Texts', [
        button('server backend', () => again('server backend')),
        button('long', () => again(LONG[lang])),
        button('none', () => again('')),
        button('Čeština', () => again(description, 'cs')),
        button('English', () => again(description, 'en')),
      ])}
      {row('4. Importance', [
        button('low (silent)', () => { native.hide(); show(state.start ?? Date.now(), description, lang, 'low'); }),
        button('default, no sound', () => { native.hide(); show(state.start ?? Date.now(), description, lang, 'default'); }),
      ])}
      {row('5. End', [button('Save / Discard (hide)', () => { native.hide(); setState(native.state()); })])}
      <Text style={{ color, fontWeight: '700' }}>Stops since this app start</Text>
      <Text style={{ color }}>{stops.join('\n') || '-'}</Text>
      <Text style={{ color, fontWeight: '700' }}>Log, newest first</Text>
      <Text selectable style={{ color, fontSize: 12, fontFamily: 'monospace' }}>{state.log || '-'}</Text>
    </ScrollView>
  );
}
