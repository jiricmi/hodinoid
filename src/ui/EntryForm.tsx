import { useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  minutesOfTime,
  switchMode,
  timeOf,
  type Day,
  type Entry,
  type EntryDraft,
  type EntryMode,
  type EntryProblem,
} from '../core';
import { formatDay, formatDuration } from '../texts/format';
import { useApp, useTexts } from './AppContext';
import { BottomSheet } from './BottomSheet';
import { Confirm } from './Confirm';
import { DayChips } from './DayChips';
import { ErrorText } from './ErrorText';
import { Icon } from './Icon';
import { InvoicedConfirm } from './InvoicedConfirm';
import { OverlapWarning } from './OverlapWarning';
import { RecentDescriptions } from './RecentDescriptions';
import { Segments } from './Segments';
import { fonts, useColors } from './theme';
import { TimeWheels } from './TimeWheels';

/** Shown under the wheels, the rest under the Description */
const TIME_PROBLEMS: EntryProblem[] = ['timeInvalid', 'endEqualsStart', 'durationOutOfRange'];

type Props = {
  /** The Day of a new Entry */
  day: Day;
  /** The UUID of the Entry to edit; without it a new one is added */
  id?: string;
  onSaved: (entry: Entry) => void;
  /** Closed without a change, or the Entry was deleted */
  onClose: () => void;
};

