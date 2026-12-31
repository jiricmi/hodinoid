import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { type HostInstance, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withDelay, withTiming, type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaFrame } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { eased, easedOut, LENGTH, mix, part, type SplashParts } from './splashClock';
import { DURATION_TEXT, fonts, useColors } from './theme';

/** Of the native splash in app.config.ts, in both themes; the first frame has to look the same */
const ORANGE = '#ff7038';
const INK = '#1b0a02';
/** The H of assets/icon-foreground.svg at the native splash's size, from its middle */
const STEM = { width: 24, height: 104, x: 24 };
const CROSSBAR = { height: 22, y: 1 };

/** In Barlow Condensed Bold, tabular, as a part of the font size */
const DIGIT_WIDTH = 0.498;
const COLON_WIDTH = 0.275;
/** How far a capital's middle is below the middle of its line */
const CAPITAL_DROP = 0.05;

/** Orange around the drums and between them */
const MARGIN = 18;
const MIDDLE = 47;

/** When the drums stand still, and when they start to close */
const STOPPED = 1050;

type Place = { x: number; y: number; width: number; height: number };
type Props = {
  /** The Month's total Duration as the bottom bar shows it */
  total: string;
  parts: SplashParts;
  /** Takes the native splash away */
  onReady: () => void;
  onDone: () => void;
};

/**
 * The start of the app, over a finished `MonthScreen`: the H of the native splash opens into a counter, which
 * stops on the Month's total and sinks with it into the bottom bar. A tap skips it.
 */
export function Splash({ total, parts, onReady, onDone }: Props) {
  const text = useRef<HostInstance>(null);
  const [target, setTarget] = useState<{ bar: Place; total: Place; textWidth: number } | null>(null);
  const colors = useColors();
  const frame = useSafeAreaFrame();

  useLayoutEffect(() => {
    let bar: Place | undefined;
    let total: Place | undefined;
    parts.bar.current?.measureInWindow((x, y, width, height) => { bar = { x, y, width, height }; });
    parts.total.current?.measureInWindow((x, y, width, height) => { total = { x, y, width, height }; });
    text.current?.measureInWindow((_x, _y, textWidth) => {
      if (bar && total) setTarget({ bar, total, textWidth });
      else onDone();
    });
    // Once: nothing moves the bar in so short a time
  }, []);

  return (
    <Pressable
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      onPressIn={onDone}
      style={[StyleSheet.absoluteFill, styles.splash]}>
      {/* Only measured: the total's width at the phone's font size */}
      <View style={styles.measured}>
        <Text ref={text} style={DURATION_TEXT}>{total}</Text>
      </View>
      {target && (
        <Counter
          total={total}
          layout={layoutOf(total, frame, target)}
          accent={colors.accent}
          onAccent={colors.onAccent}
          clock={parts.clock}
          onReady={onReady}
          onDone={onDone}
        />
      )}
    </Pressable>
  );
}

type Layout = ReturnType<typeof layoutOf>;

