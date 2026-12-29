import type { MonthId } from '../core';
import { formatMonth } from '../texts/format';
import { useTexts } from './AppContext';
import { Confirm } from './Confirm';

type Props = {
  /** From `invoicedAffected`, at least one */
  months: MonthId[];
  onConfirm: () => void;
  onCancel: () => void;
};

/** Asks before saving a change to Invoiced Months; names them, as they may not be the one on screen */
export function InvoicedConfirm({ months, onConfirm, onCancel }: Props) {
  const t = useTexts();
  return (
    <Confirm
      title={t.saveInvoiced(months.length)}
      text={months.map((month) => formatMonth(t, month)).join('\n')}
      action={t.save}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}
