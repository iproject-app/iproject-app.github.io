import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { font, SIDE, useLook } from './look';

const PATHS = {
  close: 'M6 6l12 12M18 6L6 18',
  go: 'M9 5l7 7-7 7',
  back: 'M15 5l-7 7 7 7',
  down: 'M5 9l7 7 7-7',
  up: 'M5 15l7-7 7 7',
  check: 'M5 12.5l5 5L19.500 7',
  find: 'M4 10.5a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0-13 0M15.5 15.5L20.5 20.5',
  pen: 'M5 19l1-4L16 5l3 3L9 18z',
  plus: 'M12 5v14M5 12h14',
  photo: 'M5.5 5h13a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM4 16l5-5 4 4 3-3 4.5 4.5',
  file: 'M6 3.5h8l4 4v13H6zM14 3.5v4h4',
  share: 'M12 15V4M8 7.5L12 3.500l4 4M6 11H5v9.500h14V11h-1',
  person: 'M8.500 8a3.500 3.500 0 1 0 7 0a3.500 3.500 0 1 0-7 0M5 20c0-4 3-6 7-6s7 2 7 6',
  camera: 'M4 8h3.5L9 5.500h6L16.500 8H20v11H4zM8.400 13a3.600 3.600 0 1 0 7.200 0a3.600 3.600 0 1 0-7.200 0',
} as const;

export function Icon({ name, size = 24, color }: { name: keyof typeof PATHS; size?: number; color?: string }) {
  const look = useLook();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d={PATHS[name]} stroke={color ?? look.text} strokeWidth={size < 20 ? 2.6 : 2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** A round button with a picture. `label` is what VoiceOver says. */
export function Round({ icon, label, onPress, filled }: { icon: keyof typeof PATHS; label: string; onPress: () => void; filled?: boolean }) {
  const look = useLook();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [filled ? s.find : s.close, filled && { backgroundColor: look.low }, pressed && s.pressed]}
    >
      <Icon name={icon} size={filled ? 22 : 24} />
    </Pressable>
  );
}

