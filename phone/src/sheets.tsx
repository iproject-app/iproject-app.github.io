import { useState } from 'react';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { ScrollView, StyleSheet, View } from 'react-native';
import type { InboxEdit, InboxItem } from '../../src/lib/inboxItem';
import { findBillById, isBill, remainingOnBill } from '../../src/lib/bills';
import { dividedPayment, moveEffect, moveRefusal } from '../../src/lib/move';
import { mayChange, roleIn } from '../../src/lib/people';
import { reviewsOf } from '../../src/lib/reviews';
import { weeklyPayments } from '../../src/lib/payees';
import { addUp, knowsParts, parentOf, partsOf } from '../../src/lib/subcontracts';
import { byCategory, totalSpent } from '../../src/lib/summaries';
import type { Expense, ProjectData } from '../../src/lib/types';
import { Act, Chips, Field, Label, Lines, Meter, Part, Say, Sub } from './bits';
import { add, Changed, contractOf, edit, newestFirst, remove, repeatOf, same, usualPayer } from './entries';
import { isPdf } from './files';
import { Form, PickDay, type Filled } from './Form';
import { useHome, isReady } from './home';
import { needs } from './lists';
import { SIDE } from './look';
import { PeopleCard } from './people';
import { Answers, AskPage, RightOrNot, useAnswer } from './reviews';
import { DeleteCard, PartOfCard, PartsCard, ProjectField, RenameCard } from './projects';
import { Peek, Whole } from './Receipt';
import { headers, inboxFilePath, receiptPath, SERVER, ServerError } from './server';
import { Page, Sheet } from './Sheet';
import type { Shown } from './shown';
import { amountOf, count, longDay, money, readAmount, shortDay, toISO, typedAmount, weekDay } from './words';
import { newId } from './ids';

interface Common {
  onClose: () => void;
  onAdd: () => void;
  show: (what: Shown) => void;
  /** Closes every other sheet too. */
  showOnly: (what: Shown) => void;
  back?: { to: string; onPress: () => void };
}

/** An entry that stayed where it was. Its message is for the person. */
class NotMoved extends Error {}

function whyNotMoved(error: unknown, project: ProjectData): string {
  const body = error instanceof ServerError ? error.body : undefined;
  const why = moveRefusal(error instanceof ServerError ? error.status : undefined, body);
  if (why === 'divided') {
    const payment = dividedPayment(body, project);
    return payment
      ? `The payment of ${amountOf(payment)} on ${longDay(payment.date)} also pays something else. Change that payment first.`
      : 'One of its payments also pays something else. Change that payment first.';
  }
  if (why === 'receipt') return 'Its receipt could not be moved.';
  if (why === 'forbidden') return 'You can only look at one of the two projects.';
  if (why === 'gone') return 'The entry or the project is not there any more.';
  if (why === 'stale') return 'Somebody else is changing this project. Try again.';
  return 'Check your connection and try again.';
}

function leavingText(entry: Expense, project: ProjectData): string {
  const effect = moveEffect(entry, project);
  if (effect?.kind === 'bill') return `This payment stops counting toward the bill from ${effect.bill.payee || 'no name'} in ${project.name}.`;
  if (effect?.kind === 'contract') return `This payment stops counting toward the contract in ${project.name}.`;
  if (effect?.kind === 'payments') return effect.count === 1 ? 'Its payment goes with it.' : `Its ${effect.count} payments go with it.`;
  return '';
}

export const explain = (error: unknown) =>
  error instanceof NotMoved ? error.message : error instanceof Changed ? 'Somebody else changed this entry. Close it and open it again.' : 'Not saved. Check your connection and try again.';

/** What the form says about an entry. */
const entryFields = ({ payee, payer, amount, date, description, category, isBill: bill }: Filled) =>
  ({ payee, payer, amount, date, description, category, kind: bill ? 'bill' : 'expense' }) as const;

const firstName = (name: string) => name.trim().split(/\s+/)[0] || 'them';
const sentence = (text: string) => (/[.!?]$/.test(text) ? text : `${text}.`);

