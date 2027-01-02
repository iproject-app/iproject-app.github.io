import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { MAX_NOTE, type Answer, type Review } from '../../src/lib/reviews';
import { Act, Field, Part, Say } from './bits';
import { useHome } from './home';
import { SIDE } from './look';
import { Page } from './Sheet';
import { longDay } from './words';

const FAILED = 'That did not work. Check your connection and try again.';

/** Sends what the person says about an entry. */
export function useAnswer(slug: string, entryId: string) {
  const { review } = useHome();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const answer = async (what: Omit<Answer, 'entryId'>): Promise<boolean> => {
    setBusy(true);
    setProblem('');
    try {
      await review(slug, { entryId, ...what });
      return true;
    } catch {
      setProblem(FAILED);
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, problem, answer };
}

function saying({ state, mine, by }: Review): string {
  const name = by.name ?? 'Someone';
  if (state === 'right') return mine ? 'You said that it is right' : `${name}: right`;
  if (state === 'question') return mine ? 'You asked' : `${name} asks`;
  return mine ? 'You asked. Settled' : `${name} asked. Settled`;
}

/** What people said about an entry. */
export function Answers({ of, say }: { of: Review[]; say: ReturnType<typeof useAnswer> }) {
  return (
    <>
      {of.map((review) => (
        <Part key={review.by.id} title={saying(review)}>
          {review.note && review.state !== 'right' ? <Say>{review.note}</Say> : null}
          <Say>{longDay(review.at.slice(0, 10))}</Say>
          {review.state === 'question' ? <View style={s.line}><Act busy={say.busy} label="Settled" onPress={() => void say.answer({ state: 'settled', by: review.by.id })} /></View> : null}
        </Part>
      ))}
      {say.problem ? <View accessibilityLiveRegion="polite" style={s.in}><Say ask>{say.problem}</Say></View> : null}
    </>
  );
}

/** The two answers, for the bar of a sheet or a line in it. */
export function RightOrNot({ of, say, onAsk }: { of: Review[]; say: ReturnType<typeof useAnswer>; onAsk: () => void }) {
  const right = of.some((r) => r.mine && r.state === 'right');
  return (
    <>
      <Act busy={say.busy} label="A question" onPress={onAsk} />
      {right ? null : <Act main busy={say.busy} label="It is right" onPress={() => void say.answer({ state: 'right' })} />}
    </>
  );
}

export function AskPage({ back, say }: { back: { to: string; onPress: () => void }; say: ReturnType<typeof useAnswer> }) {
  const [note, setNote] = useState('');
  const send = () => void say.answer({ state: 'question', note: note.trim() }).then((sent) => sent && back.onPress());
  return (
    <Page title="A question" back={back} bar={<Act main busy={say.busy} off={!note.trim()} label="Send the question" onPress={send} />}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.in}>
        <Say>Only the people who keep this project see it.</Say>
        <Field label="What is your question?" value={note} onChangeText={setNote} maxLength={MAX_NOTE} autoFocus multiline />
        {say.problem ? <View accessibilityLiveRegion="polite"><Say ask>{say.problem}</Say></View> : null}
      </ScrollView>
    </Page>
  );
}

const s = StyleSheet.create({
  in: { paddingHorizontal: SIDE },
  line: { flexDirection: 'row', gap: 10, marginTop: 10 },
});