/** Where everything is while the drums turn, and where it ends in the bottom bar */
function layoutOf(
  total: string,
  { width, height }: { width: number; height: number },
  target: { bar: Place; total: Place; textWidth: number },
) {
  const hours = total.indexOf(':');
  // A one-digit drum is as wide as a two-digit one
  const columns = Math.max(hours, 2) + 2;
  const available = width - 2 * MARGIN - MIDDLE;
  const column = available / columns;
  const fontSize = Math.min(column * 1.8, height / 5);
  const pitch = fontSize * 1.16;
  const step = Math.min(column, fontSize * 0.56);

  const endSize = target.textWidth / ((total.length - 1) * DIGIT_WIDTH + COLON_WIDTH);
  const endX = (index: number) =>
    target.total.x + endSize * (index < hours
      ? (index + 0.5) * DIGIT_WIDTH
      : index === hours
        ? hours * DIGIT_WIDTH + COLON_WIDTH / 2
        : (index - 0.5) * DIGIT_WIDTH + COLON_WIDTH);

  const drum = (from: number, to: number, x: number, drumWidth: number, stemX: number) => {
    const digits = [];
    for (let index = from; index < to; index++) {
      const digit = Number(total[index]);
      // The further right, the more turns and the later the stop
      const place = total.length - 1 - index;
      const turns = place === 0 ? 3 : place === 1 ? 1 : place === 3 ? 2 : digit > 4 ? 0 : 1;
      const order = (index > hours ? index - 1 : index) / (total.length - 2);
      digits.push({
        x: x + (index - (from + to - 1) / 2) * step,
        endX: endX(index),
        value: digit + 10 * turns,
        stop: mix(760, STOPPED, order),
      });
    }
    return { x, width: drumWidth, stemX, endX: (endX(from) + endX(to - 1)) / 2, digits };
  };
  const left = column * (columns - 2);
  const right = column * 2;

  return {
    width,
    height,
    fontSize,
    pitch,
    /** Rows seen above and below the middle one */
    rows: Math.ceil(height / 2 / pitch) + 1,
    middle: height / 2,
    endMiddle: target.total.y + target.total.height / 2 + CAPITAL_DROP * endSize,
    endScale: endSize / fontSize,
    barTop: target.bar.y,
    colon: { x: MARGIN + left + MIDDLE / 2, endX: endX(hours) },
    drums: [
      drum(0, hours, MARGIN + left / 2, left, width / 2 - STEM.x),
      drum(hours + 1, total.length, width - MARGIN - right / 2, right, width / 2 + STEM.x),
    ],
  };
}

type Drum = Layout['drums'][number];
type Digit = Drum['digits'][number];

/** The moment's progress: the H opening, the sinking into the bar, the drums closing */
function momentOf(t: number, layout: Layout) {
  'worklet';
  const sink = eased(part(t, 1130, 1560));
  return {
    open: easedOut(part(t, 60, 480), 5),
    sink,
    close: eased(part(t, 1040, 1330)),
    scale: Math.pow(layout.endScale, sink),
    middle: mix(layout.middle, layout.endMiddle, sink),
  };
}

type CounterProps = {
  total: string;
  layout: Layout;
  accent: string;
  onAccent: string;
  clock: SharedValue<number>;
  onReady: () => void;
  onDone: () => void;
};

/** Animates only `transform` and `opacity`: anything else is a commit of the whole shadow tree in each frame */
function Counter({ total, layout, accent, onAccent, clock, onReady, onDone }: CounterProps) {
  useEffect(() => {
    let frame = requestAnimationFrame(() => {
      // Two frames later the H is surely on screen
      frame = requestAnimationFrame(start);
    });
    const start = () => {
      onReady();
      clock.value = withDelay(
        100,
        withTiming(LENGTH, { duration: LENGTH, easing: Easing.linear, reduceMotion: ReduceMotion.Never }, (finished) => {
          if (finished) scheduleOnRN(onDone);
        }),
        ReduceMotion.Never,
      );
    };
    return () => cancelAnimationFrame(frame);
    // Once: the layout does not change meanwhile
  }, []);

  const surface = useAnimatedStyle(() => ({
    opacity: 1 - part(clock.value, LENGTH - 110, LENGTH),
    transform: [{ translateY: layout.barTop * momentOf(clock.value, layout).sink }],
  }));
  const settled = useAnimatedStyle(() => ({ opacity: clock.value >= STOPPED ? 1 : 0 }));

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: ORANGE }, surface]}>
        <Turning clock={clock} layout={layout}>
          <View style={[StyleSheet.absoluteFill, { backgroundColor: accent }]} />
        </Turning>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, settled]}>
        {layout.drums.flatMap(({ digits }) => digits).map((digit, index) => (
          <SettledDigit key={index} digit={digit} text={total.replace(':', '')[index]!} color={onAccent} layout={layout} clock={clock} />
        ))}
      </Animated.View>
      {layout.drums.map((drum, index) => (
        <DrumWindow key={index} drum={drum} layout={layout} clock={clock} />
      ))}
      <Dot side={-1} color={onAccent} layout={layout} clock={clock} />
      <Dot side={1} color={onAccent} layout={layout} clock={clock} />
    </View>
  );
}

