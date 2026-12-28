---
title: "User access UX"
capability: 04_user-access
status: final
created: 2026-12-26
updated: 2026-12-26
sources:
  - ../../00_foundation/EXPERIENCE.md
  - ../../../docs/feature-list.md
  - ../../../02_design/00_foundation/03_standards/05-security.md
---

# User access UX

How people are invited, sign in, get their roles and lose them, in SIA and in RAM. It covers ACC-01, ACC-02, ACC-04 and ACC-05. Company sign-in (ACC-03) comes later.

The look and shared behaviour come from the [foundation](../../00_foundation/EXPERIENCE.md) and are not repeated here. This file wins over the mockup if they differ.

**See it:** open [SIA](../../00_foundation/mockups/sia/index.html#/access) or [RAM](../../00_foundation/mockups/ram/index.html#/sign-in). The screens are in [mockups/access.js](mockups/access.js) and are the same in both.

## Two applications, two accounts

SIA and RAM each have their own people, passwords and roles. Someone who uses both is invited in both. The sign-in page says so. This ends when company sign-in exists.

| | SIA | RAM |
|---|---|---|
| Who usually needs an account | People who write, review and decide on the work | People who read results and decide go or no-go |
| Place in the navigation | Configuration | About |
| New companies and their initiator | Yes | No. Project admins invite |

## Screens

| Screen | Address | Who | Covers |
|---|---|---|---|
| Sign in | `#/sign-in` | Everyone | ACC-05 |
| Ask for a new password | `#/forgot` | Everyone | ACC-05 |
| Accept an invitation, choose a new password | `#/welcome`, `#/reset` | From a link in an email | ACC-05 |
| Your account | `#/account` | Every signed-in person | ACC-01, ACC-05 |
| People and roles | `#/access` | Admins, initiator | ACC-01, ACC-02, ACC-04 |
| Invite a person | `#/access/invite` | Admins, initiator | ACC-04, ACC-05 |
| One person | `#/access/<person>` | Admins, initiator | ACC-01, ACC-02, ACC-04 |
| What each role may do | `#/access/roles` | Every signed-in person | ACC-01 |

The account button at the right of the top bar opens "Your account" and "Sign out". On a phone it shows only its symbol.

## Roles

| Role | Given for | What it is for |
|---|---|---|
| Team member | One project | Reads everything of the project. In SIA also writes drafts |
| Reviewer roles | One project, in addition to the above | Ten roles, any number for one person. In SIA they validate chunks. In RAM, sponsor and product owner decide go or no-go |
| Project admin | One project | Also sets up the project, handles runs and gives roles |
| Platform admin | The whole application | Also approves projects, changes platform settings, blocks accounts |
| Initiator | One new company, in SIA only | Invites its people until the company is onboarded |

"What each role may do" lists every action. SIA and RAM have different lists.

**Company:** each person belongs to one company, chosen in the invitation. Only people of the platform's own company, and platform admins, see tokens and cost (USE-07).

## Signing in

- Email and password. A wrong entry gives one message, whether the email or the password was wrong, so nobody can find out who has an account.
- After 5 wrong attempts: wait 15 minutes, or set a new password.
- "I forgot my password" always answers the same: if there is an account, a link is on its way.
- A new password has at least 12 characters and is not a common one. No rule asks for special characters. A person can show what they type.
- After sign-in, the page opens that the person wanted to see.

**When the session ends** (after 1 hour without use, or 8 hours), a dialog asks for the password on top of the page. What was typed stays. "Cancel" leaves the page open, so text can be copied.

**Sign out** asks first if something is not saved, names it, and deletes it.

## Inviting

1. Email, name, company, and at least one role.
2. The person gets an email with a link that works once, for 72 hours.
3. They choose a password, can correct their name, and are signed in.

- A person who already has an account gets the new role at once, and an email about it. They keep their password.
- "Send again" makes a new link. The earlier one stops working.
- If the email cannot be sent, the invitation is kept. The admin sees a red notice and can copy the link and give it to the person.

Text of the email:

> **Rajesh V invited you to SIA**
>
> You get access to AI SDLC Pipe Platform as team member and experience designer.
> Choose your password with this link. It works once, until 28 December 2026, 10:00.
> If you did not expect this, do nothing.

## Changing and removing

| Action | Who | What happens |
|---|---|---|
| Change roles | Project admin, in their project; platform admin; initiator, for their company | Works at once, without a new sign-in |
| Take away access to a project | The same. "No access" as role | The account stays |
| Send a password link | The same | The person chooses a new password. An admin never sees or sets one |
| Block account | Platform admin | Signed out at once, cannot sign in. Roles are kept, and "Unblock" brings them back |
| Make or remove platform admin | Platform admin | Only for people of the own company |

- Roles have one "Save roles" button and no revisions. The [history of access](#history-of-access) keeps every change.
- Nobody changes their own roles. This also keeps one platform admin at all times.
- The role of a project's only active project admin cannot be taken away. Blocking the account is still possible at once. The platform admin then sees which projects have no project admin.
- An account is never deleted, because the activity log names the person.

### History of access

The page of each person ends with "History of access": who changed their access, when, and the values before and after. Newest first. Page buttons above and below the list appear when it is longer than one page.

| Reader | What they see |
|---|---|
| Project admin | Changes in their project |
| Platform admin | Changes in all projects, and to the account itself, such as a block |
| Initiator, team member | No history |

- In RAM this is the only place for these entries. They are not on the Activity page, because customers read that one.
- In SIA the same entries are also in Activity, for admins only.
- After "No access", the person is no longer listed for the project admin. A platform admin still finds the person and the full history under "Everyone".

## A new company

1. A platform admin invites the company's primary contact and selects "Make initiator" on their page.
2. The initiator sees only People and roles, and invites the people of the company, with any role except platform admin.
3. The initiator or a platform admin selects "Finish onboarding". The initiator role ends, and the project admins go on.

A company has one initiator. A platform admin or a project admin can name another person at any time before the end of onboarding.

**The very first person** is a platform admin. The installation shows a link for them once.

## States

The bar at the bottom of the mockup switches between them.

| State | What a person sees |
|---|---|
| Wrong password, too many attempts | A red notice above the form. The email stays |
| Link expired | What to do instead: ask for a new invitation, or send a new link |
| Session ended | "Sign in again" on top of the page |
| Email not sent | A red notice on the page of the person, with "Copy link" and "Send again" |
| Empty | "Nobody else yet", with "Invite a person". In the history: "Nothing recorded yet" |
| No permission, as team member | Who can help |
| As initiator | Only People and roles, only the own company |
| Account blocked | After the right password: "Your account is blocked. Ask an admin." Not drawn in the mockup |
| Loading, load error | As in the foundation |

## Key flow: Rajesh brings a designer into the project

1. Rajesh, a project admin, opens People and roles and selects "Invite a person".
2. Rajesh enters Nina's email and name, keeps "Team member" and ticks "Experience designer".
3. Nina opens the link, chooses a password and is in the project.
4. **Key moment:** Nina sees the project and nothing else. No administrator set a password, and nobody had to explain where to go.

If it fails: the link expired. Nina reads whom to ask, and Rajesh selects "Send again".

## Shared parts this capability added

| Part | Where |
|---|---|
| Account button with menu, pages without navigation | `theme/shell.js`, `theme/layout.css` |
| Statuses "Invited" and "Blocked" | `theme/shell.js` |

The pages before sign-in get their own small script, so nothing else of the application is sent before a person has signed in (AD-3 in the [architecture](../../../02_design/00_foundation/01_architecture/architecture.md)).

## Decisions

Made by Rajesh Verma on 26 December 2026.

| Decision | Described in |
|---|---|
| Only a person with the reviewer role sponsor or product owner records go or no-go in RAM. An admin needs one of these roles too | [Roles](#roles) |
| A mail server is set at installation. Without one, an admin copies the link | [Inviting](#inviting) |
| A company is onboarded when its initiator or a platform admin says so | [A new company](#a-new-company) |
| In RAM, admins see changes to people and roles on the page of the person, not in Activity | [History of access](#history-of-access) |
| Everyone in the platform's own company and platform admins see tokens and cost. Customers never do | [Roles](#roles) |

## Open questions

None.
