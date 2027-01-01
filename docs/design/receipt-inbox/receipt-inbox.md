# Receipt inbox

```
Inbox
[ Drop receipts here, as many as you like ]

Reading 2
Needs a look 2
  Marcos Pereira      Already entered in Flooring on Oct 16      Flooring         R$ 4.500,00
  Rui Tavares         First payment to Rui Tavares               Pick a project   R$ 1.900,00
Ready 3                                                 [ Save 3 ready, R$ 10.702,50 ]
  Frio Norte          Split unit, 24.000 BTU                     Air Conditioning R$ 8.640,50
```

Receipts are added together and wait in the inbox. Nothing counts in a project until it is saved.
[mockup.html](mockup.html) shows the screens on desktop and phone.

## Flow

```mermaid
stateDiagram-v2
    [*] --> reading: file added
    reading --> waiting: fields read
    reading --> failed: could not be read
    failed --> reading: try again
    failed --> waiting: fields typed by hand
    waiting --> saved: save
    waiting --> discarded: discard
    saved --> waiting: undo
    discarded --> waiting: undo
```

A waiting receipt with an unanswered question is listed under "Needs a look". The others are listed
under "Ready". A failed receipt is listed under "Needs a look" with "Try again".

## Questions

| Question | Asked when | Answers |
|---|---|---|
| You already entered this payment | The transaction ID or the file matches an entry, or another receipt in the inbox | Discard this copy, keep both |
| This may already be entered | The amount and date match, and one of the two has no transaction ID | Discard this copy, keep both |
| Which date is this? | The day and month can be swapped, and neither a Pix transaction ID nor the currency settles it | The two dates |
| Has this been paid? | The document is an order, a quote or an invoice, or its items do not add up to its total | Save as a payment, save as a bill |
| Which project is this for? | The payee has no earlier payment in any project | The caller's projects |

- Two payments of the same amount with different transaction IDs are different payments. No question
  is asked.
- A Pix transaction ID contains the payment date, so it settles which number is the month.
- The suggested project is the one where the payee was paid most recently.

## Data model

```mermaid
erDiagram
    projects ||--o{ expenses : has
    projects ||--o{ project_members : has
    projects ||--o{ inbox_items : "suggested for"
    projects ||--o{ receipt_ids : has
    inbox_items {
        text id PK
        text subject "who added it"
        text project_slug FK "empty until known"
        text status "reading, waiting, failed, saved, discarded"
        text file_name
        text file_hash
        text transaction_id
        jsonb fields "payee, amount, date, payer, category, description"
        jsonb questions "what was asked and the answer"
        text expense_id "set when saved"
        timestamptz created_at
        timestamptz updated_at
    }
    receipt_ids {
        text project_slug PK
        text receipt PK "file name in the project"
        text transaction_id
    }
```

Both tables are additions. Existing tables are unchanged, so the previous server image still runs
against the database. Files wait in `inbox/` on the data volume and are copied into the project's
receipts when saved.

An entry whose receipt has no row in `receipt_ids` is read once, the first time a new receipt has the
same amount. Its transaction ID is then stored.

## Interface

| Request | Result |
|---|---|
| `GET /api/inbox` | The caller's reading, waiting and failed receipts |
| `POST /api/inbox` | Stores one file and returns its item. The screen sends one request per file |
| `GET /api/inbox/{id}/file` | The image or PDF |
| `POST /api/inbox/{id}` | Changes fields, sets the project or answers a question |
| `POST /api/inbox/{id}/retry` | Reads the file again |
| `POST /api/inbox/save` | Saves a list of items and returns a result for each |
| `POST /api/inbox/{id}/discard` | Removes the item from the inbox |
| `POST /api/inbox/{id}/restore` | Undoes a save or a discard |

## Components

| Component | Change |
|---|---|
| Server: inbox reader | One background thread reads files one at a time, so other requests are answered while it works. |
| Server: extraction | Returns the transaction ID, the kind of document and the sum of its items. Accepts PDFs. |
| `pages/Inbox` | The list, its groups, and "Save N ready". Refreshes every two seconds while files are being read. |
| `pages/InboxReview` | The receipt beside its fields. On a phone: question, receipt, fields, and a fixed action bar. |
| `ReceiptDropZone` | Accepts many files. Photos are reduced to 2000 pixels on the long side before they are sent. |
| Navigation | Projects and Inbox, with the number of receipts waiting. |
| `pages/Home` | The drop zone above the projects. |

## Rules

- **Saving:** the entry, the project's new revision and the item's status are written in one database
  transaction. A second tap on Save returns the first result.
- **Open project pages:** a save from the inbox raises the project's revision. A page opened before it
  reloads before its own next save.
- **Access:** every request is limited to the caller's own items. Suggestions, duplicate checks and
  saves use only projects the caller is a member of. A match in another project is never mentioned.
- **Restart:** items in `reading` are read again when the server starts.
- **Model failure:** the file is kept and the item becomes `failed`.
- **Files:** JPEG, PNG, WebP and PDF, up to 10 MB each.
- **Retention:** the inbox copy of a saved or discarded file is deleted after 30 days. Undo works
  until then, unless the saved entry has been edited.
- **Bills:** a payment that equals the unpaid amount of exactly one bill in the project is linked to
  that bill.