type PartProps = { layout: Layout; clock: SharedValue<number> };

/** What the splash's own colours turn into on the way: the theme's */
function Turning({ clock, layout, children }: PartProps & { children: ReactNode }) {
  const style = useAnimatedStyle(() => ({ opacity: momentOf(clock.value, layout).sink }));
  return <Animated.View style={[StyleSheet.absoluteFill, style]}>{children}</Animated.View>;
}

/** A stem of the H that opens into a window with turning digits, then closes to a line */
function DrumWindow({ drum, layout, clock }: PartProps & { drum: Drum }) {
  // A little over the screen's edges
  const height = layout.height + 20;
  const frameOf = (t: number) => {
    'worklet';
    const { open, sink, close, scale, middle } = momentOf(t, layout);
    return {
      x: mix(mix(drum.stemX, drum.x, open), drum.endX, sink),
      y: middle,
      scaleX: (mix(STEM.width, drum.width, open) * mix(1, scale, sink)) / drum.width,
      scaleY: Math.max(0.0001, (mix(STEM.height, height, open) * (1 - close)) / height),
    };
  };
  const window = useAnimatedStyle(() => {
    const { x, y, scaleX, scaleY } = frameOf(clock.value);
    return {
      opacity: clock.value < 1330 ? 1 : 0,
      transform: [{ translateX: x - drum.width / 2 }, { translateY: y - height / 2 }, { scaleX }, { scaleY }],
    };
  });
  // Only the window changes its size, not what is seen through it
  const content = useAnimatedStyle(() => {
    const { scaleX, scaleY } = frameOf(clock.value);
    return { transform: [{ scaleX: 1 / scaleX }, { scaleY: 1 / scaleY }] };
  });
  const hidden = useAnimatedStyle(() => ({ opacity: 1 - part(clock.value, 170, 330) }));
  const above = useAnimatedStyle(() => {
    const { scale, close } = momentOf(clock.value, layout);
    return { opacity: 0.62 * (1 - close), transform: [{ translateY: (-height - layout.pitch * scale) / 2 }] };
  });
  const below = useAnimatedStyle(() => {
    const { scale, close } = momentOf(clock.value, layout);
    return { opacity: 0.62 * (1 - close), transform: [{ translateY: (height + layout.pitch * scale) / 2 }] };
  });

  return (
    <Animated.View style={[styles.window, { width: drum.width, height }, window]}>
      <Animated.View style={[StyleSheet.absoluteFill, content]}>
        {drum.digits.map((digit, index) => (
          <DigitColumn key={index} digit={digit} drum={drum} height={height} layout={layout} clock={clock} />
        ))}
        <Animated.View style={[StyleSheet.absoluteFill, styles.ink, above]} />
        <Animated.View style={[StyleSheet.absoluteFill, styles.ink, below]} />
        <Animated.View style={[StyleSheet.absoluteFill, styles.ink, hidden]} />
      </Animated.View>
    </Animated.View>
  );
}

