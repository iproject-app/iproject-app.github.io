import { useCallback, useEffect, useState } from 'react';
import { useIncomingShare } from 'expo-sharing';
import * as SecureStore from 'expo-secure-store';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AddCard, Camera, pickFiles, pickPhotos, ShareCard, type Way } from './adding';
import { changeable, mayChange, roleIn } from '../../src/lib/people';
import { partsOf } from '../../src/lib/subcontracts';
import { Act, Say } from './bits';
import { isPdf, keepCopy, type Picked } from './files';
import { HomeProvider, useHome } from './home';
import { JoinCard, useJoin } from './join';
import { Foot, InboxList, ProjectPage, Projects, Search } from './lists';
import { font, LookContext, looks, SIDE, useLook, type LookName } from './look';
import { PeopleCard } from './people';
import { NewProjectCard } from './projects';
import { SIGNS_IN } from './server';
import { SheetFor, titleOf, TypeIn } from './sheets';
import { Covered } from './Sheet';
import type { Shown } from './shown';
import { accessToken, recall, signIn, signOut } from './signin';
import { useWho, You, YouCard } from './you';

const LOOK_KEY = 'look';
const noToken = async () => null;

export function App() {
  const [name, setName] = useState<LookName>('white');
  const [inside, setInside] = useState<boolean | null>(SIGNS_IN ? null : true);
  useEffect(() => {
    void SecureStore.getItemAsync(LOOK_KEY).then((kept) => { if (kept && kept in looks) setName(kept as LookName); }, () => undefined);
    if (SIGNS_IN) void recall().then(setInside, () => setInside(false));
  }, []);
  const leave = useCallback(() => setInside(false), []);
  const [join, joined] = useJoin();
  const change = (next: LookName) => {
    void SecureStore.setItemAsync(LOOK_KEY, next);
    setName(next);
  };
  return (
    <SafeAreaProvider>
      <LookContext.Provider value={looks[name]}>
        <StatusBar style={looks[name].dark ? 'light' : 'dark'} />
        {inside === null ? null : inside ? (
          <HomeProvider token={SIGNS_IN ? accessToken : noToken} onSignedOut={leave}>
            <Inside join={join} onJoined={joined} now={name} onLook={change} onSignOut={() => void signOut().finally(leave)} />
          </HomeProvider>
        ) : (
          <Door invited={join !== null} onIn={() => setInside(true)} />
        )}
      </LookContext.Provider>
    </SafeAreaProvider>
  );
}

function Door({ invited, onIn }: { /** A link that shares projects waits for the sign-in. */ invited: boolean; onIn: () => void }) {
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
      <Say>{invited ? 'Projects were shared with you. Sign in to open them.' : 'Your contracts and receipts, project by project.'}</Say>
      <View style={s.grow} />
      {problem ? <Say ask>The sign-in did not work. Try again.</Say> : null}
      <View style={s.line}><Act main busy={busy} label="Sign in" onPress={() => void enter()} /></View>
    </View>
  );
}

