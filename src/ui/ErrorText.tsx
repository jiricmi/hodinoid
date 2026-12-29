import { StyleSheet, Text } from 'react-native';
import { fonts, useColors } from './theme';

export function ErrorText({ text }: { text: string }) {
  const colors = useColors();
  return (
    <Text
      accessibilityLiveRegion="polite"
      style={[styles.error, { color: colors.error, backgroundColor: colors.errorFill }]}>
      {text}
    </Text>
  );
}

const styles = StyleSheet.create({
  error: { ...fonts.running, fontSize: 14, marginTop: 6, paddingHorizontal: 12, paddingVertical: 10 },
});
