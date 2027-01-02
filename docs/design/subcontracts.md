# Subcontracts on the phone and the site

```
Projects                    [New] (o) (AB)
------------------------------------------
Beach house                      R$ 84.200
Labor 51.000   Materials 30.400
R$ 12.000 outstanding
------------------------------------------
Lisbon trip                       R$ 3.150
Last paid May 22
------------------------------------------

< Projects
Beach house                      [Details]
Paid          Labor         Materials
R$ 84.200     R$ 51.000     R$ 30.400
Outstanding   R$ 12.000
------------------------------------------
Electrical                       R$ 11.000
Labor 9.800   Materials 900
Contract paid in full
------------------------------------------
Flooring                         R$ 48.500
Labor 36.000   Materials 12.100
R$ 12.000 outstanding
------------------------------------------
Front wall                            R$ 0
Nothing yet
------------------------------------------
+ New subcontract
```

The list of projects has no total of everything. Each project has the total of itself and its
subcontracts.

| Place | Change |
|---|---|
| Details of a project | "Part of", which opens the list of projects, with "Nothing" as the first line |
| Details of a project without a parent | "Put projects in it", a list with a check mark for each one |
| The list that picks a project | subcontracts stand under their project |

## Interface

The data comes from `partOf` in `GET /api/projects`. A change uses
`POST /api/projects/<slug>/part-of`.

## Component changes

| File | Change |
|---|---|
| `src/lib/subcontracts.ts` | groups the projects and adds up labor, materials, other, bills and contracts |
| `phone/src/lists.tsx` | the grouped list, and the page of a project with subcontracts |
| `phone/src/projects.tsx` | "Part of", "Put projects in it", and the grouped list that picks a project |
| `src/pages/Home.tsx`, `src/pages/ProjectView.tsx` | the same on the site |

## Flow

```mermaid
flowchart LR
  L[Projects] -->|a project with subcontracts| P[Its totals and subcontracts]
  P -->|a subcontract| E[Its entries]
  L -->|a project without them| E
  P -->|New subcontract| N[Name, Create] --> E
```

## Rules

- Paid is labor, materials and other together. Other is every remaining kind, with refunds taken off.
- Paid leaves out bills. Their payments count.
- "Left on contracts" is the agreed price less the labor paid, for each subcontract that has a price.
  It is never below zero.
- The lines under a name:

| The project has | It shows |
|---|---|
| labor or materials | the two amounts, each only when it is above zero |
| neither of them, and a payment | the date of the last payment |
| no payment | "Nothing yet" |
| something outstanding | the amount, in the color for what needs attention |
| a contract and nothing outstanding | "Contract paid in full" |

- Outstanding is the bills that are not paid and what is left on contracts. A tap on it opens the two
  amounts.
- A total waits until every subcontract is loaded.
- Dollars count at the rate of their receipt.
- A name that starts with the name of the project is shown without it inside the project:
  "Beach house - Flooring" is "Flooring". The stored name stays.
- Entries of the project itself are in a line named "Not in a subcontract".
