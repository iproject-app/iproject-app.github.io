import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Keyboard, KeyboardAvoidingView, PanResponder, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Back, Round } from './bits';
import { font, SIDE, useLook } from './look';

/** Something else is on top, so VoiceOver skips what is under it. */
export const Covered = createContext(false);

const CLOSE_AFTER = 110;
const FAST = 0.9;
const ease = Easing.bezier(0.2, 0.8, 0.2, 1);

/** How much of the screen the keyboard covers. */
function useKeyboard(): number {
  const [high, setHigh] = useState(() => Keyboard.metrics()?.height ?? 0);
  // A field that takes the focus by itself opens the keyboard at once, and a
  // normal effect would start to listen after that. The change of height is not
  // animated: together with the card coming up, that leaves the card off screen.
  useLayoutEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', (event) => setHigh(event.endCoordinates.height));
    const up = Keyboard.addListener('keyboardWillShow', (event) => setHigh(event.endCoordinates.height));
    const down = Keyboard.addListener('keyboardWillHide', () => setHigh(0));
    return () => {
      shown.remove();
      up.remove();
      down.remove();
    };
  }, []);
  return high;
}

/** What comes up from the bottom. A tall one leaves a strip of the list
 *  visible; another one is as high as what is in it. */
export function Rising({ label, tall, onClose, head, children }: { label: string; tall?: boolean; onClose: () => void; head: (close: () => void) => ReactNode; children: ReactNode | ((close: () => void) => ReactNode) }) {
  const look = useLook();
  const inset = useSafeAreaInsets();
  const covered = useContext(Covered);
  const { height } = useWindowDimensions();
  const keyboard = useKeyboard();
  const y = useRef(new Animated.Value(height)).current;
  const still = useRef(false);
  const closing = useRef(false);

  useEffect(() => {
    let gone = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (gone) return;
      still.current = reduce;
      if (reduce) y.setValue(0);
      else Animated.timing(y, { toValue: 0, duration: 320, easing: ease, useNativeDriver: true }).start();
    });
    return () => {
      gone = true;
    };
  }, [y]);

  const last = useRef(onClose);
  last.current = onClose;
  const close = useMemo(
    () => () => {
      if (closing.current) return;
      closing.current = true;
      if (still.current) return last.current();
      Animated.timing(y, { toValue: height, duration: 220, easing: Easing.in(Easing.ease), useNativeDriver: true }).start(() => last.current());
    },
    [height, y],
  );

  const drag = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => g.dy > 6 && g.dy > Math.abs(g.dx),
        onPanResponderMove: (_, g) => y.setValue(Math.max(0, g.dy)),
        onPanResponderRelease: (_, g) => {
          if (g.dy > CLOSE_AFTER || g.vy > FAST) close();
          else Animated.timing(y, { toValue: 0, duration: 200, useNativeDriver: true }).start();
        },
        onPanResponderTerminate: () => Animated.timing(y, { toValue: 0, duration: 200, useNativeDriver: true }).start(),
      }),
    [close, y],
  );

  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal={!covered} accessibilityElementsHidden={covered} onAccessibilityEscape={close}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#000', opacity: y.interpolate({ inputRange: [0, height], outputRange: [0.66, 0] }) }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={close} style={StyleSheet.absoluteFill} />
      </Animated.View>
      <Animated.View
        accessibilityLabel={label}
        style={[s.card, { backgroundColor: look.sheet, borderTopColor: look.edge, transform: [{ translateY: y }] }, tall ? { top: inset.top + 6 } : { maxHeight: height - inset.top - 6, paddingBottom: (keyboard || inset.bottom) + 10 }]}
      >
        <View {...drag.panHandlers}>{head(close)}</View>
        {typeof children === 'function' ? children(close) : children}
      </Animated.View>
    </View>
  );
}

interface SheetProps {
  title: string;
  /** One or two sentences that say what this is. */
  why: string;
  money?: [before: string, amount: string, after?: string];
  /** Stays under the amount, such as how much of a contract is paid. */
  top?: ReactNode;
  back?: { to: string; onPress: () => void };
  onClose: () => void;
  actions?: ReactNode;
  children: ReactNode;
  /** One level deeper, over the sheet. */
  page?: ReactNode;
}

/** The title, the sentence and the amount stay; what is under them scrolls;
 *  the buttons stay at the bottom. */
