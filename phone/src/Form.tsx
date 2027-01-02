import { useState } from 'react';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Keyboard, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { categorySuggestions } from '../../src/lib/categories';
import { Act, Chips, Field, Label, Say } from './bits';
import { font, SIDE, useLook } from './look';
import { ProjectField } from './projects';
import { Page } from './Sheet';
import { longDay, readAmount, sign, toDate, toISO, typedAmount } from './words';

export interface Filled {
  payee: string;
  payer: string;
  amount: number;
  date: string;
  description: string;
  category: string;
  isBill: boolean;
  slug: string;
}

export interface Start extends Omit<Filled, 'amount' | 'slug'> {
  amount: number | null;
  slug: string | null;
  currency?: string;
}

interface Props {
  title: string;
  back: { to: string; onPress: () => void };
  start: Start;
  canMove?: boolean;
  /** What to say when a saved entry gets another project than it has. */
  leaving?: (filled: Pick<Filled, 'category' | 'isBill'>) => string;
  /** A bill that is being paid is not a bill again. */
  canBill?: boolean;
  custom?: string[];
  onSave: (filled: Filled) => Promise<void>;
  extra?: { label: string; sure: string; onPress: () => Promise<void> };
  /** What to say when a save fails. */
  explain: (error: unknown) => string;
}

/** The same form types an entry in, changes one, and corrects a receipt. */
export function Form({ title, back, start, canMove, leaving, canBill = true, custom, onSave, extra, explain }: Props) {
  const [form, setForm] = useState({ ...start, amount: typedAmount(start.amount) });
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const set = (change: Partial<typeof form>) => {
    setForm((now) => ({ ...now, ...change }));
    setProblem('');
  };
  const run = async (what: () => Promise<void>) => {
    setBusy(true);
    setProblem('');
    try {
      await what();
    } catch (error) {
      setProblem(explain(error));
      setBusy(false);
    }
  };
  const moves = Boolean(leaving && form.slug !== start.slug);
  const says = moves && leaving ? leaving(form) : '';
  const save = () => {
    const amount = readAmount(form.amount);
    if (!form.payee.trim()) return setProblem('Who was paid?');
    if (!amount) return setProblem('How much was it?');
    if (!toDate(form.date)) return setProblem('Which date?');
    if (!form.slug) return setProblem('Which project is it for?');
    const { payee, payer, date, description, category, isBill, slug } = form;
    return void run(() => onSave({ payee: payee.trim(), payer: payer.trim(), amount, date, description: description.trim(), category: category || 'Other', isBill, slug }));
  };
  const categories = categorySuggestions([...(custom ?? []), ...(form.category ? [form.category] : [])]);
  return (
    <Page title={title} back={back} bar={<Act main busy={busy} label={moves ? 'Save and move' : 'Save'} onPress={save} />} note={problem ? <Say ask>{problem}</Say> : says ? <Say>{says}</Say> : null}>
        <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" contentContainerStyle={s.in}>
          <Field label="Paid to" value={form.payee} onChangeText={(payee) => set({ payee })} placeholder="Person or shop" autoCorrect={false} autoCapitalize="words" />
          <Field label={`Amount, ${sign(form.currency)}`} value={form.amount} onChangeText={(amount) => set({ amount })} placeholder="0,00" keyboardType="decimal-pad" />
          <PickDay label="Date" value={form.date} onPick={(date) => set({ date })} />
          <Field label="What for" value={form.description} onChangeText={(description) => set({ description })} placeholder="Labor, tile, a deposit" />
          <View style={s.part}>
            <Label>Kind</Label>
            <Chips of={categories.map((id) => ({ id, label: id }))} now={form.category} onPick={(category) => set({ category })} />
          </View>
          {canMove ? (
            <View style={s.part}>
              <Label>Project</Label>
              <ProjectField now={form.slug} onPick={(slug) => set({ slug })} />
            </View>
          ) : null}
          {canBill ? (
            <View style={s.part}>
              <Label>Paid already?</Label>
              <Chips of={[{ id: 'yes', label: 'Yes, paid' }, { id: 'no', label: 'No, it is a bill' }]} now={form.isBill ? 'no' : 'yes'} onPick={(id) => set({ isBill: id === 'no' })} />
            </View>
          ) : null}
          <Field label="Paid by" value={form.payer} onChangeText={(payer) => set({ payer })} placeholder="Who paid" autoCorrect={false} autoCapitalize="words" />
          {extra ? (
            <View style={s.extra}>
              <Act busy={busy} label={sure ? extra.sure : extra.label} onPress={() => (sure ? void run(extra.onPress) : setSure(true))} />
            </View>
          ) : null}
        </ScrollView>
    </Page>
  );
}

/** A date in words, so that 12/11/26 is never read as November. A tap opens the calendar. */
export function PickDay({ label, value, onPick }: { label: string; value: string; onPick: (iso: string) => void }) {
  const look = useLook();
  const [open, setOpen] = useState(false);
  return (
    <View style={s.day}>
      <Label>{label}</Label>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${value ? longDay(value) : 'none'}`}
        accessibilityState={{ expanded: open }}
        onPress={() => { Keyboard.dismiss(); setOpen(!open); }}
        style={[s.box, { borderColor: look.soft }]}
      >
        <Text style={[s.date, { color: value ? look.text : look.soft }]}>{value ? longDay(value) : 'Pick a date'}</Text>
      </Pressable>
      {open ? (
        <DateTimePicker
          mode="date"
          display="inline"
          accentColor={look.text}
          themeVariant={look.dark ? 'dark' : 'light'}
          value={toDate(value) ?? new Date()}
          onValueChange={(_, date) => onPick(toISO(date))}
        />
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  in: { paddingHorizontal: SIDE, paddingBottom: 40 },
  day: { paddingTop: 12 },
  box: { minHeight: 52, marginTop: 5, borderRadius: 14, borderWidth: 1.5, paddingHorizontal: 14, justifyContent: 'center' },
  date: { fontFamily: font.bold, fontSize: 19 },
  part: { paddingTop: 14 },
  extra: { flexDirection: 'row', marginTop: 30 },
});
