import { useRef, useState } from 'react';
import { Keyboard, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { contractOf } from './entries';
import { Act, Field, Icon, Say } from './bits';
import { useHome, type Loaded } from './home';
import { font, SIDE, useLook } from './look';
import { ServerError } from './server';
import { Card, Covered } from './Sheet';
import { count, plain } from './words';

const notMade = (error: unknown) =>
  error instanceof ServerError && error.status === 403 ? 'Only an owner can do that.' : 'That did not work. Check your connection and try again.';

/** The name of a project that is being made, or null when none is. */
function useNewProject() {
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
      const slug = await createProject(name.trim());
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
  const name = now === null ? undefined : first?.id === now ? first.label : projects?.find((p) => p.slug === now)?.name;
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

function ProjectListCard({ now, first, onPick, onClose }: Choice & { onClose: () => void }) {
  const look = useLook();
  const { height } = useWindowDimensions();
  const { projects } = useHome();
  const fresh = useNewProject();
  const [find, setFind] = useState('');
  const picked = useRef(false);
  const all = (projects ?? []).filter((p) => p.role !== 'reviewer').sort((a, b) => a.name.localeCompare(b.name));
  const many = all.length > MANY;
  const found = all.filter((p) => plain(p.name).includes(plain(find)));
  const none = Boolean(find.trim()) && !found.length;
  const lines = [...(first && !find.trim() ? [first] : []), ...found.map(({ slug, name }) => ({ id: slug, label: name }))];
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
              {lines.map(({ id, label }) => (
                <Pressable
                  key={id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: id === now }}
                  onPress={() => pick(id)}
                  style={({ pressed }) => [s.item, { borderBottomColor: look.rule }, pressed && { backgroundColor: look.quiet }]}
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

export function NewProjectCard({ onMade, onClose }: { onMade: (slug: string) => void; onClose: () => void }) {
  const fresh = useNewProject();
  return <Card title="New project" onClose={onClose}>{() => <NewName fresh={fresh} label="Name" onMade={onMade} />}</Card>;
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
  const { deleteProject } = useHome();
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
          <Say>{`${whatGoes(project)} People who share it stop seeing it.`}</Say>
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
  none: { paddingHorizontal: SIDE, paddingTop: 10 },
});
