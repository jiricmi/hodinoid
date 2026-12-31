import type { ExpenseOrDeduction } from './data';
import { findDescriptionProblem, type DescriptionProblem } from './entry';
import { parseAmount } from './money';

/** The amount as typed, with a comma or a point */
export type ExpenseOrDeductionDraft = Omit<ExpenseOrDeduction, 'id'>;

export type ExpenseOrDeductionProblem = DescriptionProblem | 'amountInvalid';

/** As it is stored; an invalid amount stays as typed */
export function normalizeExpenseOrDeduction(draft: ExpenseOrDeductionDraft): ExpenseOrDeductionDraft {
  const { kind, description, amount } = draft;
  return { kind, description: description.trim(), amount: parseAmount(amount) ?? amount };
}

/** Whether saving the draft would change nothing */
export function isSameExpenseOrDeduction(stored: ExpenseOrDeduction, draft: ExpenseOrDeductionDraft): boolean {
  const { kind, description, amount } = normalizeExpenseOrDeduction(draft);
  return kind === stored.kind && description === stored.description && amount === stored.amount;
}

/** Expects a normalized draft */
export function findExpenseOrDeductionProblems(draft: ExpenseOrDeductionDraft): ExpenseOrDeductionProblem[] {
  const problems: ExpenseOrDeductionProblem[] = [];
  const descriptionProblem = findDescriptionProblem(draft.description);
  if (descriptionProblem) problems.push(descriptionProblem);
  if (!parseAmount(draft.amount)) problems.push('amountInvalid');
  return problems;
}