/** One turning digit: a strip of 0 to 9 with enough rows around for the turn from 9 to 0 not to show */
function DigitColumn({ digit, drum, height, layout, clock }: PartProps & { digit: Digit; drum: Drum; height: number }) {
  const { fontSize, pitch, rows } = layout;
  const place = useAnimatedStyle(() => {
    const { open, sink, scale } = momentOf(clock.value, layout);
    const windowX = mix(mix(drum.stemX, drum.x, open), drum.endX, sink);
    return {
      transform: [
        { translateX: mix(digit.x, digit.endX, sink) - windowX },
        { translateY: -CAPITAL_DROP * fontSize * scale },
        { scale },
      ],
    };
  });
  const turn = useAnimatedStyle(() => {
    const value = digit.value * easedOut(part(clock.value, 240, digit.stop), 3.2);
    return { transform: [{ translateY: -(value % 10) * pitch }] };
  });
  const strip = Array.from({ length: 10 + 2 * rows }, (_, row) => (((row - rows) % 10) + 10) % 10).join('\n');

  return (
    <Animated.View
      style={[
        styles.digit,
        { width: fontSize, height: pitch, left: (drum.width - fontSize) / 2, top: (height - pitch) / 2 },
        place,
      ]}>
      <Animated.View style={[styles.strip, { top: -rows * pitch }, turn]}>
        <Text allowFontScaling={false} style={[styles.digitText, { fontSize, lineHeight: pitch, color: ORANGE }]}>
          {strip}
        </Text>
      </Animated.View>
    </Animated.View>
  );
}

type SettledDigitProps = PartProps & { digit: Digit; text: string; color: string };

/** The digit a drum stopped on, uncovered as the window over it closes */
function SettledDigit({ digit, text, color, layout, clock }: SettledDigitProps) {
  const { fontSize, pitch } = layout;
  const place = useAnimatedStyle(() => {
    const { sink, scale, middle } = momentOf(clock.value, layout);
    return {
      transform: [
        { translateX: mix(digit.x, digit.endX, sink) - fontSize / 2 },
        { translateY: middle - CAPITAL_DROP * fontSize * scale - pitch / 2 },
        { scale },
      ],
    };
  });
  const look = [styles.digitText, { fontSize, lineHeight: pitch }];
  return (
    <Animated.View style={[styles.digit, { width: fontSize, height: pitch }, place]}>
      <Text allowFontScaling={false} style={[look, { color: INK }]}>{text}</Text>
      <Turning layout={layout} clock={clock}>
        <Text allowFontScaling={false} style={[look, { color }]}>{text}</Text>
      </Turning>
    </Animated.View>
  );
}

/** A half of the H's crossbar, which becomes a dot of the colon */
function Dot({ side, color, layout, clock }: PartProps & { side: 1 | -1; color: string }) {
  const place = useAnimatedStyle(() => {
    const { open, sink, scale, middle } = momentOf(clock.value, layout);
    const size = layout.fontSize * scale;
    const dot = size * 0.125;
    const x = mix(mix(layout.width / 2, layout.colon.x, open), layout.colon.endX, sink);
    const y = middle + mix(CROSSBAR.y, size * 0.02, open) + side * mix(CROSSBAR.height / 4, size * 0.2, open);
    return {
      transform: [
        { translateX: x - STEM.width / 2 },
        { translateY: y - STEM.width / 2 },
        { scaleX: mix(STEM.width, dot, open) / STEM.width },
        { scaleY: mix(CROSSBAR.height / 2, dot, open) / STEM.width },
      ],
    };
  });
  return (
    <Animated.View style={[styles.dot, place]}>
      <Turning layout={layout} clock={clock}>
        <View style={[StyleSheet.absoluteFill, { backgroundColor: color }]} />
      </Turning>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  splash: { overflow: 'hidden' },
  measured: { position: 'absolute', left: 0, top: 0, opacity: 0, alignItems: 'flex-start' },
  window: { position: 'absolute', left: 0, top: 0, overflow: 'hidden', backgroundColor: INK },
  ink: { backgroundColor: INK },
  digit: { position: 'absolute', left: 0, top: 0 },
  strip: { position: 'absolute', left: 0, right: 0 },
  digitText: { ...fonts.condensed, fontWeight: '700', textAlign: 'center', includeFontPadding: false },
  dot: { position: 'absolute', left: 0, top: 0, width: STEM.width, height: STEM.width, backgroundColor: INK },
});
