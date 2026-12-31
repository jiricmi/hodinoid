import type { Data, Kind } from './data';
import { byMonth } from './month';

const OFFERED = 6;

/**
 * Descriptions to offer for what is typed so far, the most recently used first: those of Entries, or with a
 * `kind` those of Expenses or of Deductions.
 * An Entry holds no time of its creation, but Entries are stored in the order they were added; that is the
 * order here. So a back-filled Entry is recent, and editing an old one doesn't make it so.
 */
export function recentDescriptions(data: Data, typed: string, kind?: Kind): string[] {
  const used = kind ? ofKind(data, kind) : data.entries;
  const looked = folded(typed);
  const seen = new Set<string>();
  const offered: string[] = [];
  for (let i = used.length - 1; i >= 0 && offered.length < OFFERED; i--) {
    const { description } = used[i]!;
    const key = folded(description);
    if (seen.has(key) || !key.includes(looked)) continue;
    seen.add(key);
    if (description !== typed.trim()) offered.push(description);
  }
  return offered;
}

/** The latest Month last, like the last added Entry */
const ofKind = ({ months }: Data, kind: Kind) =>
  [...months]
    .sort(byMonth)
    .flatMap((m) => m.expensesAndDeductions)
    .filter((one) => one.kind === kind);

/** Equal for texts differing only in case, diacritics or the amount of whitespace */
const folded = (text: string) =>
  text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim().replace(/\s+/g, ' ');
