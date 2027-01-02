# Share links open in the phone app

```mermaid
flowchart TD
  tap[Tap on iproject.app/join/TOKEN] --> has{App on the iPhone?}
  has -- no --> site[Website: sign in, Open the projects]
  has -- yes --> app[App opens]
  app --> in{Signed in?}
  in -- no --> sign[Sign in] --> sheet
  in -- yes --> sheet[Sheet: Projects were shared with you]
  sheet --> open[Open the projects] --> list[Projects, with the new ones]
```

The link stays the same. iOS decides where it goes, from a file on the website and a setting in the app.

## Components

| Component | Change |
|---|---|
| Website | Serves `/.well-known/apple-app-site-association`, which names the app and the path `/join/*` |
| `phone/app.json` | `associatedDomains: ["applinks:iproject.app"]`, and the build number |
| Phone app | Reads the link that opened it, and shows the sheet that accepts it |
| Server | None. The app uses `POST /api/invites/accept`, like the website |

```json
{
  "applinks": {
    "details": [
      { "appIDs": ["KRU5V3NCWA.app.iproject.phone"], "components": [{ "/": "/join/*" }] }
    ]
  }
}
```

## The sheet

| Case | It says |
|---|---|
| Ready | "Projects were shared with you", the account that is signed in, `Open the projects`, `Use another account` |
| Accepted | The names of the projects. Closing it shows the list, loaded again. A form or a sheet that was open under it stays open |
| Used, or older than 7 days | That the link was used or is too old, and to ask for a new one |
| The person's own link | To send it to the person that it is for |
| No connection | That it did not work, and it can be tried again. The list is loaded again, because the answer can get lost after the link did work |

## Rules

- Only `/join/` opens the app. Every other address of the website stays in the browser.
- A link is used up only by `Open the projects`.
- A link that arrives before signing in waits until the person is in. It is kept in memory only.
- `Use another account` signs out, and keeps the link for the next sign-in.
- A link that is not a `/join/` link is ignored. Receipts from the Share button of another app keep working.
- Without the app, on Android and on a computer, the website does it.
- An address that is typed or pasted in Safari stays on the website. iOS does that.

## Order

1. The website publishes the file.
2. Apple's copy, `https://app-site-association.cdn-apple.com/a/v1/iproject.app`, returns it.
3. The app is built with the setting. iOS reads the file when the app is installed or updated.

An app that is installed before step 2 opens the website until its next update.

## Checks

- Tests: signed in, signed out, used link, own link, no connection, another account, and a link that arrives while the app is open.
- A test that the file names the app that `phone/app.json` builds, and only `/join/*`.
- After each publishing, the site is asked for the file, because a newer version of the publishing step leaves out names that start with a dot.
- On an iPhone: a tap in WhatsApp with the app closed, and with it open.
