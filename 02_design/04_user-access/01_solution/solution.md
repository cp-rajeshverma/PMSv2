---
title: "User access solution"
template: solution-design
capability: 04_user-access
status: final
created: 2026-12-26
updated: 2026-12-26
sources:
  - ../../../01_mockup/04_user-access/02_brd/BRD.md
  - ../../../01_mockup/04_user-access/01_ux/EXPERIENCE.md
  - ../../03_activity-log/01_solution/solution.md
  - ../../00_foundation/01_architecture/architecture.md
---

# User access solution

How SIA and RAM build what the [user access BRD](../../../01_mockup/04_user-access/02_brd/BRD.md) asks for. The [architecture](../../00_foundation/01_architecture/architecture.md) and the [standards](../../00_foundation/03_standards/README.md) apply. This document says only what they leave open.

| Part | File |
|---|---|
| Tables | [tables.sql](tables.sql) for both applications, [tables-sia.sql](tables-sia.sql) for the onboarding of companies |
| API | [api.yaml](../02_contracts/api.yaml) for both, with an example of every answer in `examples/`. `x-only: sia` marks what RAM does not have |
| Sending email | [ADR-008](../../00_foundation/04_adr/ADR-008-mail-with-nodemailer.md) |

**One design, two installations.** The build puts the same code into SIA and into RAM. Each has its own tables, people and passwords, and neither knows the other (RULE-ACC-01).

## Parts

```mermaid
flowchart LR
  B[Sign-in pages, own small script] --> A[Routes]
  P[People and roles] --> A
  O[Every other route] -- "who, and which role?" --> S
  A --> S[Access service]
  S --> D[(access tables)]
  S --> Y[Activity service]
  S -- job --> M[Mail server]
  J[Project module, or import in RAM] -- "project, title, customer" --> S
```

### What other modules may call

| Function | Gives | First used by |
|---|---|---|
| `check(request, roles, project)` | Who is asking and in which role, or 401, 403, 404. The API frame calls it for every route except `everyone`. `request` holds only the cookie, and whether a page asks by itself | Every route |
| `placeProject(transaction, project)` | Notes code, title and customer of a project | `01_project`; in RAM the import |
| `addProjectAdmin(transaction, project, person)` | The creator becomes project admin | `01_project` |
| `mayCreateProject(person)` | Platform admin, or project admin of any project | `01_project` |
| `projectsOf(person)` | The projects a person may see, for lists and selectors | `01_project` |
| `reviewRoles(person, project)` | The reviewer roles, to decide on a chunk or a gate | `10_review`, `15_quality` |
| `seesCost(person, project)` | Yes for the own company and for platform admins | `06_usage` |

Access calls only the activity service. It does not ask the project module, because that module already uses access. So the project module hands over what access needs, in the same transaction.

## Data

```mermaid
erDiagram
  access_company ||--o{ access_person : employs
  access_company |o--o{ access_project : "is customer of"
  access_person ||--o{ access_membership : has
  access_project ||--o{ access_membership : "gives access through"
  access_membership ||--o{ access_review_role : "also reviews as"
  access_person ||--o{ access_link : receives
  access_person ||--o{ access_session : "is signed in with"
  access_company ||--o| access_onboarding : "SIA only"
```

- **A role is a row, no access is no row.** What was before is in the activity log, so nothing is kept twice.
- **A company is created with the first project that names it.** Capital letters and extra spaces make no difference: `RV tech` is `RV Tech`. The own company is a setting of the installation, `OWN_COMPANY`.
- **Secrets are stored only as hashes:** passwords, links and sessions. A stolen copy of the database signs nobody in.
- `version` of a person also goes up when a role changes, and is what the browser sends back (AD-9).

**Personal data (S04-9):** name, email, company, last sign-in, who invited whom. Wrong attempts are stored under a hash of the email for one day. Network addresses are not stored in the database. The first answer to an invitation, with name and email, is kept with its request key for 24 hours (S03-5), and so also in the backups made in that time.

## How each rule is kept

"DB" means that the database refuses it too, even if the code has a mistake.

