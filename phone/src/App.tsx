import { useCallback, useEffect, useState } from 'react';
import { useIncomingShare } from 'expo-sharing';
import * as SecureStore from 'expo-secure-store';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AddCard, Camera, pickFiles, pickPhotos, ShareCard, type Way } from './adding';
import { Act, Say } from './bits';
import { isPdf, keepCopy, type Picked } from './files';
import { HomeProvider, useHome } from './home';
import { Foot, InboxList, ProjectList, Projects, Search } from './lists';
import { font, LookContext, looks, SIDE, useLook } from './look';
import { SIGNS_IN } from './server';
import { SheetFor, titleOf, TypeIn } from './sheets';
import { Covered } from './Sheet';
import type { Shown } from './shown';
import { accessToken, recall, signIn, signOut } from './signin';

const LOOK_KEY = 'look';
const noToken = async () => null;

export function App() {
  const [dark, setDark] = useState(false);
  const [inside, setInside] = useState<boolean | null>(SIGNS_IN ? null : true);
  useEffect(() => {
    void SecureStore.getItemAsync(LOOK_KEY).then((kept) => setDark(kept === 'black'), () => undefined);
    if (SIGNS_IN) void recall().then(setInside, () => setInside(false));
  }, []);
  const leave = useCallback(() => setInside(false), []);
  const change = () => {
    void SecureStore.setItemAsync(LOOK_KEY, dark ? 'white' : 'black');
    setDark(!dark);
  };
  return (
    <SafeAreaProvider>
      <LookContext.Provider value={dark ? looks.black : looks.white}>
        <StatusBar style={dark ? 'light' : 'dark'} />
        {inside === null ? null : inside ? (
          <HomeProvider token={SIGNS_IN ? accessToken : noToken} onSignedOut={leave}>
            <Inside dark={dark} onLook={change} onSignOut={() => void signOut().finally(leave)} />
          </HomeProvider>
        ) : (
          <Door onIn={() => setInside(true)} />
        )}
      </LookContext.Provider>
    </SafeAreaProvider>
  );
}

function Door({ onIn }: { onIn: () => void }) {
  const look = useLook();
  const inset = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(false);
  const enter = async () => {
    setBusy(true);
    setProblem(false);
    try {
      if (await signIn()) return onIn();
    } catch {
      setProblem(true);
    }
    setBusy(false);
  };
  return (
    <View style={[s.door, { backgroundColor: look.back, paddingTop: inset.top + 80, paddingBottom: inset.bottom + 20 }]}>
      <Text accessibilityRole="header" style={[s.name, { color: look.text }]}>iproject</Text>
      <Say>Your contracts and receipts, project by project.</Say>
      <View style={s.grow} />
      {problem ? <Say ask>The sign-in did not work. Try again.</Say> : null}
      <View style={s.line}><Act main busy={busy} label="Sign in" onPress={() => void enter()} /></View>
    </View>
  );
}

