import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTexts } from './AppContext';
import { fonts, useColors } from './theme';

type Props = {
  /** The question */
  title: string;
  text?: string;
  /** Stands out under the text */
  warning?: string;
  /** What the confirming button does, e.g. "Delete" */
  action: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

/** Asks before a change. Render it to open it. Back and a tap outside cancel. */
export function Confirm({ title, text, warning, action, destructive = false, onConfirm, onCancel }: Props) {
  const t = useTexts();
  const colors = useColors();
  const [fill, onFill] = destructive
    ? [colors.error, colors.errorFill]
    : [colors.accent, colors.onAccent];

  return (
    <Modal
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="fade"
      onRequestClose={onCancel}>
      <View style={styles.screen}>
        <Pressable
          accessible={false}
          importantForAccessibility="no"
          onPress={onCancel}
          style={[StyleSheet.absoluteFill, styles.backdrop]}
        />
        <View style={[styles.dialog, { backgroundColor: colors.background, borderColor: fill }]}>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
            {title}
          </Text>
          {text && <Text style={[styles.text, { color: colors.text }]}>{text}</Text>}
          {warning && (
            <Text
              style={[styles.warning, { color: colors.warning, backgroundColor: colors.warningFill }]}>
              {warning}
            </Text>
          )}
          <View style={styles.buttons}>
            <Pressable
              accessibilityRole="button"
              onPress={onCancel}
              style={[styles.button, { backgroundColor: colors.raised }]}>
              <Text style={[styles.buttonText, { color: colors.text }]}>{t.cancel}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={onConfirm}
              style={[styles.button, { backgroundColor: fill }]}>
              <Text style={[styles.buttonText, { color: onFill }]}>{action}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'center', padding: 24 },
  backdrop: { backgroundColor: '#000a' },
  dialog: { width: '100%', maxWidth: 420, alignSelf: 'center', borderTopWidth: 4, padding: 16 },
  title: { ...fonts.condensed, fontSize: 26, fontWeight: '700' },
  text: { ...fonts.running, fontSize: 15, marginTop: 8 },
  warning: { ...fonts.running, fontSize: 15, marginTop: 12, paddingHorizontal: 12, paddingVertical: 10 },
  buttons: { flexDirection: 'row', gap: 8, marginTop: 20 },
  button: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', padding: 8 },
  buttonText: { ...fonts.condensed, fontSize: 19, fontWeight: '700', textAlign: 'center' },
});
