import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { minutesOfTime, timeOf, type Day, type Entry, type EntryDraft } from '../core';
import { formatDay, formatDuration } from '../texts/format';
import { useApp, useTexts } from './AppContext';
import { DayChips } from './DayChips';
import { Segments } from './Segments';
import { fonts, useColors } from './theme';
import { TimeWheels } from './TimeWheels';

type Props = { day: Day; onSaved: (entry: Entry) => void };

export function EntryForm({ day: initialDay, onSaved }: Props) {
  const app = useApp();
  const t = useTexts();
  const colors = useColors();
  const [day, setDay] = useState(initialDay);
  const [description, setDescription] = useState('');
  // What the wheels start at, and what they are at now
  const [defaults, setDefaults] = useState(() => app.newEntry(initialDay));
  const [times, setTimes] = useState(defaults);
  const [mode, setMode] = useState(defaults.mode);
  const [timesTouched, setTimesTouched] = useState(false);
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notStored, setNotStored] = useState(false);

  const { start, end, minutes } = times;
  const draft: EntryDraft = {
    day,
    description,
    ...(mode === 'timeRange' ? { start, end } : { minutes }),
  };
  const problems = app.checkEntry(draft);
  const preview = app.previewTime(draft);
  const canSave = problems.length === 0 && !saving;
  // An untouched form doesn't complain about being empty
  const shown = problems.filter((problem) => touched || problem !== 'descriptionMissing');
  const errors = notStored ? [t.notStored] : shown.map((problem) => t[problem]);

  function changed() {
    setTouched(true);
    setNotStored(false);
  }

  function changeDay(next: Day) {
    setDay(next);
    setNotStored(false);
    if (timesTouched || next === day) return;
    const nextDefaults = app.newEntry(next);
    setDefaults(nextDefaults);
    setTimes(nextDefaults);
  }

  function changeTime(part: Partial<typeof times>) {
    setTimes((all) => ({ ...all, ...part }));
    setTimesTouched(true);
    changed();
  }

  async function save() {
    setSaving(true);
    const result = await app.saveEntry(draft);
    if (result.ok) return onSaved(result.entry);
    setSaving(false);
    setNotStored(result.reason === 'notStored');
  }

  const label = [styles.label, { color: colors.muted }];

  return (
    <View>
      <DayChips day={day} disabled={saving} onChange={changeDay} />
      <Text style={label}>{t.description}</Text>
      <TextInput
        accessibilityLabel={t.description}
        value={description}
        editable={!saving}
        onChangeText={(text) => {
          setDescription(text);
          changed();
        }}
        selectionColor={colors.accent}
        style={[styles.input, { color: colors.text, borderColor: colors.line }]}
      />
      <Text style={label}>{t.time}</Text>
      <Segments
        options={[
          { value: 'timeRange', text: t.fromTo },
          { value: 'duration', text: t.durationOnly },
        ]}
        selected={mode}
        disabled={saving}
        onSelect={(next) => {
          // The wheels are about to be made anew
          setDefaults(times);
          setMode(next);
          setNotStored(false);
        }}
      />
      {/* New defaults need new wheels */}
      <View key={JSON.stringify(defaults)} style={styles.wheels}>
        {mode === 'timeRange' ? (
          <>
            <TimeWheels
              label={t.start}
              initial={minutesOfTime(defaults.start)}
              disabled={saving}
              onChange={(value) => changeTime({ start: timeOf(value) })}
            />
            <Text style={[styles.dash, { color: colors.muted }]}>–</Text>
            <TimeWheels
              label={t.end}
              initial={minutesOfTime(defaults.end)}
              disabled={saving}
              onChange={(value) => changeTime({ end: timeOf(value) })}
            />
          </>
        ) : (
          <TimeWheels
            label={t.duration}
            initial={defaults.minutes}
            disabled={saving}
            onChange={(value) => changeTime({ minutes: value })}
          />
        )}
      </View>
      {mode === 'timeRange' && preview && (
        <View style={styles.preview}>
          <Text style={[styles.previewText, { color: colors.muted }]}>
            {t.duration}{' '}
            <Text style={[styles.previewDuration, { color: colors.text }]}>
              {formatDuration(preview.minutes)}
            </Text>
          </Text>
          {preview.endDay !== day && (
            <Text style={[styles.previewText, { color: colors.text }]}>
              {t.overnight(formatDay(t, preview.endDay), end, formatDay(t, day))}
            </Text>
          )}
        </View>
      )}
      {errors.map((error) => (
        <Text
          key={error}
          accessibilityLiveRegion="polite"
          style={[styles.error, { color: colors.error, backgroundColor: colors.errorFill }]}>
          {error}
        </Text>
      ))}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: !canSave }}
        disabled={!canSave}
        onPress={save}
        style={[styles.button, { backgroundColor: colors.accent, opacity: canSave ? 1 : 0.4 }]}>
        <Text style={[styles.buttonText, { color: colors.onAccent }]}>{t.save}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { ...fonts.running, fontSize: 14, marginTop: 14, marginBottom: 4 },
  input: { ...fonts.running, fontSize: 17, borderBottomWidth: 2, paddingHorizontal: 0, paddingVertical: 8 },
  wheels: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 10 },
  dash: { ...fonts.condensed, fontSize: 24, paddingHorizontal: 12 },
  preview: { alignItems: 'center', gap: 2, marginTop: 6 },
  previewText: { ...fonts.running, fontSize: 15, textAlign: 'center' },
  previewDuration: { ...fonts.condensed, fontSize: 19, fontWeight: '700' },
  error: { ...fonts.running, fontSize: 14, marginTop: 8, paddingHorizontal: 12, paddingVertical: 10 },
  button: { alignItems: 'center', marginTop: 16, padding: 12 },
  buttonText: { ...fonts.condensed, fontSize: 19, fontWeight: '700' },
});
