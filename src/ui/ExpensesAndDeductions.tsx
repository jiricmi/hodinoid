import { useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import { KINDS, type ExpenseOrDeduction, type Kind, type MonthView } from '../core';
import { formatAmount, formatExpenseOrDeduction } from '../texts/format';
import { useApp, useTexts } from './AppContext';
import { ExpenseOrDeductionForm } from './ExpenseOrDeductionForm';
import { Icon } from './Icon';
import { fonts, useColors } from './theme';

/** The Timesheet sheet's section. Its form opens over the sheet, so what is typed there stays. */
export function ExpensesAndDeductions({ month }: { month: MonthView }) {
  const { currency } = useApp().settings();
  const t = useTexts();
  const colors = useColors();
  /** What the form is open for: a stored one, or a new one of the kind */
  const [open, setOpen] = useState<{ kind: Kind; stored?: ExpenseOrDeduction } | null>(null);
  const { amountForHours, expensesAndDeductions } = month;

  function openForm(kind: Kind, stored?: ExpenseOrDeduction) {
    Keyboard.dismiss();
    setOpen({ kind, stored });
  }

  return (
    <View style={[styles.section, { borderColor: colors.line }]}>
      <Text accessibilityRole="header" style={[styles.heading, { color: colors.muted }]}>
        {t.expensesAndDeductions}
      </Text>
      {amountForHours && expensesAndDeductions.length > 0 && (
        <View accessible style={[styles.row, { borderColor: colors.line }]}>
          <Text style={[styles.description, { color: colors.muted }]}>{t.forHours}</Text>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[styles.amount, styles.forHours, { color: colors.muted }]}>
            {formatAmount(t, amountForHours, currency)}
          </Text>
        </View>
      )}
      {expensesAndDeductions.map((stored) => (
        <Row key={stored.id} stored={stored} onPress={() => openForm(stored.kind, stored)} />
      ))}
      <View style={styles.links}>
        {KINDS.map((kind) => (
          <Pressable
            key={kind}
            accessibilityRole="button"
            onPress={() => openForm(kind)}
            style={styles.link}>
            <Icon name={kind === 'expense' ? 'plus' : 'minus'} size={18} color={colors.accent} />
            <Text style={[styles.linkText, { color: colors.accent }]}>{t[`add_${kind}`]}</Text>
          </Pressable>
        ))}
      </View>
      {open && <ExpenseOrDeductionForm month={month.month} {...open} onClose={() => setOpen(null)} />}
    </View>
  );
}

function Row({ stored, onPress }: { stored: ExpenseOrDeduction; onPress: () => void }) {
  const { currency } = useApp().settings();
  const t = useTexts();
  const colors = useColors();
  const { kind, description, amount } = stored;
  return (
    <Pressable
      accessibilityRole="button"
      // The kind instead of the sign and colour
      accessibilityLabel={`${t[`kind_${kind}`]}, ${description}, ${formatAmount(t, amount, currency)}`}
      onPress={onPress}
      style={[styles.row, styles.tappable, { borderColor: colors.line }]}>
      <Text style={[styles.description, { color: colors.text }]}>{description}</Text>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        style={[styles.amount, { color: kind === 'deduction' ? colors.error : colors.text }]}>
        {formatExpenseOrDeduction(t, stored, currency)}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { borderTopWidth: 1, marginTop: 8, paddingTop: 12 },
  heading: { ...fonts.running, fontSize: 14 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  tappable: { minHeight: 48 },
  description: { ...fonts.running, flex: 1, fontSize: 15 },
  amount: { ...fonts.condensed, maxWidth: '60%', fontSize: 22, fontWeight: '700' },
  forHours: { fontWeight: '600' },
  // Under each other when they don't fit
  links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 20 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 48 },
  linkText: { ...fonts.condensed, fontSize: 19, fontWeight: '700' },
});
