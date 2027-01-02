import { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { canBePart, canHold, fullName, grouped, parentOf, partsOf, shortName } from '../../src/lib/subcontracts';
import { changeable } from '../../src/lib/people';
import type { Project } from '../../src/lib/types';
import { contractOf } from './entries';
import { Act, Field, Icon, Say } from './bits';
import { useHome, type Loaded } from './home';
import { font, SIDE, useLook } from './look';
import { GAIN_UNKNOWN, gainText, PutInCard } from './people';
import { ServerError } from './server';
import { Card, Covered } from './Sheet';
import { count, plain } from './words';

const notMade = (error: unknown) =>
  error instanceof ServerError && error.status === 403 ? 'Only an owner can do that.' : 'That did not work. Check your connection and try again.';

/** The name of a project that is being made, or null when none is. */
function useNewProject(partOf?: string) {
  const { createProject } = useHome();
  const [name, setName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const type = (next: string | null) => {
    setName(next);
    setProblem('');
  };
  const make = async (): Promise<string | null> => {
    if (!name?.trim() || busy) return null;
    setBusy(true);
    setProblem('');
    try {
      const slug = await createProject(name.trim(), partOf);
      setName(null);
      return slug;
    } catch (error) {
      setProblem(notMade(error));
      return null;
    } finally {
      setBusy(false);
    }
  };
  return { name, type, busy, problem, make };
}

function NameField({ label, value, onChange, onDone, own }: { label: string; value: string; onChange: (next: string) => void; onDone: () => void; own?: string }) {
  const { projects } = useHome();
  const taken = value.trim() && projects?.some((p) => p.slug !== own && plain(p.name) === plain(value));
  return (
    <>
      <Field autoFocus label={label} value={value} onChangeText={onChange} onSubmitEditing={onDone} returnKeyType="done" submitBehavior="submit" autoCapitalize="sentences" maxLength={120} />
      {taken ? <Say>You have another project with this name.</Say> : null}
    </>
  );
}

/** More projects than this, and the list can be searched. */
const MANY = 8;

interface Choice {
  /** Only these. Without it, every project that the person may change. */
  among?: Project[];
  now: string | null;
  /** A choice before the projects, such as "Work it out". */
  first?: { id: string; label: string };
  onPick: (slug: string) => void;
}

/** One field that shows the project. A tap opens the list of them. */
export function ProjectField({ now, first, onPick }: Choice) {
  const look = useLook();
  const { projects } = useHome();
  const [open, setOpen] = useState(false);
  const name = now === null ? undefined : first?.id === now ? first.label : nameOf(projects ?? [], now);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Project, ${name ?? 'none'}`}
        accessibilityHint="Opens the list of projects"
        onPress={() => {
          Keyboard.dismiss();
          setOpen(true);
        }}
        style={({ pressed }) => [s.box, { borderColor: look.soft }, pressed && s.pressed]}
      >
        <Text numberOfLines={1} style={[s.now, { color: name ? look.text : look.soft }]}>{name ?? 'Pick a project'}</Text>
        <Icon name="down" size={20} />
      </Pressable>
      {/* The field can be deep inside a page that scrolls. The list still covers the whole screen. */}
      <Modal visible={open} transparent animationType="none" onRequestClose={() => setOpen(false)}>
        {open ? (
          <Covered.Provider value={false}>
            <ProjectListCard now={now} first={first} onPick={onPick} onClose={() => setOpen(false)} />
          </Covered.Provider>
        ) : null}
      </Modal>
    </>
  );
}

export function ProjectListCard({ now, first, among, onPick, onClose }: Choice & { onClose: () => void }) {
  const look = useLook();
  const { height } = useWindowDimensions();
  const { projects } = useHome();
  const fresh = useNewProject();
  const [find, setFind] = useState('');
  const picked = useRef(false);
  const known = projects ?? [];
  const all = among ?? changeable(grouped(known).flatMap(({ project, parts }) => [project, ...parts]));
  const many = all.length > MANY;
  const found = all.filter((p) => plain(fullName(p, known)).includes(plain(find)));
  const none = Boolean(find.trim()) && !found.length;
  const lines: { id: string; label: string; under?: boolean }[] = [...(first && !find.trim() ? [first] : []), ...found.map((p) => {
    // Under its project, the name of the project is not said again.
    const parent = find.trim() || among ? undefined : all.find((one) => one.slug === p.partOf);
    return { id: p.slug, label: parent ? shortName(p.name, parent.name) : fullName(p, known), under: Boolean(parent) };
  })];
  return (
    <Card title={fresh.name === null ? 'Which project?' : 'New project'} onClose={onClose}>
      {(close) => {
        const pick = (slug: string) => {
          // The list is still there while it goes down.
          if (picked.current) return;
          picked.current = true;
          onPick(slug);
          close();
        };
        if (fresh.name !== null) return <NewName fresh={fresh} label="Name of the new project" onMade={pick} />;
        return (
          <View style={s.list}>
            {many ? (
              <TextInput
                accessibilityLabel="Search the projects"
                placeholder="Search"
                placeholderTextColor={look.soft}
                keyboardAppearance={look.dark ? 'dark' : 'light'}
                value={find}
                onChangeText={setFind}
                autoCorrect={false}
                clearButtonMode="while-editing"
                returnKeyType="search"
                style={[s.find, { borderColor: look.soft, color: look.text }]}
              />
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => fresh.type(none ? find.trim() : '')}
              style={({ pressed }) => [s.item, { borderBottomColor: look.rule }, pressed && { backgroundColor: look.quiet }]}
            >
              <Icon name="plus" size={22} />
              <Text numberOfLines={1} style={[s.itemText, { color: look.text }]}>{none ? `New project “${find.trim()}”` : 'New project'}</Text>
            </Pressable>
            {/* With a search it keeps its height, so that the search does not go down as fewer are found. */}
            <ScrollView style={[s.shrink, many && { height }]} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
              {none ? <View accessibilityLiveRegion="polite" style={s.none}><Say>No project has that name.</Say></View> : null}
              {lines.map(({ id, label, under }) => (
                <Pressable
                  key={id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: id === now }}
                  onPress={() => pick(id)}
                  style={({ pressed }) => [s.item, under && s.under, { borderBottomColor: look.rule }, pressed && { backgroundColor: look.quiet }]}
                >
                  <Text numberOfLines={2} style={[s.itemText, { color: look.text }]}>{label}</Text>
                  {id === now ? <Icon name="check" size={22} /> : null}
                </Pressable>
              ))}
            </ScrollView>
          </View>
        );
      }}
    </Card>
  );
}

function NewName({ fresh, label, onMade }: { fresh: ReturnType<typeof useNewProject>; label: string; onMade: (slug: string) => void }) {
  const name = fresh.name ?? '';
  const make = () => void fresh.make().then((slug) => slug && onMade(slug));
  return (
    <View style={s.in}>
      <NameField label={label} value={name} onChange={fresh.type} onDone={make} />
      {fresh.problem ? <View accessibilityLiveRegion="polite"><Say ask>{fresh.problem}</Say></View> : null}
      <View style={s.line}><Act main busy={fresh.busy} off={!name.trim()} label="Create" onPress={make} /></View>
    </View>
  );
}

export function NewProjectCard({ partOf, onMade, onClose }: { partOf?: string; onMade: (slug: string) => void; onClose: () => void }) {
  const fresh = useNewProject(partOf);
  return <Card title={partOf ? 'New subcontract' : 'New project'} onClose={onClose}>{() => <NewName fresh={fresh} label="Name" onMade={onMade} />}</Card>;
}

export function RenameCard({ project, onClose }: { project: Loaded; onClose: () => void }) {
  const { renameProject } = useHome();
  const [name, setName] = useState(project.name);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  return (
    <Card title="Name" onClose={onClose}>
      {(close) => {
        const save = async () => {
          if (!name.trim() || busy) return;
          if (name.trim() === project.name) return close();
          setBusy(true);
          setProblem('');
          try {
            await renameProject(project.slug, name.trim());
            close();
          } catch (error) {
            setProblem(notMade(error));
            setBusy(false);
          }
        };
        return (
          <View style={s.in}>
            <NameField label="Name of the project" value={name} onChange={setName} onDone={() => void save()} own={project.slug} />
            {problem ? <View accessibilityLiveRegion="polite"><Say ask>{problem}</Say></View> : null}
            <View style={s.line}><Act main busy={busy} off={!name.trim()} label="Save" onPress={() => void save()} /></View>
          </View>
        );
      }}
    </Card>
  );
}

const nameOf = (projects: Project[], slug: string) => {
  const project = projects.find((p) => p.slug === slug);
  return project && fullName(project, projects);
};

/** Picks the project that this one is a subcontract of. */
export function PartOfCard({ slug, onClose }: { slug: string; onClose: () => void }) {
  const { projects, setPartOf, tell } = useHome();
  const all = projects ?? [];
  const now = parentOf(all, slug)?.slug ?? '';
  const [into, setInto] = useState<Project | null>(null);
  const asks = useRef(false);
  const project = all.find((p) => p.slug === slug);
  const pick = (to: string) => {
    if (to === now) return;
    const parent = all.find((p) => p.slug === to);
    if (parent) {
      asks.current = true;
      return setInto(parent);
    }
    void setPartOf(slug, null).then(
      () => tell({ text: 'It is a project by itself now' }),
      () => tell({ text: 'That did not work. Try again' }),
    );
  };
  if (into && project) return <PutInCard project={project} to={into} onClose={onClose} />;
  return <ProjectListCard now={now} first={{ id: '', label: 'Nothing' }} among={canHold(all, slug)} onPick={pick} onClose={() => { if (!asks.current) onClose(); }} />;
}

/** Puts projects in this one, and takes them out. */
export function PartsCard({ project, onClose }: { project: Loaded; onClose: () => void }) {
  const look = useLook();
  const { projects, setPartOf, people, listPeople } = useHome();
  useEffect(() => void listPeople(), [listPeople]);
  const all = useMemo(() => projects ?? [], [projects]);
  const offered = canBePart(all, project.slug);
  const inside = partsOf(all, project.slug).map((p) => p.slug);
  const [chosen, setChosen] = useState(() =>
    // The first time, the ones that have the name of this project are picked.
    inside.length ? inside : offered.filter((p) => shortName(p.name, project.name) !== p.name).map((p) => p.slug),
  );
  const into = chosen.filter((one) => !inside.includes(one)).map((one): [string, string] => [one, project.slug]);
  const gain = people === false ? (into.length ? GAIN_UNKNOWN : '') : gainText(people, into);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  return (
    <Card title={`What is part of ${project.name}?`} onClose={onClose}>
      {(close) => {
        const save = async () => {
          setBusy(true);
          setProblem('');
          try {
            for (const { slug } of offered) {
              if (chosen.includes(slug) !== inside.includes(slug)) await setPartOf(slug, chosen.includes(slug) ? project.slug : null);
            }
            close();
          } catch {
            setProblem('Not all of them were saved. Check your connection and try again.');
            setBusy(false);
          }
        };
        return (
          <View style={s.list}>
            <ScrollView style={s.shrink}>
              {offered.length ? null : <View style={s.none}><Say>You have no other project that can be part of it.</Say></View>}
              {offered.map(({ slug, name }) => {
                const on = chosen.includes(slug);
                return (
                  <Pressable
                    key={slug}
                    accessibilityRole="checkbox"
                    accessibilityLabel={name}
                    accessibilityState={{ checked: on, disabled: busy }}
                    disabled={busy}
                    onPress={() => setChosen(on ? chosen.filter((one) => one !== slug) : [...chosen, slug])}
                    style={({ pressed }) => [s.item, { borderBottomColor: look.rule }, pressed && { backgroundColor: look.quiet }]}
                  >
                    <View style={[s.tick, { borderColor: look.text }, on && { backgroundColor: look.text }]}>{on ? <Icon name="check" size={18} color={look.sheet} /> : null}</View>
                    <Text numberOfLines={2} style={[s.itemText, { color: look.text }]}>{name}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <View style={s.in}>
              {gain ? <View accessibilityLiveRegion="polite"><Say>{gain}</Say></View> : null}
              {problem ? <View accessibilityLiveRegion="polite"><Say ask>{problem}</Say></View> : null}
              <View style={s.line}><Act main busy={busy} off={!offered.length || (gain === null && into.length > 0)} label="Save" onPress={() => void save()} /></View>
            </View>
          </View>
        );
      }}
    </Card>
  );
}

/** What goes when a project is deleted: 14 entries, 13 receipts and 1 contract. */
export function whatGoes(project: Loaded): string {
  const receipts = project.expenses.filter((e) => e.receipt).length;
  const all = [
    project.expenses.length ? count(project.expenses.length, 'entry', 'entries') : '',
    receipts ? count(receipts, 'receipt') : '',
    contractOf(project) ? '1 contract' : '',
  ].filter(Boolean);
  if (!all.length) return 'There is nothing in it.';
  const text = all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all[all.length - 1]}` : all[0];
  return `${text} ${all.length > 1 || !text.startsWith('1 ') ? 'go' : 'goes'} with it.`;
}

export function DeleteCard({ project, onDeleted, onClose }: { project: Loaded; onDeleted: () => void; onClose: () => void }) {
  const { deleteProject, projects } = useHome();
  const inside = partsOf(projects ?? [], project.slug).length;
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const remove = async () => {
    setBusy(true);
    setProblem('');
    try {
      await deleteProject(project.slug);
      onDeleted();
    } catch (error) {
      setProblem(notMade(error));
      setBusy(false);
    }
  };
  return (
    <Card title={`Delete ${project.name}?`} onClose={onClose}>
      {(close) => (
        <View style={s.in}>
          <Say>{`${whatGoes(project)}${inside ? ' Its subcontracts stay, as projects.' : ''} People who share it stop seeing it.`}</Say>
          {problem ? <View accessibilityLiveRegion="polite"><Say ask>{problem}</Say></View> : null}
          <View style={s.line}>
            <Act busy={busy} label="Keep it" onPress={close} />
            <Act gone busy={busy} label="Delete" onPress={() => void remove()} />
          </View>
        </View>
      )}
    </Card>
  );
}

const s = StyleSheet.create({
  in: { paddingHorizontal: SIDE, paddingBottom: 6 },
  line: { flexDirection: 'row', gap: 10, marginTop: 18 },
  pressed: { opacity: 0.55 },
  box: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, marginTop: 5, borderRadius: 14, borderWidth: 1.5, paddingHorizontal: 14 },
  now: { flex: 1, fontFamily: font.bold, fontSize: 19 },
  list: { flexShrink: 1, paddingTop: 8 },
  shrink: { flexGrow: 0, flexShrink: 1 },
  find: { height: 52, marginHorizontal: SIDE, marginBottom: 6, borderRadius: 14, borderWidth: 1.5, paddingHorizontal: 14, fontFamily: font.bold, fontSize: 19 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54, paddingVertical: 8, paddingHorizontal: SIDE, borderBottomWidth: 1 },
  itemText: { flex: 1, fontFamily: font.bold, fontSize: 18, lineHeight: 24 },
  under: { paddingLeft: SIDE + 20 },
  tick: { width: 26, height: 26, borderRadius: 7, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  none: { paddingHorizontal: SIDE, paddingTop: 10 },
});