export function Back({ to, onPress }: { to: string; onPress: () => void }) {
  const look = useLook();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Back to ${to}`} onPress={onPress} style={({ pressed }) => [s.back, pressed && s.pressed]}>
      <Icon name="back" />
      <Text numberOfLines={1} style={[s.backText, { color: look.text }]}>{to}</Text>
    </Pressable>
  );
}

interface ActProps {
  label: string;
  onPress: () => void;
  main?: boolean;
  /** It deletes something. */
  gone?: boolean;
  off?: boolean;
  busy?: boolean;
}

export function Act({ label, onPress, main, gone, off, busy }: ActProps) {
  const look = useLook();
  const color = gone ? '#ffffff' : main ? look.sheet : look.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(off || busy), busy: Boolean(busy) }}
      disabled={off || busy}
      onPress={onPress}
      style={({ pressed }) => [s.act, { backgroundColor: gone ? '#b3261e' : main ? look.text : look.quiet }, off && s.off, pressed && s.pressed]}
    >
      {busy ? <ActivityIndicator color={color} /> : <Text numberOfLines={1} adjustsFontSizeToFit style={[s.actText, { color }]}>{label}</Text>}
    </Pressable>
  );
}

export function Chips<T extends string>({ of, now, onPick }: { of: { id: T; label: string }[]; now: T | null; onPick: (id: T) => void }) {
  const look = useLook();
  return (
    <View style={s.chips}>
      {of.map(({ id, label }) => (
        <Chip key={id} label={label} on={id === now} onPress={() => onPick(id)} rest={look.quiet} />
      ))}
    </View>
  );
}

export function Chip({ label, on, onPress, rest }: { label: string; on: boolean; onPress: () => void; rest?: string }) {
  const look = useLook();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={({ pressed }) => [s.chip, { backgroundColor: on ? look.text : rest ?? look.low }, pressed && s.pressed]}
    >
      <Text numberOfLines={1} style={[s.chipText, { color: on ? look.back : look.text }]}>{label}</Text>
    </Pressable>
  );
}

interface RowProps {
  title: string;
  amount?: string;
  note: string;
  right?: string;
  askNote?: boolean;
  askRight?: boolean;
  /** A third line. */
  more?: string;
  askMore?: boolean;
  onPress?: () => void;
}

/** One line of a list: who and how much, then what for and when. */
export function Row({ title, amount, note, right, askNote, askRight, more, askMore, onPress }: RowProps) {
  const look = useLook();
  const ask = { color: look.ask, fontFamily: font.bold };
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={[title, amount, note, right, more].filter(Boolean).join(', ')}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [s.row, { borderBottomColor: look.rule }, pressed && { backgroundColor: look.quiet }]}
    >
      <View style={s.line}>
        <Text numberOfLines={2} style={[s.rowTitle, { color: look.text }]}>{title}</Text>
        {amount ? <Text style={[s.rowAmount, { color: look.text }]}>{amount}</Text> : null}
      </View>
      <View style={s.line}>
        <Text numberOfLines={2} style={[s.rowNote, { color: look.soft }, askNote && ask]}>{note}</Text>
        {right ? <Text style={[s.rowRight, { color: look.soft }, askRight && ask]}>{right}</Text> : null}
      </View>
      {more ? <Text style={[s.rowRight, { color: look.soft }, askMore && ask]}>{more}</Text> : null}
    </Pressable>
  );
}

export function Heading({ children }: { children: string }) {
  const look = useLook();
  return <Text accessibilityRole="header" style={[s.heading, { color: look.soft }]}>{children}</Text>;
}

export type Fact = [label: string, value: string];

export function Facts({ of }: { of: Fact[] }) {
  const look = useLook();
  return (
    <View style={s.facts}>
      {of.map(([label, value]) => (
        <View key={label} accessible accessibilityLabel={`${label}: ${value}`} style={s.fact}>
          <Text style={[s.factLabel, { color: look.soft }]}>{label}</Text>
          <Text numberOfLines={1} adjustsFontSizeToFit style={[s.factValue, { color: look.text }]}>{value}</Text>
        </View>
      ))}
    </View>
  );
}

export function Say({ children, ask }: { children: ReactNode; ask?: boolean }) {
  const look = useLook();
  return <Text style={[s.say, { color: ask ? look.ask : look.text }]}>{children}</Text>;
}

/** One subject of a sheet. With `onPress` it opens the whole of it. */
export function Part({ title, facts, say, onPress, children }: { title: string; facts?: Fact[]; say?: string; onPress?: () => void; children?: ReactNode }) {
  const look = useLook();
  const inside = (
    <>
      <View style={s.partHead}>
        <Text accessibilityRole="header" style={[s.partTitle, { color: look.text }]}>{title}</Text>
        {onPress ? <Icon name="go" size={16} color={look.soft} /> : null}
      </View>
      {children}
      {facts?.length ? <Facts of={facts} /> : null}
      {say ? <Say>{say}</Say> : null}
    </>
  );
  if (!onPress) return <View style={s.part}>{inside}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityHint="Opens all of it" onPress={onPress} style={({ pressed }) => [s.part, pressed && s.pressed]}>
      {inside}
    </Pressable>
  );
}

/** A line inside a sheet that opens another sheet. */
export function Sub({ title, note, amount, gone, onPress }: { title: string; note?: string; amount?: string; /** It deletes something. */ gone?: boolean; onPress: () => void }) {
  const look = useLook();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, note, amount].filter(Boolean).join(', ')}
      onPress={onPress}
      style={({ pressed }) => [s.sub, { borderBottomColor: look.rule }, pressed && { backgroundColor: look.quiet }]}
    >
      <View style={s.grow}>
        <Text style={[s.subTitle, { color: gone ? look.gone : look.text }]}>{title}</Text>
        {note ? <Text style={[s.subNote, { color: look.soft }]}>{note}</Text> : null}
      </View>
      {amount ? <Text style={[s.subAmount, { color: look.text }]}>{amount}</Text> : null}
      <Icon name="go" size={16} color={look.soft} />
    </Pressable>
  );
}

export function Meter({ part, whole, label }: { part: number; whole: number; label: string }) {
  const look = useLook();
  const share = whole > 0 ? Math.min(1, Math.max(0, part / whole)) : 0;
  return (
    <View accessible accessibilityLabel={label} style={[s.meter, { borderColor: look.text }]}>
      <View style={{ width: `${share * 100}%`, height: '100%', backgroundColor: look.text }} />
    </View>
  );
}

/** A label and a value on each line, for the longer lists. */
export function Lines({ of }: { of: { key: string; label: string; value: string; ask?: boolean; soft?: boolean }[] }) {
  const look = useLook();
  return (
    <View>
      {of.map(({ key, label, value, ask, soft }) => (
        <View key={key} accessible accessibilityLabel={`${label}, ${value}`} style={[s.linesRow, { borderBottomColor: look.rule }]}>
          <Text style={[s.linesLabel, { color: soft ? look.soft : look.text }]}>{label}</Text>
          <Text style={[s.linesValue, { color: ask ? look.ask : soft ? look.soft : look.text }]}>{value}</Text>
        </View>
      ))}
    </View>
  );
}

export function Field({ label, ...input }: { label: string } & TextInputProps) {
  const look = useLook();
  return (
    <View style={s.field}>
      <Text style={[s.fieldLabel, { color: look.text }]}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={look.soft}
        keyboardAppearance={look.dark ? 'dark' : 'light'}
        style={[s.input, input.multiline && s.tall, { borderColor: look.soft, color: look.text }]}
        {...input}
      />
    </View>
  );
}

export function Label({ children }: { children: string }) {
  const look = useLook();
  return <Text style={[s.fieldLabel, { color: look.text }]}>{children}</Text>;
}

export function Empty({ children }: { children: string }) {
  const look = useLook();
  return <Text style={[s.empty, { color: look.text }]}>{children}</Text>;
}

const s = StyleSheet.create({
  grow: { flex: 1 },
  pressed: { opacity: 0.55 },
  off: { opacity: 0.35 },
  find: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  back: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: -8, alignSelf: 'flex-start', maxWidth: '90%' },
  backText: { fontFamily: font.bold, fontSize: 17, flexShrink: 1 },
  act: { flex: 1, minHeight: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  actText: { fontFamily: font.bold, fontSize: 18 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  chip: { minHeight: 44, borderRadius: 22, paddingHorizontal: 16, justifyContent: 'center', maxWidth: 300 },
  chipText: { fontFamily: font.bold, fontSize: 16 },
  row: { paddingHorizontal: SIDE, paddingTop: 12, paddingBottom: 13, minHeight: 68, borderBottomWidth: 1 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  rowTitle: { flex: 1, fontFamily: font.bold, fontSize: 18, lineHeight: 24 },
  rowAmount: { fontFamily: font.bold, fontSize: 18, lineHeight: 24, fontVariant: ['tabular-nums'] },
  rowNote: { flex: 1, fontFamily: font.text, fontSize: 16, lineHeight: 22 },
  rowRight: { fontFamily: font.text, fontSize: 16, lineHeight: 22 },
  heading: { fontFamily: font.bold, fontSize: 15, paddingHorizontal: SIDE, paddingTop: 18, paddingBottom: 4 },
  facts: { flexDirection: 'row', justifyContent: 'space-between', gap: 22, marginTop: 4 },
  fact: { flexShrink: 1, minWidth: 60 },
  factLabel: { fontFamily: font.medium, fontSize: 14 },
  factValue: { fontFamily: font.bold, fontSize: 20, lineHeight: 26, fontVariant: ['tabular-nums'] },
  say: { fontFamily: font.read, fontSize: 18, lineHeight: 25, marginTop: 4 },
  part: { paddingHorizontal: SIDE, paddingTop: 16, minHeight: 44 },
  partHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  partTitle: { flex: 1, fontFamily: font.bold, fontSize: 21, lineHeight: 28, letterSpacing: -0.2 },
  sub: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 60, paddingVertical: 8, paddingHorizontal: SIDE, borderBottomWidth: 1 },
  subTitle: { fontFamily: font.bold, fontSize: 18, lineHeight: 24 },
  subNote: { fontFamily: font.text, fontSize: 15, lineHeight: 20 },
  subAmount: { fontFamily: font.bold, fontSize: 17, fontVariant: ['tabular-nums'] },
  meter: { height: 14, borderRadius: 4, borderWidth: 1.5, marginHorizontal: SIDE, marginTop: 10, overflow: 'hidden' },
  linesRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 11, paddingHorizontal: SIDE, borderBottomWidth: 1 },
  linesLabel: { flex: 1, fontFamily: font.text, fontSize: 17 },
  linesValue: { fontFamily: font.bold, fontSize: 17, fontVariant: ['tabular-nums'] },
  field: { paddingTop: 12 },
  fieldLabel: { fontFamily: font.bold, fontSize: 15 },
  tall: { height: 130, paddingTop: 12, paddingBottom: 12, textAlignVertical: 'top' },
  input: { height: 52, marginTop: 5, borderRadius: 14, borderWidth: 1.5, paddingHorizontal: 14, fontFamily: font.bold, fontSize: 19 },
  empty: { fontFamily: font.read, fontSize: 19, lineHeight: 27, textAlign: 'center', paddingVertical: 60, paddingHorizontal: 40 },
});