| Rule | How | DB |
|---|---|---|
| 01 Two applications | Two databases; the cookies have different names | – |
| 02 One account for each email | Compared in lower case | Yes |
| 03 One company | No request changes it | Yes |
| 04 Projects of a customer | Company of the person and customer of the project are compared, also when the customer of a project changes | Yes |
| 05 Roles for each project | One level, any number of the ten reviewer roles | Yes |
| 06 Platform admin | Only for the own company | Yes |
| 07 Decisions need the reviewer role | Such a route names only reviewer roles. No role includes another | – |
| 08 Not for oneself | Service. Creating a project is the one exception | – |
| 09 Last project admin | Compared with the other active ones | Yes |
| 10 Works at once | Roles are read from the database with every request, not kept in the session | – |
| 11 Tokens and cost | `seesCost`, asked by the usage module before it answers | – |
| 12 Who invites | The service checks every project in the request | – |
| 13 Link | [Links](#links): one open link for each person | Yes |
| 14 Person already known | Role in the same transaction, email without a link | – |
| 15 Email not sent | The invitation is saved before the email is tried | – |
| 16 Password | Length in the contract; a list of common ones comes with the application | – |
| 17 Only the person sets it | No request of an admin has a field for it | – |
| 18 Wrong attempts | [Signing in](#signing-in) | Yes |
| 19 Same answer | [Signing in](#signing-in) | – |
| 20 Session | [Sessions](#sessions) | – |
| 21 Block | The database itself ends sessions and links | Yes |
| 22 Block comes first | Not stopped by rule 09. The page names the projects without an admin | Yes |
| 23 Accounts stay | Cannot be deleted. The email can be empty only when blocked | Yes |
| 24 Initiator | Active, of this company, one for each | Yes |
| 25 What an initiator may do | The projects of the company, any level and reviewer role | – |
| 26 Another initiator | One transaction, with an entry for each of the two people | – |
| 27 End of onboarding | Only with an initiator, who is named in the activity entry. The role ends with it, and it cannot be reopened | Yes |
| 28 First person | [The first person](#the-first-person) | – |

## Details worth fixing now

### Checking a request

1. The cookie leads to a session, the session to an active person. Otherwise 401.
2. With a project in the address: a person without a role in it gets 404, except a platform admin.
3. The route names its roles. If the person has none of them, 403 says who can help.
4. The role that allowed it goes into the activity entry (RULE-ACT-04). The first that fits: a reviewer role in the order of the list, project admin, platform admin, initiator, team member.

- `team_member` on a route means everyone with access to the project. So a business analyst who saves a draft is named as business analyst.
- A request that changes something must come from the application's own address, signing in included.
- A route without roles stops the server (S05-1). Two words are allowed instead: `everyone` for the pages before sign-in, `signed_in` for the own account.

### Signing in

- Passwords are hashed with `scrypt`, N = 65,536, r = 8, p = 2. One hash took 0.3 seconds and 64 MB on the development computer. At most two run at a time and the others wait, so many attempts cannot fill the memory.
- For an unknown email SIA calculates a hash as well, so the time of the answer tells nothing.
- **Unknown emails also have to wait after 5 attempts.** Otherwise the wait itself would show who has an account. Only the wait of a real account has an activity entry.
- "Blocked" is said only after the right password.
- A successful sign-in, or a new password chosen with a link, sets the count to zero. The current password on "Your account" counts as an attempt too.
- "I forgot my password" answers before it looks for the account. At most 3 links in an hour go to one email. The entry says "SIA, by itself", because nobody is signed in.

### Sessions

- The cookie holds 32 random bytes. It is `HttpOnly`, `Secure` and `SameSite=Lax`.
- The time of last use is written at most once a minute.
- A page that asks again by itself, for example while a run is being published, says so with the header `Unattended: 1`. Such a request does not keep the session alive.
- After 401 the page shows "Sign in again" on top. The email is known to the page and only the password is asked, so typed text stays with the person it belongs to (AD-12).
- Before sign-in the server sends only the small script of the sign-in pages (AD-3).
- **SIA and RAM on one computer need two host names**, for example `sia.` and `ram.`. Browsers do not separate cookies by port, so with one name each server would receive the cookie of the other.

### Links

```mermaid
sequenceDiagram
  participant A as Admin
  participant S as SIA
  participant M as Mail server
  participant P as Person
  A->>S: invite
  S->>S: save person, roles, open link, activity entries
  S-->>A: invited, email on its way
  S->>S: job makes the secret and stores its hash
  S->>M: email with the link
  P->>S: opens the page, which asks what the link is for
  P->>S: name and password
  S->>S: use up the link, set the password, sign in
```

- The secret stands after `#` in the address. Browsers do not send that part, so it is in no log. Opening the link does not use it up, so a mail filter that looks at links cannot spoil it.
- The secret is made when the email is written and is never stored. **"Copy link" therefore makes a new link** and shows it once. The earlier one ends.
- After three failed attempts the email is "failed", and the page offers "Copy link" and "Send again". Without a mail server this is so from the start.

**Who may copy a link.** Whoever has a link can choose the password of that person. So copying is allowed to:

| Link | Who may copy |
|---|---|
| Invitation | An admin or initiator who manages every project in which the person has a role; a platform admin |
| New password | A platform admin only. Others send it by email |

### Roles

- "Save roles" sends the projects of the form. Projects that the reader does not manage are neither shown nor changed.
- One entry is written for each project whose role changed, with role and reviewer roles before and after.
- When a person who works in several projects accepts the invitation, each of these projects gets the entry.

### Customer of a project

The database refuses a customer on a project that does not fit the people in it. This has two effects on `01_project`:

- While people of the current customer have a role in a project, its customer cannot be changed. The message says how many people are concerned. Take their access away first.
- A project admin from a customer can create projects only for their own company.

### Correcting name and email

The person can correct the name when accepting the invitation. After that, no request changes name or email. If the email was wrong, a platform admin blocks the account and the person is invited again with the right one.

### The first person

A command on the server creates the own company and the first platform admin, and prints the link once. The same command helps when nobody can sign in as platform admin any more. Each use has an activity entry "SIA, by itself" with the reason.

A second command removes the email address of a blocked account, when a person asks for it (RULE-ACC-23).

## What could be misused

| Misuse | Prevented by |
|---|---|
| Trying passwords | 5 attempts for each email, a slow hash, and at most 60 sign-in requests in a minute from one network address |
| Locking someone out on purpose with wrong passwords | Possible for 15 minutes. A link for a new password ends it. Sessions that are open go on. Accepted |
| Finding out who has an account | Same text, same time, same wait. An admin who invites can learn that an email belongs to another customer: the refusal says only "cannot get a role in this project". Accepted |
| An admin takes over an account by copying a link | [Who may copy](#links); every link has an entry |
| An admin gives themselves a role | Refused, also for platform admins |
| An initiator reaches another company | Project and company are checked, also by the database |
| A project admin sees the roles a person has elsewhere | Only projects that the reader manages are in the answer |
| A request sent from another website | `SameSite=Lax`, and the address of origin is checked |
| A stolen session | Ends after 1 hour without use. "Sign out everywhere else" and a new password end it at once |
| Using a role between losing it and the next sign-in | There is no such time: every request reads the role |

## Order of building

1. Basic part, before any other page: tables, `check`, first person, signing in and out, sessions, own account. SIA.
2. People and roles, invitation with "Copy link", changing roles, blocking.
3. Email: invitation, forgotten password, link for a new password.
4. New companies: initiator and onboarding.
5. History of access.
6. The same parts in RAM, with the customer in the project list.

After step 1, `01_project` can start.

**Tried on 26 December 2026:** the tables on Node.js 26.15.1, with 51 allowed and refused changes that cover every "Yes" that is a constraint; all examples against the contract.

## Decisions

Made by Rajesh Verma on 26 December 2026.

| Decision | Described in |
|---|---|
| The customer of a project cannot change while people of that customer have a role in it | [Customer of a project](#customer-of-a-project) |
| Only a platform admin may copy a link for a new password. An invitation may be copied by whoever manages all projects of the person | [Links](#links) |
| A person can correct their name when accepting the invitation. For a wrong email, the account is blocked and the person invited again | [Correcting name and email](#correcting-name-and-email) |
| The command for the first person may also be used when no platform admin is left | [The first person](#the-first-person) |

On 27 December 2026:

| Decision | Described in |
|---|---|
| The database also refuses a new onboarding that is already finished, an end while the initiator is blocked, and starting an onboarding again | [How each rule is kept](#how-each-rule-is-kept), rule 27 |
| A company must have an initiator, its primary contact, before its onboarding can be finished | [How each rule is kept](#how-each-rule-is-kept), rule 27 |

## Open questions

None.

## Approval

| Role | Name | Decision | Date |
|---|---|---|---|
| Owner of the MVP scope | Rajesh Verma | Approved | 26 Dec 2026 |
