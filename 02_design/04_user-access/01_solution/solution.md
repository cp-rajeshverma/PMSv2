---
title: "User access solution"
template: solution-design
capability: 04_user-access
status: final
created: 2026-12-26
updated: 2026-12-28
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
| Entities | [tables.sql](tables.sql), the same nine tables in both applications |
| API | [api.yaml](../02_contracts/api.yaml), 28 operations, with an example of every answer in `examples/`. `x-only: sia` marks what RAM does not have |
| Sending email | [ADR-008](../../00_foundation/04_adr/ADR-008-mail-with-nodemailer.md) |

**The database holds entities, the API holds the rules** ([ADR-010](../../00_foundation/04_adr/ADR-010-database-holds-entities-only.md)).

**One design, two installations.** SIA and RAM get the same code. Each has its own database, users and passwords, and neither knows the other (RULE-ACC-01).

The BRD says person, company and block. The tables and the API say user, organization and deactivate. They mean the same.

## Parts

```mermaid
flowchart LR
  B[Pages] --> A[API: routes and contract]
  A -- "who, and may they use this feature?" --> S[Access service: all rules]
  O[Other modules] --> S
  S --> R[Access store: only SQL]
  R --> D[(Database: entities)]
  S --> Y[Activity service]
  S -- job --> M[Mail server]
```

| Layer | Does | Does not |
|---|---|---|
| Route | Checks the request against the contract, asks for the permission, calls one function of the service | Decide a business rule |
| Service | Decides every rule, opens the transaction, writes the activity entry | Contain SQL |
| Store | Reads and writes rows | Decide anything |
| Database | Keeps rows | Decide anything |

### What other modules may call

| Function | Gives | First used by |
|---|---|---|
| `check(request, feature, project)` | Who is asking and in which role, or 401, 403, 404. The API frame calls it for every route except `everyone` | Every route |
| `addProjectAdmin(transaction, project, person)` | The creator becomes project admin. Only while nobody else has a role in the project | `01_project` |
| `mayHaveCustomer({ person, organization, project })` | No, with the name of the own company, when a person of a customer chooses another one. No, with the number of people concerned, while users of another customer have a role in the project, also invited and inactive ones | `01_project` |
| `mayUse(user, feature, project)` | Yes or no, for a button or a part of a page. Without a project, a role in any project counts | `01_project`, to create a project |
| `organizationNamed(transaction, name)` | The organization with this name. Creates it when it is new; capital letters and extra spaces make no difference | `01_project`, for the customer; in RAM the import |
| `namesWith(feature, project)` | The names of those who have the feature because of a role in this project, for "Ask Ravi Menon" | `09_discovery` |
| `roleWith(user, feature, project)` | The role that allows it now, for the activity entry, or nothing. For the check inside a change, because `check` ran before the content arrived | `01_project` |
| `declareFeatures(features)` | Makes the features of a module known at start, with their first roles | Every module |
| `projectsOf(user, feature)` | `all`, or the ids of the projects in which the user has this feature, for lists and selectors. The same answer as `check` gives for each of them. Access has no list of projects itself | `01_project` |
| `ownerId()`, `nameOfUser(id)`, `nameOfOrganization(id)` | The organization that owns the platform, and the current name for an id | `01_project` |
| `reviewRoles(user, project)` | The reviewer roles, to decide on a chunk or a gate | `10_review`, `15_quality` |
| `namesWithRole(role, project)` | The names of those who have this role in the project, for "Product owner (Ravi Menon)" | `10_review` |
| `reviewerRoles` | The ten reviewer roles with their names, also when nobody has one | `10_review` |
| `seesCost(user, project)`, with story 40 | Yes for the own organization in its projects, and for platform admins | `06_usage` |

Access must know the title and the customer of a project, but it keeps no copy. At start it receives three functions: two find a project, by its code and by its id, and one gives the ids of the projects of a customer. An initiator has no role in a project, so `projectsOf` needs the last one. In SIA the project module offers it, in RAM the import. So neither module depends on the other in a circle.

A fourth function says whether Project setup is for a person. It is `can.setup` in the own account, from which SIA makes the menu and chooses the first page. In RAM it is always no.

## Data

```mermaid
erDiagram
  organization ||--o{ user : employs
  user ||--o{ user_role_map : has
  role ||--o{ user_role_map : "is given in"
  project |o--o{ user_role_map : "counts in"
  role ||--o{ role_feature_map : allows
  feature ||--o{ role_feature_map : "is allowed by"
  user ||--o{ user_session : "is signed in with"
  user ||--o{ user_token : "gets a link with"
```

