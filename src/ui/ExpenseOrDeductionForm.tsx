import { type ComponentRef, useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, TextInput } from 'react-native';
import type { ExpenseOrDeductionDraft, Kind, MonthId } from '../core';
import { useApp, useTexts } from './AppContext';
import { BottomSheet } from './BottomSheet';
import { Button } from './Button';
import { ErrorText } from './ErrorText';
import { InvoicedConfirm } from './InvoicedConfirm';
import { RecentDescriptions } from './RecentDescriptions';
import { fonts, useColors } from './theme';

type Props = {
  month: MonthId;
  kind: Kind;
  /** Saved, or closed without a change */
  onClose: () => void;
};

/** The sheet for adding an Expense or a Deduction. Stays open until a write ends, so its failure is always seen. */
export function ExpenseOrDeductionForm({ month, kind, onClose }: Props) {
  const app = useApp();
  const t = useTexts();
  const colors = useColors();
  const amountInput = useRef<ComponentRef<typeof TextInput>>(null);
  // `null` while untouched: such a field doesn't complain about being empty
  const [description, setDescription] = useState<string | null>(null);
  const [amount, setAmount] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [notStored, setNotStored] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const draft: ExpenseOrDeductionDraft = { kind, description: description ?? '', amount: amount ?? '' };
  const problems = app.checkExpenseOrDeduction(draft);
  const amountProblem = problems.find((problem) => problem === 'amountInvalid');
  const descriptionProblem = problems.find((problem) => problem !== 'amountInvalid');
  const invoiced = app.invoicedAffected({ month, expenseOrDeduction: draft });
  const canSave = problems.length === 0 && !saving;

  function changeDescription(text: string) {
    setDescription(text);
    setNotStored(false);
  }

  function changeAmount(text: string) {
    setAmount(text);
    setNotStored(false);
  }

  function requestSave() {
    if (invoiced.length === 0) return save();
    Keyboard.dismiss();
    setConfirming(true);
  }

  async function save() {
    setConfirming(false);
    setSaving(true);
    const result = await app.saveExpenseOrDeduction(month, draft);
    if (result.ok) return onClose();
    setSaving(false);
    setNotStored(true);
  }

  const label = [styles.label, { color: colors.muted }];

  return (
    <BottomSheet title={t[`new_${kind}`]} onClose={() => !saving && onClose()}>
      <Text style={label}>{t.description}</Text>
      <TextInput
        accessibilityLabel={t.description}
        value={draft.description}
        editable={!saving}
        onChangeText={changeDescription}
        selectionColor={colors.accent}
        style={[styles.input, { color: colors.text, borderColor: colors.line }]}
      />
      {description !== null && descriptionProblem && <ErrorText text={t[descriptionProblem]} />}
      <RecentDescriptions
        kind={kind}
        typed={draft.description}
        disabled={saving}
        onPick={changeDescription}
      />
      <Text style={label}>{t.amount}</Text>
      <Pressable accessible={false} onPress={() => amountInput.current?.focus()} style={styles.amountRow}>
        <TextInput
          ref={amountInput}
          accessibilityLabel={t.amount}
          value={draft.amount}
          editable={!saving}
          keyboardType="decimal-pad"
          onChangeText={changeAmount}
          onSubmitEditing={() => canSave && requestSave()}
          selectionColor={colors.accent}
          style={[styles.input, styles.amount, { color: colors.text, borderColor: colors.line }]}
        />
        <Text style={[styles.unit, { color: colors.text }]}>
          {t.currencySymbol(app.settings().currency)}
        </Text>
      </Pressable>
      {amount !== null && amountProblem && <ErrorText text={t[amountProblem]} />}
      {notStored && <ErrorText text={t.notStored} />}
      <Button text={t.save} disabled={!canSave} onPress={requestSave} />
      {confirming && (
        <InvoicedConfirm
          months={invoiced}
          onConfirm={save}
          onCancel={() => setConfirming(false)}
        />
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  label: { ...fonts.running, fontSize: 14, marginTop: 14, marginBottom: 4 },
  input: { ...fonts.running, fontSize: 17, borderBottomWidth: 2, paddingHorizontal: 0, paddingVertical: 8 },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  amount: { ...fonts.condensed, flex: 1, fontSize: 22, fontWeight: '700', textAlign: 'right' },
  unit: { ...fonts.condensed, fontSize: 18, fontWeight: '600' },
});
