import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import {
  daysLeft, isEmpty, isIncluded, nameOf, namesIn, owned, scopeOf, togglePick, whoGains,
  type Given, type Link, type People, type Person, type Role, type Scope,
} from '../../src/lib/people';
import { fullName, grouped, parentOf, shortName } from '../../src/lib/subcontracts';
import type { Project } from '../../src/lib/types';
import { Act, Back, Field, Icon, Label, Say, Sub } from './bits';
import { useHome } from './home';
import { font, SIDE, useLook } from './look';
import { ServerError } from './server';
import { Card } from './Sheet';

const ROLES: Record<Role, string> = { owner: 'Owner', member: 'Editor', reviewer: 'Reviewer' };
const CAN: [Given, string][] = [
  ['member', 'Adds and changes receipts, bills and contracts'],
  ['reviewer', 'Sees everything and changes nothing'],
];
const FAILED = 'That did not work. Check your connection and try again.';
const someone = (person: Person) => nameOf(person) ?? 'Someone';

/** Who gets access when projects become part of others: Ana (Editor). Null when
 *  it is not known. */
export function gainText(people: People | null | false, moves: [slug: string, to: string | null][]): string | null {
  if (!people) return null;
  const gain = whoGains(people.people, moves).map(({ person, role }) => `${someone(person)} (${ROLES[role]})`);
  return gain.length ? `These people get access to what you put together: ${gain.join(', ')}.` : '';
}
export const GAIN_UNKNOWN = 'Who gets access by this could not be checked. Look at People first.';

interface Of {
  person?: Person;
  link?: Link;
}

/** Everyone who can open the projects, or this one, and the links on their way. */
export function PeopleCard({ slug, onClose }: { slug?: string; onClose: () => void }) {
  const { people, listPeople, projects } = useHome();
  const [at, setAt] = useState<Of | null>(null);
  const [sent, setSent] = useState<{ url: string; name: string } | null>(null);
  useEffect(() => void listPeople(), [listPeople]);
  const known = projects ?? [];
  const above = slug ? parentOf(known, slug)?.slug : undefined;
  const sees = (of: Person | Link) => !slug || of.allProjects || of.projects.some((p) => p.slug === slug || p.slug === above);
  const which = (of: Person | Link) => (of.allProjects ? 'All projects' : namesIn(of, known).join(', '));
  const all = people ? people.people.filter(sees) : [];
  const links = people ? people.links.filter(sees) : [];
  const title = sent ? `The link for ${sent.name}` : at ? (at.person ? someone(at.person) : 'Share') : slug ? 'Who can see it' : 'People';
  return (
    <Card title={title} onClose={onClose}>
      {() => {
        if (sent) return <SendLink {...sent} onDone={() => { setSent(null); setAt(null); }} />;
        if (at) return <Who key={at.person?.id ?? at.link?.id ?? 'new'} {...at} slug={slug} onBack={() => setAt(null)} onSent={(url, name) => setSent({ url, name })} />;
        return (
          <View style={s.list}>
            <ScrollView style={s.shrink}>
              {people === null ? <View style={s.in}><Say>Looking it up.</Say></View> : null}
              {people === false ? <View style={s.in}><Say ask>The list did not load. Close this and try again.</Say></View> : null}
              {people && !all.length && !links.length ? <View style={s.in}><Say>{slug ? 'Only you can open it.' : 'Only you can open your projects.'}</Say></View> : null}
              {all.map((person) => <Sub key={person.id} title={someone(person)} note={`${person.role ? ROLES[person.role] : 'Different in each project'}, ${which(person)}`} onPress={() => setAt({ person })} />)}
              {links.map((link) => (
                <Sub key={link.id} title={link.name} note={`${link.expired ? 'The link expired' : `Link not opened yet, ${daysLeft(link) === 1 ? 'last day' : `${daysLeft(link)} days left`}`}\n${ROLES[link.role]}, ${which(link)}`} onPress={() => setAt({ link })} />
              ))}
            </ScrollView>
            <View style={s.in}><View style={s.line}><Act main off={!people} label="Share with someone" onPress={() => setAt({})} /></View></View>
          </View>
        );
      }}
    </Card>
  );
}

