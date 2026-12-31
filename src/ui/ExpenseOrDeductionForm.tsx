import { type ComponentRef, useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, TextInput } from 'react-native';
import type { ExpenseOrDeduction, ExpenseOrDeductionDraft, Kind, MonthId } from '../core';
import { formatExpenseOrDeduction, formatTypedAmount } from '../texts/format';
import { useApp, useTexts } from './AppContext';
import { BottomSheet } from './BottomSheet';
import { Button } from './Button';
import { Confirm } from './Confirm';
import { DeleteButton } from './DeleteButton';
import { ErrorText } from './ErrorText';
import { InvoicedConfirm } from './InvoicedConfirm';
import { RecentDescriptions } from './RecentDescriptions';
import { fonts, useColors } from './theme';

type Props = {
  month: MonthId;
  kind: Kind;
  /** The one to edit; without it a new one is added */
  stored?: ExpenseOrDeduction;
  /** Saved, deleted, or closed without a change */
  onClose: () => void;
};

/** The sheet for adding or editing an Expense or a Deduction. Stays open until a write ends, so its failure is always seen. */
export function ExpenseOrDeductionForm({ month, kind, stored, onClose }: Props) {
  const app = useApp();
  const t = useTexts();
  const colors = useColors();
  const amountInput = useRef<ComponentRef<typeof TextInput>>(null);
  // `null` while untouched: such a field doesn't complain about being empty
  const [description, setDescription] = useState<string | null>(null);
  const [amount, setAmount] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [notStored, setNotStored] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const { currency } = app.settings();
  const id = stored?.id;
  const draft: ExpenseOrDeductionDraft = {
    kind,
    description: description ?? stored?.description ?? '',
    amount: amount ?? (stored ? formatTypedAmount(t, stored.amount) : ''),
  };
  const problems = app.checkExpenseOrDeduction(draft);
  const amountProblem = problems.find((problem) => problem === 'amountInvalid');
  const descriptionProblem = problems.find((problem) => problem !== 'amountInvalid');
  const invoiced = app.invoicedAffected({ month, expenseOrDeduction: draft, id });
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
    const result = await app.saveExpenseOrDeduction(month, draft, id);
    if (result.ok) return onClose();
    setSaving(false);
    setNotStored(true);
  }

  async function remove(storedId: string) {
    setDeleting(false);
    setSaving(true);
    const result = await app.deleteExpenseOrDeduction(month, storedId);
    if (result.ok) return onClose();
    setSaving(false);
    setNotStored(true);
  }

  const label = [styles.label, { color: colors.muted }];

  return (
    <BottomSheet title={stored ? t[`edit_${kind}`] : t[`new_${kind}`]} onClose={() => !saving && onClose()}>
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
          {t.currencySymbol(currency)}
        </Text>
      </Pressable>
      {amount !== null && amountProblem && <ErrorText text={t[amountProblem]} />}
      {notStored && <ErrorText text={t.notStored} />}
      <Button text={t.save} disabled={!canSave} onPress={requestSave} />
      {stored && <DeleteButton disabled={saving} onPress={() => setDeleting(true)} />}
      {confirming && (
        <InvoicedConfirm
          months={invoiced}
          onConfirm={save}
          onCancel={() => setConfirming(false)}
        />
      )}
      {stored && deleting && (
        <Confirm
          title={t[`delete_${kind}`]}
          text={`${stored.description}\n${formatExpenseOrDeduction(t, stored, currency)}`}
          warning={
            app.invoicedAffected({ month, deleteExpenseOrDeduction: stored.id }).length > 0
              ? t.monthInvoiced
              : undefined
          }
          action={t.delete}
          destructive
          onConfirm={() => remove(stored.id)}
          onCancel={() => setDeleting(false)}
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
