# Pick a project from a list, on the phone

```
Edit entry                          Tap the field
  ...                                 Which project?                  x
  Project                             [ Search                       ]
  +-----------------------------+     + New project
  | Prainha - Flooring        v |     -------------------------------
  +-----------------------------+     Back Wall
  Paid already?                       Prainha - Electrical
  ...                                 Prainha - Flooring             ✓
                                      Prainha - Plumbing
  [ Save ]                            Prainha - Windows & Glass
```

One field shows the project. A tap slides up the list, and a tap on a project picks it and closes the
list. The same field is in every place that asks for a project:

| Place | The field shows at first |
|---|---|
| Edit an entry | its project |
| Type an entry in | the project that is open, or "Pick a project" |
| A receipt in the inbox | its project, or "Pick a project" |
| Receipts from another app | "Work it out", which is also the first line of the list |

## Component changes

| File | Change |
|---|---|
| `phone/src/projects.tsx` | `ProjectField` and `ProjectListCard` in place of `ProjectChips` and `PickProject` |
| `phone/src/Form.tsx`, `phone/src/sheets.tsx`, `phone/src/adding.tsx` | use the field |
| `phone/src/bits.tsx` | the arrow and the check mark |

## Interface

```ts
<ProjectField now={slug} first={{ id: '', label: 'Work it out' }} onPick={(slug) => …} />
```

The list comes from `GET /api/projects`. New project uses `POST /api/projects`.

## Flow

```mermaid
flowchart LR
  F[Field] -->|tap| L[List]
  L -->|a project| P[The field shows it]
  L -->|New project| N[Name, Create] --> P
  L -->|x| F
```

## Rules

- The projects are in the order of their names. The picked one has a check mark.
- Search shows when there are more than 8 projects. It ignores accents and capitals.
- A search without a match offers "New project" with the typed name filled in.
- A project that is made in the list is picked at once.
- Projects that the person may only look at are not in the list.
- Closing the list changes nothing.
- The list stays above the keyboard, and its lines are at least 48 points high.
