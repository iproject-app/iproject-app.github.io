import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, SectionList, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { InboxItem } from '../../src/lib/inboxItem';
import { isBill, remainingOnBill } from '../../src/lib/bills';
import { byPayee } from '../../src/lib/payees';
import { changeable, mayChange, roleIn } from '../../src/lib/people';
import { totalSpent } from '../../src/lib/summaries';
import { addUp, fullName, grouped, parentOf, partsOf, shortName, some, type Totals } from '../../src/lib/subcontracts';
import type { Expense, Project, ProjectData } from '../../src/lib/types';
import { Act, Back, Chip, Empty, Facts, Heading, Icon, Round, Row, Say } from './bits';
import { contractOf, newestFirst } from './entries';
import { find } from './find';
import { isReady, useHome } from './home';
import { font, SIDE, useLook } from './look';
import type { Shown } from './shown';
import { amountOf, count, money, monthOf, shortDay, whole } from './words';

const ROOM_BELOW = 130;

function Top({ title, onSearch, children, back, before, after }: { title: string; onSearch: () => void; children?: React.ReactNode; back?: { to: string; onPress: () => void }; before?: React.ReactNode; after?: React.ReactNode }) {
  const look = useLook();
  const { offline } = useHome();
  return (
    <View style={[s.top, { borderBottomColor: look.rule }]}>
      {back ? <Back to={back.to} onPress={back.onPress} /> : null}
      <View style={s.titleLine}>
        <Text accessibilityRole="header" numberOfLines={back ? 2 : 1} adjustsFontSizeToFit={!back} style={[s.title, { color: look.text }]}>{title}</Text>
        <View style={s.tools}>
          {before}
          <Round filled icon="find" label="Search" onPress={onSearch} />
          {after}
        </View>
      </View>
      {children}
      {offline ? <Text style={[s.offline, { color: look.ask }]}>No connection. This may be out of date.</Text> : null}
    </View>
  );
}

/** Pulling down asks the server again. */
function usePull(ask: () => Promise<void>) {
  const look = useLook();
  const [pulled, setPulled] = useState(false);
  return (
    <RefreshControl
      refreshing={pulled}
      tintColor={look.soft}
      onRefresh={() => {
        setPulled(true);
        void ask().finally(() => setPulled(false));
      }}
    />
  );
}

export function Projects({ onOpen, onSearch, onNew, you }: { onOpen: (slug: string) => void; onSearch: () => void; onNew: () => void; you: React.ReactNode }) {
  const { projects, open, offline, refresh, loadAll } = useHome();
  const pull = usePull(refresh);
  // The list has no money owed, so the projects are loaded for it.
  useEffect(() => void loadAll(), [loadAll]);
  const all = projects ?? [];
  return (
    <View style={s.screen}>
      <Top title="Projects" onSearch={onSearch} before={<Chip label="New" on={false} onPress={onNew} />} after={you} />
      <FlatList
        data={grouped(all)}
        keyExtractor={({ project }) => project.slug}
        refreshControl={pull}
        contentContainerStyle={{ paddingBottom: ROOM_BELOW }}
        ListEmptyComponent={projects ? <Empty>No projects yet. Tap New to make the first one.</Empty> : offline ? <Empty>The projects did not load. Pull down to try again.</Empty> : <ActivityIndicator style={s.wait} />}
        renderItem={({ item: { project, parts } }) => (
          <TotalRow title={project.name} totals={totalsOf([project, ...parts], open)} group={parts.length > 0} onPress={() => onOpen(project.slug)} />
        )}
      />
    </View>
  );
}

/** Null until every one of them is loaded. */
function totalsOf(projects: Project[], open: Record<string, ProjectData>): Totals | null {
  const all = projects.flatMap(({ slug }) => open[slug] ?? []);
  return all.length === projects.length ? addUp(all) : null;
}

