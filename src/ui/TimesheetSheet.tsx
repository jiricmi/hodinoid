import { type ComponentRef, useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { sharePdf } from '../adapters/sharePdf';
import type { MonthView } from '../core';
import { formatAmount, formatDuration, formatMonth, formatTypedRate } from '../texts/format';
import { useApp, useTexts } from './AppContext';
import { BottomSheet } from './BottomSheet';
import { ErrorText } from './ErrorText';
import { Icon } from './Icon';
import { InvoicedConfirm } from './InvoicedConfirm';
import { InvoicedRow } from './InvoicedRow';
import { fonts, useColors } from './theme';

type Props = { month: MonthView; onClose: () => void };

/** The Month's totals, Hourly Rate, Invoiced mark and the PDF */
export function TimesheetSheet({ month, onClose }: Props) {
  const { currency } = useApp().settings();
  const t = useTexts();
  const colors = useColors();

  return (
    <BottomSheet title={t.timesheetOf(formatMonth(t, month.month))} onClose={onClose}>
      <View style={styles.totals}>
        <Text style={[styles.duration, { color: colors.text }]}>
          {formatDuration(month.totalMinutes)}
        </Text>
        {month.amount && (
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[styles.amount, { color: colors.text }]}>
            {formatAmount(t, month.amount, currency)}
          </Text>
        )}
      </View>
      <HourlyRate month={month} />
      <InvoicedRow month={month} />
      <SharePdf month={month} />
    </BottomSheet>
  );
}

/** Save shows up only once the rate differs from the stored one */
function HourlyRate({ month: { month, opened, hourlyRate } }: { month: MonthView }) {
  const app = useApp();
  const t = useTexts();
  const colors = useColors();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  /** `null` while untouched */
  const [typed, setTyped] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [notStored, setNotStored] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const current = hourlyRate ? formatTypedRate(t, hourlyRate) : '';
  const text = typed ?? current;
  const problem = app.checkHourlyRate(text);
  const invoiced = app.invoicedAffected({ month, hourlyRate: text });
  const canSave = !problem && !saving;
  const error = notStored ? t.notStored : problem && t[problem];

  function requestSave() {
    if (invoiced.length === 0) return save();
    Keyboard.dismiss();
    setConfirming(true);
  }

  async function save() {
    setConfirming(false);
    setSaving(true);
    const result = await app.setHourlyRate(month, text);
    setSaving(false);
    setNotStored(!result.ok);
    if (!result.ok) return;
    setTyped(null);
    Keyboard.dismiss();
  }

  return (
    <View style={!opened && styles.disabled}>
      <Pressable accessible={false} onPress={() => input.current?.focus()} style={styles.row}>
        <Text style={[styles.label, { color: colors.text }]}>{t.hourlyRate}</Text>
        <TextInput
          ref={input}
          accessibilityLabel={t.hourlyRate}
          value={text}
          editable={opened && !saving}
          keyboardType="decimal-pad"
          selectionColor={colors.accent}
          onChangeText={(changed) => {
            setTyped(changed);
            setNotStored(false);
          }}
          onSubmitEditing={() => canSave && text !== current && requestSave()}
          style={[styles.input, { color: colors.text, borderColor: colors.muted }]}
        />
        <Text style={[styles.unit, { color: colors.text }]}>
          {t.perHour(app.settings().currency)}
        </Text>
      </Pressable>
      {error && (
        <Text style={[styles.error, { color: colors.error, backgroundColor: colors.errorFill }]}>
          {error}
        </Text>
      )}
      {text !== current && (
        <Pressable
          accessibilityRole="button"
          disabled={!canSave}
          onPress={requestSave}
          style={[styles.button, { backgroundColor: colors.accent, opacity: canSave ? 1 : 0.4 }]}>
          <Text style={[styles.buttonText, { color: colors.onAccent }]}>{t.save}</Text>
        </Pressable>
      )}
      {confirming && (
        <InvoicedConfirm
          months={invoiced}
          onConfirm={save}
          onCancel={() => setConfirming(false)}
        />
      )}
    </View>
  );
}

function SharePdf({ month: { month, days } }: { month: MonthView }) {
  const app = useApp();
  const t = useTexts();
  const colors = useColors();
  const [sharing, setSharing] = useState(false);
  const [notShared, setNotShared] = useState(false);
  const canShare = days.length > 0 && !sharing;

  async function share() {
    const timesheet = app.timesheet(month);
    if (!timesheet) return;
    setSharing(true);
    setNotShared(false);
    try {
      await sharePdf(timesheet);
    } catch {
      setNotShared(true);
    }
    setSharing(false);
  }

  return (
    <>
      {notShared && <ErrorText text={t.notShared} />}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: !canShare, busy: sharing }}
        disabled={!canShare}
        onPress={share}
        style={[
          styles.button,
          styles.share,
          { backgroundColor: colors.accent, opacity: canShare ? 1 : 0.4 },
        ]}>
        <Icon name="share" size={20} color={colors.onAccent} />
        <Text style={[styles.buttonText, { color: colors.onAccent }]}>{t.sharePdf}</Text>
      </Pressable>
    </>
  );
}

const styles = StyleSheet.create({
  totals: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 16 },
  duration: { ...fonts.condensed, fontSize: 34, fontWeight: '700' },
  amount: { ...fonts.condensed, flexShrink: 1, fontSize: 22, fontWeight: '600' },
  disabled: { opacity: 0.4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 56 },
  label: { ...fonts.running, flex: 1, fontSize: 15 },
  input: {
    ...fonts.condensed,
    minWidth: 96,
    maxWidth: '50%',
    borderBottomWidth: 2,
    paddingHorizontal: 0,
    paddingVertical: 6,
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'right',
  },
  unit: { ...fonts.condensed, fontSize: 18, fontWeight: '600' },
  error: { ...fonts.running, fontSize: 14, marginTop: 8, paddingHorizontal: 12, paddingVertical: 10 },
  button: { alignItems: 'center', marginTop: 16, padding: 12 },
  share: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  buttonText: { ...fonts.condensed, fontSize: 19, fontWeight: '700' },
});
