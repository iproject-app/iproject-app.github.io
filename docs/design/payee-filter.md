# Payee filter

```
All types   Payer   [ Paid to Marcos Pereira ]   Category   Clear

Marcos Pereira                                   R$ 72.000,00
16 payments, Sep 4 to Dec 25
[■][■][■][■][■][■][■][■][■][■][ ][■][■][■][■][■][■]
No payment the week of Nov 13
```

A project page lists every payee with the number of payments and the total paid.
Choosing one filters the entries and shows a summary above them.

## Components

| Component | Change |
|---|---|
| `lib/payees.ts` | `byPayee` groups entries by payee. `weeklyPayments` finds the weeks without a payment. |
| `PayeePicker` | Searchable list in the filter bar. |
| `PayeeSummary` | Name, count, dates, total and the weekly strip. |
| `FilterChips` | `ExpenseFilters` gains `payee`. An empty string means every payee; `__unknown` means entries with no payee. |

There is no server change.

## Rules

- Totals count payments in BRL. Bills are money owed and are left out of the total.
- The summary covers the entries that pass all the filters, so it always matches the list below it.
- The weekly strip appears when a payee has at least five payments and was paid in at least three of
  every four weeks between the first and the last payment.
- A week ends on the weekday that payee is paid most often. A payment on a Thursday covers the week
  that ends on Friday.
- The strip stops at the last payment. A week after it is not reported as missed.