/** The name of what a sheet shows, for the way back to it. */
export function titleOf(what: Shown, open: Record<string, ProjectData>): string {
  if (what.kind === 'entry') return open[what.slug]?.expenses.find((e) => e.id === what.id)?.payee || 'Back';
  if (what.kind === 'contract') return 'Contract';
  if (what.kind === 'project') return open[what.slug]?.name ?? 'Back';
  return 'Inbox';
}

export function SheetFor({ what, ...common }: { what: Shown } & Common) {
  const { open, inbox } = useHome();
  if (what.kind === 'inbox') {
    const item = inbox.find((i) => i.id === what.id);
    return item ? <InboxSheet key={item.id} item={item} {...common} /> : null;
  }
  const project = open[what.slug];
  if (!project) return null;
  if (what.kind === 'project') return <ProjectSheet project={project} {...common} />;
  if (what.kind === 'contract') return <ContractSheet project={project} {...common} />;
  const entry = project.expenses.find((e) => e.id === what.id);
  return entry ? <EntrySheet key={entry.id} project={project} entry={entry} {...common} /> : null;
}

/** Other payments to one person, and the weeks without one. */
function paidTo(name: string, entries: Expense[]) {
  const mine = entries.filter((e) => (e.payee || '').trim() === name.trim());
  const weeks = weeklyPayments(mine);
  return { payments: newestFirst(mine.filter((e) => !isBill(e))), missing: (weeks ?? []).filter((week) => !week.paid) };
}

const missingText = (missing: { ending: string }[]) =>
  missing.length === 0 ? undefined : missing.length === 1 ? `No payment found for ${weekDay(missing[0].ending)}.` : `No payment found for ${missing.length} weeks. Open it to see which.`;