/** The sheet for adding or editing an Entry. Stays open until a write ends, so its failure is always seen. */
export function EntryForm({ day: newDay, id, onSaved, onClose }: Props) {
  const app = useApp();
  const t = useTexts();
  const colors = useColors();
  const [stored] = useState(() => (id === undefined ? null : app.editEntry(id)));
  const [day, setDay] = useState(stored?.day ?? newDay);
  const [description, setDescription] = useState(stored?.description ?? '');
  // The times on offer keep their minutes on the wheels. The wheels start at `initial`, are now at `times`
  const [offered, setOffered] = useState(() => stored ?? app.newEntry(newDay));
  const [initial, setInitial] = useState(offered);
  const [times, setTimes] = useState(offered);
  const [timesTouched, setTimesTouched] = useState(false);
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notStored, setNotStored] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const { mode, start, end, minutes } = times;
  const draft: EntryDraft = {
    day,
    description,
    ...(mode === 'timeRange' ? { start, end } : { minutes }),
  };
  const problems = app.checkEntry(draft);
  const preview = app.previewTime(draft);
  const invoiced = app.invoicedAffected({ save: draft, id });
  const canSave = problems.length === 0 && !saving;
  const timeProblem = problems.find((problem) => TIME_PROBLEMS.includes(problem));
  // An untouched form doesn't complain about being empty
  const otherProblems = problems.filter(
    (problem) => problem !== timeProblem && (touched || problem !== 'descriptionMissing'),
  );

  function changed() {
    setTouched(true);
    setNotStored(false);
  }

  function changeDay(next: Day) {
    setDay(next);
    setNotStored(false);
    // The times of a stored Entry are never defaults
    if (stored || timesTouched || next === day) return;
    const nextDefaults = app.newEntry(next);
    setOffered(nextDefaults);
    showTimes({ ...nextDefaults, mode });
  }

  /** Makes the wheels anew, turned to these times */
  function showTimes(next: typeof times) {
    setInitial(next);
    setTimes(next);
  }

  function changeMode(next: EntryMode) {
    showTimes(stored ? switchMode(times, next) : { ...times, mode: next });
    setNotStored(false);
  }

  function changeTime(part: Partial<typeof times>) {
    setTimes((all) => ({ ...all, ...part }));
    setTimesTouched(true);
    changed();
  }

  function requestSave() {
    if (invoiced.length === 0) return save();
    Keyboard.dismiss();
    setConfirming(true);
  }

  async function save() {
    setConfirming(false);
    setSaving(true);
    const result = await app.saveEntry(draft, id);
    if (result.ok) return onSaved(result.entry);
    setSaving(false);
    setNotStored(result.reason !== 'invalid');
  }

  async function remove(entryId: string) {
    setDeleting(false);
    setSaving(true);
    const result = await app.deleteEntry(entryId);
    if (result.ok) return onClose();
    setSaving(false);
    setNotStored(true);
  }

  function changeDescription(text: string) {
    setDescription(text);
    changed();
  }

  const label = [styles.label, { color: colors.muted }];

  return (
    <BottomSheet title={stored ? t.editEntry : t.newEntry} onClose={() => !saving && onClose()}>
      <DayChips day={day} disabled={saving} onChange={changeDay} />
      <Text style={label}>{t.description}</Text>
      <TextInput
        accessibilityLabel={t.description}
        value={description}
        editable={!saving}
        onChangeText={changeDescription}
        selectionColor={colors.accent}
        style={[styles.input, { color: colors.text, borderColor: colors.line }]}
      />
      {otherProblems.map((problem) => (
        <ErrorText key={problem} text={t[problem]} />
      ))}
      <RecentDescriptions typed={description} disabled={saving} onPick={changeDescription} />
      <Text style={label}>{t.time}</Text>
      <Segments
        options={[
          { value: 'timeRange', text: t.fromTo },
          { value: 'duration', text: t.durationOnly },
        ]}
        selected={mode}
        disabled={saving}
        onSelect={changeMode}
      />
      {/* New initial times need new wheels */}
      <View key={JSON.stringify(initial)} style={styles.wheels}>
        {mode === 'timeRange' ? (
          <>
            <TimeWheels
              label={t.start}
              initial={minutesOfTime(initial.start)}
              keep={minutesOfTime(offered.start)}
              disabled={saving}
              onChange={(value) => changeTime({ start: timeOf(value) })}
            />
            <Text style={[styles.dash, { color: colors.muted }]}>–</Text>
            <TimeWheels
              label={t.end}
              initial={minutesOfTime(initial.end)}
              keep={minutesOfTime(offered.end)}
              disabled={saving}
              onChange={(value) => changeTime({ end: timeOf(value) })}
            />
          </>
        ) : (
          <TimeWheels
            label={t.duration}
            initial={initial.minutes}
            keep={offered.minutes}
            disabled={saving}
            onChange={(value) => changeTime({ minutes: value })}
          />
        )}
      </View>
      {/* As tall with one line as with two, or the wheels would move while turning */}
      <View style={styles.preview}>
        {timeProblem && <ErrorText text={t[timeProblem]} />}
        {mode === 'timeRange' && preview && (
          <Text style={[styles.previewText, { color: colors.muted }]}>
            {t.duration}{' '}
            <Text style={[styles.previewDuration, { color: colors.text }]}>
              {formatDuration(preview.minutes)}
            </Text>
          </Text>
        )}
        {preview && preview.endDay !== day && (
          <Text style={[styles.previewText, { color: colors.text }]}>
            {t.overnight(formatDay(t, preview.endDay), end, formatDay(t, day))}
          </Text>
        )}
      </View>
      {mode === 'timeRange' && <OverlapWarning day={day} entries={app.overlaps(draft, id)} />}
      {notStored && <ErrorText text={t.notStored} />}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: !canSave }}
        disabled={!canSave}
        onPress={requestSave}
        style={[styles.button, { backgroundColor: colors.accent, opacity: canSave ? 1 : 0.4 }]}>
        <Text style={[styles.buttonText, { color: colors.onAccent }]}>{t.save}</Text>
      </Pressable>
      {stored && id !== undefined && (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: saving }}
          disabled={saving}
          onPress={() => {
            Keyboard.dismiss();
            setDeleting(true);
          }}
          style={styles.delete}>
          <Icon name="trash" size={18} color={colors.error} />
          <Text style={[styles.buttonText, { color: colors.error }]}>{t.delete}</Text>
        </Pressable>
      )}
      {confirming && (
        <InvoicedConfirm
          months={invoiced}
          onConfirm={save}
          onCancel={() => setConfirming(false)}
        />
      )}
      {stored && id !== undefined && deleting && (
        <Confirm
          title={t.deleteEntry}
          text={`${stored.description}\n${formatDay(t, stored.day)}, ${formatDuration(stored.minutes)}`}
          warning={app.invoicedAffected({ delete: id }).length > 0 ? t.monthInvoiced : undefined}
          action={t.delete}
          destructive
          onConfirm={() => remove(id)}
          onCancel={() => setDeleting(false)}
        />
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  label: { ...fonts.running, fontSize: 14, marginTop: 14, marginBottom: 4 },
  input: { ...fonts.running, fontSize: 17, borderBottomWidth: 2, paddingHorizontal: 0, paddingVertical: 8 },
  wheels: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 10 },
  dash: { ...fonts.condensed, fontSize: 24, paddingHorizontal: 12 },
  preview: { minHeight: 50, gap: 2, marginTop: 6 },
  previewText: { ...fonts.running, fontSize: 15, textAlign: 'center' },
  previewDuration: { ...fonts.condensed, fontSize: 19, fontWeight: '700' },
  button: { alignItems: 'center', marginTop: 16, padding: 12 },
  delete: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 48,
    marginTop: 4,
  },
  buttonText: { ...fonts.condensed, fontSize: 19, fontWeight: '700' },
});
