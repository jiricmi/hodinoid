/**
 * PROTOTYPE. Two linked pagers, Months (M) and Days (D).
 * Every page has a fixed slot number and lies at (slot - position) pages, so a change of the selection never
 * moves what is on screen: only the position animates, on the UI thread, and React adds pages around it.
 */
import type { ReactNode } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { usePanGesture } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withSpring, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';
import { useTune } from '../prototype/tune';

export const GAP = 24;
const FLICK = 250;
const GIVE = 0.12;

export type Kind = 'M' | 'D';
/** A page shown only while that area is swiped, or always */
export type Show = Kind | 'any';
/** What the UI thread has to know about the neighbours */
export type Info = { slotM: number; slotD: number; nextM: boolean; nextD: boolean; crossPrevious: boolean; crossNext: boolean };

type Options = {
  /** How far apart the pages lie */
  stride: number;
  /** A swipe was released and counts; `crossed`: the Months already move along with a Day swipe */
  onSwipe: (kind: Kind, dir: 1 | -1, crossed: boolean) => void;
  /** A swipe has begun: pages kept only for a running animation can go */
  onTakeOver: () => void;
  onSettled: () => void;
};

export function usePagers({ stride, onSwipe, onTakeOver, onSettled }: Options) {
  const tune = useTune();
  const omega = Number(tune.speed);
  const distance = Number(tune.distance) / 100;
  const posM = useSharedValue(0);
  const posD = useSharedValue(0);
  const slotM = useSharedValue(0);
  const slotD = useSharedValue(0);
  const mode = useSharedValue<Kind>('D');
  const info = useSharedValue<Info>({ slotM: 0, slotD: 0, nextM: true, nextD: true, crossPrevious: false, crossNext: false });
  /** Where the running swipe began, and whether it moves the Months */
  const from = useSharedValue(0);
  const origin = useSharedValue(0);
  const linked = useSharedValue(false);

  const settle = (pos: SharedValue<number>, slot: number, velocity: number, tell: boolean) => {
    'worklet';
    const config = { mass: 1, stiffness: omega * omega, damping: 2 * omega, overshootClamping: true };
    pos.value = withSpring(slot, velocity ? { ...config, velocity } : config, (finished) => {
      if (finished && tell) scheduleOnRN(onSettled);
    });
  };

  const move = (m: number, d: number) => {
    'worklet';
    const one = (pos: SharedValue<number>, slot: SharedValue<number>, to: number, tell: boolean) => {
      if (slot.value === to && pos.value === to) return;
      slot.value = to;
      // Many quick taps: never more than a page and a half behind
      const behind = to - pos.value;
      if (Math.abs(behind) > 1.5) pos.value = to - Math.sign(behind) * 1.5;
      settle(pos, to, 0, tell);
    };
    one(posM, slotM, m, false);
    one(posD, slotD, d, true);
  };

  const canGoOn = (kind: Kind) => {
    'worklet';
    const i = info.value;
    // React hasn't caught up with the last swipe yet: it corrects a wrong guess
    if (i.slotD !== slotD.value || i.slotM !== slotM.value) return true;
    return kind === 'M' ? i.nextM : i.nextD;
  };
  const crosses = (r: number) => {
    'worklet';
    const i = info.value;
    if (i.slotD !== slotD.value || i.slotM !== slotM.value) return false;
    return r > 0 ? i.crossNext : r < 0 ? i.crossPrevious : false;
  };

  /** The configuration of the swipe on one of the areas */
  const swipe = (kind: Kind) => ({
    activeOffsetX: [-Number(tune.start), Number(tune.start)] as [number, number],
    failOffsetY: [-12, 12] as [number, number],
    maxPointers: 1,
    onActivate: (e: { translationX: number }) => {
      'worklet';
      if (mode.value !== kind) {
        cancelAnimation(posM);
        cancelAnimation(posD);
        posM.value = slotM.value;
        posD.value = slotD.value;
        mode.value = kind;
      }
      const pos = kind === 'M' ? posM : posD;
      const slot = kind === 'M' ? slotM : slotD;
      cancelAnimation(pos);
      from.value = Math.max(-1, Math.min(1, pos.value - slot.value));
      origin.value = e.translationX;
      linked.value = kind === 'M';
      scheduleOnRN(onTakeOver);
    },
    onUpdate: (e: { translationX: number }) => {
      'worklet';
      let r = from.value - (e.translationX - origin.value) / stride;
      if (r > 0 && !canGoOn(kind)) r = GIVE * (1 - 1 / ((r * 0.6) / GIVE + 1));
      r = Math.max(-1, Math.min(1, r));
      if (kind === 'M') {
        posM.value = slotM.value + r;
        posD.value = slotD.value + r;
        return;
      }
      posD.value = slotD.value + r;
      if (crosses(r)) {
        linked.value = true;
        posM.value = slotM.value + r;
      } else if (linked.value) {
        linked.value = false;
        posM.value = slotM.value;
      }
    },
    onDeactivate: (e: { translationX: number; velocityX: number; canceled: boolean }) => {
      'worklet';
      const flick = Math.abs(e.velocityX) > FLICK;
      const counts = flick
        ? e.velocityX * e.translationX > 0
        : Math.abs(e.translationX) / stride > distance;
      const dir = e.translationX < 0 ? 1 : -1;
      const go = !e.canceled && counts && (dir < 0 || canGoOn(kind));
      const crossed = kind === 'M' || crosses(dir);
      const velocity = e.canceled ? 0 : -e.velocityX / stride;
      if (go) {
        slotD.value += dir;
        if (crossed) slotM.value += dir;
        scheduleOnRN(onSwipe, kind, dir, crossed);
      }
      settle(posD, slotD.value, velocity, true);
      if (linked.value || (go && crossed)) settle(posM, slotM.value, velocity, false);
    },
  });
  const swipeM = usePanGesture(swipe('M'));
  const swipeD = usePanGesture(swipe('D'));

  return {
    posM,
    posD,
    mode,
    swipeM,
    swipeD,
    setInfo: (next: Info) => {
      info.value = next;
    },
    /** Animates to these slots, unless there or on the way there already */
    moveTo: (m: number, d: number) => scheduleOnUI(move, m, d),
  };
}

type PageProps = {
  slot: number;
  pos: SharedValue<number>;
  mode: SharedValue<Kind>;
  stride: number;
  show?: Show;
  /** The current page gives the area its height, the neighbours lie over it */
  current: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
};

export function Page({ slot, pos, mode, stride, show = 'any', current, style, children }: PageProps) {
  const moved = useAnimatedStyle(() => ({
    transform: [{ translateX: (slot - pos.value) * stride }],
    opacity: show === 'any' || show === mode.value ? 1 : 0,
  }));
  return (
    <Animated.View
      pointerEvents={current ? 'auto' : 'none'}
      importantForAccessibility={current ? 'auto' : 'no-hide-descendants'}
      style={[current ? styles.current : styles.neighbour, style, moved]}>
      {children}
    </Animated.View>
  );
}

/** A Month's text that stays in place and gives way to the neighbour's: gone by halfway, then the other one appears */
export function Blend({ slot, pos, style, children }: { slot: number; pos: SharedValue<number>; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const blended = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - 2 * Math.abs(slot - pos.value)) }));
  return <Animated.View style={[styles.blend, style, blended]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  current: { position: 'relative' },
  neighbour: { position: 'absolute', top: 0, left: 0, right: 0 },
  blend: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, justifyContent: 'center' },
});
