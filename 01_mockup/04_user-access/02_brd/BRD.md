---
title: "User access BRD"
template: brd
capability: 04_user-access
status: final
created: 2026-12-26
updated: 2026-12-26
sources:
  - ../01_ux/EXPERIENCE.md
  - ../../00_foundation/EXPERIENCE.md
  - ../../01_project/02_brd/BRD.md
  - ../../02_run/02_brd/BRD.md
  - ../../../docs/feature-list.md
  - ../../../02_design/00_foundation/03_standards/05-security.md
---

# User access BRD

## Table of Contents

- [Summary](#summary): what changes and why
- [Objectives](#objectives)
- [Stakeholders](#stakeholders)
- [Scope](#scope): in, out and later
- [Problems and process](#problems-and-process)
- [Business requirements](#business-requirements): BR-ACC-01 to BR-ACC-15
- [Business rules](#business-rules): RULE-ACC-01 to RULE-ACC-28, and the account statuses
- [Information the business needs](#information-the-business-needs)
- [Constraints and assumptions](#constraints-and-assumptions)
- [Cost and benefit](#cost-and-benefit)
- [Traceability](#traceability)
- [Open questions](#open-questions)
- [Approval](#approval)

## Summary

SIA and RAM hold the work of several customers, and decisions that people must be able to rely on. Both need to know who a person is, which projects they may open and what they may decide there. A person is invited by email, chooses their own password and gets roles for each project. A new company names an initiator, who brings in its people.

This document says what the business needs. What people see is in the [user access UX](../01_ux/EXPERIENCE.md). How it is built is decided in `02_design/04_user-access/`.

It applies to SIA and to RAM. Each application has its own accounts and roles.

Approved on 26 December 2026.

## Objectives

| No. | Objective | Measure |
|---|---|---|
| 1 | People see only what is meant for them | A person without a role in a project cannot find or open anything of it |
| 2 | Decisions are made by the right people | Every review and every go or no-go carries a person who had the needed role at that moment |
| 3 | A new person starts without help from a technician | From the invitation to the open project, the person needs only the link in the email |
| 4 | A new company brings in its own people | After the initiator is named, no platform admin is needed to invite anyone |
| 5 | Access ends at once when it should | After a block or a removed role, the next action of the person is refused |

## Stakeholders

| Who | Interest | Part |
|---|---|---|
| Rajesh Verma | Owner of the MVP scope | Approves this document |
| Platform admin | No access without a reason, in any project | Names initiators and platform admins, blocks accounts |
| Project admin | The right people in the project, quickly | Invites people and gives roles in the project |
| Initiator: the primary contact of a new company | The company can start | Invites the people of the company until it is onboarded |
| Team member, reviewer | Reaches their work, with little effort | Signs in, chooses a password |
| Sponsor, product owner | Their decision counts, and nobody else can make it | Decide go or no-go in RAM |
| Customer | Other customers never see its work | Its people get roles only in its own projects |

## Scope

| In | Out, and where it belongs |
|---|---|
| Invitation, sign-in, session, new password | Company sign-in (ACC-03): later |
| Roles for each project, platform admin, initiator | What a reviewer does with a chunk: `10_review`. Go and no-go: `15_quality` |
| Blocking accounts, and ending access to a project | The page with all activity: `03_activity-log` |
| Who may see tokens and cost | Showing them: `06_usage` |

Not in the MVP: registering without an invitation, a second step at sign-in such as a code on the phone, one account for both applications, and roles that an admin defines.

## Problems and process

| Problem | How sdlcpipe solves it |
|---|---|
| Anyone who knows the address could read a customer's work | Every page of the application needs a sign-in, and every project needs a role |
| Several customers share one platform | A person belongs to one company and gets roles only in its projects. People of the platform's own company can get roles in all |
| A hidden button gives no protection | The server checks the role for every action |
| Passwords known to an admin could be used in someone else's name | Only the person ever knows their password |
| Bringing in the people of a new company takes one platform admin a lot of time | The company's initiator invites them |
| It is not clear who allowed what | Every change of access is recorded with the person who made it |

One person of a new company is enough to start.

```mermaid
flowchart LR
  A[Platform admin invites the company's contact] --> B[Contact accepts and becomes initiator]
  B --> C[Initiator invites the people and gives roles]
  C --> D[Each person chooses a password]
  D --> E[Person works in their projects]
  C --> F{All important people in?}
  F -- not yet --> C
  F -- yes --> G[Onboarding is finished] --> H[Project admins invite from now on]
```

## Business requirements

Priority: **Must** means the platform cannot be opened to more than one person without it.

| Id | Requirement | Owner | Source | Priority | How it is verified |
|---|---|---|---|---|---|
| BR-ACC-01 | **Only known people:** nobody sees anything of SIA or RAM without an account | Platform admin | ACC-05 | Must | Without a sign-in, every address gives the sign-in page or a refusal |
| BR-ACC-02 | **Only own projects:** a person sees and finds only projects in which they have a role. A platform admin sees all | Platform admin | ACC-01 | Must | For a project without a role, lists, search, exports and direct links show nothing |
| BR-ACC-03 | **Actions need a role:** each action is allowed only to the roles named for it | Platform admin | ACC-01 | Must | For every action, each role that may not do it is refused, also when the page is bypassed |
| BR-ACC-04 | **Reviewer roles:** a person can review as one or more of ten roles, for each project | Project admin | ACC-02 | Must | A review is accepted only from a person with a reviewer role in that project. When it is not the role that has to decide, the person who decided has to be named too, and both names are shown ([RULE-REV-07](../../10_review/02_brd/BRD.md#business-rules)) |
| BR-ACC-05 | **Go and no-go:** only a sponsor or product owner of the project decides | Sponsor | ACC-02 | Must | An admin without one of these roles is refused |
| BR-ACC-06 | **Invitation:** an admin brings in a person with only email, name, company and role | Project admin | ACC-05 | Must | An invited person reaches the project with the link alone, and nothing outside their roles |
| BR-ACC-07 | **Without email too:** a person can be invited when no email can be sent | Platform admin | ACC-05 | Must | With no mail server, the admin copies the link, and the person can use it |
| BR-ACC-08 | **Own password:** only the person knows it, and can replace it without help | Platform admin | ACC-05 | Must | No page, email, record or export contains a password. A forgotten one is replaced with a link |
| BR-ACC-09 | **Hard to guess:** trying many passwords leads nowhere, and nobody learns who has an account | Platform admin | ACC-05 | Must | After 5 wrong attempts even the right password is refused. Answers for known and unknown emails are the same |
| BR-ACC-10 | **Unattended browser:** a session ends by itself, and typed text is not lost | Platform admin | ACC-05 | Must | After an hour without use the password is asked for, and the text is still there afterwards |
| BR-ACC-11 | **New company:** its initiator brings in all its people | Platform admin | ACC-04 | Must | An initiator invites a project admin of their company. Another company's project and the role platform admin are refused |
| BR-ACC-12 | **Access ends at once:** a block or a removed role works immediately | Platform admin | ACC-01 | Must | While the person is signed in, their next action is refused |
| BR-ACC-13 | **Never without an admin:** the platform can always be managed, and a project normally too | Platform admin | ACC-01 | Must | The last project admin's role cannot be taken away, and no platform admin can remove themselves |
| BR-ACC-14 | **Tokens and cost stay inside:** customers never see them | Platform admin | USE-07 | Must | For a person of another company, no page, export or answer of the server contains them |
| BR-ACC-15 | **Accountability:** it is always known who gave, changed or ended access | Platform admin | ACT-01 | Must | Each such action has an entry with both people, old and new role, project and time |

Everything here is a "Must". If something has to wait, it is BR-ACC-11: until then, a platform admin invites the people of a new company.

## Business rules

Owner: the project admin for rules 05, 12 and 14; the platform admin for the others. Source: the feature list, the UX, the security standard and the decisions of 26 December 2026.

**People and companies**

- **RULE-ACC-01 — Two applications:** SIA and RAM have separate accounts, passwords and roles. A change in one changes nothing in the other.
- **RULE-ACC-02 — One account for each email:** in each application, an email belongs to one account. Capital and small letters make no difference.
- **RULE-ACC-03 — One company:** each person belongs to one company: the platform's own, or a customer named on a project. An invitation never changes the company of an existing account.
- **RULE-ACC-04 — Projects of a customer:** a person of a customer gets roles only in projects of that customer. A person of the own company can get roles in any project.

**Roles**

- **RULE-ACC-05 — Roles for each project:** team member or project admin, and any number of the ten reviewer roles. A role in one project gives nothing in another.
- **RULE-ACC-06 — Platform admin:** for the whole application, and only for people of the own company. Only a platform admin gives or removes it.
- **RULE-ACC-07 — Decisions need the reviewer role:** being an admin is not enough to validate a chunk or to decide go or no-go. Go and no-go need sponsor or product owner.
- **RULE-ACC-08 — Not for oneself:** nobody changes their own roles or blocks their own account. One exception: who creates a project becomes its project admin.
- **RULE-ACC-09 — Last project admin:** the role of the only active project admin of a project cannot be removed. Another person must get the role first.
- **RULE-ACC-10 — Works at once:** a changed role counts from the next action. Reviews and decisions made earlier stay valid.
- **RULE-ACC-11 — Tokens and cost:** shown to people of the own company, in their projects, and to platform admins. Never to others, whatever their role.

**Invitations**

- **RULE-ACC-12 — Who invites:** a project admin for their project, a platform admin for all, an initiator for the projects of their company. Nobody can register without an invitation.
- **RULE-ACC-13 — Link:** works once, for 72 hours. A new link ends the earlier one.
- **RULE-ACC-14 — Person already known:** the new role counts at once, and the person gets an email. The password stays.
- **RULE-ACC-15 — Email not sent:** the invitation is kept, and the admin can copy the link.

**Passwords and sign-in**

- **RULE-ACC-16 — Password:** at least 12 characters and not a common one. No other rules, and no forced change after some time.
- **RULE-ACC-17 — Only the person sets it:** an admin can send a link for a new password, and never sees or chooses one.
- **RULE-ACC-18 — Wrong attempts:** after 5, the account waits 15 minutes. A new password chosen with a link ends the wait.
- **RULE-ACC-19 — Same answer:** a wrong sign-in and "I forgot my password" never tell whether an account exists.
- **RULE-ACC-20 — Session:** ends after 1 hour without use, and after 8 hours in any case. A new password ends all other sessions of the person.

**Blocking**

- **RULE-ACC-21 — Block:** only a platform admin blocks and unblocks. All sessions end, and links already sent stop working. The roles are kept for unblocking.
- **RULE-ACC-22 — Block comes first:** blocking is possible at any time, also for the only project admin of a project. The platform admin is told which projects are then without one. Work there goes on: a platform admin can do everything a project admin does.
- **RULE-ACC-23 — Accounts stay:** an account is never deleted, so that earlier decisions keep their person. If a person asks for their personal data to be removed, the account is blocked and the email address removed. The name stays on reviews, decisions and in the activity log. The compliance owner confirms that this is legally enough.

**New company**

- **RULE-ACC-24 — Initiator:** one for each company that is not onboarded, in SIA only. The person has an active account and belongs to the company.
- **RULE-ACC-25 — What an initiator may do:** invite people of their company, and give any role except platform admin in the company's projects. The initiator role alone does not open a project.
- **RULE-ACC-26 — Another initiator:** a platform admin, or a project admin of one of the company's projects, can name another person until onboarding ends. The earlier initiator loses the role.
- **RULE-ACC-27 — End of onboarding:** the initiator or a platform admin finishes it. This needs an initiator: a company whose contact has not accepted, or was blocked, names another person first. The initiator role ends. Nobody loses another role.
- **RULE-ACC-28 — First person:** the installation gives one link, shown once, for the first platform admin.

### Account statuses

| From | Action | By | To | What it means |
|---|---|---|---|---|
| – | Invite | Project admin, platform admin or initiator | Invited | Roles are set, but the person cannot sign in yet |
| Invited | Choose a password with the link | The person | Active | The person can sign in |
| Invited | The link expires | – | Invited | The person needs a new link |
| Invited or Active | Block | Platform admin | Blocked | No sign-in. Roles are kept |
| Blocked | Unblock | Platform admin | As before the block | An invited person needs a new link |

Waiting after wrong attempts is not a status. It ends by itself.

### Examples

SOFTSMITH is the platform's own company. AISMITH is a customer, with the project SDC.

| Situation | Result |
|---|---|
| A project admin of SDC invites a person of AISMITH as team member and sponsor | The person sees only SDC, and no tokens or cost |
| The same person is invited to a project of RV Tech | Refused: the person belongs to another customer |
| A person of SOFTSMITH is team member in SIARAM and project admin in SDC | They invite people in SDC, and cannot in SIARAM |
| A platform admin without a reviewer role wants to decide "go" in RAM | Refused. Another platform admin or a project admin must first give them the role |
| The only project admin of SDC leaves the company | The account is blocked at once. The platform admin sees that SDC has no active project admin, and names one |
| A person is blocked in SIA | They can still sign in to RAM until they are blocked there too |

## Information the business needs

| Information | Needed for | Kept |
|---|---|---|
| Name, email, company | Knowing who a person is, sending links | With the account |
| Password | Sign-in | Only in a form that cannot be read back |
| Roles for each project, platform admin | What the person may do | With the account, until changed |
| Status, last sign-in, invited by whom and until when | Finding accounts that are not used or not accepted | With the account |
| Company, its initiator, onboarded or not | Bringing in a new company | With the company |
| Invitations, changes of roles, blocks, change of initiator, waits after wrong attempts | Accountability | In the activity log |

**Personal data:** name, email, company, last sign-in and the person's actions. They are used only for access and accountability. Admins see them for the people they manage. Names also appear on reviews and decisions, for everyone who may read these.

## Constraints and assumptions

- Accounts are in the SQLite database on the server, one for SIA and one for RAM.
- Roles in RAM do not follow from roles in SIA. A person who needs both is invited twice.
- A mail server is set at installation. sdlcpipe works without one.
- A customer with its own installation has its own accounts there.
- An invitation email contains the names of the application, the project and the person who invited, and no content of the project.

## Cost and benefit

No cost has been estimated. The expected benefit is that several customers can use one platform without seeing each other's work, and that every decision has a person who was allowed to make it.

## Traceability

The design lane fills in the design column. The test and ticket columns follow with the coding lane.

| Requirement | Rules | Feature | UX | Design | Test | Ticket |
|---|---|---|---|---|---|---|
| BR-ACC-01 | 01, 02, 12, 28 | ACC-05 | [Two applications, two accounts](../01_ux/EXPERIENCE.md#two-applications-two-accounts) | [Checking a request](../../../02_design/04_user-access/01_solution/solution.md#checking-a-request) | | |
| BR-ACC-02 | 03, 04, 05, 25 | ACC-01 | [Roles](../01_ux/EXPERIENCE.md#roles) | [Checking a request](../../../02_design/04_user-access/01_solution/solution.md#checking-a-request) | | |
| BR-ACC-03 | 05, 06, 08 | ACC-01 | [Roles](../01_ux/EXPERIENCE.md#roles) | [Checking a request](../../../02_design/04_user-access/01_solution/solution.md#checking-a-request) | | |
| BR-ACC-04 | 05, 07 | ACC-02 | [Roles](../01_ux/EXPERIENCE.md#roles) | [Checking a request](../../../02_design/04_user-access/01_solution/solution.md#checking-a-request) | | |
| BR-ACC-05 | 07 | ACC-02 | [Roles](../01_ux/EXPERIENCE.md#roles) | [Rules](../../../02_design/04_user-access/01_solution/solution.md#how-each-rule-is-kept) | | |
| BR-ACC-06 | 03, 12, 13, 14 | ACC-05 | [Inviting](../01_ux/EXPERIENCE.md#inviting) | [Links](../../../02_design/04_user-access/01_solution/solution.md#links) | | |
| BR-ACC-07 | 15 | ACC-05 | [Inviting](../01_ux/EXPERIENCE.md#inviting) | [Links](../../../02_design/04_user-access/01_solution/solution.md#links) | | |
| BR-ACC-08 | 16, 17 | ACC-05 | [Signing in](../01_ux/EXPERIENCE.md#signing-in) | [Links](../../../02_design/04_user-access/01_solution/solution.md#links) | | |
| BR-ACC-09 | 18, 19 | ACC-05 | [Signing in](../01_ux/EXPERIENCE.md#signing-in) | [Signing in](../../../02_design/04_user-access/01_solution/solution.md#signing-in) | | |
| BR-ACC-10 | 20 | ACC-05 | [Signing in](../01_ux/EXPERIENCE.md#signing-in) | [Sessions](../../../02_design/04_user-access/01_solution/solution.md#sessions) | | |
| BR-ACC-11 | 04, 24, 25, 26, 27 | ACC-04 | [A new company](../01_ux/EXPERIENCE.md#a-new-company) | [Data](../../../02_design/04_user-access/01_solution/solution.md#data) | | |
| BR-ACC-12 | 10, 21 | ACC-01 | [Changing and removing](../01_ux/EXPERIENCE.md#changing-and-removing) | [Checking a request](../../../02_design/04_user-access/01_solution/solution.md#checking-a-request) | | |
| BR-ACC-13 | 08, 09, 22, 28 | ACC-01 | [Changing and removing](../01_ux/EXPERIENCE.md#changing-and-removing) | [Rules](../../../02_design/04_user-access/01_solution/solution.md#how-each-rule-is-kept) | | |
| BR-ACC-14 | 11 | USE-07 | [Roles](../01_ux/EXPERIENCE.md#roles) | [Parts](../../../02_design/04_user-access/01_solution/solution.md#parts) | [for-projects](../../../03_coding/04_user-access/01_tests/for-projects.test.mjs), [rights](../../../03_coding/06_usage/01_tests/rights.test.mjs), [reader-pages](../../../03_coding/06_usage/01_tests/reader-pages.mjs), [rights in RAM](../../../03_coding/07_dashboard/01_tests/rights.test.mjs) | Stories 40 to 43 |
| BR-ACC-15 | 23 | ACT-01 | [History of access](../01_ux/EXPERIENCE.md#history-of-access) | [Roles](../../../02_design/04_user-access/01_solution/solution.md#roles) | | |

## Open questions

None.

## Approval

| Role | Name | Decision | Date |
|---|---|---|---|
| Owner of the MVP scope | Rajesh Verma | Approved | 26 Dec 2026 |
| Owner of the MVP scope | Rajesh Verma | RULE-ACC-08: the exception for the creator of a project, as decided on 26 December with the design | 28 Dec 2026 |
| Owner of the MVP scope | Rajesh Verma | BR-ACC-04: a reviewer may enter the decision of another role, with the name of who decided | 2 Jan 2027 |
