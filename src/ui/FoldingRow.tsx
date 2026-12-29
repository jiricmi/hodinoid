import { type ComponentProps, type ReactNode, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from './Icon';
import { fonts, useColors } from './theme';

type Props = {
  icon: ComponentProps<typeof Icon>['name'];
  label: string;
  /** The current value, shown folded too; shortened to one line */
  value: string;
  /** Shown while unfolded */
  children: ReactNode;
};

/** One setting. Folded at first, each row on its own. */
export function FoldingRow({ icon, label, value, children }: Props) {
  const colors = useColors();
  const [open, setOpen] = useState(false);

  return (
    <View style={[styles.row, { borderColor: colors.line }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${value}`}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={styles.header}>
        <Icon name={icon} size={22} color={colors.text} />
        <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
        <Text numberOfLines={1} style={[styles.value, { color: colors.muted }]}>
          {value}
        </Text>
        <View style={open && styles.unfolded}>
          <Icon name="down" size={18} color={colors.text} />
        </View>
      </Pressable>
      {open && <View style={styles.content}>{children}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { borderBottomWidth: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52 },
  label: { ...fonts.running, flexGrow: 1, fontSize: 16, fontWeight: '600' },
  value: { ...fonts.running, flexShrink: 1, fontSize: 15 },
  unfolded: { transform: [{ rotate: '180deg' }] },
  content: { paddingBottom: 14 },
});
