# sdlcpipe

An AI-SDLC platform with two parts, together called **SIARAM**:

- **SIA (SDLC In Action)** runs the software lifecycle for any application, one small chunk at a time.
- **RAM (Review, Assurance & Monitoring)** shows progress, quality and KPIs from what SIA records.

SIA and RAM are separate applications. Each has its own files and can be deployed on its own. They share a reusable layout and theme, and RAM reads only the records SIA publishes in an agreed format.

What the platform must do is in [docs/feature-list.md](docs/feature-list.md).

## Three lanes

Work moves through three lanes. Each lane works on a different capability at the same time.

| Lane | Question it answers | Folders for each capability | Hands over |
|---|---|---|---|
| `01_mockup/` | What should it do and look like? | `01_ux/`, `02_brd/`, `03_decisions/` | Approved UX and BRD |
| `02_design/` | How will it work? | `01_solution/`, `02_contracts/`, `03_decisions/` | Approved solution and API contracts |
| `03_coding/` | Does it work? | `01_tests/`, `02_code/`, `03_decisions/` | Tested capability, visible in RAM |

- The path is always `<lane>/<capability>/`, for example `02_design/01_project/02_contracts/`. A capability has the same number and name in every lane; the numbers are in the [feature list](docs/feature-list.md#capabilities).
- Folders are numbered where their order matters. `library/`, `workspace/`, `runtime/` and `docs/` are not steps, so they have no number.
- A capability folder is created when work on it starts in that lane.
- `00_foundation/` holds what every capability in that lane shares.
- In a capability shared by SIA and RAM, `01_tests/` and `02_code/` each have separate `sia/` and `ram/` folders.
- A lane reads only approved output from the lane before it. A later change goes back through the lane that owns it.
- A lane stays at most two capabilities ahead of the next lane.
- Each lane is a single top-level folder, so it can become its own repository later.

## Other folders

| Folder | Holds |
|---|---|
| `02_design/00_foundation/` | Overall architecture, principles, standards, platform-wide ADRs and the shared parts of API contracts |
| `library/` | What the platform offers every project: templates, compliance packs, LLM model profiles, scoring rubrics, metric definitions |
| `workspace/` | Source of the applications built with sdlcpipe, one folder and one Git repository each: `<customer>/<project>/`. Inside: `01_mockup/`, `02_design/`, `03_coding/`, `docs/` and `sia/`, where SIA writes |
| `runtime/` | What runs: `<customer>/<project>/` with build, data and logs. Backups are on another disk or computer. Never in Git |
| `docs/` | Feature list, token usage log, reference material and the master checklist |

`workspace/` and `runtime/` have the same structure and can be on different disks or computers. The content of both is ignored by this repository. More in the [architecture](02_design/00_foundation/01_architecture/architecture.md#folders-workspace-and-runtime).

sdlcpipe is itself a project, with the code SIARAM. For now its source is this repository. Once SIA runs, a clone of it goes to `workspace/softsmith/ai-sdlc-pipe-platform/`, like any other project.
