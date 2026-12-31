import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Kind } from '../core';
import { useApp } from './AppContext';
import { fonts, useColors } from './theme';

type Props = {
  /** Offers those of Expenses or of Deductions; without it those of Entries */
  kind?: Kind;
  typed: string;
  disabled: boolean;
  onPick: (description: string) => void;
};

/** Recently used Descriptions matching what is typed; tapping one fills the field */
export function RecentDescriptions({ kind, typed, disabled, onPick }: Props) {
  const app = useApp();
  const colors = useColors();
  // The form renders with every number passing on the wheels
  const offered = useMemo(() => app.recentDescriptions(typed, kind), [app, typed, kind]);
  if (offered.length === 0) return null;

  return (
    <View style={styles.list}>
      {offered.map((description) => (
        <Pressable
          key={description}
          accessibilityRole="button"
          accessibilityState={{ disabled }}
          disabled={disabled}
          hitSlop={{ top: 3, bottom: 3 }}
          onPress={() => onPick(description)}
          style={[styles.item, { backgroundColor: colors.raised }]}>
          <Text numberOfLines={1} style={[styles.text, { color: colors.text }]}>
            {description}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  item: { maxWidth: '100%', minHeight: 40, justifyContent: 'center', paddingHorizontal: 12 },
  text: { ...fonts.running, fontSize: 15 },
});
