# Contracts and payments on the phone

The screens are in [the mockup](../phone-projects/mockup.html): "Contracts" and "What a payment paid for".

```
Project details
  Contracts        each with a bar, what is left, and whether a payment is missing
    a contract     price, next payment, what is included, dates, payments week by week
      Edit         who, what, price, paid to start, starts, weekly payments, what is included
  a payment        what it paid for, and what is left over
    Change         an amount beside each open bill and each contract
  a bill           the payments that went to it, and what is left
```

## Component changes

| File | Change |
|---|---|
| `src/lib/contracts.ts` | paid, left, schedule and missing payments of one contract, shared with the site |
| `src/lib/covers.ts` | paid and left of a bill, from the parts of payments |
| `phone/src/home.tsx` | loads with `parts=1`; compares `covers` and `contracts` by value |
| `phone/src/sheets.tsx` | the contract list, the contract, its form, and the parts of a payment and a bill |
| `phone/src/find.ts` | search finds every contract, by person, title and what it includes |

## Interface

`GET` and `POST /api/data?project=<slug>&parts=1`:

```json
{
  "contracts": [{"id": "k1", "person": "Marcos Pereira", "title": "Floors and counters",
    "includes": "Floors in 5 rooms", "total": 48000, "starts": "2026-10-30", "weeks": 12}],
  "expenses": [{"id": "p1", "amount": 400,
    "covers": [{"bill": "b1", "amount": 184}, {"bill": "b2", "amount": 126}]}]
}
```

## Flow

```mermaid
flowchart LR
  payment[Payment R$ 400] --> open[Open bills and contracts]
  open -->|tap a bill| fill[The smaller of what the bill needs and what the payment has left]
  fill --> save[Save all parts in one request]
  save -->|409| reload[Load again and keep the choice]
```

## Rules

- The parts of a payment never add up to more than the payment. What is left over is shown.
- A payment counts once in the project total, whatever it covers.
- A week is paid when a payment for the contract falls within three days of its date. Each payment pays one week.
- A week whose date has passed without a payment says "No payment found".
- Deleting a contract keeps its payments and takes the contract out of them.
- Someone who only reviews the project sees the same screens without the buttons.
