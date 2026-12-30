import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { Day, TimeRangeView } from '../core';
import { formatDay } from '../texts/format';
import { useTexts } from './AppContext';
import { fonts, useColors } from './theme';

/** The heading and two and a half Entries, so a longer list is seen to go on */
const LINE = 20;
const HEIGHT = 3.5 * LINE + 10;

type Props = {
  /** The Day in the form; Entries of other Days are named with theirs */
  day: Day;
  entries: TimeRangeView[];
};

/**
 * Names the overlapping Entries. Always takes the same room, without any too, or the wheels would
 * move while turning; a longer list scrolls inside.
 */
export function OverlapWarning({ day, entries }: Props) {
  const t = useTexts();
  const colors = useColors();
  const { fontScale } = useWindowDimensions();
  const text = [styles.text, { color: colors.warning }];

  return (
    <View accessibilityLiveRegion="polite" style={[styles.room, { height: HEIGHT * fontScale }]}>
      {entries.length > 0 && (
        <View style={[styles.warning, { backgroundColor: colors.warningFill }]}>
          <Text numberOfLines={1} style={[text, styles.heading]}>
            {t.overlaps}
          </Text>
          <ScrollView nestedScrollEnabled persistentScrollbar>
            {entries.map((entry) => (
              <Text key={entry.id} numberOfLines={1} style={text}>
                {entry.day !== day && `${formatDay(t, entry.day)} `}
                {entry.start}–{entry.end} {entry.description}
              </Text>
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  room: { marginTop: 6 },
  warning: { maxHeight: '100%', paddingHorizontal: 12, paddingVertical: 5 },
  text: { ...fonts.running, fontSize: 14, lineHeight: LINE },
  heading: { fontWeight: '600' },
});
