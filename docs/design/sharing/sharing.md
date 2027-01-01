# Sharing projects

[`mockup.html`](mockup.html) shows the screens, on the phone and on the website.

| A person can | Owner | Add and change | Look and review |
|---|---|---|---|
| See the project and its receipts | yes | yes | yes |
| Say that an entry is right, or ask about it | yes | yes | yes |
| Add and change entries, bills, contracts and receipts | yes | yes | no |
| Rename or delete the project, and share it | yes | no | no |

The data model, the requests and the rules of the server are in the server's
[sharing page](https://github.com/iproject-app/iproject/blob/design/sharing-server/docs/design/sharing-server.md).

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
| Website | `People` page, `/join/` page, review buttons |
| Phone app | `People` and `Share` sheets, review buttons. The link goes out through the phone's Share sheet |
| Both | The role comes with each project. What the role cannot do is not shown |

## Rules

- `People` shows only to someone who owns a project.
- "Stop sharing" asks a second time.
- The link opens the website. After that, the same sign-in works in the phone app.
- A reviewer's screens are in the language of their phone or browser, English or Portuguese.
- A question shows in the owner's inbox until it is settled.
