# Work, bids, bills and contractors

[`mockup.html`](mockup.html) shows the screens.

| A contractor sees | A contractor does not see |
|---|---|
| The spec and the documents of their work | Other work in the project |
| Their own bids | Other bids, and how many there are |
| The agreed price, dates and weeks | What the owner paid to others |
| The bills they sent, and the answer to each | Bills from others |
| The payments for their contract and their bills, and what is left | The totals of the project |

They can send bids and bills. Everything else is read only.

## Flow

```mermaid
flowchart LR
  work[Work: spec and documents] --> ask[Ask for a bid] --> link[Link, by WhatsApp]
  link --> bid[Bid] --> agree[Agreed price and dates] --> contract[Contract]
  paper[Bid on paper or in a message] --> enter[The owner enters it] --> bid
  contract --> pay[Payments]
  photo[Photo of a bill] --> inbox[Inbox of the owner] -->|Accept| topay[Bill to pay] --> pay
  inbox -->|Not accepted, with a reason| back[The contractor sees it]
```

## Component changes

| Component | Change |
|---|---|
| Project, on the phone and the site | "Work": the spec, the documents, the bids and the contract |
| `Share` | The role Contractor, which asks for the work |
| Phone app and site, for a contractor | "Your work" in place of the projects, and "Bills" in place of the inbox. Share from another app sends a bill |
| Inbox | A bill from a contractor says who sent it and for which work, with "Accept" and "Not accepted" |
| `src/lib/work.ts` | The requests, and the texts of a bid and a contract |

## Interface

The requests and the data model are in the server's page `docs/design/contractors-server.md`.

## Rules

- A contractor sees a payment when it is entered as a payment for their contract.
- A payment that also paid for something else shows the amount for their contract, without the receipt.
- A bill counts in nothing until the owner or an editor accepts it. Then it counts as a bill that is not paid.
- A contractor can take back a bill until it is answered.
- A bill that looks like one that is already entered says so to the owner, and not to the contractor.
- What was bid stays as it was sent. What was agreed is next to it.
- A bid counts in no total. A contract counts in what is outstanding.
- A bidder whose bid is not accepted sees "Your bid is being looked at" until the owner closes the work, and
  then "This work is closed".
