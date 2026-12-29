import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { Icon } from './Icon';
import { fonts, useColors } from './theme';

type Props = {
  text: string;
  icon?: ComponentProps<typeof Icon>['name'];
  /** For the less important of two */
  quiet?: boolean;
  disabled?: boolean;
  /** Working on it, for screen readers */
  busy?: boolean;
  onPress: () => void;
};

/** Over the whole width */
export function Button({ text, icon, quiet = false, disabled = false, busy = false, onPress }: Props) {
  const colors = useColors();
  const color = quiet ? colors.text : colors.onAccent;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled, busy }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.button,
        { backgroundColor: quiet ? colors.raised : colors.accent, opacity: disabled ? 0.4 : 1 },
      ]}>
      {icon && <Icon name={icon} size={20} color={color} />}
      <Text style={[styles.text, { color }]}>{text}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 48,
    marginTop: 12,
    padding: 12,
  },
  text: { ...fonts.condensed, flexShrink: 1, fontSize: 19, fontWeight: '700' },
});
