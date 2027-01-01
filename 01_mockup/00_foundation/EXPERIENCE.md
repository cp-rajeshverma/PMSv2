---
name: SIARAM
status: final
updated: 2027-01-01
sources:
  - ../../docs/feature-list.md
---

# SIARAM experience

How SIA and RAM behave. The look is in [DESIGN.md](DESIGN.md). Both files win over the [SIA mockup](mockups/sia/index.html) and the [RAM mockup](mockups/ram/index.html) if they differ. Ids such as GEN-06 refer to the [feature list](../../docs/feature-list.md).

This file holds what all screens share. The content of each screen is designed in the folder of its capability.

## Foundation

- Two web applications for desktop browsers. They stay usable on a phone for reading and short actions. This was [decided](ux-system-siaram.md#decisions) on 30 December 2026.
- SIA is where work is done. RAM is where it is judged.
- The layout and theme are one package, [theme/](theme/). Each application has its own copy.

### Separation of SIA and RAM

| Rule | What a person sees |
|---|---|
| Each application is deployed alone | It works fully without the other |
| The switch is a link to the other application | It is hidden when the address of the other application is not set. So is every other link to it, such as "Open in RAM" |
| RAM reads only what SIA publishes | Every RAM overview states the run and when SIA published it |
| SIA reads only the go/no-go decisions RAM publishes | A no-go stops the next stage in SIA. See [Go or no-go](#go-or-no-go) |
| RAM never changes SIA's records | RAM has no edit action on a document, run or chunk. It links to SIA instead |
| RAM keeps its own records | Go/no-go decisions and corrective actions are entered in RAM |
| Settings are separate | Dark mode, colour theme or a hidden navigation in one does not change the other |

## Information Architecture

### Frame

Both applications have the same frame (GEN-12):

| Part | SIA | RAM |
|---|---|---|
| Top bar, left | Menu button, application switch | Same |
| Top bar, right | Colour theme, dark mode, account | Search, print, colour theme, dark mode, account |
| Navigation, top | Project selector, approved projects only | Same |
| Navigation, body | Work, Stages, Configuration | Overview, Lifecycle, Evidence, After go-live, About |
| Above the content | Breadcrumb, title, page actions | Same |

### SIA surfaces

| Group | Surface | Capability |
|---|---|---|
| Work | Runs (first page), run page | `02_run` |
| | Section review, with the count of waiting reviews | `10_review` |
| | Activity | `03_activity-log` |
| | Usage (internal roles only) | `06_usage` |
| Stage 0 | Vision canvas | `05_vision` |
| Stage 1 | Expectations, with requirement packs; journeys and screens, with mockups | `09_discovery` |
| Stage 2 | BRD | `11_requirement` |
| Stage 3 | Architecture; principles and patterns; ADRs; standards; solution design; data model; API and event contracts | `12_solution` |
| Stage 4 | Epics and stories | `18_planning` |
| Stage 5 | Stories in build | `19_build` |
| Stage 6 | Tests and defects | `20_testing` |
| Stage 7 | Release checklist | `21_release` |
| Stage 8 | Go-live checklist; change requests | `22_operation` |
| Configuration | Project setup | `01_project` |
| | Model prices (internal roles only) | `06_usage` |
| | Calls by SIA; models and routing; compliance packs; templates | `08_configuration` |
| | Rubrics and metrics | `15_quality`, `16_metrics` |
| | People and roles | `04_user-access` |

Decisions and risks (DEC-04) are recorded in a dialog opened from any stage page. They have no page of their own in SIA.

### RAM surfaces

| Group | Surface | Capability |
|---|---|---|
| | Overview (first page) | `07_dashboard` |
| Lifecycle | One page for each of the nine stages | `07_dashboard` |
| | Build matrix | `19_build` |
| Evidence | Artifacts; repository | `13_artifact` |
| | Reviews and gaps | `14_traceability` |
| | Quality | `15_quality` |
| | Delivery metrics, with corrective actions | `16_metrics` |
| | SIA runs | `07_dashboard` |
| | Decisions and ADRs; risks | `17_decision-risk` |
| | Activity | `03_activity-log` |
| | Usage (internal roles only) | `06_usage` |
| After go-live | Change requests | `22_operation` |
| About | Trend; data and sources | `07_dashboard` |
| | People and roles (admins only) | `04_user-access` |

### Navigation rules

- The stages have the same numbers, names and order in both applications.
- In SIA a stage opens to show its screens. The stage of the current page is open.
- Every page has its own address, so it can be bookmarked and linked. Back and forward work. The address of a page that belongs to a project has its code: `#/projects/SDC/runs/RUN-003`. The mockups leave it out.
- The application switch always reads SIA, then RAM, at the same place in both.
- The project selector lists approved projects only. A project in draft or in review is opened from Project setup in SIA.
- Changing the project opens the first page of that project. With the arrow keys it opens only after Enter.
- A menu entry that a role may not use is hidden. The server also refuses it (ACC-01).
- A dialog never opens another dialog.

### People and first access

- Until a company is onboarded, its primary contact has the **initiator** role. The initiator can onboard any user and any role of that company. Platform admin is not a company role, so an initiator cannot create one.
- If the initiator leaves, a platform admin or a project admin makes another user the initiator.
- Every change of initiator is in the activity log.
- A person is invited by email and signs in with a password, until company sign-in exists.
- A platform admin approves a project.

The screens are designed in [user access](../04_user-access/01_ux/EXPERIENCE.md).

### Open questions in one place

Every document in SIA can have open questions: what is asked, who answers, the answer used for now and what it blocks (TRC-05).

- A question is written once, in its document. SIA publishes it as a record of its own.
- The RAM overview shows the ones that block work soonest, with their number, on one card (DSH-17). "All open questions" opens the full list in Reviews and gaps.
- An answered question leaves the card with the next publish. It stays in the list with its answer.
- A question without an owner or without what it blocks is shown as such. It is never hidden.
- The questions, decisions and risks shown in SIA and RAM belong to the selected project, the application being built. Those about sdlcpipe itself stay in the documents of its own repository.

## Voice and Tone

Plain words for people who may not be technical. No exclamation marks, no apologies.

| Situation | Write | Not |
|---|---|---|
| Button | "Start run" | "Submit" |
| Result of "Start run" | "RUN-004 started. Publish it to show it in RAM." | "Success!" |
| Field error | "Say what the run is for." | "Invalid input" |
| System error | "Runs could not be loaded. The SIA server did not answer. Nothing you saved is lost." | "Error 500" |
| Empty page | "No runs yet. Start a run and say what it is for." | "No data" |
| Missing measure | "Not measured yet" | "0" or "N/A" |

- Name things by what they are: run, chunk, document, revision, stage, gate.
- A button keeps the same words in the page, the dialog and the message that follows.
- Dates read "25 Dec 2026". Times use 24 hours.
- RAM may be shown to customers, so its labels do not name AI tools. The usage page does, because customers never see it. In SIA the check of drafts (GEN-07) is a project setting.

## Status Vocabulary

One list for both applications. A screen does not invent another word.

| Used on | Values |
|---|---|
| Project | Draft, In review, Approved, Archived |
| Person | Invited, Active, Blocked |
| Run | Active, Inactive |
| Chunk | Not started, Draft, In review, Validated, Rework, Needs regeneration |
| Document | Draft, In review, Approved |
| Stage | Not started, In progress, Completed |
| Score | Pass, Conditional, Fail, Not reviewed, No rubric yet, Not applicable |
| Gate | Awaiting decision, Go, No-go |
| Expectation | Draft, To confirm, Confirmed, Declined |
| Requirement | To confirm, Confirmed, Replaced, No longer wanted, Declined |
| Check of a draft | Blocking, Warning, Passed |
| Metric without a value | Not measured yet |
| Usage | Measured, Estimated. Without a price: No price |

Scores can carry two extra tags: "out of date" when the document changed after the score, and "unconfirmed" until a person confirms it.

## Component Patterns

| Component | Behaviour |
|---|---|
| Navigation | The menu button hides or shows it, and the choice is remembered. On a narrow screen it is a drawer that closes on a choice, on Esc or on a tap outside |
| Colour theme | Applies at once and is remembered. Four themes, listed in [DESIGN.md](DESIGN.md#colour-themes) |
| Save pair | See [Save and revisions](#save-and-revisions) |
| Chunk steps | See [The chunk page](#the-chunk-page) |
| Chunk card | Opens the chunk. "Needs regeneration" always comes with its reason on the chunk page |
| Table | Actions sit at the end of the row. The id is the link to the detail |
| Long list | Shown in pages. The page buttons and "Page 1 of 3" are above and below the list. After a page change the focus is on the line that counts the items |
| Stage strip | Opens the stage. Gap scores are listed under it, by pair of stages |
| KPI tile | Shows a figure or says in words why there is none |
| Notice | Stays until the cause is gone or the person chooses to continue. Used for things that need attention |
| Message | Confirms a finished action and disappears after 5 seconds. Never used for errors |
| Dialog | For a short form or a confirmation. Esc and Cancel close it without a change |
| Destructive action | A dialog names the item, says what is lost and what stays. The confirm button repeats the verb: "Delete run" |

### Save and revisions

Every input and draft in SIA ends with the save pair (GEN-06):

| Case | Save (default) | Save as revision (optional) |
|---|---|---|
| Open revision r0.3 | Updates r0.3 | Keeps r0.3, starts r0.4 |
| Locked revision r0.3 (validated, scored or approved) | Starts r0.4 | Starts r0.4 |
| Blocking problem | Off, with the reason beside it | Off |

The line beside the buttons always says which revision will be written. Leaving a page with unsaved changes asks first. After a reload or a closed tab the text comes back.

### Publishing to RAM

Saving never changes RAM. A person selects "Publish" on the page of the active run (RUN-11).

- The dialog says what will be published. Drafts are included and marked as drafts.
- The run page shows when it was last published and how many changes were made since.
- Activating a run does not publish it. RAM keeps showing what was published last.

### The chunk page

Every SIA stage uses the same page for one chunk. A stage changes the content, not the steps.

1. **Prompt.** Shows its size, the suggested model and the compliance packs included (GEN-08, GEN-09). The full prompt can be opened.
2. **Answer.** "Copy and paste" or "SIA asks a model" (GEN-02, GEN-03). The rest of the page is the same for both. An empty answer is refused.
3. **Check.** Blocking problems first, then warnings, then passes (GEN-04). A blocking line says how to fix it.
4. **Questions that came back.** Each has a recommended answer filled in, and "Add my answers and ask again" (GEN-05).
5. **Save pair.**

If the previous chunk is not validated, a notice above the steps says so and offers "Continue anyway" (GEN-11).

See the [chunk page in the SIA mockup](mockups/sia/index.html#/brd/B).

### Go or no-go

The gate shows each criterion with its result and evidence. A person then records "Go" or "No-go" with a reason (QLT-05). Name, role and date are stored. A conditional or failed score does not hide the choice; the dialog states the scores.

What SIA does with the decision (GEN-14):

| Decision in RAM | SIA |
|---|---|
| Go | The next stage is open |
| No-go | Later stages are stopped. The page shows who decided, when and why. Work in the current stage goes on |
| No-go, continued with a caveat | A project admin writes what is still open and why it is safe to continue. Later stages open, and a notice with the caveat stays on them |
| None yet, or RAM is not deployed | Nothing is stopped |
| RAM cannot be reached | The last decision SIA read still counts, shown with its date |

The caveat does not change the no-go. It is stored in SIA with name, role and date, and RAM shows it beside the decision after the next publish. A new no-go needs a new caveat.

See the [stage page in the RAM mockup](mockups/ram/index.html#/stage/2).

## State Patterns

Every screen designed later covers the states that apply to it.

| State | SIA | RAM |
|---|---|---|
| Loading | Grey bars in the shape of the content | Same |
| Empty | What is missing, and the one action that fills it | What is missing, and a link to SIA if its address is set |
| No approved project | The project selector is off. The first page is Project setup for those who may open it. Others read that no project is approved yet | Same, with a link to SIA if its address is set |
| Stopped by a no-go | Page shows the decision, with "Go back to stage 2" and "Continue with a caveat" | – |
| Nothing published | – | "Nothing published yet", with how to publish |
| Load error | Red notice with the cause and "Try again" | Same |
| Save error | Red notice above the save pair. The typed text stays | Same, for decisions and corrective actions |
| New records cannot be read | – | Amber notice; the last published data stays on screen with its date |
| Records in another format version | – | Red notice naming both versions. Nothing is guessed |
| Somebody else signed in in the same browser | The page of the earlier person is covered, with "Load again". It names nobody | Same |
| No permission | Page says which role can use it and whom to ask | Same |
| Previous step missing | Page names the step and links to it | – |
| Configuration changed | Amber notice on the run (RUN-05) | – |
| No active run | Notice on Runs; the save pair is off and says why | Last published data stays, with its date |
| Model call failed | Red notice in the Answer step, with "Try again" and "Copy and paste" | – |

## Interaction Primitives

- `Tab` follows reading order. `Enter` submits a dialog. `Esc` closes the dialog or the drawer.
- Opening a page moves the focus to its title.
- Nothing is saved without the person pressing a button.
- Not used: endless scrolling, drag and drop as the only way, actions visible only on hover, dialogs on top of dialogs, sound.

## Accessibility Floor

Applied now and measured in the mockups:

- Text contrast of at least 4.5 to 1, in light and dark and in every colour theme
- Everything works with the keyboard, and the focus is visible
- Status is never colour alone
- Fields have labels, and an error is linked to its field
- Controls are at least 44px high at 900px wide and below
- Motion stops when the system asks for less motion

A formal target such as WCAG 2.2 AA is not claimed. It is an [open question](ux-system-siaram.md#open-questions).

## Responsive & Platform

| Width | Behaviour |
|---|---|
| Above 900px | Navigation beside the content, can be hidden |
| 641 to 900px | Navigation is a drawer; controls are 44px high |
| 640px and below | Search leaves the top bar, and the account button shows only its symbol; the save pair no longer sticks to the bottom |
| Print (RAM) | One-page status report (DSH-15): no navigation, white background |

## Key Flows

People in these flows are examples.

### Flow 1: Rajesh drafts one BRD chunk in SIA

Covers GEN-02, GEN-04, GEN-05, GEN-06, GEN-08, GEN-11.

1. Rajesh, a business analyst, opens SIA. Runs shows RUN-003 as active.
2. Rajesh opens stage 2, then BRD, then chunk B. A notice says chunk A is still in review. Rajesh continues anyway.
3. Rajesh copies the prompt, runs it in an assistant and pastes the whole answer.
4. Rajesh selects "Read the answer". The check shows one warning and nothing blocking.
5. **Key moment:** the save pair turns on and says exactly what will happen: "Save updates r0.3." Rajesh saves and knows nothing was overwritten by surprise.

If it fails: a requirement in the answer is not confirmed. The check names it, saving stays off, and the line says where to confirm it.

### Flow 2: Ravi decides on a gate in RAM

Covers QLT-05, GEN-14, DSH-02, DSH-03, DSH-13.

1. Ravi, the product owner, opens RAM. The overview states that SIA published the data on 24 Dec 2026, 18:30.
2. Health is amber, and the reason is written next to it: a gap score of 76 against a pass mark of 85.
3. Ravi opens stage 2 on the strip and reads the three gate criteria with their evidence.
4. Ravi selects "Record go or no-go", chooses "No-go" and writes the reason.
5. **Key moment:** the gate shows the decision with name, role and date. Nobody has to ask who decided.
6. In SIA, stage 3 is now stopped. Rajesh reads the reason there and either fixes the BRD or continues with a caveat.

If it fails: RAM cannot read new records. The amber notice says so, and Ravi sees how old the data is before deciding.

### Flow 3: Rajesh starts a new run and shows it in RAM

Covers RUN-01, RUN-03, RUN-06, RUN-08, RUN-09, RUN-10, RUN-11.

1. Rajesh selects "New run". The dialog says that RUN-003 will be deactivated.
2. Rajesh enters the purpose and starts the run.
3. When the first documents are ready, Rajesh opens the run page and selects "Publish".
4. **Key moment:** the page says "no changes since" and offers "Open in RAM". Rajesh decided when others see the work.
5. Rajesh deletes an old, inactive run. The dialog says that its activity and usage records stay.

If it fails: RAM is not deployed. "Open in RAM" and the switch are not shown, and SIA works as before.