/** A project with what was paid, on what, and what is still to pay. */
function TotalRow({ title, totals, group, onPress }: { title: string; totals: Totals | null; group?: boolean; onPress: () => void }) {
  if (!totals) return <Row title={title} note="Adding it up" onPress={onPress} />;
  const { labor, materials, outstanding, last } = totals;
  const kinds = [labor > 0.5 ? `Labor ${whole(labor)}` : '', materials > 0.5 ? `Materials ${whole(materials)}` : ''].filter(Boolean).join('   ');
  const first = kinds || (last ? `Last paid ${shortDay(last)}` : '');
  const owed = some(outstanding) ? `${money(outstanding)} outstanding` : '';
  const second = owed || (totals.hasContract && !group ? 'Contract paid in full' : '');
  return (
    <Row
      title={title}
      amount={money(totals.paid)}
      note={first || second || 'Nothing yet'}
      askNote={!first && Boolean(owed)}
      more={first ? second : undefined}
      askMore={Boolean(owed)}
      onPress={onPress}
    />
  );
}

interface PageProps {
  slug: string;
  /** Only the entries of the project itself, without its subcontracts. */
  own: boolean;
  onOpen: (slug: string, own?: boolean) => void;
  onHome: () => void;
  onNewPart: () => void;
  onSearch: () => void;
  show: (what: Shown) => void;
}

/** The subcontracts of a project, or its entries when it has none. */
export function ProjectPage({ slug, own, onOpen, onHome, ...rest }: PageProps) {
  const { projects } = useHome();
  const all = projects ?? [];
  const project = all.find((p) => p.slug === slug);
  const parts = partsOf(all, slug);
  const parent = parentOf(all, slug);
  const home = { to: 'Projects', onPress: onHome };
  if (project && parts.length && !own) return <PartList project={project} parts={parts} onOpen={onOpen} back={home} {...rest} />;
  const up = parts.length ? project : parent;
  return (
    <ProjectList
      slug={slug}
      title={project && parent ? shortName(project.name, parent.name) : undefined}
      back={up ? { to: up.name, onPress: () => onOpen(up.slug) } : home}
      onSearch={rest.onSearch}
      show={rest.show}
    />
  );
}

function PartList({ project, parts, onOpen, back, onNewPart, onSearch, show }: Omit<PageProps, 'slug' | 'own' | 'onHome'> & { project: Project; parts: Project[]; back: { to: string; onPress: () => void } }) {
  const { open, refresh, loadAll } = useHome();
  const look = useLook();
  const pull = usePull(refresh);
  const [split, setSplit] = useState(false);
  useEffect(() => void loadAll(), [loadAll]);
  const totals = totalsOf([project, ...parts], open);
  const itself = open[project.slug];
  // Without cents, so that the three stand side by side in one size.
  const round = (amount: number) => money(Math.round(amount));
  return (
    <View style={s.screen}>
      <Top title={project.name} onSearch={onSearch} back={back}>
        {totals ? (
          <View style={s.totals}>
            <Facts of={[['Paid', round(totals.paid)], ['Labor', round(totals.labor)], ['Materials', round(totals.materials)]]} />
            <View style={s.sumLine}>
              <View style={s.sumLeft}>
                <View style={s.second}>
                  {some(totals.other) ? <Facts of={[['Other', round(totals.other)]]} /> : null}
                  <Pressable accessibilityRole="button" accessibilityLabel={`Outstanding: ${round(totals.outstanding)}`} accessibilityHint="Shows bills and contracts" accessibilityState={{ expanded: split }} onPress={() => setSplit(!split)} style={({ pressed }) => [s.owed, pressed && s.pressed]}>
                    <Facts of={[['Outstanding', round(totals.outstanding)]]} />
                    <Icon name={split ? 'up' : 'down'} size={16} color={look.soft} />
                  </Pressable>
                </View>
              </View>
              <Chip label="Details" on={false} onPress={() => show({ kind: 'project', slug: project.slug })} />
            </View>
            {split ? <Facts of={[['Bills not paid', money(totals.bills)], ['Left on contracts', money(totals.contracts)]]} /> : null}
          </View>
        ) : <ActivityIndicator style={s.adding} />}
      </Top>
      <ScrollView refreshControl={pull} contentContainerStyle={{ paddingBottom: ROOM_BELOW }}>
        {parts.map((part) => (
          <TotalRow key={part.slug} title={shortName(part.name, project.name)} totals={totalsOf([part], open)} onPress={() => onOpen(part.slug)} />
        ))}
        {itself && (itself.expenses.length || itself.plannedLabor) ? <TotalRow title="Not in a subcontract" totals={addUp([itself])} onPress={() => onOpen(project.slug, true)} /> : null}
        {(project.role ?? 'owner') === 'owner' ? <Pressable accessibilityRole="button" onPress={onNewPart} style={({ pressed }) => [s.newPart, { borderBottomColor: look.rule }, pressed && { backgroundColor: look.quiet }]}>
          <Icon name="plus" size={22} />
          <Text style={[s.newPartText, { color: look.text }]}>New subcontract</Text>
        </Pressable> : null}
      </ScrollView>
    </View>
  );
}

