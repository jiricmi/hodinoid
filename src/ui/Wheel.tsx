import { useRef, useState } from 'react';
import {
  type AccessibilityActionEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { fonts, useColors } from './theme';

const ITEM = 40;

type Props = {
  /** For the screen reader */
  label: string;
  values: number[];
  /** Read only once; to move the wheel from outside, give it a new `key` */
  initial: number;
  disabled?: boolean;
  onChange: (value: number) => void;
};

/** A scroll wheel of two-digit numbers. Reports every number passing the middle, not just the last. */
export function Wheel({ label, values, initial, disabled = false, onChange }: Props) {
  const colors = useColors();
  const [index, setIndex] = useState(() => Math.max(0, values.indexOf(initial)));
  const [start] = useState({ x: 0, y: index * ITEM });
  const current = useRef(index);
  const scroll = useRef<ScrollViewInstance>(null);
  const last = values.length - 1;

  function onScroll({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) {
    const next = Math.min(last, Math.max(0, Math.round(nativeEvent.contentOffset.y / ITEM)));
    if (next === current.current) return;
    current.current = next;
    setIndex(next);
    onChange(values[next]!);
  }

  function onAction({ nativeEvent }: AccessibilityActionEvent) {
    const next = current.current + (nativeEvent.actionName === 'increment' ? 1 : -1);
    if (!disabled && next >= 0 && next <= last) {
      scroll.current?.scrollTo({ y: next * ITEM, animated: false });
    }
  }

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: String(values[index]) }}
      accessibilityState={{ disabled }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={onAction}
      style={styles.wheel}>
      <View style={[styles.middle, { backgroundColor: colors.raised }]} />
      <ScrollView
        ref={scroll}
        nestedScrollEnabled
        scrollEnabled={!disabled}
        showsVerticalScrollIndicator={false}
        overScrollMode="never"
        snapToInterval={ITEM}
        decelerationRate="fast"
        contentOffset={start}
        scrollEventThrottle={16}
        onScroll={onScroll}
        contentContainerStyle={styles.items}>
        {values.map((value, i) => (
          <Text
            key={value}
            maxFontSizeMultiplier={1.2}
            style={[
              styles.item,
              i === index ? { color: colors.text, fontWeight: '700' } : { color: colors.muted },
            ]}>
            {String(value).padStart(2, '0')}
          </Text>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wheel: { width: 56, height: 3 * ITEM },
  middle: { position: 'absolute', left: 0, right: 0, top: ITEM, height: ITEM },
  items: { paddingVertical: ITEM },
  item: { ...fonts.condensed, height: ITEM, lineHeight: ITEM, fontSize: 24, textAlign: 'center' },
});
