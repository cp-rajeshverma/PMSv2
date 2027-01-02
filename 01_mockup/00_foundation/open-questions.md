---
title: "Open questions and gaps of the SIA and RAM mockups"
status: draft
created: 2026-12-31
updated: 2026-12-31
sources:
  - mockups/sia/index.html
  - mockups/ram/index.html
  - ../../docs/feature-list.md
---

# Open questions and gaps of the SIA and RAM mockups

What came up while the early pages of SIA and RAM were drawn. Each capability answers its own questions when it is designed. The mockup shows the recommendation where it can, and nothing here is decided. Where the mockup shows something else, the row says so.

**Most important first:** questions 1, 4, 8, 14 and 20 for SIA, and 28, 29, 31, 38 and 39 for RAM. They change how several capabilities work together.

## Contents

- [Questions by capability](#questions-by-capability): [SIA](#sia), [RAM](#ram)
- [Where drawn pages contradict each other](#where-drawn-pages-contradict-each-other)
- [Only partly drawn](#only-partly-drawn)
- [Not drawn yet](#not-drawn-yet)

## Questions by capability

### SIA

| No. | Capability | Question | Recommendation |
|---|---|---|---|
| 1 | `09_discovery` | Do confirmed requirements belong to the project or to one run? RUN-003 started after stage 1 was completed, and it uses requirements from before | **Decided by Rajesh Verma on 1 January 2027:** to the run, because features belong to the vision of a run. A new run can take them over with their confirmations, see [discovery](../09_discovery/01_ux/EXPERIENCE.md#a-new-run) |
| 2 | `09_discovery` | Who confirms a requirement: the person who asked for it, or a role? | **Answered with the design:** the person who asked, or somebody on their behalf. Both names are kept. New features only the product owner (DIS-05) |
| 3 | `09_discovery` | May somebody enter the confirmation of a new feature on behalf of the product owner? | **Answered with the design:** no. This is the one decision that nobody enters for another person |
| 4 | `10_review` | How does a draft get to "In review"? The chunk page has no button for it, but the activity log has an entry "sent for review" | **Answered with the design:** a card "Review" with the button "Send for review", on every chunk page. See [review](../10_review/01_ux/EXPERIENCE.md#the-card-on-the-page-of-a-chunk) |
| 5 | `10_review` | May a person validate a chunk that they wrote? In a small team one person has several roles | **Answered with the design:** yes, and everybody sees that writer and reviewer are the same person. Whether another role has to decide too depends on the document |
| 6 | `10_review` | What if nobody has a role that has to review, such as module SME, DBA or QA? | **Decided by Rajesh Verma on 2 January 2027:** whoever has a reviewer role enters the decision, and names who decided. The page says that nobody has the role. Project setup does not show it yet |
| 7 | `10_review` | Does the number in the menu count all waiting reviews, or only mine? | **Answered with the design:** mine first, all behind it, for example "2 of 4" |
| 8 | `11_requirement` | Which chunk is stopped when a requirement is not covered? It may belong to any of them | The last chunk with functional requirements, here chunk C. Then B can be validated earlier. The mockup stops chunk B, which is stricter (REV-03) |
| 9 | `11_requirement` | What is compared with an approved BRD (REQ-04), and who sees it? | Only counts and ids, for project admins. The approved text is never put into a prompt |
| 10 | `12_solution` | Who chooses from the 330 principles and patterns? One by one takes days | SIA suggests all choices of a group, the architect changes only what is wrong. One group is one chunk |
| 11 | `12_solution` | Is the text of the standards copied into the project, or only the differences? | Only the differences with their reason. A new version of the library is then visible at once |
| 12 | `12_solution` | Who is told about "changes needed in shared documents" (SOL-09)? | The owner of the shared document finds them in Section review |
| 13 | `18_planning` | Do stories stay in SIA, or do they go to a tool that the team already has? | SIA is the one place in the first version. An export follows when a customer needs it |
| 14 | `19_build` | How does SIA know that a test failed first, or that a story is merged? The code is not in SIA | A person ticks the step in the first version. Later SIA reads it from the repository |
| 15 | `19_build` | Does SIA write code, or only the prompt for it? | Only the prompt, with story, design, contracts and tests. SIA may write only in its own folder (BR-PRJ-10) |
| 16 | `20_testing` | Where do test results come from? | From a result file in the repository that SIA reads. Entered by hand until then |
| 17 | `20_testing` | Is a defect found after go-live a defect or a change request? | A defect while the close watch lasts, a change request afterwards |
| 18 | `20_testing` | Which words do requirements, stories and defects have? The early pages also use other words that are not in the status list: To confirm, Confirmed, Ready, Sent back, Not covered, Not run yet, Open, Closed | Each capability adds the words it really needs to the status list. High, Medium and Low say how bad a defect is |
| 19 | `21_release` | Who may decide about a release? In SIA no role has this right yet | Sponsor or product owner, as for the gates in RAM. A project admin can enter it for them |
| 20 | `21_release` | Is this decision made in SIA or in RAM? The feature list (REL-01), the foundation and both mockups say SIA | In SIA as approved, for now. Better in the long run: in RAM with all other gates, and SIA shows it. Decide before `15_quality` is designed |
| 21 | `21_release` | Which release does a run belong to? Release 1.1 follows after 1.0 | One new run for each release. The number of the release is a field of the run |
| 22 | `22_operation` | Does a change request start a new run, or does it change the documents of the active one? | It changes them as new revisions in the active run. A bigger change gets a run of its own |
| 23 | `22_operation` | May a small change pass over some of the 10 steps? | No step is left out, but one sentence is enough where nothing changes |
| 24 | `22_operation` | Who may enter a change request? Users of the application have no account in SIA | A person of the project enters it and names who asked. The same holds for the compliance owner, who has no account either. A form for users belongs to `26_feedback` |
| 25 | `17_decision-risk` | "Record a decision or risk" is planned on every stage page, but the vision page and the page of BRD chunk B have no such button | Add it to the frame, so that no capability has to think of it |
| 26 | `09_discovery` | No step of journey UJ-02 brings an archived project back, although the requirement NT-0017 names it | **Corrected.** UJ-02 has a step for it, and SIA checks steps and not only ids |
| 27 | `12_solution` | Can the architecture of the whole application start before the BRD of the whole application? | Yes, with the vision and the first BRD. The sections that need more stay drafts |

### RAM

| No. | Capability | Question | Recommendation |
|---|---|---|---|
| 28 | `07_dashboard` | How is "85% complete" calculated? Stage 2 shows it while 0 of 4 chunks are validated | One rule for each stage, from facts: validated chunks, merged stories, passed tests. The early stage pages do it this way, the drawn stage 2 does not |
| 29 | `07_dashboard` | A new publish replaces everything that RAM had. Where does a trend come from then? | RAM keeps a few figures of each publish, with its date. Decide before the publishing format is extended |
| 30 | `07_dashboard` | "What changed": since the publish before, or since this person was here last? | Since the publish before. The mockup shows one week, because the activity log has only one publish |
| 31 | `07_dashboard` | What is a module, and who enters it? SIA has no field for it | A list in Project setup. Each document and story names one of them |
| 32 | `07_dashboard` | Which tiles does the module filter change? | All that can be counted for one module. The mockup changes only "Artifacts approved" |
| 33 | `07_dashboard` | What belongs on the printed one-page report? | Health, strip, tiles and board. The mockup leaves out the timeline, what changed and the SIA lane |
| 34 | `13_artifact` | Does a planned document count as an artifact? 6 of 9 includes two that nobody has begun | Yes, otherwise the figure looks better than it is |
| 35 | `13_artifact` | How does RAM know the files and commits? It never reads a repository | SIA publishes the list: name, kind, date, person, artifact. Never the content |
| 36 | `13_artifact` | May customers see the names of code files? | No, only documents and mockups. The mockup shows all |
| 37 | `14_traceability` | Who writes an open item: a check, a reviewer, or both? | Both, in SIA. RAM shows them, and nobody types them a second time |
| 38 | `15_quality` | Who gives a score, and where? RAM keeps the scores, but the prompts are in SIA | SIA prepares and runs the scoring like any other prompt, a person confirms the score in RAM. Decide first, because it changes both applications |
| 39 | `15_quality` | Does a new run need a new go? The go for stages 0 and 1 was given on RUN-001 and RUN-002 | No. The go stays, and RAM says which run it was given on. A project admin can ask for a new one |
| 40 | `15_quality` | Does a no-go for one document stop anything (QLT-05)? | No, only the no-go of a stage. For a document it is a hint for the gate |
| 41 | `15_quality` | Who may confirm a score or decide at a gate? | Confirm: product owner or architect. Decide: product owner or sponsor. Both rights belong to roles, as in SIA |
| 42 | `16_metrics` | Are the 23 mandatory metrics and their targets right? The list in the mockup is an invented proposal | The project confirms them when it starts. Begin with about 10, and add the others later |
| 43 | `16_metrics` | Which words do the results have? "On target", "Near target" and "Off target" are not in the status list. "Serious" for a risk and "Covered" are not either | Add the first three to the status list, and find words for the others when their capability is designed |
| 44 | `16_metrics` | Who writes corrective actions, and who closes them? | Product owner or project admin in RAM. The next result that is on target closes them |
| 45 | `17_decision-risk` | Do gates and the release count as decisions? The mockup counts 14 without them | No. They have their own place, and the list links to them |
| 46 | `21_release` | RAM learns of the release decision only after the next publish. Is that early enough? | SIA offers to publish right after the decision is recorded |

## Where drawn pages contradict each other

The pages of the capabilities stay as they are. These points are for the next change of each page, unless they are marked as corrected.

| No. | Where | What does not fit | Recommendation |
|---|---|---|---|
| A | [Runs](../02_run/01_ux/EXPERIENCE.md), [vision](../05_vision/01_ux/EXPERIENCE.md) | The run shows the vision in r0.4 with all 5 chunks validated. The vision page shows r0.3 with drafts, and chunk B needs regeneration | Show the validated vision as the main state of the vision page |
| B | [Activity](../03_activity-log/01_ux/EXPERIENCE.md) | A chunk that was sent back gets "Needs regeneration". The status list has "Rework" for this | **Corrected.** "Rework" after sending back, "Needs regeneration" only after a changed input |
| C | [Activity](../03_activity-log/01_ux/EXPERIENCE.md), [usage](../06_usage/01_ux/EXPERIENCE.md) | Neither has an entry for expectations or confirmed requirements | **Partly corrected.** The [list of recorded actions](../03_activity-log/02_brd/BRD.md#recorded-actions) has them. The two mockups get an entry with their next change |
| D | [Runs](../02_run/01_ux/EXPERIENCE.md) | All chunks of the BRD open the page of chunk B | Open the chunk that was selected |
| E | [RAM overview](mockups/ram/index.html), BRD chunk B in SIA | "How many letters may a project code have?" is an open question on both, but was decided on 23 Dec 2026 | **Corrected.** Both now ask "May a project have a second business area?", which waits for an answer in the expectations. The old question is in Reviews and gaps, with its answer |
| F | [Activity](../03_activity-log/01_ux/EXPERIENCE.md), [usage](../06_usage/01_ux/EXPERIENCE.md) | Vision chunk E was validated on 19 Dec 2026, but drafted on 20 Dec 2026 | Correct the day in the usage |
| G | [RAM overview](mockups/ram/index.html) | The decision about stage 2 is planned by 29 Dec 2026. The early pages say that the BRD is approved on 4 Jan 2027, one day before stage 3 | **Corrected.** The decision is planned for 4 Jan 2027 |
| H | [RAM overview](mockups/ram/index.html) | The question about the release decision said "In RAM", but it was decided for SIA | **Corrected.** It now says "In SIA" |
| I | [RAM overview](mockups/ram/index.html), [activity](../03_activity-log/01_ux/EXPERIENCE.md) | The board said that 1 of 4 BRD chunks is in review. On 24 Dec 2026 it was two, A and C | **Corrected.** It now says 2 of 4 |
| J | [Runs](../02_run/01_ux/EXPERIENCE.md), [activity](../03_activity-log/01_ux/EXPERIENCE.md) | Stages 0 and 1 got their go while the vision and the journeys of that run were not finished | The early stage pages explain it with the reason of the go. See question 39 |
| K | [Vision](../05_vision/01_ux/EXPERIENCE.md) | Its two open questions are not among the four that RAM shows from the vision. The page shows r0.3, RAM shows r0.4 | Correct it together with A |
| L | [Project setup](../01_project/01_ux/EXPERIENCE.md), [runs](../02_run/01_ux/EXPERIENCE.md) | They also name the pack SAFE. The activity log, BRD chunk B and RAM name only DPDP and ISO 27001 | Leave SAFE out of the main state |
| M | [RAM stage 2](mockups/ram/index.html#/stage/2) | A decision made there is dated 25 Dec 2026, but its entry in the activity log 26 Dec 2026 | Use 26 Dec 2026 on both |

## Only partly drawn

The following is missing or only hinted at:

| Features | What is missing |
|---|---|
| GEN-01 to GEN-09 | The five steps of a chunk and the save pair are shown for the BRD and the vision, not again for stages 3 to 8 |
| DIS-07, DIS-08 | The plan and the mockups are not on the page of the run yet: it shows only the two journeys |
| REQ-04, REQ-05 | A real comparison, and the content of the other BRDs |
| SOL-01, SOL-02, SOL-04 | The text of a section, the reason for each single practice, and the text of a rule |
| DSH-09 | Stage 2 was drawn before the other stages. Steps, milestones, decisions, "Open in SIA" and "Back" and "Next" are missing there |
| REL-01 | SIA shows the release just before the decision, RAM shows it on the evening of the same day |
| DSH-14 | The search box does nothing yet, and the module filter changes one tile |
| ART-02, ART-03 | The text of a document, and older versions to open |
| TRC-02 | A free choice of two documents. Three pairs can be chosen |
| QLT-06, QLT-07 | A score that fails because of a critical rule, and the rules of each rubric |
| MET-02, MET-05 | Results after 10 Mar 2027, more than three results for a metric, and closing a corrective action |
| DEC-04 | A decision that was recorded in SIA appearing in RAM. The two mockups do not talk to each other |
| TST-01 | The list of the single tests |

## Not drawn yet

Templates, compliance packs, models and routing are designed in [`08_configuration`](../08_configuration/01_ux/EXPERIENCE.md). Rubrics and metrics come with `15_quality` and `16_metrics`. Their page says "Not designed yet" until then.

In RAM every page is drawn. DSH-16, the dashboard as one offline file, is planned for later.