export function Sheet({ title, why, money, top, back, onClose, actions, children, page }: SheetProps) {
  const look = useLook();
  const inset = useSafeAreaInsets();
  const covered = useContext(Covered);
  return (
    <>
      <Covered.Provider value={covered || Boolean(page)}>
      <Rising
        label={title}
        tall
        onClose={onClose}
        head={(close) => (
          <View style={[s.stay, { borderBottomColor: look.rule }]}>
            {back ? <View style={s.upBack}><Back to={back.to} onPress={back.onPress} /></View> : null}
            <View style={s.head}>
              <Text accessibilityRole="header" numberOfLines={3} style={[s.title, { color: look.text }]}>{title}</Text>
              <Round icon="close" label="Close" onPress={close} />
            </View>
            <Text style={[s.why, { color: look.text }]}>{why}</Text>
            {money ? (
              <Text style={[s.money, { color: look.text }]}>
                {money[0]}<Text style={s.amount}>{money[1]}</Text>{money[2] ?? ''}
              </Text>
            ) : null}
            {top}
          </View>
        )}
      >
        <ScrollView style={s.grow} contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>{children}</ScrollView>
        {actions ? <View style={[s.bar, { borderTopColor: look.rule, paddingBottom: inset.bottom || 16 }]}>{actions}</View> : null}
      </Rising>
      </Covered.Provider>
      {page}
    </>
  );
}

/** A card that is as high as what is in it. */
export function Card({ title, onClose, children }: { title: string; onClose: () => void; children: (close: () => void) => ReactNode }) {
  const look = useLook();
  return (
    <Rising
      label={title}
      onClose={onClose}
      head={(close) => (
        <View style={s.head}>
          <Text accessibilityRole="header" style={[s.title, { color: look.text }]}>{title}</Text>
          <Round icon="close" label="Close" onPress={close} />
        </View>
      )}
    >
      {children}
    </Rising>
  );
}

/** A full page that comes in from the right, over a sheet. */
export function Page({ title, back, children, bar, note }: { title: string; back: { to: string; onPress: () => void }; children: ReactNode; bar?: ReactNode; /** Stays in view above the bar. */ note?: ReactNode }) {
  const look = useLook();
  const inset = useSafeAreaInsets();
  const covered = useContext(Covered);
  const { width } = useWindowDimensions();
  const x = useRef(new Animated.Value(width)).current;
  useEffect(() => {
    let gone = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (gone) return;
      if (reduce) x.setValue(0);
      else Animated.timing(x, { toValue: 0, duration: 260, easing: ease, useNativeDriver: true }).start();
    });
    return () => {
      gone = true;
    };
  }, [x]);
  return (
    <Animated.View
      accessibilityViewIsModal={!covered}
      accessibilityElementsHidden={covered}
      onAccessibilityEscape={back.onPress}
      style={[StyleSheet.absoluteFill, { backgroundColor: look.sheet, paddingTop: inset.top, transform: [{ translateX: x }] }]}
    >
      <View style={s.pageHead}>
        <Back to={back.to} onPress={back.onPress} />
        <Text accessibilityRole="header" style={[s.title, { color: look.text }]}>{title}</Text>
      </View>
      <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={-Math.max(inset.bottom - 12, 0)} style={s.grow}>
        {children}
        {note ? <View accessibilityLiveRegion="polite" style={[s.pageNote, { borderTopColor: look.rule }]}>{note}</View> : null}
        {bar ? <View style={[s.bar, note ? s.noLine : null, { borderTopColor: look.rule, paddingBottom: inset.bottom || 16 }]}>{bar}</View> : null}
      </KeyboardAvoidingView>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  grow: { flex: 1 },
  card: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopLeftRadius: 30, borderTopRightRadius: 30, borderTopWidth: 1, overflow: 'hidden' },
  stay: { paddingBottom: 14, borderBottomWidth: 1 },
  upBack: { paddingLeft: SIDE, paddingTop: 6, marginBottom: -8 },
  head: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', paddingTop: 12, paddingLeft: SIDE, paddingRight: 10 },
  title: { flexShrink: 1, fontFamily: font.bold, fontSize: 30, lineHeight: 36, letterSpacing: -0.6, paddingTop: 4 },
  why: { fontFamily: font.read, fontSize: 21, lineHeight: 28, paddingHorizontal: SIDE, paddingTop: 2 },
  money: { fontFamily: font.medium, fontSize: 17, paddingHorizontal: SIDE, paddingTop: 7 },
  amount: { fontFamily: font.bold, fontSize: 22, fontVariant: ['tabular-nums'] },
  scroll: { paddingBottom: 24 },
  pageNote: { paddingHorizontal: 22, borderTopWidth: 1 },
  noLine: { borderTopWidth: 0 },
  bar: { flexDirection: 'row', gap: 10, paddingTop: 12, paddingHorizontal: 20, borderTopWidth: 1 },
  pageHead: { paddingHorizontal: SIDE, paddingBottom: 8 },
});
