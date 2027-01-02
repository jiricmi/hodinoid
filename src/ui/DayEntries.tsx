import { memo, type Ref } from 'react';
import { Pressable, StyleSheet, Text, View, type HostInstance } from 'react-native';
import type { DayView, EntryView } from '../core';
import { formatDay, formatDuration } from '../texts/format';
import { useApp, useTexts } from './AppContext';
import { Icon } from './Icon';
import { fonts, useColors } from './theme';

type Props = {
  day: DayView;
  /** The Day's heading, for moving the screen reader's focus to it */
  headingRef: Ref<HostInstance> | null;
  onAdd: () => void;
  onEdit: (id: string) => void;
  onStartTimer: () => void;
};

/** A Day: its Entries, "+ Add Entry", and on today "▶ Start Timer" while none runs. Memoized for swipes. */
export const DayEntries = memo(function DayEntries({
  day: { day, totalMinutes, entries }, headingRef, onAdd, onEdit, onStartTimer,
}: Props) {
  const t = useTexts();
  const colors = useColors();
  const app = useApp();
  const today = app.today() === day;

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text
          ref={headingRef}
          accessible
          accessibilityRole="header"
          style={[styles.title, { color: colors.text }]}>
          {today && `${t.today}, `}
          {formatDay(t, day)}
        </Text>
        {totalMinutes > 0 && (
          <Text style={[styles.title, { color: colors.text }]}>{formatDuration(totalMinutes)}</Text>
        )}
      </View>
      {entries.map((entry) => (
        <Pressable
          key={entry.id}
          accessibilityRole="button"
          onPress={() => onEdit(entry.id)}
          style={[styles.row, { borderColor: colors.line }]}>
          <View style={styles.what}>
            <Text style={[styles.description, { color: colors.text }]}>{entry.description}</Text>
            <EntryTimes entry={entry} />
          </View>
          <Text style={[styles.duration, { color: colors.text }]}>
            {formatDuration(entry.minutes)}
          </Text>
        </Pressable>
      ))}
      <View style={styles.adds}>
        <Pressable accessibilityRole="button" onPress={onAdd} style={styles.add}>
          <Icon name="plus" size={18} color={colors.accent} />
          <Text style={[styles.addText, { color: colors.accent }]}>{t.addEntry}</Text>
        </Pressable>
        {today && !app.timer() && (
          <Pressable accessibilityRole="button" onPress={onStartTimer} style={styles.add}>
            <Icon name="play" size={18} color={colors.accent} />
            <Text style={[styles.addText, { color: colors.accent }]}>{t.startTimer}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
});

/** From–to, with a superscript `+1` when it ends on the next Day */
function EntryTimes({ entry }: { entry: EntryView }) {
  const t = useTexts();
  const colors = useColors();
  const text = [styles.times, { color: colors.muted }];
  if (entry.start === undefined) return <Text style={text}>{t.durationOnly}</Text>;
  return (
    <View style={styles.range}>
      <Text style={text}>
        {entry.start}–{entry.end}
      </Text>
      {entry.endDay !== entry.day && (
        <Text style={[styles.superscript, { color: colors.muted }]}>+1</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginHorizontal: 14, paddingTop: 10 },
  header: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  title: { ...fonts.condensed, flexShrink: 1, fontSize: 20, fontWeight: '700' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  what: { flex: 1, gap: 2 },
  description: { ...fonts.running, fontSize: 15 },
  range: { flexDirection: 'row', alignItems: 'flex-start' },
  times: { ...fonts.running, fontSize: 14 },
  superscript: { ...fonts.running, fontSize: 10, lineHeight: 12, fontWeight: '600', paddingLeft: 1 },
  duration: { ...fonts.condensed, fontSize: 22, fontWeight: '700' },
  adds: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 26 },
  add: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 48 },
  addText: { ...fonts.condensed, fontSize: 19, fontWeight: '700' },
});