function Inside({ dark, onLook, onSignOut }: { dark: boolean; onLook: () => void; onSignOut: () => void }) {
  const look = useLook();
  const inset = useSafeAreaInsets();
  const { inbox, sending, open, send, told, tell, undo } = useHome();
  const [tab, setTab] = useState<'projects' | 'inbox'>('projects');
  const [slug, setSlug] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [sheets, setSheets] = useState<Shown[]>([]);
  const [over, setOver] = useState<'add' | 'camera' | 'type' | null>(null);
  const shared = useShared();

  const top = sheets.at(-1);
  const below = sheets.at(-2);
  const show = useCallback((what: Shown) => {
    tell(null);
    setSheets((list) => [...list, what]);
  }, [tell]);
  const close = useCallback(() => setSheets([]), []);
  const toInbox = () => {
    setSheets([]);
    setSearching(false);
    setTab('inbox');
  };
  // A receipt that is added from a project belongs there.
  const project = top && top.kind !== 'inbox' ? top.slug : tab === 'projects' ? slug : null;
  const pick = async (way: Way) => {
    if (way === 'camera' || way === 'type') return setOver(way);
    try {
      const files = await (way === 'photos' ? pickPhotos() : pickFiles());
      setOver(null);
      if (!files.length) return;
      send(files, project ?? undefined);
      toInbox();
    } catch {
      setOver(null);
      tell({ text: way === 'photos' ? 'The photos did not open' : 'The files did not open' });
    }
  };
  const takeOver = async (to?: string) => {
    try {
      send(await Promise.all(shared.files.map(keepCopy)), to);
      shared.clear();
      setOver(null);
      toInbox();
    } catch {
      tell({ text: 'The files did not open. Share them again' });
    }
  };
  const covered = Boolean(top || over || shared.files.length);

  useEffect(() => {
    if (!told) return;
    const timer = setTimeout(() => tell(null), told.undo ? 8000 : 4000);
    return () => clearTimeout(timer);
  }, [told, tell]);

  return (
    <View style={[s.app, { backgroundColor: look.back }]}>
      <View style={[s.app, { paddingTop: inset.top }]} accessibilityElementsHidden={covered || searching}>
        {tab === 'inbox' ? (
          <InboxList show={show} onSearch={() => setSearching(true)} />
        ) : slug ? (
          <ProjectList key={slug} slug={slug} onBack={() => setSlug(null)} onSearch={() => setSearching(true)} show={show} />
        ) : (
          <Projects
            onOpen={setSlug}
            onSearch={() => setSearching(true)}
            foot={
              <View style={s.settings}>
                <Small label={dark ? 'Use a white background' : 'Use a black background'} onPress={onLook} />
                {SIGNS_IN ? <Small label="Sign out" onPress={onSignOut} /> : null}
              </View>
            }
          />
        )}
        <Foot
          at={tab}
          waiting={inbox.length + sending.length}
          onProjects={() => {
            if (tab === 'projects') setSlug(null);
            setTab('projects');
          }}
          onInbox={() => setTab('inbox')}
          onAdd={() => setOver('add')}
        />
      </View>
      {searching ? (
        <View style={StyleSheet.absoluteFill} accessibilityElementsHidden={covered}>
          <Search
            onClose={() => setSearching(false)}
            show={show}
            onProject={(next) => {
              setSearching(false);
              setTab('projects');
              setSlug(next);
            }}
          />
        </View>
      ) : null}
      <Covered.Provider value={Boolean(over || shared.files.length)}>
      {top ? (
        <SheetFor
          key={sheets.length}
          what={top}
          show={show}
          onClose={close}
          onAdd={() => setOver('add')}
          back={below ? { to: titleOf(below, open), onPress: () => setSheets((list) => list.slice(0, -1)) } : undefined}
        />
      ) : null}
      </Covered.Provider>
      <Covered.Provider value={shared.files.length > 0}>
      {over === 'add' ? <AddCard onPick={(way) => void pick(way)} onClose={() => setOver(null)} /> : null}
      {over === 'camera' ? (
        <Camera
          onShot={(file) => send([file], project ?? undefined)}
          onClose={() => {
            setOver(null);
            toInbox();
          }}
        />
      ) : null}
      {over === 'type' ? (
        <TypeIn
          slug={project}
          onCancel={() => setOver(null)}
          onDone={(to) => {
            setOver(null);
            setSheets([]);
            setSearching(false);
            setTab('projects');
            setSlug(to);
          }}
        />
      ) : null}
      </Covered.Provider>
      {shared.files.length ? (
        <ShareCard
          files={shared.files}
          onClose={shared.clear}
          onDone={(to) => void takeOver(to)}
        />
      ) : null}
      {told ? (
        <View accessibilityLiveRegion="polite" style={[s.told, { backgroundColor: look.text, bottom: inset.bottom + 90 }]}>
          <Text style={[s.toldText, { color: look.back }]}>{told.text}</Text>
          {told.undo ? (
            <Pressable accessibilityRole="button" onPress={() => void undo()} hitSlop={8} style={s.undo}>
              <Text style={[s.toldText, s.under, { color: look.back }]}>Undo</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {shared.reading ? <View style={s.wait}><ActivityIndicator size="large" color={look.text} /></View> : null}
    </View>
  );
}

function Small({ label, onPress }: { label: string; onPress: () => void }) {
  const look = useLook();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={s.small}>
      <Text style={[s.smallText, { color: look.soft }]}>{label}</Text>
    </Pressable>
  );
}

/** The receipts that another app shared with this one. */
function useShared(): { files: Picked[]; reading: boolean; clear: () => void } {
  const { resolvedSharedPayloads, clearSharedPayloads, isResolving, refreshSharePayloads } = useIncomingShare();
  useEffect(() => {
    const opened = Linking.addEventListener('url', refreshSharePayloads);
    return () => opened.remove();
  }, [refreshSharePayloads]);
  const files = resolvedSharedPayloads.flatMap((one, i) =>
    one.contentUri && (one.contentType === 'image' || one.contentType === 'file')
      ? [{ uri: one.contentUri, name: one.originalName ?? `Receipt ${i + 1}`, isPdf: isPdf(one.originalName ?? one.contentUri, one.contentMimeType) }]
      : [],
  );
  return { files, reading: isResolving, clear: clearSharedPayloads };
}

const s = StyleSheet.create({
  app: { flex: 1 },
  grow: { flex: 1 },
  line: { flexDirection: 'row', marginTop: 16 },
  door: { flex: 1, paddingHorizontal: SIDE },
  name: { fontFamily: font.bold, fontSize: 44, letterSpacing: -1, marginBottom: 6 },
  settings: { flexDirection: 'row', justifyContent: 'center', gap: 10, paddingTop: 24 },
  small: { minHeight: 44, paddingHorizontal: 16, justifyContent: 'center' },
  smallText: { fontFamily: font.bold, fontSize: 16 },
  told: { position: 'absolute', left: 20, right: 20, minHeight: 54, borderRadius: 27, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 22, gap: 12 },
  toldText: { fontFamily: font.bold, fontSize: 17 },
  under: { textDecorationLine: 'underline' },
  undo: { minHeight: 44, justifyContent: 'center' },
  wait: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