function ProjectList({ slug, title, back, onSearch, show }: { slug: string; title?: string; back: { to: string; onPress: () => void }; onSearch: () => void; show: (what: Shown) => void }) {
  const { open, projects, load, offline } = useHome();
  const [who, setWho] = useState('');
  const project = open[slug];
  const pull = usePull(() => load(slug).catch(() => undefined));
  useEffect(() => void load(slug).catch(() => undefined), [load, slug]);

  const entries = useMemo(() => project?.expenses ?? [], [project]);
  const people = useMemo(() => byPayee(entries).filter((row) => row.payee).map((row) => row.payee), [entries]);
  const shown = useMemo(() => newestFirst(who ? entries.filter((e) => (e.payee || '').trim() === who) : entries), [entries, who]);
  const months = useMemo(() => {
    const by = new Map<string, Expense[]>();
    for (const entry of shown) by.set(monthOf(entry.date), [...(by.get(monthOf(entry.date)) ?? []), entry]);
    return [...by].map(([title, data]) => ({ title, data }));
  }, [shown]);
  const due = shown.reduce((sum, e) => sum + (isBill(e) ? remainingOnBill(e, entries) : 0), 0);

  return (
    <View style={s.screen}>
      <Top title={title ?? project?.name ?? projects?.find((p) => p.slug === slug)?.name ?? ''} onSearch={onSearch} back={back}>
        {project ? (
          <>
            <View style={s.sumLine}>
              <View style={s.sumLeft}>
                <Facts of={[['Paid', money(totalSpent(shown))], ...(due > 0 ? [['Not paid', money(due)] as [string, string]] : [])]} />
              </View>
              <Chip label="Details" on={false} onPress={() => show({ kind: 'project', slug })} />
            </View>
            {people.length > 1 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.who} contentContainerStyle={s.whoIn}>
                <Chip label="Everyone" on={!who} onPress={() => setWho('')} />
                {people.map((name) => <Chip key={name} label={name} on={who === name} onPress={() => setWho(name)} />)}
              </ScrollView>
            ) : null}
          </>
        ) : null}
      </Top>
      <SectionList
        sections={months}
        keyExtractor={(entry) => entry.id}
        refreshControl={pull}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{ paddingBottom: ROOM_BELOW }}
        ListEmptyComponent={project ? <Empty>{mayChange(roleIn(projects, slug)) ? 'Nothing here yet. Tap + to add a receipt.' : 'Nothing here yet.'}</Empty> : offline ? <Empty>The project did not load. Pull down to try again.</Empty> : <ActivityIndicator style={s.wait} />}
        renderSectionHeader={({ section }) => <Heading>{section.title}</Heading>}
        renderItem={({ item }) => <EntryRow entry={item} all={entries} onPress={() => show({ kind: 'entry', slug, id: item.id })} />}
      />
    </View>
  );
}

function EntryRow({ entry, all, onPress, where }: { entry: Expense; all: Expense[]; onPress: () => void; where?: string }) {
  const unpaid = isBill(entry) && remainingOnBill(entry, all) > 0;
  return (
    <Row
      title={entry.payee || 'No name'}
      amount={amountOf(entry)}
      note={[entry.description || entry.category, where].filter(Boolean).join(', ')}
      right={unpaid ? 'Not paid' : shortDay(entry.date)}
      askRight={unpaid}
      onPress={onPress}
    />
  );
}

