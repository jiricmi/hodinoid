import type { Entry } from './data';

const OFFERED = 6;

/**
 * Descriptions to offer for what is typed so far, the most recently used first.
 * An Entry holds no time of its creation, but Entries are stored in the order they were added; that is the
 * order here. So a back-filled Entry is recent, and editing an old one doesn't make it so.
 */
export function recentDescriptions(entries: Entry[], typed: string): string[] {
  const looked = folded(typed);
  const seen = new Set<string>();
  const offered: string[] = [];
  for (let i = entries.length - 1; i >= 0 && offered.length < OFFERED; i--) {
    const { description } = entries[i]!;
    const key = folded(description);
    if (seen.has(key) || !key.includes(looked)) continue;
    seen.add(key);
    if (description !== typed.trim()) offered.push(description);
  }
  return offered;
}

/** Equal for texts differing only in case, diacritics or the amount of whitespace */
const folded = (text: string) =>
  text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim().replace(/\s+/g, ' ');
