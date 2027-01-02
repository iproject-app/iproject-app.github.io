# Projects, and you, on the phone

The screens are in [mockup.html](mockup.html): "Make a project", "Manage a project" and "You, and the color".

```
Projects          New | Search | initials
  New          -> New project card: name, Create -> the new project opens
  initials     -> You card: name and email, color, people, sign out

Project details
  This project -> Name, People, Delete project

Any place that asks for a project
  ... New project -> name -> Create and add
```

## Component changes

| File | Change |
|---|---|
| `phone/src/home.tsx` | `createProject`, `renameProject`, `deleteProject` |
| `phone/src/adding.tsx` | New project in the card for receipts from another app |
| `phone/src/sheets.tsx` | New project in the inbox question; "This project" in the project details; the name and delete cards |
| `phone/src/Form.tsx` | New project among the projects |
| `phone/src/lists.tsx` | New and the initials beside Search |
| `phone/src/you.tsx` | the You card |
| `phone/src/look.tsx` | the blue colors |

The background and sign-out buttons under the project list are removed.

## Interface

| Request | Used for |
|---|---|
| `POST /api/projects` `{name}` | answers `{slug, name}` |
| `POST /api/projects/<slug>/rename` `{name}` | the name |
| `POST /api/projects/<slug>/delete` | delete |
| `GET /api/projects` | `role` of the person in each project |

The color (`white`, `black` or `blue`) is kept on the phone. The name and email come from the sign-in.

## Flow

```mermaid
sequenceDiagram
  participant Person
  participant App
  participant Server
  Person->>App: Share a receipt, New project, "Garden wall"
  App->>Server: POST /api/projects
  Server-->>App: slug
  App->>Server: POST /api/inbox, the receipt
  App->>Server: POST /api/inbox/<id>, the slug
```

## Rules

- Create works once: the button is off while the server answers.
- When the project is made and the receipt fails to send, the project stays and the receipt can be sent again.
- A name that another project has is allowed, and the card says so.
- Name and Delete show for an owner only. The server refuses them for anyone else.
- Delete says how many entries, receipts and contracts go with the project.
- Text on blue has a contrast of at least 4.5 to 1.
