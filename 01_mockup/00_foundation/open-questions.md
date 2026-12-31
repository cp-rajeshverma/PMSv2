---
title: "Open questions and gaps of the SIA mockup"
status: draft
created: 2026-12-31
updated: 2026-12-31
sources:
  - mockups/sia/index.html
  - ../../docs/feature-list.md
---

# Open questions and gaps of the SIA mockup

What came up while the 17 early pages of SIA were drawn. Each capability answers its own questions when it is designed. The mockup shows the recommendation where it can, and nothing here is decided. Where the mockup shows something else, the row says so.

**Most important first:** questions 1, 4, 8, 14 and 20. They change how several capabilities work together.

## Contents

- [Questions by capability](#questions-by-capability)
- [Where drawn pages contradict each other](#where-drawn-pages-contradict-each-other)
- [Only partly drawn](#only-partly-drawn)
- [Not drawn yet](#not-drawn-yet)

## Questions by capability

| No. | Capability | Question | Recommendation |
|---|---|---|---|
| 1 | `09_discovery` | Do confirmed requirements belong to the project or to one run? RUN-003 started after stage 1 was completed, and it uses requirements from before | To the project. A run records which revision it used. Otherwise every new run has to confirm them again. Then stage 1 can also be "Completed" while new requirements wait, as in SIA and RAM today |
| 2 | `09_discovery` | Who confirms a requirement: the person who asked for it, or a role? | The person who asked, or somebody on their behalf. New features only the product owner (DIS-05) |
| 3 | `09_discovery` | May somebody enter the confirmation of a new feature on behalf of the product owner? | No. This is the one decision that nobody enters for another person |
| 4 | `10_review` | How does a draft get to "In review"? The chunk page has no button for it, but the activity log has an entry "sent for review" | A button "Send for review" next to the save pair, on every chunk page. Not in the mockup, because the chunk page was drawn before |
| 5 | `10_review` | May a person validate a chunk that they wrote? In a small team one person has several roles | Yes, but another role has to validate it too. The review says when writer and reviewer are the same person |
| 6 | `10_review` | What if nobody has a role that has to review, such as module SME, DBA or QA? | Somebody reviews on behalf of the role, and the page says that the role is not filled. Project setup shows the missing roles early |
| 7 | `10_review` | Does the number in the menu count all waiting reviews, or only mine? | Mine first, all behind it. The mockup shows only all: 2 roles for chunk A, and 2 requirements to confirm |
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
| 20 | `21_release` | Is this decision made in SIA or in RAM? The feature list (REL-01) and the foundation say SIA, the overview of RAM says "In RAM" for now | In SIA as approved, for now. Better in the long run: in RAM with all other gates, and SIA shows it. Decide before `15_quality` is designed |
| 21 | `21_release` | Which release does a run belong to? Release 1.1 follows after 1.0 | One new run for each release. The number of the release is a field of the run |
| 22 | `22_operation` | Does a change request start a new run, or does it change the documents of the active one? | It changes them as new revisions in the active run. A bigger change gets a run of its own |
| 23 | `22_operation` | May a small change pass over some of the 10 steps? | No step is left out, but one sentence is enough where nothing changes |
| 24 | `22_operation` | Who may enter a change request? Users of the application have no account in SIA | A person of the project enters it and names who asked. The same holds for the compliance owner, who has no account either. A form for users belongs to `26_feedback` |
| 25 | `17_decision-risk` | "Record a decision or risk" is planned on every stage page, but the vision page and the page of BRD chunk B have no such button | Add it to the frame, so that no capability has to think of it |
| 26 | `09_discovery` | No step of journey UJ-02 brings an archived project back, although the requirement NT-0017 names it | A third journey, or one more step in UJ-02. SIA should check steps, not only ids |
| 27 | `12_solution` | Can the architecture of the whole application start before the BRD of the whole application? | Yes, with the vision and the first BRD. The sections that need more stay drafts |

## Where drawn pages contradict each other

The pages of the capabilities stay as they are. These points are for the next change of each page.

| No. | Where | What does not fit | Recommendation |
|---|---|---|---|
| A | [Runs](../02_run/01_ux/EXPERIENCE.md), [vision](../05_vision/01_ux/EXPERIENCE.md) | The run shows the vision in r0.4 with all 5 chunks validated. The vision page shows r0.3 with drafts, and chunk B needs regeneration | Show the validated vision as the main state of the vision page |
| B | [Activity](../03_activity-log/01_ux/EXPERIENCE.md) | A chunk that was sent back gets "Needs regeneration". The status list has "Rework" for this | "Rework" after sending back, "Needs regeneration" only after a changed input |
| C | [Activity](../03_activity-log/01_ux/EXPERIENCE.md), [usage](../06_usage/01_ux/EXPERIENCE.md) | Neither has an entry for expectations or confirmed requirements | Add them when `09_discovery` is designed |
| D | [Runs](../02_run/01_ux/EXPERIENCE.md) | All chunks of the BRD open the page of chunk B | Open the chunk that was selected |
| E | [RAM overview](mockups/ram/index.html), BRD chunk B in SIA | "How many letters may a project code have?" is an open question on both, but was decided on 23 Dec 2026 | Use another question. Part of the RAM session |
| F | [Activity](../03_activity-log/01_ux/EXPERIENCE.md), [usage](../06_usage/01_ux/EXPERIENCE.md) | Vision chunk E was validated on 19 Dec 2026, but drafted on 20 Dec 2026 | Correct the day in the usage |
| G | [RAM overview](mockups/ram/index.html) | The decision about stage 2 is planned by 29 Dec 2026. The early pages say that the BRD is approved on 4 Jan 2027, one day before stage 3 | Plan the decision for 4 Jan 2027. Part of the RAM session |

## Only partly drawn

Every feature of these pages is in the mockup. The following is only hinted at:

| Features | What is missing |
|---|---|
| GEN-01 to GEN-09 | The five steps of a chunk and the save pair are shown for the BRD and the vision, not again for stages 3 to 8 |
| DIS-07, DIS-08 | The short text for each screen, and a mockup of its own for archiving |
| REV-03 | A validation that is refused. The page only says so |
| REQ-04, REQ-05 | A real comparison, and the content of the other BRDs |
| SOL-01, SOL-02, SOL-04 | The text of a section, the reason for each single practice, and the text of a rule |
| PLN-02 | The decision about stage 4, which is made in RAM |
| TST-01 | The list of the single tests |

## Not drawn yet

Templates, compliance packs, models and routing are designed in [`08_configuration`](../08_configuration/01_ux/EXPERIENCE.md). Rubrics and metrics come with `15_quality` and `16_metrics`. Their page says "Not designed yet" until then.
