import { Pressable, StyleSheet, Text, View } from 'react-native';
import { fonts, useColors } from './theme';

type Props<T> = {
  options: { value: T; text: string }[];
  selected: T;
  disabled?: boolean;
  onSelect: (value: T) => void;
};

/** One of a few options, side by side */
export function Segments<T extends string | number>({ options, selected, disabled = false, onSelect }: Props<T>) {
  const colors = useColors();
  return (
    <View accessibilityRole="radiogroup" style={[styles.segments, { backgroundColor: colors.raised }]}>
      {options.map(({ value, text }) => {
        const on = value === selected;
        return (
          <Pressable
            key={value}
            accessibilityRole="radio"
            accessibilityState={{ checked: on, disabled }}
            disabled={disabled}
            onPress={() => onSelect(value)}
            style={[styles.segment, on && { backgroundColor: colors.text }]}>
            <Text
              style={[
                styles.text,
                on ? { color: colors.background, fontWeight: '700' } : { color: colors.text },
              ]}>
              {text}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  segments: { flexDirection: 'row' },
  segment: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', padding: 4 },
  text: { ...fonts.running, fontSize: 15, textAlign: 'center' },
});
