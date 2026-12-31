/** PROTOTYPE: options to compare on the phone, behind the small button over the bottom bar. */
import { useState, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BottomSheet } from '../ui/BottomSheet';
import { Chip } from '../ui/Chip';
import { fonts, useColors } from '../ui/theme';

const OPTIONS = {
  height: ['Calendar height, main screen', { room: 'fixed, 6 weeks', adapt: 'changes, line moves' }],
  formHeight: ['Calendar height, Entry form', { room: 'fixed, 6 weeks', adapt: 'changes' }],
  speed: ['Settling speed', { 14: '14', 18: '18', 22: '22', 28: '28', 36: '36' }],
  distance: ['Distance that counts, % of width', { 20: '20', 28: '28', 35: '35', 45: '45' }],
  start: ['Swipe starts after, dp sideways', { 6: '6', 10: '10', 16: '16', 24: '24' }],
  future: ['Future Days, opacity %', { 40: '40', 50: '50', 60: '60', 70: '70' }],
} as const;

type Tune = { height: string; formHeight: string; speed: string; distance: string; start: string; future: string };
const DEFAULTS: Tune = { height: 'room', formHeight: 'room', speed: '22', distance: '35', start: '10', future: '50' };

let tune = DEFAULTS;
const listeners = new Set<() => void>();
const set = (next: Tune) => {
  tune = next;
  listeners.forEach((l) => l());
};
export const useTune = () =>
  useSyncExternalStore(
    (l) => (listeners.add(l), () => void listeners.delete(l)),
    () => tune,
  );

export function TuneButton({ bottom }: { bottom: number }) {
  const [open, setOpen] = useState(false);
  const now = useTune();
  const colors = useColors();
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        style={[styles.button, { bottom, backgroundColor: colors.raised }]}>
        <Text style={[styles.text, { color: colors.muted }]}>Tune</Text>
      </Pressable>
      {open && (
        <BottomSheet title="Prototype" onClose={() => setOpen(false)}>
          {(Object.keys(OPTIONS) as (keyof Tune)[]).map((key) => (
            <View key={key}>
              <Text style={[styles.label, { color: colors.muted }]}>{OPTIONS[key][0]}</Text>
              <View style={styles.row}>
                {Object.entries(OPTIONS[key][1]).map(([value, text]) => (
                  <Chip key={value} text={text} selected={now[key] === value} onPress={() => set({ ...now, [key]: value })} />
                ))}
              </View>
            </View>
          ))}
          <Text selectable style={[styles.label, { color: colors.text }]}>
            {Object.entries(now).map(([k, v]) => `${k}=${v}`).join(' ')}
          </Text>
          <View style={styles.row}>
            <Chip text="Reset" onPress={() => set(DEFAULTS)} />
          </View>
        </BottomSheet>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  button: { position: 'absolute', right: 0, paddingHorizontal: 10, paddingVertical: 8, opacity: 0.8 },
  text: { ...fonts.running, fontSize: 12 },
  label: { ...fonts.running, fontSize: 14, marginTop: 14, marginBottom: 6 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