/** One person, one link, or somebody new: the role and the projects. */
function Who({ person, link, slug, onBack, onSent }: Of & { slug?: string; onBack: () => void; onSent: (url: string, name: string) => void }) {
  const { projects, invite, changePerson, stopSharing } = useHome();
  const known = projects ?? [];
  const mine = owned(known);
  const of = person ?? link;
  const [name, setName] = useState(link?.name ?? '');
  const [role, setRole] = useState<Given | null>(!of ? 'member' : of.role === 'owner' ? null : of.role);
  const [scope, setScope] = useState<Scope>(() => {
    if (!of) return { all: false, slugs: slug ? [slug] : [] };
    const now = scopeOf(of, known);
    return { ...now, slugs: now.slugs.filter((one) => mine.some((p) => p.slug === one)) };
  });
  const [ending, setEnding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const called = person ? someone(person) : name.trim();

  const run = async (what: () => Promise<void>) => {
    setBusy(true);
    setProblem('');
    try {
      await what();
    } catch {
      setProblem(FAILED);
      setBusy(false);
    }
  };
  const save = () => {
    if (!person && !name.trim()) return setProblem('Who is it for?');
    if (!role) return setProblem('Pick a role.');
    if (isEmpty(scope)) return setProblem('Pick at least one project.');
    void run(async () => {
      if (person) {
        await changePerson(person.id, { role, scope });
        return onBack();
      }
      const url = await invite({ name, role, scope, replaces: link?.id });
      onSent(url, called);
      await sendLink(url);
    });
  };
  const end = () =>
    void run(async () => {
      if (of && !(await stopSharing(of.id))) {
        setBusy(false);
        setEnding(false);
        return setProblem(`${called} still sees some of them, because another owner shares a project that they are part of.`);
      }
      onBack();
    });

  return (
    <View style={s.list}>
      <View style={s.back}><Back to={slug ? 'Who can see it' : 'People'} onPress={onBack} /></View>
      <ScrollView style={s.shrink} keyboardShouldPersistTaps="handled">
        {person?.email && person.name ? <View style={s.in}><Say>{person.email}</Say></View> : null}
        {person ? null : <View style={s.in}><Field label="Who" value={name} onChangeText={setName} maxLength={120} autoCapitalize="words" autoCorrect={false} returnKeyType="done" /></View>}
        <View style={s.label}><Label>Role</Label></View>
        {CAN.map(([one, can]) => <Tick key={one} radio title={ROLES[one]} note={can} on={role === one} onPress={() => setRole(one)} />)}
        <View style={s.label}><Label>Which projects?</Label></View>
        <Tick title="All, and new ones too" on={scope.all} onPress={() => setScope({ ...scope, all: !scope.all })} />
        {scope.all ? null : grouped(mine).flatMap(({ project, parts }) => [project, ...parts].map((one) => {
          const inside = one !== project;
          const included = isIncluded(scope, mine, one.slug);
          return (
            <Tick
              key={one.slug}
              under={inside}
              title={inside ? shortName(one.name, project.name) : fullName(one, known)}
              note={included ? 'Included' : parts.length && !inside ? 'And everything in it, also what is added later' : undefined}
              on={included || scope.slugs.includes(one.slug)}
              off={included}
              onPress={() => setScope(togglePick(scope, mine, one.slug))}
            />
          );
        }))}
        {of && !ending ? <Sub gone title={person ? 'Stop sharing' : 'Cancel the link'} note="Asks first" onPress={() => setEnding(true)} /> : null}
      </ScrollView>
      <View accessibilityLiveRegion="polite" style={s.in}>
        {problem ? <Say ask>{problem}</Say> : null}
        {ending ? <Say>{person ? `${called} stops seeing your projects at once.` : `The link for ${called} stops working.`}</Say> : null}
        <View style={s.line}>
          {ending ? (
            <>
              <Act busy={busy} label="Keep it" onPress={() => setEnding(false)} />
              <Act gone busy={busy} label={person ? 'Stop sharing' : 'Cancel the link'} onPress={end} />
            </>
          ) : <Act main busy={busy} label={person ? 'Save' : link ? 'Send a new link' : 'Send the link'} onPress={save} />}
        </View>
      </View>
    </View>
  );
}

/** The link can be sent again from the page that shows it, so a share that
 *  does not open is no failure. */
const sendLink = (url: string) =>
  Share.share({ message: `I shared projects with you on iproject. Open this link and sign in: ${url}` }).then(() => undefined, () => undefined);

function SendLink({ url, onDone }: { url: string; name: string; onDone: () => void }) {
  const look = useLook();
  return (
    <View style={s.in}>
      <Say>It works once, for 7 days, and is shown only now.</Say>
      <Text selectable style={[s.url, { color: look.soft }]}>{url}</Text>
      <View style={s.line}>
        <Act label="Done" onPress={onDone} />
        <Act main label="Send it" onPress={() => void sendLink(url)} />
      </View>
    </View>
  );
}

function Tick({ title, note, on, off, under, radio, onPress }: { title: string; note?: string; on: boolean; off?: boolean; under?: boolean; radio?: boolean; onPress: () => void }) {
  const look = useLook();
  return (
    <Pressable
      accessibilityRole={radio ? 'radio' : 'checkbox'}
      accessibilityLabel={title}
      accessibilityHint={note}
      accessibilityState={{ checked: on, disabled: Boolean(off) }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [s.item, under && s.under, { borderBottomColor: look.rule }, pressed && { backgroundColor: look.quiet }]}
    >
      <View style={[s.tick, radio && s.round, { borderColor: look.text }, on && { backgroundColor: look.text }, off && s.off]}>{on ? <Icon name="check" size={18} color={look.sheet} /> : null}</View>
      <View style={s.grow}>
        <Text numberOfLines={2} style={[s.itemText, { color: look.text }]}>{title}</Text>
        {note ? <Text style={[s.itemNote, { color: look.soft }]}>{note}</Text> : null}
      </View>
    </Pressable>
  );
}

/** Says who will see a project before it goes into another one. With nobody to
 *  name it goes there at once. */
export function PutInCard({ project, to, onClose }: { project: Project; to: Project; onClose: () => void }) {
  const { listPeople, setPartOf, tell } = useHome();
  const [says, setSays] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const last = useRef(onClose);
  last.current = onClose;
  const put = async () => {
    await setPartOf(project.slug, to.slug);
    tell({ text: 'It is a subcontract now' });
  };
  const first = useRef(put);
  useEffect(() => {
    let gone = false;
    void listPeople().then(async (people) => {
      const text = gainText(people, [[project.slug, to.slug]]);
      if (gone) return;
      if (text !== '') return setSays(text ?? GAIN_UNKNOWN);
      await first.current().catch(() => tell({ text: 'That did not work. Try again' }));
      last.current();
    });
    return () => {
      gone = true;
    };
  }, [listPeople, project.slug, tell, to.slug]);
  if (says === null) return null;
  return (
    <Card title={`Put ${shortName(project.name, to.name)} in ${to.name}?`} onClose={onClose}>
      {(close) => (
        <View style={s.in}>
          <Say>{says}</Say>
          {problem ? <View accessibilityLiveRegion="polite"><Say ask>{problem}</Say></View> : null}
          <View style={s.line}>
            <Act busy={busy} label="Cancel" onPress={close} />
            <Act
              main
              busy={busy}
              label="Put it in"
              onPress={() => {
                setBusy(true);
                setProblem('');
                void put().then(close, (error: unknown) => {
                  setProblem(error instanceof ServerError && error.status === 403 ? 'Only an owner can do that.' : FAILED);
                  setBusy(false);
                });
              }}
            />
          </View>
        </View>
      )}
    </Card>
  );
}

const s = StyleSheet.create({
  grow: { flex: 1 },
  list: { flexShrink: 1, paddingTop: 4 },
  shrink: { flexGrow: 0, flexShrink: 1 },
  in: { paddingHorizontal: SIDE, paddingBottom: 6 },
  back: { paddingHorizontal: SIDE },
  label: { paddingHorizontal: SIDE, paddingTop: 16, paddingBottom: 2 },
  line: { flexDirection: 'row', gap: 10, marginTop: 14 },
  url: { fontFamily: font.text, fontSize: 16, lineHeight: 22, marginTop: 10 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8, paddingHorizontal: SIDE, borderBottomWidth: 1 },
  itemText: { fontFamily: font.bold, fontSize: 18, lineHeight: 24 },
  itemNote: { fontFamily: font.text, fontSize: 15, lineHeight: 20 },
  under: { paddingLeft: SIDE + 20 },
  tick: { width: 26, height: 26, borderRadius: 7, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  round: { borderRadius: 13 },
  off: { opacity: 0.45 },
});