function PaidToPage({ name, entries, back }: { name: string; entries: Expense[]; back: { to: string; onPress: () => void } }) {
  const { payments, missing } = paidTo(name, entries);
  const lines = [
    ...payments.map((e) => ({ key: e.id, at: e.date, label: longDay(e.date), value: amountOf(e), ask: false })),
    ...missing.map((week) => ({ key: week.ending, at: week.ending, label: longDay(week.ending), value: 'No payment found', ask: true })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  return (
    <Page title={`Paid to ${name}`} back={back}>
      <ScrollView><Lines of={lines} /></ScrollView>
    </Page>
  );
}

function EntrySheet({ project, entry, onClose, back, show, showOnly }: { project: ProjectData; entry: Expense } & Common) {
  const { open, projects, save, moveEntry, tell, token } = useHome();
  const [page, setPage] = useState<'receipt' | 'others' | 'edit' | 'pay' | 'ask' | null>(null);
  const [sharing, setSharing] = useState(false);
  const role = roleIn(projects, project.slug);
  const say = useAnswer(project.slug, entry.id);
  const reviews = reviewsOf(project, entry.id);
  // An older server takes no answers.
  const asked = role !== 'owner' && project.reviews !== undefined;
  const answers = asked ? <RightOrNot of={reviews} say={say} onAsk={() => setPage('ask')} /> : null;
  const all = project.expenses;
  const bill = isBill(entry);
  const left = bill ? remainingOnBill(entry, all) : 0;
  // A bill has its own date. What was paid on it has another.
  const paidOn = (bill && newestFirst(all.filter((e) => e.linkedTo === entry.id && !isBill(e)))[0]?.date) || entry.date;
  const name = entry.payee || 'No name';
  const contract = !bill && entry.category.toLowerCase() === 'labor' ? contractOf(project) : null;
  const pays = findBillById(entry.linkedTo, all);
  const { payments, missing } = paidTo(entry.payee, all);
  const others = payments.filter((e) => e.id !== entry.id);
  const repeat = repeatOf(entry, Object.values(open));
  const path = entry.receipt ? receiptPath(project.slug, entry.receipt) : null;
  const pdf = entry.receipt ? isPdf(entry.receipt) : false;
  const what = entry.description || entry.category || 'Payment';
  const to = { to: name, onPress: () => setPage(null) };

  const share = async () => {
    if (!path || !entry.receipt) return;
    setSharing(true);
    try {
      const copy = new File(Paths.cache, entry.receipt);
      await File.downloadFileAsync(`${SERVER}${path}`, copy, { headers: await headers(token), idempotent: true });
      await Sharing.shareAsync(copy.uri);
    } catch {
      tell({ text: 'The receipt did not load' });
    } finally {
      setSharing(false);
    }
  };
  const change = async (filled: Filled) => {
    const after: Expense = { ...entry, ...entryFields(filled) };
    if (filled.isBill) delete after.linkedTo;
    const { slug: to } = filled;
    const moves = to !== project.slug;
    const saves = !moves || !same(entry, after);
    if (saves) await save(project.slug, edit(entry, after));
    if (!moves) return setPage(null);
    try {
      await moveEntry(project.slug, entry.id, to, (loaded) => {
        tell({ text: `Moved to ${projects?.find((p) => p.slug === to)?.name ?? 'the other project'}` });
        setPage(null);
        if (loaded) showOnly({ kind: 'entry', slug: to, id: entry.id });
        else onClose();
      });
    } catch (error) {
      throw new NotMoved(`${saves ? 'Saved, but not moved.' : 'Not moved.'} ${whyNotMoved(error, project)}`);
    }
  };
  const pay = async (filled: Filled) => {
    await save(project.slug, add({ ...entryFields(filled), id: payId, currency: 'BRL', linkedTo: entry.id }));
    setPage(null);
  };
  // One id for one payment, so that saving twice adds it once.
  const [payId] = useState(newId);

  let why = `${what}, for ${project.name}.`;
  if (bill) why = left <= 0 ? `${what}. This bill is paid.` : `${sentence(what)} You have the bill${left < entry.amount && !entry.fxRate ? ', and paid a part of it' : ', and no payment for it'}.`;
  return (
    <Sheet
      title={name}
      why={why}
      money={bill && left > 0 ? ['Not paid, ', money(left)] : ['Paid ', amountOf(entry), ` on ${longDay(paidOn)}`]}
      back={back}
      onClose={onClose}
      actions={
        !mayChange(role) ? answers : bill && left > 0 ? (
          <>
            <Act main label="I paid it" onPress={() => setPage('pay')} />
            <Act label="Edit" onPress={() => setPage('edit')} />
          </>
        ) : (
          <>
            <Act main label="Edit" onPress={() => setPage('edit')} />
            {path ? <Act label="Share" busy={sharing} onPress={() => void share()} /> : null}
          </>
        )
      }
      page={
        page === 'ask' ? (
          <AskPage back={to} say={say} />
        ) : page === 'receipt' && path ? (
          <Page title={bill ? 'The bill' : 'The receipt'} back={to}><Whole path={path} isPdf={pdf} /></Page>
        ) : page === 'others' ? (
          <PaidToPage name={name} entries={all} back={to} />
        ) : page === 'edit' ? (
          <Form
            title="Check the entry"
            back={to}
            canMove
            leaving={({ category, isBill: still }) => leavingText({ ...entry, category, kind: still ? 'bill' : 'expense' }, project)}
            start={{ ...entry, isBill: bill, slug: project.slug }}
            custom={project.customCategories}
            onSave={change}
            explain={explain}
            extra={{
              label: 'Delete this entry',
              sure: entry.receipt ? 'Yes, delete it and its receipt' : 'Yes, delete it',
              onPress: async () => {
                await save(project.slug, remove(entry));
                tell({ text: 'Deleted' });
                onClose();
              },
            }}
          />
        ) : page === 'pay' ? (
          <Form
            title="The payment"
            back={to}
            canBill={false}
            start={{ payee: entry.payee, payer: usualPayer(project), amount: left, date: toISO(new Date()), description: entry.description, category: entry.category, isBill: false, slug: project.slug }}
            custom={project.customCategories}
            onSave={pay}
            explain={explain}
          />
        ) : null
      }
    >
      <Answers of={reviews} say={say} />
      {answers && mayChange(role) ? <Part title="Is this right?"><View style={s.two}>{answers}</View></Part> : null}
      {path ? (
        <Part title={bill ? 'The bill' : 'The receipt'} onPress={() => setPage('receipt')}><Peek path={path} isPdf={pdf} /></Part>
      ) : (
        <Part title={bill ? 'The bill' : 'The receipt'} say="There is no photo of it." />
      )}
      {contract ? (
        <Part title="The contract" facts={[['Agreed', money(contract.agreed)], ['Paid', money(contract.paid)], ['To go', money(contract.toGo)]]} onPress={() => show({ kind: 'contract', slug: project.slug })} />
      ) : null}
      {pays ? (
        <>
          <Part title="It pays a bill" />
          <Sub title={pays.description || pays.payee} note={`Bill of ${longDay(pays.date)}`} amount={amountOf(pays)} onPress={() => show({ kind: 'entry', slug: project.slug, id: pays.id })} />
        </>
      ) : null}
      {others.length ? (
        <Part title={`Also paid to ${firstName(name)}`} facts={others.slice(0, 3).map((e) => [shortDay(e.date), amountOf(e)])} say={missingText(missing)} onPress={() => setPage('others')} />
      ) : null}
      {repeat ? (
        <>
          <Part title="Is it a repeat?" say="Maybe. Another entry has the same amount and date. Compare the receipts." />
          <Sub
            title={repeat.entry.payee || 'No name'}
            note={[repeat.entry.description, repeat.project.name].filter(Boolean).join(', ')}
            amount={amountOf(repeat.entry)}
            onPress={() => show({ kind: 'entry', slug: repeat.project.slug, id: repeat.entry.id })}
          />
        </>
      ) : (
        <Part title="Is it a repeat?" say="No other entry has this amount and date." />
      )}
      <Part title="Details" facts={[['Kind', entry.category || 'Other'], ['Paid by', entry.payer || 'Not known']]} />
    </Sheet>
  );
}

const DOCUMENTS = { payment: 'a payment', order: 'an order', quote: 'a quote', invoice: 'an invoice' };

function InboxSheet({ item, onClose }: { item: InboxItem } & Common) {
  const { open, projects, settle, keep, discard, readAgain } = useHome();
  const [page, setPage] = useState<'receipt' | 'both' | 'edit' | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const { fields } = item;
  const [question] = item.questions;
  const name = fields.payee || (item.status === 'failed' ? item.originalName : 'No name');
  const project = projects?.find((p) => p.slug === item.projectSlug);
  const amount = fields.amount === null ? 'No amount' : money(fields.amount, fields.currency);
  const path = inboxFilePath(item.id);
  const to = { to: name, onPress: () => setPage(null) };

  const run = async (what: () => Promise<unknown>, done?: boolean) => {
    setBusy(true);
    setProblem('');
    try {
      await what();
      if (done) onClose();
      else setBusy(false);
    } catch {
      setProblem('That did not work. Check your connection and try again.');
      setBusy(false);
    }
  };
  const answer = (body: InboxEdit) => void run(() => settle(item.id, body));
  const store = async ({ payee, payer, amount: typed, date, description, category, isBill: billNow, slug }: Filled) => {
    await settle(item.id, {
      fields: { payee, payer, amount: typed, date, description, category },
      projectSlug: slug,
      // Only when it is another answer than the one that was read.
      ...(billNow === (fields.kind === 'bill') ? {} : { answers: { paid: billNow ? ('bill' as const) : ('payment' as const) } }),
    });
    setPage(null);
  };

  const match = question?.type === 'duplicate' ? question.match : null;
  const matchEntry = match?.projectSlug ? open[match.projectSlug]?.expenses.find((e) => e.id === match.id) : undefined;
  const matchFile = match?.inboxId
    ? { path: inboxFilePath(match.inboxId), isPdf: false }
    : match?.projectSlug && matchEntry?.receipt
      ? { path: receiptPath(match.projectSlug, matchEntry.receipt), isPdf: isPdf(matchEntry.receipt) }
      : null;

  let why: string;
  if (item.status === 'failed') why = 'It could not be read. Try again, or fill it in yourself.';
  else if (question?.type === 'duplicate')
    why = question.certain
      ? match?.inboxId ? 'This payment is in the inbox twice.' : `You already saved this on ${longDay(question.match.date)}, in ${question.match.projectName ?? 'another project'}.`
      : 'It looks like one that you have. Compare the two.';
  else if (question?.type === 'missing') why = `${needs(item)} could be read on it.`;
  else if (question?.type === 'date') why = `The receipt says ${question.text}. Which date is that?`;
  else if (question?.type === 'paid')
    why = question.documentType !== 'payment' ? `It looks like ${DOCUMENTS[question.documentType]}. Is it paid?` : `The items add up to ${money(question.itemsTotal ?? 0, fields.currency)}. Is the amount right?`;
  else if (question?.type === 'project') why = `You have not paid ${name} before. Which project is it for?`;
  else if (question?.type === 'checking') why = 'It is being compared with your earlier receipts.';
  else why = `${fields.description || fields.category || 'Payment'}, for ${project?.name ?? 'a project'}.`;

  const ready = isReady(item);
  const before = ready && project && open[project.slug] ? paidTo(fields.payee, open[project.slug].expenses) : null;
  const main = question?.type === 'duplicate'
    ? <Act main busy={busy} label="Discard this one" onPress={() => void run(() => discard(item.id), true)} />
    : item.status === 'failed'
      ? <Act main busy={busy} label="Try again" onPress={() => void run(() => readAgain(item.id), true)} />
      : question?.type === 'missing'
        ? <Act main busy={busy} label="Fill it in" onPress={() => setPage('edit')} />
        : <Act main busy={busy} off={!ready} label={ready && project ? `Save to ${project.name}` : 'Save'} onPress={() => void run(async () => {
            if (!(await keep([item]))) throw new Error('not saved');
          }, true)} />;
  const second = question?.type === 'duplicate'
    ? <Act busy={busy} label="Keep both" onPress={() => answer({ answers: { separate: question.match.id } })} />
    : question?.type === 'missing'
      ? <Act busy={busy} label="Discard" onPress={() => void run(() => discard(item.id), true)} />
      : <Act busy={busy} label="Edit" onPress={() => setPage('edit')} />;

  return (
    <Sheet
      title={name}
      why={why}
      money={item.status === 'failed' ? undefined : [question?.type === 'duplicate' && question.certain ? 'Same payment, ' : fields.kind === 'bill' ? 'Not paid, ' : 'Paid ', amount, fields.date ? ` on ${longDay(fields.date)}` : '']}
      onClose={onClose}
      actions={<>{main}{second}</>}
      page={
        page === 'receipt' ? (
          <Page title="The receipt" back={to}><Whole path={path} isPdf={item.isPdf} /></Page>
        ) : page === 'both' && match ? (
          <Page title="Both receipts" back={to}>
            <ScrollView contentContainerStyle={s.both}>
              <Label>{match.inboxId ? 'The other one in the inbox' : `Saved in ${match.projectName ?? 'another project'}`}</Label>
              {matchFile ? <Tall {...matchFile} /> : <Say>It has no photo.</Say>}
              <View style={s.gap} />
              <Label>This one</Label>
              <Tall path={path} isPdf={item.isPdf} />
            </ScrollView>
          </Page>
        ) : page === 'edit' ? (
          <Form
            title="Check the entry"
            back={to}
            canMove
            start={{ payee: fields.payee, payer: fields.payer, amount: fields.amount, currency: fields.currency, date: fields.date, description: fields.description, category: fields.category, isBill: fields.kind === 'bill', slug: item.projectSlug }}
            onSave={store}
            explain={explain}
          />
        ) : null
      }
    >
      {problem ? <View style={s.note}><Say ask>{problem}</Say></View> : null}
      {question?.type === 'project' ? (
        <Part title="The project"><ProjectField now={null} onPick={(projectSlug) => answer({ projectSlug })} /></Part>
      ) : null}
      {question?.type === 'date' ? (
        <Part title="The date"><Chips of={question.options.map((id) => ({ id, label: longDay(id) }))} now={null} onPick={(date) => answer({ answers: { date } })} /></Part>
      ) : null}
      {question?.type === 'paid' ? (
        <Part title="Is it paid?">
          <Chips of={[{ id: 'payment' as const, label: 'Yes, paid' }, { id: 'bill' as const, label: 'No, it is a bill' }]} now={null} onPick={(paid) => answer({ answers: { paid } })} />
        </Part>
      ) : null}
      {match ? (
        <Part
          title="Both receipts"
          facts={[[match.inboxId ? 'The other' : 'Saved', shortDay(match.date)], ['This one', shortDay(fields.date)]]}
          say={question?.type === 'duplicate' ? REASONS[question.reason] : undefined}
          onPress={() => setPage('both')}
        />
      ) : null}
      <Part title="The receipt" onPress={() => setPage('receipt')}><Peek path={path} isPdf={item.isPdf} /></Part>
      {before?.payments.length ? (
        <Part title={`Also paid to ${firstName(name)}`} facts={before.payments.slice(0, 3).map((e) => [shortDay(e.date), amountOf(e)])} say={missingText(before.missing)} />
      ) : null}
      {ready ? <Part title="Is it a repeat?" say="No. Nothing that you saved matches it." /> : null}
      {question?.type === 'duplicate' || question?.type === 'missing' ? null : (
        <View style={s.discard}><Act busy={busy} label="Discard this receipt" onPress={() => void run(() => discard(item.id), true)} /></View>
      )}
    </Sheet>
  );
}

const REASONS = {
  file: 'They are the same file.',
  id: 'They show the same transaction number, so they are one payment.',
  similarId: 'Their transaction numbers are almost the same.',
  noId: 'They have the same amount, and one of them shows no transaction number.',
};

function Tall(what: { path: string; isPdf: boolean }) {
  return <View style={s.tall}><Whole {...what} /></View>;
}

function ProjectSheet({ project, onClose, onAdd, show, back }: { project: ProjectData } & Common) {
  const { projects, open } = useHome();
  const [page, setPage] = useState<'contract' | 'name' | 'partOf' | 'parts' | 'people' | 'delete' | null>(null);
  const leave = () => setPage(null);
  const role = roleIn(projects, project.slug);
  const edits = mayChange(role);
  const known = projects ?? [];
  const parent = parentOf(known, project.slug);
  const parts = partsOf(known, project.slug);
  const family = [project, ...parts.flatMap(({ slug }) => open[slug] ?? [])];
  const empty = !parts.length && !project.expenses.length && !contractOf(project);
  const all = family.flatMap((p) => p.expenses);
  const contract = contractOf(project);
  const due = family.flatMap((p) => p.expenses.filter((e) => isBill(e) && remainingOnBill(e, all) > 0).map((e) => ({ e, slug: p.slug })));
  const toGo = addUp(family).outstanding;
  const kinds = byCategory(all);
  const withReceipt = all.filter((e) => e.receipt).length;
  return (
    <Sheet
      title={project.name}
      why={`${parts.length ? `${count(parts.length, 'subcontract')}. ` : ''}${!all.length ? 'Nothing here yet.' : `${count(all.length, 'entry', 'entries')}, ${withReceipt === all.length ? 'all with a receipt' : `${withReceipt || 'none'} with a receipt`}.`}`}
      money={['Paid ', money(totalSpent(all)), toGo > 0 ? `, ${money(toGo)} to go` : '']}
      back={back}
      onClose={onClose}
      actions={empty || !edits ? null : (
        <>
          <Act main label="Add receipts" onPress={onAdd} />
          {contract || parts.length ? null : <Act label="Add a contract" onPress={() => setPage('contract')} />}
        </>
      )}
      page={
        page === 'contract' ? <ContractForm project={project} back={{ to: project.name, onPress: leave }} />
          : page === 'name' ? <RenameCard project={project} onClose={leave} />
            : page === 'partOf' ? <PartOfCard slug={project.slug} onClose={leave} />
            : page === 'parts' ? <PartsCard project={project} onClose={leave} />
            : page === 'people' ? <PeopleCard slug={project.slug} onClose={leave} />
            : page === 'delete' ? <DeleteCard project={project} onDeleted={onClose} onClose={leave} />
              : null
      }
    >
      {empty && edits ? (
        <>
          <Part title="Start here" />
          <Sub title="Add a contract" note="A price and the dates" onPress={() => setPage('contract')} />
          <Sub title="Add receipts" note="Photos, files, or from another app" onPress={onAdd} />
        </>
      ) : null}
      {contract ? (
        <>
          <Part title="Contract" />
          <Sub title="The agreed price" note={`${money(contract.paid)} paid`} amount={money(contract.agreed)} onPress={() => show({ kind: 'contract', slug: project.slug })} />
        </>
      ) : null}
      {due.length ? <Part title="Bills to pay" /> : null}
      {due.map(({ e, slug }) => <Sub key={e.id} title={e.payee || 'No name'} note={e.description || e.category} amount={money(remainingOnBill(e, all))} onPress={() => show({ kind: 'entry', slug, id: e.id })} />)}
      {kinds.length ? <Part title="Where it went" /> : null}
      <Lines of={kinds.map(({ category, total }) => ({ key: category, label: category, value: money(total) }))} />
      {role === 'owner' ? (
        <>
          <Part title="This project" />
          <Sub title="Name" note={project.name} onPress={() => setPage('name')} />
          <Sub title="Who can see it" note="Share it, or stop sharing" onPress={() => setPage('people')} />
          {knowsParts(known) && !parts.length ? <Sub title="Part of" note={parent?.name ?? 'Nothing'} onPress={() => setPage('partOf')} /> : null}
          {knowsParts(known) && !parent ? <Sub title="Put projects in it" note={parts.length ? count(parts.length, 'subcontract') : 'They become its subcontracts'} onPress={() => setPage('parts')} /> : null}
          <Sub gone title="Delete project" note={parts.length ? 'Its subcontracts stay' : all.length ? 'Asks first' : 'Nothing in it yet'} onPress={() => setPage('delete')} />
        </>
      ) : null}
    </Sheet>
  );
}

function ContractSheet({ project, onClose, onAdd, back }: { project: ProjectData } & Common) {
  const { projects } = useHome();
  const [page, setPage] = useState<'edit' | 'payments' | 'plan' | null>(null);
  const contract = contractOf(project);
  const to = { to: 'Contract', onPress: () => setPage(null) };
  if (!contract) return null;
  const labor = newestFirst(project.expenses.filter((e) => !isBill(e) && e.category.toLowerCase() === 'labor'));
  const { plan } = contract;
  const next = plan.find((row) => !row.covered);
  const weeks = plan.filter((row) => row.kind === 'weekly');
  return (
    <Sheet
      title="Contract"
      why={`The labor for ${project.name}.`}
      money={['Paid ', money(contract.paid), ` of ${money(contract.agreed)}`]}
      top={<Meter part={contract.paid} whole={contract.agreed} label={`${money(contract.paid)} of ${money(contract.agreed)} paid`} />}
      back={back}
      onClose={onClose}
      actions={mayChange(roleIn(projects, project.slug)) ? (
        <>
          <Act main label="Add a payment" onPress={onAdd} />
          <Act label="Edit" onPress={() => setPage('edit')} />
        </>
      ) : null}
      page={
        page === 'edit' ? (
          <ContractForm project={project} back={to} />
        ) : page === 'payments' ? (
          <Page title="Payments" back={to}>
            <ScrollView><Lines of={labor.map((e) => ({ key: e.id, label: `${longDay(e.date)}\n${e.payee}`, value: amountOf(e) }))} /></ScrollView>
          </Page>
        ) : page === 'plan' ? (
          <Page title="The plan" back={to}>
            <ScrollView>
              <Lines of={plan.map((row) => ({ key: row.key, label: row.kind === 'upfront' ? `${longDay(row.date)}, to start` : longDay(row.date), value: row.covered ? `${money(row.amount)} paid` : money(row.amount), soft: row.covered }))} />
            </ScrollView>
          </Page>
        ) : null
      }
    >
      <Part title="The price" facts={[['Agreed', money(contract.agreed)], ['Paid', money(contract.paid)], ['To go', money(contract.toGo)]]} say="Every payment for labor in this project counts." />
      {labor.length ? <Part title="Payments" facts={labor.slice(0, 3).map((e) => [shortDay(e.date), amountOf(e)])} onPress={() => setPage('payments')} /> : <Part title="Payments" say="None yet." />}
      {plan.length ? (
        <Part
          title="The plan"
          say={`${weeks.length ? `${money(weeks[0].amount)} each week, ${count(weeks.length, 'week')}.` : ''}${next ? ` Next ${next.date < toISO(new Date()) ? 'was due ' : ''}on ${weekDay(next.date)}.` : ' All of it is paid.'}`}
          onPress={() => setPage('plan')}
        />
      ) : null}
      {project.contractStartDate && weeks.length ? (
        <Part title="Dates" facts={[['Starts', shortDay(project.contractStartDate)], ['Last payment', shortDay(weeks[weeks.length - 1].date)]]} />
      ) : null}
    </Sheet>
  );
}

function ContractForm({ project, back }: { project: ProjectData; back: { to: string; onPress: () => void } }) {
  const { save } = useHome();
  const [price, setPrice] = useState(typedAmount(project.plannedLabor || null));
  const [upfront, setUpfront] = useState(typedAmount(project.contractUpfront ?? null));
  const [start, setStart] = useState(project.contractStartDate ?? '');
  const [weeks, setWeeks] = useState(project.contractWeeks ? String(project.contractWeeks) : '');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const store = async () => {
    const agreed = readAmount(price);
    const first = readAmount(upfront) ?? 0;
    if (!agreed) return setProblem('How much was agreed?');
    if (first > agreed) return setProblem('The payment to start is more than the price.');
    setBusy(true);
    try {
      await save(project.slug, (now) => ({
        ...now,
        plannedLabor: agreed,
        contractUpfront: first || undefined,
        contractStartDate: start || undefined,
        contractWeeks: Number(weeks.replace(/\D/g, '')) || undefined,
      }));
      back.onPress();
    } catch (error) {
      setProblem(explain(error));
      setBusy(false);
    }
  };
  return (
    <Page title="The contract" back={back} bar={<Act main busy={busy} label="Save" onPress={() => void store()} />}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.form}>
        {problem ? <Say ask>{problem}</Say> : null}
        <Field label="Agreed price, R$" value={price} onChangeText={setPrice} keyboardType="decimal-pad" placeholder="0,00" />
        <Field label="Paid to start, R$" value={upfront} onChangeText={setUpfront} keyboardType="decimal-pad" placeholder="Nothing" />
        <PickDay label="Starts on" value={start} onPick={setStart} />
        <Field label="Weekly payments" value={weeks} onChangeText={setWeeks} keyboardType="number-pad" placeholder="How many" />
      </ScrollView>
    </Page>
  );
}

/** An entry that is typed in, without a receipt. */
export function TypeIn({ slug, onDone, onCancel }: { slug: string | null; onDone: (slug: string) => void; onCancel: () => void }) {
  const { open, save, tell, projects } = useHome();
  const [id] = useState(newId);
  const project = slug ? open[slug] : undefined;
  return (
    <Form
      title="Type it in"
      back={{ to: 'Cancel', onPress: onCancel }}
      canMove
      start={{ payee: '', payer: usualPayer(project), amount: null, date: toISO(new Date()), description: '', category: 'Labor', isBill: false, slug }}
      custom={project?.customCategories}
      explain={explain}
      onSave={async (filled) => {
        const to = filled.slug;
        await save(to, add({ ...entryFields(filled), id, currency: 'BRL' }));
        tell({ text: `Saved in ${projects?.find((p) => p.slug === to)?.name ?? 'the project'}` });
        onDone(to);
      }}
    />
  );
}


const s = StyleSheet.create({
  note: { paddingHorizontal: SIDE, paddingTop: 10 },
  both: { paddingHorizontal: SIDE, paddingBottom: 40 },
  gap: { height: 24 },
  two: { flexDirection: 'row', gap: 10, marginTop: 10 },
  tall: { height: 460, marginHorizontal: -SIDE, marginTop: 8 },
  discard: { flexDirection: 'row', paddingHorizontal: SIDE, paddingTop: 26 },
  form: { paddingHorizontal: SIDE, paddingBottom: 40 },
});
