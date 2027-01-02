import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { contractOf } from './entries';
import { Act, Chip, Chips, Field, Say } from './bits';
import { useHome, type Loaded } from './home';
import { SIDE } from './look';
import { ServerError } from './server';
import { Card } from './Sheet';
import { count, plain } from './words';

const notMade = (error: unknown) =>
  error instanceof ServerError && error.status === 403 ? 'Only an owner can do that.' : 'That did not work. Check your connection and try again.';

/** The name of a project that is being made, or null when none is. */
export function useNewProject() {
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

type New = ReturnType<typeof useNewProject>;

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

/** The projects to choose from, and a new one. */
export function ProjectChips({ now, first, onPick, fresh }: { now: string | null; first?: { id: string; label: string }; onPick: (slug: string) => void; fresh: New }) {
  const { projects } = useHome();
  const naming = fresh.name !== null;
  return (
    <Chips
      of={[...(first ? [first] : []), ...(projects ?? []).filter((p) => p.role !== 'reviewer').map(({ slug, name }) => ({ id: slug, label: name }))]}
      now={naming ? null : now}
      onPick={(slug) => {
        fresh.type(null);
        onPick(slug);
      }}
    >
      <Chip line label="New project" on={naming} onPress={() => fresh.type(fresh.name ?? '')} />
    </Chips>
  );
}

export function NewName({ fresh, onDone }: { fresh: New; onDone: () => void }) {
  if (fresh.name === null) return null;
  return (
    <>
      <NameField label="Name of the new project" value={fresh.name} onChange={fresh.type} onDone={onDone} />
      {fresh.problem ? <View accessibilityLiveRegion="polite"><Say ask>{fresh.problem}</Say></View> : null}
    </>
  );
}

/** The chips, and a button that makes the new project and picks it. */
export function PickProject({ now, onPick }: { now: string | null; onPick: (slug: string) => void }) {
  const fresh = useNewProject();
  const make = () => void fresh.make().then((slug) => slug && onPick(slug));
  return (
    <>
      <ProjectChips now={now} onPick={onPick} fresh={fresh} />
      <NewName fresh={fresh} onDone={make} />
      {fresh.name === null ? null : <View style={s.line}><Act busy={fresh.busy} off={!fresh.name.trim()} label="Create the project" onPress={make} /></View>}
    </>
  );
}

export function NewProjectCard({ onMade, onClose }: { onMade: (slug: string) => void; onClose: () => void }) {
  const fresh = useNewProject();
  const name = fresh.name ?? '';
  const make = () => void fresh.make().then((slug) => slug && onMade(slug));
  return (
    <Card title="New project" onClose={onClose}>
      {() => (
        <View style={s.in}>
          <NameField label="Name" value={name} onChange={fresh.type} onDone={make} />
          {fresh.problem ? <View accessibilityLiveRegion="polite"><Say ask>{fresh.problem}</Say></View> : null}
          <View style={s.line}><Act main busy={fresh.busy} off={!name.trim()} label="Create" onPress={make} /></View>
        </View>
      )}
    </Card>
  );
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
});
