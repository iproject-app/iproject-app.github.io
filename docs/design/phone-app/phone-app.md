# Phone app

[`mockup.html`](mockup.html) is the screens, to click through in white and black.

```
phone/
  app.json          name, permissions, the Share button of other apps
  build.sh          builds it and puts it on a simulator or an iPhone
  src/App.tsx       what is on the screen
  src/lists.tsx     projects, one project, inbox, search
  src/sheets.tsx    what comes up from the bottom for an entry, a receipt, a project, a contract
  src/Form.tsx      the one form that types in, changes and corrects
  src/adding.tsx    camera, photos, files, sharing
  src/home.tsx      what is loaded, saving, the inbox
  src/signin.ts     Auth0
src/lib/            the rules for money, bills, names and schedules, shared with the site
```

## Flow

```mermaid
flowchart LR
  camera[Camera] --> inbox
  photos[Photos] --> inbox
  files[Files] --> inbox
  other[Share in another app] --> which[Which project?] --> inbox
  inbox[Inbox on the server] --> read[Read by the server] --> look[Needs a look, or Ready]
  look --> save[Saved in a project]
  typed[Typed in] --> save
```

## Interface

The app uses the server that the site uses.

| Call | For |
|---|---|
| `GET /api/projects` | the list of projects |
| `GET /api/data?project=` | the entries, bills and contract of a project |
| `POST /api/data?project=` | every change to a project, with its revision |
| `GET /receipts/<name>?project=` | a receipt |
| `/api/inbox` and the calls under it | adding, checking and saving receipts |

## Data

The phone keeps three things, in its keychain: the session, white or black, and the project picked while sharing. Everything else is on the server.

```mermaid
erDiagram
  PROJECT ||--o{ ENTRY : has
  PROJECT ||--o| CONTRACT : "has a price, a start and weekly payments"
  ENTRY |o--o{ ENTRY : "a payment pays a bill"
  ENTRY |o--o| RECEIPT : shows
  INBOX_ITEM }o--o| PROJECT : "is saved in"
```

## Rules

- White is the default. Black is a choice, and it is remembered.
- The title, the sentence and the amount of a sheet stay in place. The rest scrolls. The buttons stay at the bottom.
- A save carries the revision of the project. When somebody saved first, the change is applied to what they saved.
- When somebody changed the same entry, nothing is saved and the app says so.
- An entry has its id before it is sent, so sending it twice adds it once.
- A receipt that is not sent stays in the inbox list with the reason.
- A photo is sent as a JPEG of at most 2000 pixels. A PDF is sent as it is.
- An entry stays in its project, because its receipt is stored there.
- A labor payment counts toward the contract of its project.
- Deleting an entry asks a second time. Saving and discarding from the inbox can be undone.
- No connection does not sign anybody out. A refused refresh token does.
