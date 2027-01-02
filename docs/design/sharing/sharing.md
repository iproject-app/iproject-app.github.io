# Sharing projects

[`mockup.html`](mockup.html) shows the screens, on the phone and on the website.

| A person can | Owner | Editor | Reviewer |
|---|---|---|---|
| See the project and its receipts | yes | yes | yes |
| Say that an entry is right, or ask about it | no | yes | yes |
| Settle a question | yes | yes | their own |
| Add and change entries, bills, contracts and receipts | yes | yes | no |
| Rename or delete the project, and share it | yes | no | no |

The data model, the requests and the rules of the server are in the server's
[sharing page](https://github.com/iproject-app/iproject/blob/main/docs/design/sharing-server.md).

## Flow

```mermaid
flowchart LR
  who[Name, role, projects] --> link[Link, by WhatsApp] --> sign[Signs in] --> see[Sees the projects]
  see --> right[Right]
  see --> ask[Question] --> inbox[Inbox of the owner] --> settled[Settled]
```

## Components

| Component | Change |
|---|---|
| Website | `People` page, `/join/` page, review buttons. The link can be copied or sent by WhatsApp |
| Phone app | `People` and `Share` sheets, review buttons. The link goes out through the phone's Share sheet |
| Both | The project list in `Share` has subcontracts under their project. A check on the project checks them all |
| Both | The role comes with each project. What the role cannot do is not shown |

## Rules

- Access to a project opens its subcontracts with the same role, also the ones that are added later.
- A subcontract can be shared by itself. That person does not see the project it is part of.
- A person with two roles has the higher one: Owner, then Editor, then Reviewer.
- "Put projects in it" and "Part of" name the people who will see the project, before it is saved.
- Taking a project out of another one ends the access that came from there.
- `People` shows only to someone who owns a project.
- "Stop sharing" asks a second time.
- A person in the list opens with the same role and project choices as `Share`, and "Stop sharing" under them.
- The link opens the website. It names the account that is signed in, and is used up only when the person agrees.
- After that, the same sign-in works in the phone app.
- An account that is refused at the sign-in can try another one.
- On the website, a reviewer's screens are in the language of their browser, English or Portuguese. The phone app is in English.
- A question shows in the owner's inbox until it is settled.
- "Right" ends when the amount, the date or the payee of the entry changes.
