# Move an entry to another project

```
Edit entry (phone)                 Edit entry (website)
  Paid to      Antonio Reis          Paid to   [Antonio Reis      ]
  Amount       1.000                 Amount    [1.000             ]
  ...                                ...
  Project                            Project   [Electrical       v]
   (Flooring) [Electrical] (Windows)             Flooring
   (New project)                                 Electrical
  ...                                            New project
  ------------------------------
  This payment stops counting        This payment stops counting
  toward the contract in Flooring.   toward the contract in Flooring.

  [ Save and move ]                  [ Save and move ]
```

The project field is the one that the phone shows for a new entry. Picking another project changes
Save to "Save and move" and shows what the move does. After it, the entry opens in its new project.

| The entry | What the screen says |
|---|---|
| pays a contract or a bill | This payment stops counting toward *name* in *project*. |
| a bill with payments | Its 2 payments go with it. |
| anything else | nothing |

## Interface

`POST /api/projects/<from>/entries/<id>/move` `{to, revision}`. The server moves the receipt and the
payments of a bill. Its page is `docs/design/move-entry-server.md` in the server's repository.

## Component changes

| File | Change |
|---|---|
| `phone/src/home.tsx` | `moveEntry`; reads both projects again after a move |
| `phone/src/Form.tsx` | the project field for an entry that exists, the sentence, "Save and move" |
| `phone/src/sheets.tsx` | opens the entry in its new project |
| `phone/src/Sheet.tsx` | a line above the Save button that stays in view, for the sentence or an error |
| `src/lib/move.ts` | what a move does to the old project, and why the server refused one |
| `src/lib/projectAdmin.ts` | `useMoveEntry` |
| `src/components/MoveField.tsx` | the project field and the sentence |
| `src/components/ExpenseDetailModal.tsx` | "Save and move" |
| `src/pages/ProjectView.tsx` | opens the entry in its new project |

## Flow

```mermaid
sequenceDiagram
  participant Person
  participant App
  participant Server
  Person->>App: another project, Save and move
  opt a new project
    App->>Server: make the project
  end
  opt other fields changed
    App->>Server: save the entry
  end
  App->>Server: move the entry
  App->>Server: read both projects
  App-->>Person: the entry in its new project
```

## Rules

- The field lists the projects that the person may change. It is hidden when there is no right to
  change the entry's own project.
- When the save works and the move fails, the screen says "Saved, but not moved" with the reason, and
  the entry stays where it was.
- When the move's answer is lost, the app asks again. The server moves an entry once.
- A bill with a divided payment cannot move. The screen says which payment to change first.
