import { useState } from 'react';
import { Keyboard, StyleSheet, TextInput } from 'react-native';
import { useApp, useTexts } from './AppContext';
import { Button } from './Button';
import { ErrorText } from './ErrorText';
import { FoldingRow } from './FoldingRow';
import { fonts, useColors } from './theme';

/** Free text, so it is stored by Save; the button shows up only once the text differs */
export function TimesheetHeaderRow() {
  const app = useApp();
  const t = useTexts();
  const colors = useColors();
  /** `null` while untouched */
  const [typed, setTyped] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [notStored, setNotStored] = useState(false);

  const current = app.settings().timesheetHeader;
  const text = typed ?? current;
  const problem = app.checkTimesheetHeader(text);
  const canSave = !problem && !saving;
  const error = notStored ? t.notStored : problem && t[problem];

  async function save() {
    setSaving(true);
    const result = await app.changeSettings({ timesheetHeader: text });
    setSaving(false);
    setNotStored(!result.ok);
    if (!result.ok) return;
    setTyped(null);
    Keyboard.dismiss();
  }

  return (
    <FoldingRow
      icon="header"
      label={t.timesheetHeader}
      value={current.split('\n')[0] || t.noValue}>
      <TextInput
        multiline
        accessibilityLabel={t.timesheetHeader}
        value={text}
        editable={!saving}
        selectionColor={colors.accent}
        onChangeText={(changed) => {
          setTyped(changed);
          setNotStored(false);
        }}
        style={[styles.input, { color: colors.text, borderColor: colors.muted }]}
      />
      {error && <ErrorText text={error} />}
      {text !== current && <Button text={t.save} disabled={!canSave} onPress={save} />}
    </FoldingRow>
  );
}

const styles = StyleSheet.create({
  // Two lines high from the start
  input: {
    ...fonts.running,
    minHeight: 64,
    borderBottomWidth: 2,
    paddingHorizontal: 0,
    paddingVertical: 8,
    fontSize: 17,
    lineHeight: 24,
    textAlignVertical: 'top',
  },
});
