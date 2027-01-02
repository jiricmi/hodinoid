import { useState } from 'react';
import { StyleSheet, Text, TextInput } from 'react-native';
import type { TimerResult } from '../core';
import { formatDuration, formatStart } from '../texts/format';
import { useApp, useTexts } from './AppContext';
import { BottomSheet } from './BottomSheet';
import { Confirm } from './Confirm';
import { DeleteButton } from './DeleteButton';
import { ErrorText } from './ErrorText';
import { RecentDescriptions } from './RecentDescriptions';
import { fonts, useColors } from './theme';
import { useTimer } from './useTimer';

/** The sheet of the running Timer. Changes apply at once; it stays open until their writes end, so a failure is always seen. */
export function TimerSheet({ onClose }: { onClose: () => void }) {
  const app = useApp();
  const t = useTexts();
  const colors = useColors();
  const timer = useTimer();
  // As typed: the Timer's own follows only once it is stored
  const [description, setDescription] = useState(timer?.description ?? '');
  /** How many writes have not ended yet */
  const [writing, setWriting] = useState(0);
  const [notStored, setNotStored] = useState(false);
  const [asking, setAsking] = useState(false);
  if (!timer) return null;

  const problem = app.checkTimerDescription(description);

  /** Writes end in the order they were asked for, so the last one tells how it went */
  async function apply(change: Promise<TimerResult>) {
    setWriting((n) => n + 1);
    const result = await change;
    setWriting((n) => n - 1);
    setNotStored(!result.ok && result.reason === 'notStored');
    return result;
  }

  function changeDescription(text: string) {
    setDescription(text);
    void apply(app.changeTimer({ description: text }));
  }

  async function discard() {
    setAsking(false);
    const result = await apply(app.discardTimer());
    if (result.ok) onClose();
  }

  const label = [styles.label, { color: colors.muted }];

  return (
    <BottomSheet title={t.timer} onClose={() => writing === 0 && onClose()}>
      <Text style={[styles.time, { color: colors.text }]}>{formatDuration(timer.minutes)}</Text>
      <Text style={label}>{t.description}</Text>
      <TextInput
        accessibilityLabel={t.description}
        value={description}
        onChangeText={changeDescription}
        selectionColor={colors.accent}
        style={[styles.input, { color: colors.text, borderColor: colors.line }]}
      />
      {problem && <ErrorText text={t[problem]} />}
      <RecentDescriptions typed={description} disabled={false} onPick={changeDescription} />
      <Text style={label}>{t.start}</Text>
      <Text style={[styles.start, { color: colors.text }]}>{formatStart(t, timer, app.today())}</Text>
      {notStored && <ErrorText text={t.notStored} />}
      <DeleteButton text={t.discard} disabled={false} onPress={() => setAsking(true)} />
      {asking && (
        <Confirm
          title={t.discardTimer}
          text={t.discardTimerExplained}
          action={t.discard}
          destructive
          onConfirm={discard}
          onCancel={() => setAsking(false)}
        />
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  time: { ...fonts.condensed, fontSize: 64, fontWeight: '700', textAlign: 'center' },
  label: { ...fonts.running, fontSize: 14, marginTop: 14, marginBottom: 4 },
  input: { ...fonts.running, fontSize: 17, borderBottomWidth: 2, paddingHorizontal: 0, paddingVertical: 8 },
  start: { ...fonts.condensed, fontSize: 24, fontWeight: '700' },
});