function Inside({ join, onJoined, now, onLook, onSignOut }: { join: string | null; onJoined: () => void; now: LookName; onLook: (next: LookName) => void; onSignOut: () => void }) {
  const look = useLook();
  const inset = useSafeAreaInsets();
  const { inbox, asked, sending, open, projects, send, told, tell, undo } = useHome();
  const of = useWho();
  const [tab, setTab] = useState<'projects' | 'inbox'>('projects');
  const [slug, goTo] = useState<string | null>(null);
  const [own, setOwn] = useState(false);
  const setSlug = useCallback((to: string | null, itself = false) => {
    goTo(to);
    setOwn(itself);
  }, []);
  const [searching, setSearching] = useState(false);
  const [sheets, setSheets] = useState<Shown[]>([]);
  const [over, setOver] = useState<'add' | 'camera' | 'type' | 'new' | 'part' | 'you' | 'people' | null>(null);
  const shared = useShared();

  const top = sheets.at(-1);
  const below = sheets.at(-2);
  const show = useCallback((what: Shown) => {
    tell(null);
    setSheets((list) => [...list, what]);
  }, [tell]);
  const close = useCallback(() => setSheets([]), []);
  const showOnly = useCallback((what: Shown) => setSheets([what]), []);
  const toInbox = () => {
    setSheets([]);
    setSearching(false);
    setTab('inbox');
  };
  // A receipt that is added from a project belongs there.
  const here = top && top.kind !== 'inbox' ? top.slug : tab === 'projects' ? slug : null;
  // With subcontracts, which of them it is for is a question.
  const split = (!top || top.kind === 'project') && !own && here !== null && partsOf(projects ?? [], here).length > 0;
  const project = split || !mayChange(roleIn(projects, here)) ? null : here;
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
  const known = projects ?? [];
  const shares = known.some((p) => (p.role ?? 'owner') === 'owner');
  // Somebody who only reviews has nothing to add a receipt to.
  const adds = !known.length || changeable(known).length > 0;
  const under = Boolean(top || over || shared.files.length);
  const covered = under || join !== null;

  // A project that was deleted, here or somewhere else, closes.
  const gone = (which: string) => projects !== null && !open[which] && !projects.some((p) => p.slug === which);
  const lost = slug !== null && gone(slug);
  const lostSheet = top !== undefined && top.kind !== 'inbox' && gone(top.slug);
  useEffect(() => {
    if (lost) setSlug(null);
    if (lostSheet) setSheets([]);
  }, [lost, lostSheet, setSlug]);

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
          <ProjectPage key={`${slug}/${own}`} slug={slug} own={own} onOpen={setSlug} onHome={() => setSlug(null)} onNewPart={() => setOver('part')} onSearch={() => setSearching(true)} show={show} />
        ) : (
          <Projects
            onOpen={setSlug}
            onSearch={() => setSearching(true)}
            onNew={() => setOver('new')}
            you={<You of={of} onPress={() => setOver('you')} />}
          />
        )}
        <Foot
          at={tab}
          waiting={inbox.length + sending.length + asked.length}
          onProjects={() => {
            if (tab === 'projects') setSlug(null);
            setTab('projects');
          }}
          onInbox={() => setTab('inbox')}
          onAdd={adds ? () => setOver('add') : undefined}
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
      <Covered.Provider value={Boolean(over || shared.files.length || join)}>
      {top ? (
        <SheetFor
          key={sheets.length}
          what={top}
          show={show}
          showOnly={showOnly}
          onClose={close}
          onAdd={() => setOver('add')}
          back={below ? { to: titleOf(below, open), onPress: () => setSheets((list) => list.slice(0, -1)) } : undefined}
        />
      ) : null}
      </Covered.Provider>
      <Covered.Provider value={shared.files.length > 0 || join !== null}>
      {over === 'add' ? <AddCard onPick={(way) => void pick(way)} onClose={() => setOver(null)} /> : null}
      {over === 'you' ? <YouCard of={of} now={now} onLook={onLook} onPeople={shares ? () => setOver('people') : undefined} onSignOut={onSignOut} onClose={() => setOver(null)} /> : null}
      {over === 'people' ? <PeopleCard onClose={() => setOver(null)} /> : null}
      {over === 'new' || over === 'part' ? (
        <NewProjectCard
          partOf={over === 'part' && slug ? slug : undefined}
          onClose={() => setOver(null)}
          onMade={(made) => {
            setOver(null);
            setSlug(made);
            show({ kind: 'project', slug: made });
          }}
        />
      ) : null}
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
      <Covered.Provider value={join !== null}>
      {shared.files.length ? (
        <ShareCard
          files={shared.files}
          onClose={shared.clear}
          onDone={(to) => void takeOver(to)}
        />
      ) : null}
      </Covered.Provider>
      {join ? (
        <JoinCard
          key={join}
          token={join}
          account={of ? of.email || of.name : undefined}
          onAnother={SIGNS_IN ? onSignOut : undefined}
          onClose={(joined) => {
            onJoined();
            // What was open under it stays, with what was typed there.
            if (!joined || under) return;
            setSearching(false);
            setTab('projects');
            setSlug(null);
          }}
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
  told: { position: 'absolute', left: 20, right: 20, minHeight: 54, borderRadius: 27, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 22, gap: 12 },
  toldText: { fontFamily: font.bold, fontSize: 17 },
  under: { textDecorationLine: 'underline' },
  undo: { minHeight: 44, justifyContent: 'center' },
  wait: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
