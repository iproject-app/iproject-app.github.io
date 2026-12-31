import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithI18n } from '../test/helpers';
import type { Expense } from '../lib/types';
import { applyFilters, initialFilters } from './FilterChips';
import { PayeePicker } from './PayeePicker';
import { PayeeSummary } from './PayeeSummary';

const payees = [
  { payee: 'Marcos Pereira', total: 1000, payments: 2, bills: 0 },
  { payee: 'Construções Andrade', total: 50, payments: 1, bills: 0 },
  { payee: 'Casa do Piso', total: 0, payments: 0, bills: 1 },
];

function Harness({ onChange }: { onChange: (v: string) => void }) {
  const [value, setValue] = useState('');
  return (
    <PayeePicker
      value={value}
      payees={payees}
      onChange={(v) => {
        setValue(v);
        onChange(v);
      }}
    />
  );
}

describe('PayeePicker', () => {
  it('shows what each payee was paid and selects one', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderWithI18n(<Harness onChange={onChange} />);
    await user.click(screen.getByRole('button', { name: 'Paid to anyone' }));
    const marcos = screen.getByRole('button', { name: /Marcos Pereira/ });
    expect(within(marcos).getByText('2 payments')).toBeInTheDocument();
    expect(within(marcos).getByText(/1\.000,00/)).toBeInTheDocument();
    await user.click(marcos);
    expect(onChange).toHaveBeenCalledWith('Marcos Pereira');
    expect(screen.getByRole('button', { name: 'Paid to Marcos Pereira' })).toHaveFocus();
    expect(screen.queryByLabelText('Find a payee')).not.toBeInTheDocument();
  });

  it('finds a payee without typing accents', async () => {
    const user = userEvent.setup();
    renderWithI18n(<Harness onChange={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Paid to anyone' }));
    await user.type(screen.getByLabelText('Find a payee'), 'construcoes');
    expect(screen.getByRole('button', { name: /Construções/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Marcos/ })).not.toBeInTheDocument();
  });

  it('closes on Escape and on a click outside', async () => {
    const user = userEvent.setup();
    renderWithI18n(<><Harness onChange={vi.fn()} /><p>outside</p></>);
    const trigger = screen.getByRole('button', { name: 'Paid to anyone' });
    await user.click(trigger);
    await user.keyboard('{Escape}');
    expect(screen.queryByLabelText('Find a payee')).not.toBeInTheDocument();
    await user.click(trigger);
    await user.click(screen.getByText('outside'));
    expect(screen.queryByLabelText('Find a payee')).not.toBeInTheDocument();
  });
});

const pay = (date: string, i: number): Expense => ({
  id: String(i), date, amount: 100, category: 'Labor', payer: 'Ana', payee: 'Marcos', description: '',
});

describe('PayeeSummary', () => {
  it('names the missed week', () => {
    const dates = ['2026-09-04', '2026-09-11', '2026-09-18', '2026-09-25', '2026-10-09'];
    renderWithI18n(<PayeeSummary name="Marcos" expenses={dates.map(pay)} />);
    expect(screen.getByText(/5 payments, Sep 4 to Oct 9/)).toBeInTheDocument();
    expect(screen.getByText('No payment the week of Oct 2')).toBeInTheDocument();
    expect(screen.getByText(/500,00/)).toBeInTheDocument();
  });

  it('leaves out the weekly strip for occasional payments', () => {
    renderWithI18n(<PayeeSummary name="Marcos" expenses={[pay('2026-09-04', 1)]} />);
    expect(screen.getByText('1 payment, Sep 4')).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });
});

describe('applyFilters by payee', () => {
  const rows = [{ payee: 'Marcos ' }, { payee: 'Ana' }, { payee: '' }];
  it('matches the payee ignoring stray spaces', () => {
    expect(applyFilters(rows, { ...initialFilters, payee: 'Marcos' })).toEqual([rows[0]]);
  });
  it('finds entries with no payee', () => {
    expect(applyFilters(rows, { ...initialFilters, payee: '__unknown' })).toEqual([rows[2]]);
  });
});
