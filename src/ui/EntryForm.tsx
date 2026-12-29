import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { Day, Entry } from '../core';
import { useApp, useTexts } from './AppContext';
import { fonts, useColors } from './theme';

const EMPTY = { description: '', hours: '', minutes: '' };

/** `NaN` for anything that isn't a clock-like h:mm */
function toMinutes({ hours, minutes }: { hours: string; minutes: string }) {
  const h = Number(hours || '0');
  const m = Number(minutes || '0');
  return m < 60 ? h * 60 + m : NaN;
}

/** A plain Duration-only form; the full Entry form is #15 */
export function EntryForm({ day, onSaved }: { day: Day; onSaved: (entry: Entry) => void }) {
  const app = useApp();
  const t = useTexts();
  const colors = useColors();
  const [fields, setFields] = useState(EMPTY);
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notStored, setNotStored] = useState(false);

  const draft = { day, description: fields.description, minutes: toMinutes(fields) };
  const problems = app.checkEntry(draft);
  const canSave = problems.length === 0 && !saving;
  const errors = notStored ? [t.notStored] : touched ? problems.map((problem) => t[problem]) : [];

  const field = (name: keyof typeof EMPTY) => ({
    value: fields[name],
    editable: !saving,
    onChangeText: (text: string) => {
      setFields((all) => ({ ...all, [name]: text }));
      setTouched(true);
      setNotStored(false);
    },
    selectionColor: colors.accent,
    style: [styles.input, { color: colors.text, borderColor: colors.line }],
  });
  const label = [styles.label, { color: colors.muted }];

  async function save() {
    setSaving(true);
    const result = await app.saveEntry(draft);
    if (result.ok) return onSaved(result.entry);
    setSaving(false);
    setNotStored(result.reason === 'notStored');
  }

  return (
    <View>
      <Text style={label}>{t.description}</Text>
      <TextInput accessibilityLabel={t.description} {...field('description')} />
      <Text style={label}>{t.duration}</Text>
      <View style={styles.duration}>
        {(['hours', 'minutes'] as const).map((name) => (
          <View key={name} style={styles.part}>
            <TextInput
              accessibilityLabel={t[name]}
              placeholder={t[name]}
              placeholderTextColor={colors.muted}
              keyboardType="number-pad"
              maxLength={2}
              {...field(name)}
            />
          </View>
        ))}
      </View>
      {errors.map((error) => (
        <Text
          key={error}
          style={[styles.error, { color: colors.error, backgroundColor: colors.errorFill }]}>
          {error}
        </Text>
      ))}
      <Pressable
        accessibilityRole="button"
        disabled={!canSave}
        onPress={save}
        style={[styles.button, { backgroundColor: colors.accent, opacity: canSave ? 1 : 0.4 }]}>
        <Text style={[styles.buttonText, { color: colors.onAccent }]}>{t.save}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { ...fonts.running, fontSize: 14, marginTop: 14 },
  input: { ...fonts.running, fontSize: 17, borderBottomWidth: 2, paddingHorizontal: 0, paddingVertical: 10 },
  duration: { flexDirection: 'row', gap: 16 },
  part: { flex: 1 },
  error: { ...fonts.running, fontSize: 14, marginTop: 8, paddingHorizontal: 12, paddingVertical: 10 },
  button: { alignItems: 'center', marginTop: 16, padding: 12 },
  buttonText: { ...fonts.condensed, fontSize: 19, fontWeight: '700' },
});
