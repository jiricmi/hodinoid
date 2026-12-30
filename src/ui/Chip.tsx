import { Pressable, StyleSheet, Text } from 'react-native';
import { fonts, useColors } from './theme';

type Props = { text: string; selected?: boolean; disabled?: boolean; onPress: () => void };

export function Chip({ text, selected = false, disabled = false, onPress }: Props) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      hitSlop={{ top: 4, bottom: 4 }}
      onPress={onPress}
      style={[styles.chip, { backgroundColor: selected ? colors.accent : colors.raised }]}>
      <Text
        style={[
          styles.text,
          selected ? { color: colors.onAccent, fontWeight: '700' } : { color: colors.text },
        ]}>
        {text}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 6 },
  text: { ...fonts.running, fontSize: 15 },
});