The lines show meaning. They are not foreign keys. `project` belongs to `01_project`.

| Entity | One row is | Worth knowing |
|---|---|---|
| `organization` | The organization that owns the platform, or a customer | `onboarded_at` is used only in SIA |
| `user` | A person with an account | Status is not stored, see below |
| `role` | One of the 14 roles | `scope` says where it counts: platform, organization or project |
| `feature` | Something a person can be allowed to do: `user.invite`, `run.publish` | Each module makes its features known at start |
| `role_feature_map` | One role may use one feature | Data, so a platform admin can change it |
| `user_role_map` | One user has one role, in one project or for all | One row for each combination. Taking a role away switches it off |
| `user_session` | One signed-in browser | Only the hash of the token |
| `user_token` | One link that works once | To sign up, or to choose a new password. Only the hash |
| `sign_in_attempt` | Wrong passwords for one email | Also for an email that no user has, so it cannot be a column of `user` |

**Every table has** `org_id`, `is_active`, `created_at`, `created_by`, `changed_at` and `changed_by`. The service fills them in one place, so no function can forget them. `created_by` is empty when the application itself did it, for example at start.

**What `org_id` means:** the organization a row belongs to. For users and everything of a user it is their employer. For roles, features and attempts it is the owner of the platform.

**Status of a user** follows from two columns, so it can never contradict them:

| `is_active` | `password_hash` | Status |
|---|---|---|
| 0 | any | Inactive |
| 1 | empty | Invited |
| 1 | filled | Active |

**The initiator is a role like the others,** a row in `user_role_map`, and not also a column of `organization`. A fact kept twice can disagree.

**Personal data (S04-9):** name, email, organization, last sign-in, who invited whom. Wrong attempts are kept under a hash of the email, count for one hour, and are removed in the next night. Network addresses are not stored. The first answer to an invitation, with name and email, is kept with its request key for 24 hours (S03-5), and so also in backups of that time.

### What the database still checks

Only what describes a single value or makes a row findable: the type, not empty, 0 or 1, one of a few fixed words, and unique codes, emails and pairs. A unique index is no business rule in the wrong place: it gives fast search, and one email can never lead to two accounts.

### How data stays right without rules in the database

- **All changes go through the service.** No other module and no script writes to these tables (AD-2).
- **Read, decide and write are one transaction.** One process writes, and changes run one after the other. So what the service read, for example "there is a second project admin", is still true when it saves.
- **The service checks every id** before it saves it.
- **Nothing is deleted** except ended sessions, old attempts and used links. So no row can lose what it points to.
- **A check every night** looks for active rows that point to nothing, and writes table, column and number of rows to the server log. It repairs nothing by itself.
- **Every rule has a test** that sends the forbidden request to the API, and looks into the database afterwards.

What this costs: somebody who changes the database file by hand is stopped by nothing. The same is true for the activity log: only the service protects its entries. Access to the server is therefore limited to those who run it.

## How each rule is kept

All rules are in the service. The last column names the function that decides.

