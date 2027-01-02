import { useEffect, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { Act, Say } from './bits';
import { useHome } from './home';
import { font, SIDE, useLook } from './look';
import { ServerError } from './server';
import { Card } from './Sheet';

const JOIN = /^https:\/\/iproject\.app\/join\/([\w-]+)\/?(?:[?#].*)?$/i;

/** What a link that shares projects carries, or null for any other link. */
export const joinToken = (url: string | null | undefined): string | null => (url && JOIN.exec(url)?.[1]) || null;

/** The link that opened the app, until it is dealt with. It is kept in memory
 *  only, and stays while the person signs in. */
export function useJoin(): [token: string | null, done: () => void] {
  const [token, setToken] = useState<string | null>(null);
  useEffect(() => {
    let gone = false;
    const opened = Linking.addEventListener('url', ({ url }) => {
      const next = joinToken(url);
      if (next) setToken(next);
    });
    // A link that came in since then is newer.
    void Linking.getInitialURL().then((url) => { if (!gone) setToken((now) => now ?? joinToken(url)); }, () => undefined);
    return () => {
      gone = true;
      opened.remove();
    };
  }, []);
  return [token, () => setToken(null)];
}

const REFUSED: Record<number, string> = {
  409: 'This is your own link. Send it to the person that it is for.',
  410: 'This link was used already, or it is too old. If you used it, your projects are there. If not, ask for a new one.',
};

/** The link is used up by a tap, so that the person sees first which account
 *  gets the projects. */
export function JoinCard({ token, account, onAnother, onClose }: { token: string; account?: string; /** Without it, the server runs without sign-in. */ onAnother?: () => void; onClose: (joined: boolean) => void }) {
  const look = useLook();
  const { join } = useHome();
  const [opened, setOpened] = useState<{ slug: string; name: string }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ text: string; over: boolean } | null>(null);
  const accept = async () => {
    setBusy(true);
    setProblem(null);
    try {
      setOpened(await join(token));
    } catch (error) {
      const refused = error instanceof ServerError ? REFUSED[error.status] : undefined;
      setProblem({ text: refused ?? 'That did not work. Check your connection and try again.', over: Boolean(refused) });
    }
    setBusy(false);
  };
  return (
    <Card title={opened ? 'You can open these now' : 'Projects were shared with you'} onClose={() => onClose(opened !== null)}>
      {(close) => (
        <View style={s.in}>
          {opened?.map(({ slug, name }) => <Text key={slug} style={[s.name, { color: look.text, borderBottomColor: look.rule }]}>{name}</Text>)}
          {!opened && !problem?.over && account ? <Say>{`You are signed in as ${account}. This account gets the projects.`}</Say> : null}
          <View accessibilityLiveRegion="polite">{problem ? <Say ask>{problem.text}</Say> : null}</View>
          {opened || problem?.over ? (
            <View style={s.line}><Act main label={opened ? 'See the projects' : 'Close'} onPress={close} /></View>
          ) : (
            <>
              <View style={s.line}><Act main busy={busy} label="Open the projects" onPress={() => void accept()} /></View>
              {onAnother ? <View style={s.line}><Act off={busy} label="Use another account" onPress={onAnother} /></View> : null}
            </>
          )}
        </View>
      )}
    </Card>
  );
}

const s = StyleSheet.create({
  in: { paddingHorizontal: SIDE, paddingTop: 4, paddingBottom: 6 },
  line: { flexDirection: 'row', marginTop: 14 },
  name: { fontFamily: font.bold, fontSize: 18, lineHeight: 24, paddingVertical: 12, borderBottomWidth: 1 },
});
