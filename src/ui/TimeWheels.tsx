import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useApp, useTexts } from './AppContext';
import { fonts, useColors } from './theme';
import { Wheel } from './Wheel';

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

type Props = {
  /** What is being set, for the screen reader */
  label: string;
  /** Minutes since midnight, or a Duration. Read only once, see `Wheel` */
  initial: number;
  /** A value whose minute stays on the wheel even when it is off the time step. Read only once */
  keep: number;
  disabled: boolean;
  onChange: (minutes: number) => void;
};

/** Hours and minutes, the minutes by the time step */
export function TimeWheels({ label, initial, keep, disabled, onChange }: Props) {
  const t = useTexts();
  const colors = useColors();
  const { timeStep } = useApp().settings();
  const time = useRef({ hours: Math.floor(initial / 60), minutes: initial % 60 });
  // A minute off the step gets its own place on the wheel, so it is never rounded
  const [minutes] = useState(() => {
    const steps = Array.from({ length: 60 / timeStep }, (_, i) => i * timeStep);
    return [...new Set([...steps, initial % 60, keep % 60])].sort((a, b) => a - b);
  });

  function change(part: Partial<typeof time.current>) {
    // Both wheels may turn before the next render
    time.current = { ...time.current, ...part };
    onChange(time.current.hours * 60 + time.current.minutes);
  }

  return (
    <View style={styles.wheels}>
      <Wheel
        label={`${label}, ${t.hours}`}
        values={HOURS}
        initial={Math.floor(initial / 60)}
        disabled={disabled}
        onChange={(hours) => change({ hours })}
      />
      <Text style={[styles.colon, { color: colors.text }]}>:</Text>
      <Wheel
        label={`${label}, ${t.minutes}`}
        values={minutes}
        initial={initial % 60}
        disabled={disabled}
        onChange={(value) => change({ minutes: value })}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wheels: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  colon: { ...fonts.condensed, fontSize: 24, fontWeight: '700' },
});
