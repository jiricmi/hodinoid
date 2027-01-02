import { Keyboard, Pressable, StyleSheet, Text } from 'react-native';
import { useTexts } from './AppContext';
import { Icon } from './Icon';
import { fonts, useColors } from './theme';

type Props = {
  /** "Delete" unless given */
  text?: string;
  disabled: boolean;
  onPress: () => void;
};

/** Under the Save of a form. Ask before deleting. */
export function DeleteButton({ text, disabled, onPress }: Props) {
  const t = useTexts();
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        Keyboard.dismiss();
        onPress();
      }}
      style={styles.button}>
      <Icon name="trash" size={18} color={colors.error} />
      <Text style={[styles.text, { color: colors.error }]}>{text ?? t.delete}</Text>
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
    marginTop: 4,
  },
  text: { ...fonts.condensed, fontSize: 19, fontWeight: '700' },
});