/** What has to be settled about a receipt, in a few words. */
export function needs(item: InboxItem): string {
  if (item.status === 'failed') return 'Could not be read';
  const [question] = item.questions;
  switch (question?.type) {
    case 'duplicate':
      return question.match.inboxId ? 'Twice in the inbox?' : question.certain ? 'You already saved this' : 'Saved before?';
    case 'missing':
      return `No ${question.fields.map((f) => (f === 'payee' ? 'name' : f)).join(', no ')}`;
    case 'date':
      return 'Which date?';
    case 'paid':
      return 'Is it paid?';
    default:
      return 'Which project?';
  }
}

export function InboxList({ show, onSearch }: { show: (what: Shown) => void; onSearch: () => void }) {
  const { inbox, asked, open, load, sending, sendAgain, forget, projects, refresh, keep, tell } = useHome();
  const [saving, setSaving] = useState(false);
  const pull = usePull(refresh);
  const inset = useSafeAreaInsets();
  const names = new Map(projects?.map((p) => [p.slug, p.name]));
  const reading = inbox.filter((i) => i.status === 'reading' || i.questions[0]?.type === 'checking');
  const ready = inbox.filter(isReady);
  const ask = inbox.filter((i) => !reading.includes(i) && !ready.includes(i));
  const inReais = ready.every((i) => i.fields.currency === 'BRL');
  const sum = ready.reduce((all, i) => all + (i.fields.amount ?? 0), 0);

  const saveAll = async () => {
    setSaving(true);
    try {
      if (!(await keep(ready))) tell({ text: 'Nothing saved. Open one to see why' });
    } catch {
      tell({ text: 'Not saved. Check your connection' });
    } finally {
      setSaving(false);
    }
  };
  const line = (item: InboxItem, note: string, asks?: boolean) => (
    <Row
      key={item.id}
      title={item.fields.payee || (item.status === 'failed' ? item.originalName : 'No name')}
      amount={item.fields.amount === null ? undefined : money(item.fields.amount, item.fields.currency)}
      note={note}
      right={item.fields.date ? shortDay(item.fields.date) : undefined}
      askNote={asks}
      onPress={() => show({ kind: 'inbox', id: item.id })}
    />
  );
  return (
    <View style={s.screen}>
      <Top title="Inbox" onSearch={onSearch} />
      <ScrollView refreshControl={pull} contentContainerStyle={{ paddingBottom: ROOM_BELOW + (ready.length ? 68 : 0) }}>
        {sending.length ? <Heading>{`Sending ${sending.length}`}</Heading> : null}
        {sending.map(({ key, name, problem }) =>
          problem ? (
            <View key={key} style={s.failed}>
              <View style={s.grow}><Row title={name} note={problem} askNote onPress={() => sendAgain(key)} /></View>
              <Round icon="close" label={`Remove ${name}`} onPress={() => forget(key)} />
            </View>
          ) : (
            <Row key={key} title={name} note="On its way" />
          ),
        )}
        {reading.length ? <Heading>{`Reading ${reading.length}`}</Heading> : null}
        {reading.map((item) => <Row key={item.id} title={item.fields.payee || item.originalName} note="You can leave, it goes on" />)}
        {asked.length ? <Heading>Questions</Heading> : null}
        {asked.map((question) => {
          const { projectSlug: slug, entryId: id, entry } = question;
          return (
            <Row
              key={`${id} ${question.by.id}`}
              title={`${question.by.name ?? 'Someone'} asks`}
              amount={money(entry.amount, entry.currency)}
              note={question.note}
              more={[entry.payee, question.projectName, shortDay(entry.date)].filter(Boolean).join(', ')}
              onPress={() => void (open[slug] ? Promise.resolve() : load(slug)).then(() => show({ kind: 'entry', slug, id }), () => tell({ text: 'It did not load. Try again' }))}
            />
          );
        })}
        {ask.length ? <Heading>Needs a look</Heading> : null}
        {ask.map((item) => line(item, needs(item), true))}
        {ready.length ? <Heading>Ready</Heading> : null}
        {ready.map((item) => line(item, [names.get(item.projectSlug ?? ''), item.fields.description].filter(Boolean).join(', ')))}
        {inbox.length || sending.length || asked.length ? null : <Empty>{projects?.length && !changeable(projects).length ? 'Nothing is waiting.' : 'Nothing is waiting. Tap + to add receipts, or share them from another app.'}</Empty>}
      </ScrollView>
      {ready.length ? (
        <View style={[s.saveAll, { bottom: Math.max(inset.bottom, 20) + 76 }]}>
          <Act main busy={saving} label={`Save ${ready.length} ready${inReais ? `, ${money(sum)}` : ''}`} onPress={() => void saveAll()} />
        </View>
      ) : null}
    </View>
  );
}