| Rule | How | Where |
|---|---|---|
| 01 Two applications | Two databases; the cookies have different names | Installation |
| 02 One account for each email | Compared and stored in lower case. Only plain Latin letters, because others can look the same. Also a unique index | `inviteUser`, `updateUser` |
| 03 One organization | No request changes it | Contract |
| 04 Projects of a customer | Organization of the user and customer of the project are compared, also when the customer changes | `saveUserRoles`, `inviteUser`, `mayHaveCustomer` |
| 05 Roles for each project | Exactly one of team member and project admin, and any number of reviewer roles | `saveUserRoles`, `inviteUser` |
| 06 Platform admin | Only for the own organization | `setPlatformAdmin` |
| 07 Decisions need the reviewer role | These features are locked and belong only to reviewer roles | `check`, `saveRoleFeatures` |
| 08 Not for oneself | Refused for the own account. Creating a project is the one exception | Every change of a user |
| 09 Last project admin | Counted among the other active ones, in the same transaction | `saveUserRoles` |
| 10 Works at once | Roles and features are read with every request, not kept in the session | `check` |
| 11 Tokens and cost | Role and own organization | `seesCost` |
| 12 Who invites | Every project in the request is checked. Signing up needs the link of an invitation | `inviteUser`, `signUp` |
| 13 Link | [Links](#links) | `sendLink`, `signUp`, `resetPassword` |
| 14 User already known | Role in the same transaction, email without a link | `inviteUser` |
| 15 Email not sent | The invitation is saved before the email is tried | `inviteUser` |
| 16 Password | Length in the contract; a list of common ones comes with the application | `signUp`, `resetPassword`, `changePassword` |
| 17 Only the user sets it | No request of an admin has a field for it | Contract |
| 18 Wrong attempts | [Signing in](#signing-in) | `signIn`, `changePassword` |
| 19 Same answer | [Signing in](#signing-in) | `signIn`, `forgotPassword` |
| 20 Session | [Sessions](#sessions) | `check` |
| 21 Deactivate | Account, sessions and links in one transaction. Roles are not touched | `deactivateUser`, `activateUser` |
| 22 Deactivating comes first | Not stopped by rule 09. The answer names the projects without an admin | `deactivateUser` |
| 23 Accounts stay | There is no request to delete one. Only a command removes the email, of an inactive user | [Commands](#the-first-person) |
| 24 Initiator | Active, of this organization, one for each | `nameInitiator` |
| 25 What an initiator may do | The projects of the organization, every role except platform admin | `check`, `saveUserRoles` |
| 26 Another initiator | One transaction, with an entry for each of the two | `nameInitiator` |
| 27 End of onboarding | Only with an active initiator. The role ends with it, and it cannot be reopened | `finishOnboarding` |
| 28 First person | [The first person](#the-first-person) | Command |

## Details worth fixing now

### Checking a request

A route names a **feature**, not roles. Which roles have the feature is data.

1. The cookie leads to a session, the session to an active user. Otherwise 401.
2. The roles of the user that count here are collected: platform roles everywhere, organization roles in the projects of that organization, project roles in their project. No such role, or no such project: 404 for both, so nobody learns which projects exist.
3. One of these roles must have the feature. Otherwise 403 names the roles of a project that have it and who can help. If no role of a project has it, it names the initiator or the platform admin.
4. The role that allowed it goes into the activity entry (RULE-ACT-04). If several do, the first in `sort_order`: reviewer roles, project admin, platform admin, initiator, team member.

- A feature that everyone in a project has, such as saving a draft, belongs to every project role. So a business analyst who saves a draft is named as business analyst.
- On a route without a project, a role in any project counts. If the request then names projects, for example an invitation, the service checks each of them again and finds the role for each entry.
- A request that changes something must come from the application's own address, signing in included.
- A route without `x-feature` stops the server (S05-1). Two words are allowed instead: `everyone` for the pages before sign-in, `signed_in` for the own account. An entry about the own account names "Own account" as role.

### Roles and features

The features of this capability, as they are after installation. Other modules add theirs.

| Feature | Project admin | Platform admin | Initiator | Locked |
|---|---|---|---|---|
| `user.read` | Yes | Yes | Yes | |
| `user.invite`, `user.send_link` | Yes | Yes | Yes | Rule 12 |
| `user.assign_role` | Yes | Yes | Yes | Whoever has it can give every other role of a project |
| `user.read_history` | Yes | Yes | | |
| `user.update` | | Yes | | |
| `user.activate`, `user.deactivate` | | Yes | | Rule 21 |
| `user.assign_platform_admin` | | Yes | | Rule 06 |
| `role.change_features` | | Yes | | Nobody can lock everyone out |
| `organization.read` | | Yes | Yes | |
| `organization.create`, `organization.update` | | Yes | | |
| `organization.name_initiator` | Yes | Yes | | Rule 26 |
| `organization.finish_onboarding` | | Yes | Yes | Rule 27 |

- **A locked feature** has its roles from a business rule. `saveRoleFeatures` refuses to add or remove it. The decisions on chunks and gates are locked in the same way (rule 07).
- **New features** come with an update. At start they are added once with their usual roles. What an admin changed later is never set back. A feature that no longer exists is switched off. The code of a feature never changes: with another code it would be a new feature with its first roles. Each start that changes something writes one activity entry. For a locked feature, each start also sets the roles back to those of the business rule. Before the own organization exists, nothing is written: there is no user yet, and the command for the first person saves roles and features together with the organization.
- An organization that is switched off is not looked at in `check`, because no request can switch one off. A story that adds this also ends the access of its users.
- Roles themselves are fixed. New roles are not in the MVP.

### Roles

- "Save roles" is one button for several projects, so `saveUserRoles` assigns and removes in one request and one transaction. Either all of it is saved or nothing.
- Projects that the reader does not manage are neither shown nor changed.
- One activity entry is written for each project whose roles changed, with the roles before and after.
- When a user who works in several projects accepts the invitation, each of these projects gets the entry.

### Signing in

- Passwords are hashed with `scrypt`, N = 65,536, r = 8, p = 2. One hash took 0.3 seconds and 64 MB on the development computer. At most two run at a time and 20 wait; others get 503.
- The count and the account are read again after the hash. So many attempts at the same time get no more than 5 tries, and a password that was changed meanwhile does not count any more. During the wait the right password is refused too.
- At most 60 sign-ins a minute come from one network. The addresses are kept only in memory. For IPv6 only the beginning of the address counts (48 bits), because one computer has countless addresses.
- One network has at most 8 hashes running or waiting, more get 429. The next hash goes to the network with the fewest running. So one that tries many passwords cannot keep the others outside.
- Behind a web server the setting `WEB_SERVER` is needed, see the [README of the code](../../../03_coding/README.md#settings).
- Before the first person there is no organization to which the count could belong, so wrong attempts are not counted.
- For an unknown email SIA calculates a hash as well, so the time of the answer tells nothing.
- **Unknown emails also have to wait after 5 attempts.** Otherwise the wait itself would show who has an account. Only the wait of a real account has an activity entry.
- That an account is inactive is said only after the right password.
- A wrong attempt counts for one hour. With a longer time somebody could enter a few wrong passwords, and see later whether the person has signed in between.
- A successful sign-in, or a new password chosen with a link, sets the count to zero. The current password on "Your account" counts as an attempt too.
- **Common passwords:** a list of 29,940 passwords with 12 or more characters, from the first million of the public list Pwdb in [SecLists](https://github.com/danielmiessler/SecLists) (MIT licence, delivered with the list). Capital letters make no difference. The application has only the beginning of a hash of each, so nobody has to read what others chose. A command makes the list again from a newer version.
- A password is compared in one form of its letters, because the same ü can be typed in two ways.
- "I forgot my password" answers before it looks for the account. At most 3 links in an hour go to one email. The entry says "SIA, by itself", because nobody is signed in.

### Sessions

- The cookie holds 32 random bytes. It is `HttpOnly`, `Secure` and `SameSite=Lax`.
- The server takes only a cookie with exactly this name, and only if it is there once. The browser accepts a name with an invisible character in front, such as a no-break space, also from another host name.
- It is called `__Host-sia_session`, in RAM `__Host-ram_session`. Browsers then refuse one that another host name sets for all names of the domain. Without this, a page of `ram.example.com` could give a person the session of somebody else in `sia.example.com`. Tried in Edge and Chrome on 28 December 2026, also without HTTPS on `http://sia.localhost`.
- A session ends 1 hour after its last use and 8 hours after its start. The service compares both times with every request.
- The time of last use is written at most once a minute.
- A page that asks again by itself says so with the header `Unattended: 1`. Such a request does not keep the session alive.
- A sign-in always makes a new session, and ends the one that this browser had. It changes nothing in other browsers.
- An open tab still belongs to the person who was signed in before. So each request names that person with the header `Page-Person`. When it is somebody else, the server answers 409 `other_person` before it looks at roles or content, also for signing out and in. The answer does not say who is signed in. The page then takes everything away that it shows, and offers to load again. It also asks when its tab becomes visible, with `Unattended: 1`.
- Signing out names what is not saved. Only when the session has ended is this text deleted from the browser. The other tabs of this person are covered then, because they could store it again. A session that ended by itself covers nothing, so typed text stays.
- Ended sessions and attempts older than an hour are removed at each start and every night, links 30 days after they were used or have ended.
- After 401 the page shows "Sign in again" on top. The email is known to the page and only the password is asked, so typed text stays with the person it belongs to (AD-12).
- Before sign-in the server sends only the small script of the sign-in pages (AD-3).
- After "Sign in again" the page repeats the request that was refused, so nobody has to save twice. With "Cancel" the page stays as it is.
- Signing out loads the application anew, so nothing of the person stays in the page.
- After signing in, the page opens that the address names. After a link the first page opens, and the link is no longer in the address.
- Until SIA can send emails, "I forgot my password" says so and whom to ask.
- **SIA and RAM on one computer need two host names**, for example `sia.` and `ram.`. Browsers do not separate cookies by port, so with one name each server would receive the cookie of the other.

### Links

```mermaid
sequenceDiagram
  participant A as Admin
  participant S as SIA
  participant M as Mail server
  participant P as Person
  A->>S: inviteUser
  S->>S: save user, roles, token without secret, activity entries
  S-->>A: invited, email on its way
  S->>S: job makes the secret and stores its hash
  S->>M: email with the link
  P->>S: checkToken: what is this link for?
  P->>S: signUp: name and password
  S->>S: use up the token, set the password, sign in
```

- **Signing up is accepting an invitation.** It sets the password and so makes the account active. Without a link there is no way in (RULE-ACC-12).
- The secret stands after `#` in the address. Browsers do not send that part, so it is in no log. Opening the link does not use it up, so a mail filter that looks at links cannot spoil it.
- The secret is made when the email is written and is never stored. **"Copy link" therefore makes a new link** and shows it once. The earlier one ends.
- A user has one open link at most. It works for 72 hours.
- A link that does not work gets one answer, whatever the reason. For an invitation it names who invited, as long as that person is active.
- A new password ends every other link of the user, and every other session. The browser in which it was chosen stays signed in, or is signed in.
- Accepting an invitation writes one entry for each project of the user, or one without a project when there is none.
- While the email is being sent, its link can end or be used. The job then leaves the link as it is, which is no error. Otherwise it would send a second email.
- After three failed attempts the email is "failed", and the page offers "Copy link" and "Send again". Without a mail server this is so from the start.

**Who may copy a link.** Whoever has a link can choose the password of that user. So copying is allowed to:

| Link | Who may copy |
|---|---|
| Invitation | An admin or initiator who manages every project in which the user has a role; a platform admin |
| New password | A platform admin only. Others send it by email |

### Activating and deactivating

- `deactivateUser` switches the account off and ends all its sessions and links. Roles and password stay.
- `activateUser` switches it on again. A user who had signed up can sign in with the same password. One who had not needs a new link.
- Nobody does either to their own account.

### Customer of a project

Users of a customer have roles only in projects of that customer (RULE-ACC-04). This has two effects on `01_project`:

- While users of the current customer have a role in a project, its customer cannot be changed. `01_project` asks `mayHaveCustomer` before it saves, in the same transaction. The message says how many people are concerned.
- A project admin from a customer can create projects only for their own organization.
- A project admin from the own organization can also name a new customer. It becomes an organization whose onboarding is open.

### Correcting name and email

- The person can correct the name when accepting the invitation. Later a platform admin can, with `updateUser`.
- **The email can be corrected only until the person has signed up.** Whoever could change it later could send themselves a link for a new password and take over the account. For a wrong email after that, the account is deactivated and the person invited again.

### The first person

A command on the server creates the own organization and the first platform admin, and prints the link once. The same command helps when nobody can sign in as platform admin any more. Each use has an activity entry "SIA, by itself" with the reason.

- It works only while SIA is stopped, and shows the link only in the console. The link opens `/link#/welcome/` or `/link#/reset/`, followed by the secret.
- While somebody is platform admin, another person needs a reason. Inactive accounts and people of customers are refused.
- The name of the own organization comes from the setting `OWN_COMPANY`. When it later names another one, SIA does not start.

A second command removes the email address of an inactive account, when a person asks for it (RULE-ACC-23).

## What could be misused

| Misuse | Prevented by |
|---|---|
| Trying passwords | 5 attempts for each email, a slow hash, and at most 60 sign-in requests in a minute from one network address |
| Keeping others from signing in with many attempts | One network gets only a part of the places for hashes. Many networks together can still fill them. Whoever is signed in works on. Accepted |
| Locking someone out on purpose with wrong passwords | Possible for 15 minutes. A link for a new password ends it. Sessions that are open go on. Accepted |
| Finding out who has an account | Same text, same time, same wait. An admin who invites can learn that an email belongs to another customer: the refusal says only "cannot get a role in this project". Accepted |
| Taking over an account by copying a link or changing the email | [Who may copy](#links), and [no change of email after signing up](#correcting-name-and-email). Every link has an entry |
| An admin gives themselves a role | Refused, also for platform admins |
| A platform admin gives a role more than a business rule allows | Locked features |
| An initiator reaches another organization | Project and organization are checked for each project in the request |
| A project admin sees the roles a user has elsewhere | Only projects that the reader manages are in the answer |
| A request sent from another website | `SameSite=Lax`, and the address of origin is checked |
| Working in the name of somebody who signed in in another tab | Each request names the person of its page, and the server refuses when they differ. Tabs that are next to each other stay visible until the next request |
| A stolen session | Ends after 1 hour without use. "Sign out everywhere else" and a new password end it at once |
| A stolen copy of the database | Passwords, links and sessions are stored only as hashes. It signs nobody in |
| Using a role between losing it and the next sign-in | There is no such time: every request reads the role |

## What still has to change elsewhere

Standards, architecture and the designs of `01_project`, `02_run` and `03_activity-log` follow the new rules since 28 December 2026, and so do the checks of the code and the tables that were built before.

| Where | Change | When |
|---|---|---|
| BRD and mockup of user access | "Inactive", "Activate" and "Deactivate" instead of "Blocked", "Block" and "Unblock" | Before the pages of step 2 |
| BRD and mockup of user access | A rule and a page for changing the features of a role. Today the BRD excludes "roles that an admin defines" | After step 2 |

## Order of building

1. Basic part, before any other page: tables, roles and features, `check`, first person, signing in and out, signing up with a link, sessions, own account. SIA. Its stories are in the [coding lane](../../../03_coding/stories.md#user-access-basic-part).
2. Users and roles, invitation with "Copy link", changing roles, activating and deactivating.
3. Email: invitation, forgotten password, link for a new password.
4. New organizations: initiator and onboarding.
5. History of access.
6. The same parts in RAM, with the customer in the project list. Its beginning, signing in, own account and first person, comes with story 42, see the [dashboard design](../../07_dashboard/01_solution/solution.md#signing-in-to-ram). The rest also decides what happens to roles in RAM when a project gets another customer.

Changing the features of a role comes after step 2, when its rule and its page are written. Until then every installation has the features above.

After step 1, `01_project` can start.

**Tried on 28 December 2026** with Node.js 26.15.1: all nine tables have the common columns, no trigger and no foreign key. All examples fit the contract. Every feature of the contract belongs to a role. Finding the session and the permission takes 0.03 ms, with 500 users who each have two roles in 50 projects.

## Decisions

Made by Rajesh Verma on 26 December 2026.

| Decision | Described in |
|---|---|
| The customer of a project cannot change while people of that customer have a role in it | [Customer of a project](#customer-of-a-project) |
| Only a platform admin may copy a link for a new password. An invitation may be copied by whoever manages all projects of the user | [Links](#links) |
| A person can correct their name when accepting the invitation. For a wrong email after signing up, the account is deactivated and the person invited again | [Correcting name and email](#correcting-name-and-email) |
| The command for the first person may also be used when no platform admin is left | [The first person](#the-first-person) |

On 27 December 2026:

| Decision | Described in |
|---|---|
| An organization must have an active initiator, its primary contact, before its onboarding can be finished. Onboarding cannot be started again | [How each rule is kept](#how-each-rule-is-kept), rule 27 |

On 28 December 2026:

| Decision | Described in |
|---|---|
| The database holds entities only: no triggers, no foreign keys, no cascades, in no capability. Every business table has `org_id`, `is_active` and audit columns | [Data](#data) |
| Entities organization, user, role, feature, role_feature_map, user_role_map and user_session | [Data](#data) |
| Signing up is only possible with an invitation | [Links](#links) |
| The cookie has the beginning `__Host-` | [Sessions](#sessions) |
| An entry about the own account names "Own account" as role | [Checking a request](#checking-a-request) |
| A platform admin may change what a role may do, except locked features. Rule and page come after step 2 | [Roles and features](#roles-and-features) |
| `projectsOf` and `roleWith`, and the third function that access receives at start. With story 16 of `01_project` | [What other modules may call](#what-other-modules-may-call) |
| `can.setup` in the own account, for the menu and the first page. With story 17 of `01_project` | [What other modules may call](#what-other-modules-may-call) |
| The header `Page-Person`, and what signing out does with text that is not saved. With story 18 of `01_project` | [Sessions](#sessions) |
| Pages, API and tables say "Inactive", "Activate" and "Deactivate" | [Data](#data) |
| A platform admin may correct the name of a user, and the email until the person has signed up | [Correcting name and email](#correcting-name-and-email) |

Changed on 30 December 2026 with the design of `06_usage`: when `seesCost` and the beginning of step 6 are built.

## Open questions

None.

## Approval

| Role | Name | Decision | Date |
|---|---|---|---|
| Owner of the MVP scope | Rajesh Verma | Approved | 28 Dec 2026 |
