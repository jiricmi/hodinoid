import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { MonthView } from '../core';
import { useApp, useTexts } from './AppContext';
import { ErrorText } from './ErrorText';
import { Icon } from './Icon';
import { fonts, useColors } from './theme';

/** Toggles the Month's Invoiced mark, stored on tap */
export function InvoicedRow({ month: { month, opened, invoiced } }: { month: MonthView }) {
  const app = useApp();
  const t = useTexts();
  const colors = useColors();
  const [saving, setSaving] = useState(false);
  const [notStored, setNotStored] = useState(false);
  const disabled = !opened || saving;

  async function toggle() {
    setSaving(true);
    const result = await app.setInvoiced(month, !invoiced);
    setSaving(false);
    setNotStored(!result.ok);
  }

  return (
    <View style={!opened && styles.disabled}>
      <Pressable
        accessibilityRole="switch"
        accessibilityLabel={t.invoiced}
        accessibilityState={{ checked: invoiced, disabled }}
        disabled={disabled}
        onPress={toggle}
        style={[styles.row, { borderColor: colors.line }]}>
        <Text style={[styles.label, { color: colors.text }]}>{t.invoiced}</Text>
        {invoiced && <Icon name="check" size={20} color={colors.accent} />}
        <Text style={[styles.value, { color: invoiced ? colors.accent : colors.muted }]}>
          {invoiced ? t.yes : t.no}
        </Text>
      </Pressable>
      {notStored && <ErrorText text={t.notStored} />}
    </View>
  );
}

const styles = StyleSheet.create({
  disabled: { opacity: 0.4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 56, borderTopWidth: 1, marginTop: 8 },
  label: { ...fonts.running, flex: 1, fontSize: 15 },
  value: { ...fonts.condensed, fontSize: 22, fontWeight: '700' },
});