export function Search({ onClose, show, onProject }: { onClose: () => void; show: (what: Shown) => void; onProject: (slug: string) => void }) {
  const { open, projects, inbox, loadAll } = useHome();
  const look = useLook();
  const inset = useSafeAreaInsets();
  const [text, setText] = useState('');
  useEffect(() => void loadAll(), [loadAll]);
  const all = useMemo(() => Object.values(open), [open]);
  const names = useMemo(() => new Map(projects?.map((p) => [p.slug, fullName(p, projects)])), [projects]);
  const nameOf = ({ slug, name }: ProjectData) => names.get(slug) ?? name;
  const found = useMemo(() => find(text, all.map((p) => ({ ...p, name: names.get(p.slug) ?? p.name })), inbox), [text, all, inbox, names]);
  const waiting = projects !== null && projects.some(({ slug }) => !open[slug]);
  const tries = useMemo(() => {
    const people = byPayee(all.flatMap((p) => p.expenses)).filter((row) => row.payee).slice(0, 3).map((row) => row.payee);
    return [...people, 'Not paid'];
  }, [all]);
  const nothing = !found.projects.length && !found.contracts.length && !found.entries.length && !found.inbox.length;
  return (
    <View style={[s.search, { backgroundColor: look.back, paddingTop: inset.top }]}>
      <View style={[s.seek, { borderBottomColor: look.rule }]}>
        <TextInput
          autoFocus
          value={text}
          onChangeText={setText}
          placeholder="Search"
          placeholderTextColor={look.soft}
          accessibilityLabel="Search"
          autoCorrect={false}
          returnKeyType="search"
          clearButtonMode="while-editing"
          keyboardAppearance={look.dark ? 'dark' : 'light'}
          style={[s.seekBox, { backgroundColor: look.low, color: look.text }]}
        />
        <Pressable accessibilityRole="button" onPress={onClose} hitSlop={8} style={s.cancel}>
          <Text style={[s.cancelText, { color: look.text }]}>Cancel</Text>
        </Pressable>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ paddingBottom: 60 }}>
        {text.trim() ? null : (
          <>
            <Heading>Try</Heading>
            <View style={s.tries}>{tries.map((name) => <Chip key={name} label={name} on={false} onPress={() => setText(name)} />)}</View>
            <View style={s.hint}><Say>It looks in names, amounts, dates and what each entry is for.</Say></View>
          </>
        )}
        {found.projects.length ? <Heading>Projects</Heading> : null}
        {found.projects.map((p) => <Row key={p.slug} title={nameOf(p)} amount={money(totalSpent(p.expenses))} note={count(p.expenses.length, 'entry', 'entries')} onPress={() => onProject(p.slug)} />)}
        {found.contracts.length ? <Heading>Contracts</Heading> : null}
        {found.contracts.map((p) => {
          const contract = contractOf(p);
          return contract ? <Row key={p.slug} title={nameOf(p)} amount={money(contract.agreed)} note={`${money(contract.paid)} paid`} onPress={() => show({ kind: 'contract', slug: p.slug })} /> : null;
        })}
        {found.inbox.length ? <Heading>In the inbox</Heading> : null}
        {found.inbox.map((item) => (
          <Row
            key={item.id}
            title={item.fields.payee || 'No name'}
            amount={item.fields.amount === null ? undefined : money(item.fields.amount, item.fields.currency)}
            note={item.fields.description || item.originalName}
            right={item.fields.date ? shortDay(item.fields.date) : undefined}
            onPress={() => show({ kind: 'inbox', id: item.id })}
          />
        ))}
        {found.entries.length ? <Heading>{`${count(found.entries.length, 'entry', 'entries')}${found.paid ? `, ${money(found.paid)} paid` : ''}`}</Heading> : null}
        {found.entries.map(({ project, entry }) => (
          <EntryRow key={`${project.slug}/${entry.id}`} entry={entry} all={project.expenses} where={nameOf(project)} onPress={() => show({ kind: 'entry', slug: project.slug, id: entry.id })} />
        ))}
        {text.trim() && nothing ? waiting ? <ActivityIndicator style={s.wait} /> : <Empty>{`Nothing has “${text.trim()}” on it.`}</Empty> : null}
      </ScrollView>
    </View>
  );
}

export function Foot({ at, waiting, onProjects, onInbox, onAdd }: { at: 'projects' | 'inbox'; waiting: number; onProjects: () => void; onInbox: () => void; onAdd?: () => void }) {
  const look = useLook();
  const inset = useSafeAreaInsets();
  const tab = (id: 'projects' | 'inbox', label: string, onPress: () => void) => (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected: at === id }} onPress={onPress} style={[s.tab, at === id && { backgroundColor: look.text }]}>
      <Text style={[s.tabText, { color: at === id ? look.back : look.text }]}>{label}</Text>
    </Pressable>
  );
  return (
    <View pointerEvents="box-none" style={[s.foot, { paddingBottom: Math.max(inset.bottom, 20) }]}>
      <View style={[s.tabs, { backgroundColor: look.low }]}>
        {tab('projects', 'Projects', onProjects)}
        {tab('inbox', waiting ? `Inbox ${waiting}` : 'Inbox', onInbox)}
      </View>
      {onAdd ? <Pressable accessibilityRole="button" accessibilityLabel="Add receipts" onPress={onAdd} style={({ pressed }) => [s.plus, { backgroundColor: look.text }, pressed && s.pressed]}>
        <Icon name="plus" size={28} color={look.back} />
      </Pressable> : null}
    </View>
  );
}

const s = StyleSheet.create({
  grow: { flex: 1 },
  pressed: { opacity: 0.55 },
  screen: { flex: 1 },
  top: { paddingHorizontal: SIDE, paddingBottom: 14, borderBottomWidth: 1 },
  titleLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  title: { flexShrink: 1, fontFamily: font.bold, fontSize: 34, lineHeight: 42, letterSpacing: -0.7 },
  tools: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  offline: { fontFamily: font.bold, fontSize: 15, marginTop: 8 },
  totals: { marginTop: 6 },
  second: { flexDirection: 'row', gap: 26 },
  owed: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  adding: { alignSelf: 'flex-start', marginTop: 14 },
  newPart: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingHorizontal: SIDE, borderBottomWidth: 1 },
  newPartText: { fontFamily: font.bold, fontSize: 18 },
  sumLine: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 14, marginTop: 6 },
  sumLeft: { flexShrink: 1 },
  who: { marginTop: 14, marginHorizontal: -SIDE, flexGrow: 0 },
  whoIn: { gap: 8, paddingHorizontal: SIDE },
  wait: { marginTop: 60 },
  failed: { flexDirection: 'row', alignItems: 'center', paddingRight: 10 },
  saveAll: { position: 'absolute', left: SIDE, right: SIDE, flexDirection: 'row' },
  search: { ...StyleSheet.absoluteFill, flex: 1 },
  seek: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: SIDE, paddingTop: 8, paddingBottom: 14, borderBottomWidth: 1 },
  seekBox: { flex: 1, height: 50, borderRadius: 25, paddingHorizontal: 20, fontFamily: font.medium, fontSize: 19 },
  cancel: { minHeight: 44, justifyContent: 'center' },
  cancelText: { fontFamily: font.bold, fontSize: 17 },
  tries: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: SIDE, paddingTop: 4 },
  hint: { paddingHorizontal: SIDE, paddingTop: 14 },
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  tabs: { flexDirection: 'row', gap: 4, borderRadius: 30, padding: 4 },
  tab: { minHeight: 52, borderRadius: 26, paddingHorizontal: 18, justifyContent: 'center' },
  tabText: { fontFamily: font.bold, fontSize: 17 },
  plus: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
});
