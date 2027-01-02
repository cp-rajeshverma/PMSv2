# Coding lane

Code of SIA and RAM. The rules are in the [architecture](../02_design/00_foundation/01_architecture/architecture.md) and the [standards](../02_design/00_foundation/03_standards/README.md).

What is built and what comes next is in the [stories](stories.md).

## Commands

Node.js 26.15.1 is needed (`.nvmrc`). Run the commands in this folder.

| Command | Does |
|---|---|
| `npm ci` | Installs the packages, exactly as in the lock file |
| `npm run check:changed` | Before every push: all checks without a browser, and the browser tests that the change needs, see [below](#check-by-change) |
| `npm run check` | The same with all browser tests. When a capability is complete, and before a release (S10-2) |
| `npm test` | Only the tests, without those in a browser |
| `npm run test:browser` | The tests in Edge and Chrome, `*.browser-test.mjs` |
| `npm run sia`, `npm run ram` | Makes the pages and starts the application from the source, with the settings in `.env.sia` or `.env.ram` in this folder. Git ignores these files. Ctrl+C stops it |
| `npm run sia:first-person -- --email ... --name "..."`, `npm run ram:first-person -- ...` | Makes the first platform admin and shows a link once, see [below](#first-person) |
| `npm run sia:library` | Shows what the library of this build would change, and imports it, see [below](#library) |
| `npm run sia:token-log` | Shows what a token log would add to the usage of a project, and loads it, see [below](#token-log) |
| `npm run contracts` | Writes `contract.json` next to the code, from the approved contracts, and copies the schemas of exchanged files. Run it after a contract changed |
| `npm run library-file` | Checks the files in `library/` and writes them into `library.json` next to the code, with their schema. Run it after a file there changed |
| `npm run theme` | Copies the theme from the mockup, without the parts that only the mockup needs, and its colours for the pages that the server makes. Run it after the theme changed |
| `npm run format` | Corrects the format |
| `npm run build` | Writes `dist/sia` and `dist/ram`. `npm run build -- sia` builds only one |
| `npm run audit` | Looks for known weaknesses in packages. Needs the network. Run it before each release |

A build contains everything except Node.js. Copy the folder to the server and run `npm start` in it. The build number is in `build.json`. A number that ends with `changed` was built from files that are not committed, and is not for test or live.

## Settings

Environment variables. The server does not start when a needed one is missing or wrong, and names it.

| Setting | Needed | Meaning |
|---|---|---|
| `PORT` | Yes | Port of the server. `0` takes any free one |
| `HOST` | No, `127.0.0.1` | IP address it listens on, not a name. The default is only reachable from the same computer |
| `WEB_SERVER` | No | IP address of the web server in front, from which its connections come, for example `127.0.0.1`. SIA then takes the address of the browser from the last place of `X-Forwarded-For`, so the web server has to write it there. Without this setting all people behind the web server share one limit of 60 sign-ins a minute and 8 at the same time, and the log says `web_server_not_set` |
| `ADDRESS` | Yes | Address of the application in the browser, for example `https://sia.example.com`, or `http://localhost:3001` on a development computer. A change that comes from another address is refused (AD-7) |
| `DATABASE_FILE` | Yes | Complete path of the database, for example `...\database\sia\sia.db`. The folder must exist, the file is made at the first start |
| `BACKUP_DIR` | Yes | Complete path of the folder for backups, on another disk or computer. When it is missing, the server starts with a warning, but an update that changes the structure of the database does not start |
| `EXCHANGE_DIR` | Yes | Complete path of the folder in which SIA and RAM exchange files, the same for both. Each makes its own half in it, `from-sia` or `from-ram`. When it is missing, the server starts with a warning, and only publishing waits |
| `WORKSPACE_DIR` | SIA | Complete path of the folder with all project folders. When it is missing, SIA starts with a warning, and only what needs project folders is off. It must be apart from the code, the database, the backups and the exchange folder: not the same, not inside and not above. Otherwise SIA does not start |
| `OWN_COMPANY` | Yes | Name of the organization that runs the platform, the same in SIA and in RAM. The command for the first person saves it. If the setting later names another one, the application does not start. Capital letters and the number of spaces make no difference |
| `SIA_KEY_...` | No, only SIA | A key of a model provider, see [below](#keys-of-model-providers) |

The server log goes to the standard output, one line of JSON for each event. Whoever installs the server directs it into the `logs` folder and keeps it for 30 days (S06-7). `GET /health` says whether each part can be used.

## First person

Nobody can sign in to a new installation. The command makes the own organization and the first platform admin, and shows a link that works once, for 72 hours (RULE-ACC-28). It works only while the application is stopped. SIA and RAM have accounts of their own, so each needs it once.

```text
npm run sia:first-person -- --email ana@example.com --name "Ana Ruiz"
npm run ram:first-person -- --email ana@example.com --name "Ana Ruiz"
npm run first-person -- --email ana@example.com --name "Ana Ruiz"      in a build, with the same environment variables as the server
```

| Situation | What the command does |
|---|---|
| The link was lost or is too old | The same email gives a new link. The earlier one ends. Who has signed up already gets one for a new password |
| Nobody can sign in as platform admin any more | Makes another person platform admin. While an account that is not inactive has this role, `--reason "..."` is needed. Who was invited and has not signed up yet counts too |
| The person has an account | It stays as it is, with its name and roles |
| The account is inactive, or of a customer | Refuses |
| The database is of an earlier version | Updates it first, as a start of the server does, and names the backup |

The two dashes ` -- ` before the first value are needed, and double quotation marks around a value with spaces. npm writes the values into its own log, but never the link.

**After a typing mistake:** the command shows name, email, organization and database, so compare them at once. The command cannot take back a wrong account. While nobody has used the new installation, stop SIA, move the database file away together with the files of the same name that end with `-wal` and `-shm`, and run the command again.

The link is shown only in the console, and not stored. Each use is in the activity log, with its reason. Whoever may use this command can become platform admin, so only those who run the server have access to it.

## What RAM shows

RAM looks into the exchange folder every 10 seconds and takes over the newest list of projects and the newest publish of each. Nobody has to do anything. Before its first person exists it does nothing. After each start it reads every newest file once more ([design](../02_design/07_dashboard/01_solution/solution.md#taking-over)).

Until people can be invited, only platform admins can sign in to RAM.

| Line in the server log | Meaning |
|---|---|
| `list_taken_over`, `run_taken_over` | RAM shows it now |
| `run_waits` | A run whose project is not in the list yet. The list brings it |
| `exchange_unreadable`, `not_taken_over` | A file is damaged or has another format. RAM keeps what it had, and every page of the project says so. Publish again. When the disk is full or the database is in use, RAM tries again by itself |
| `folder_unreachable`, `folder_back` | The exchange folder. RAM goes on with what it has |
| `look_failed` | Something that nobody expected. The next look comes in any case |

A capability that shows a part of a publish registers it with `register` of the dashboard service: name, schema, and `replace`, which is called in the change that takes over the run.

## Library

The domains, regions, kinds of data and compliance packs that projects choose from, and the questions, templates and prompts of the stages. How it works is in the [design](../02_design/08_configuration/01_solution/solution.md).

**A stage** has a folder in `library/templates/`: `template.yaml`, the prompt `draft.md`, and where it needs them `questions.yaml`, the prompt `missing.md` and the text of each chunk in `<code>.md`. What SIA fills into the prompts of a template is listed in `check-templates.mjs`, so a new template begins there. Until version 2 is imported, the pages of the vision say that the questions are not loaded yet, until version 3 expectations can be written but not translated, until version 4 the plan and the journeys cannot be drafted, and until version 5 the mockups. Everything else works.

**To change it:** edit the files in `library/`, raise `version` in `library.yaml`, run `npm run library-file`, and commit both. The command names every mistake, also compared with the branch `main`. Run `git fetch` before, because it compares with the `main` that this computer knows.

**In an installation** SIA loads the library by itself at the first start after the command for the first person. After that a start changes nothing. A newer library in a build waits until somebody imports it, while SIA is stopped:

```text
npm run sia:library                                         shows what would change
npm run sia:library -- --import --reason "DPDP rules confirmed. Decided by the platform admin"
npm run library                                             the same two in a build, with the same environment variables as the server
```

A platform admin decides, and the reason should say who it was. It is in the activity log, with every changed item. To take an import back, deliver the earlier content with a higher version, with three differences: what the import added stays, with `offered: false`, a rule that it removed comes back with a new id, and a pack whose text it changed needs a new confirmation or `confirmed: null`.

**After a change on a page:** what only a page changed stays. When a page and the file changed the same item, the preview names it under "To decide", and the import stops until each has a decision ([design](../02_design/08_configuration/01_solution/packs-and-templates.md#an-import-after-a-change-on-a-page)):

```text
npm run sia:library -- --import --reason "..." --keep pack/dpdp --take template/vision
```

When a project has a pack of its own with the id of a new one in the files, the import names it and stops. The one in the files needs another id.

`--keep` leaves the text of the page, `--take` starts the next revision from the file. The questions of a stage are decided with their template. The same change of the file is asked for only once. The preview takes both too, to see the result before.

| Line in the server log | Meaning |
|---|---|
| `library_waiting` | The build has a newer version. Import it, or leave it on purpose |
| `library_differs` | The build has other content with the same version. It was not raised |
| `library_older` | An earlier build runs |
| `library_wrong` | The library of the build has mistakes, all named. When nothing is loaded yet, SIA does not start |

In all of them SIA goes on with what is loaded. Other modules get the lists with `current()` of the library service, without questions and templates, because it is asked often. A stage gets its own with `questionSet(id, project)` and `template(id, project)`. With the id of a project, `current(project)` also has the packs that belong only to it, and a stage gets the own template of the project when it has one in use. `modules.mjs` hands them over. A test of projects has the real library, see `siaOf` in `01_project/01_tests/place.mjs`. What an import means for projects is tested in `08_configuration/01_tests/projects.test.mjs`.

## Token log

The usage of a project from the time before SIA counted it, as `docs/usage/log-usage.mjs` writes it. A platform admin decides, and the reason should say who it was (RULE-USE-23). SIA has to be stopped.

```text
npm run sia:token-log -- --project SIARAM --file ../docs/usage/token-log.csv
npm run sia:token-log -- --project SIARAM --file ../docs/usage/token-log.csv --import --reason "Decided by the platform admin"
npm run token-log -- ...                    the same two in a build, with the same environment variables as the server
```

The first shows what would be added for each stage, and whose log it is, and changes nothing. The second adds it. It can be repeated: only lines that are not there yet are added. A line that is there with other content stays as it is, and is named. With one wrong line nothing is loaded, and every mistake is named with its line.

The project has to exist and must not be archived. The entries belong to it and its customer, whatever the file says, and to no run and no person. RAM shows them after the next publish.

## Prices of the models

A server loads the first price list by itself, at the first start after the command for the first person, or after the update that brings it. After that the database is the truth: platform admins change prices on a page, and a later version of SIA changes none. The file is `06_usage/02_code/sia/server/first-models.json`.

## Keys of model providers

With a key SIA can ask a model itself. Without one copy and paste works. How it is protected is in the [design](../02_design/08_configuration/01_solution/models.md#keys).

1. Make a key at the provider, for this installation only, and set a monthly limit there too. It is a second protection that does not depend on SIA.
2. Enter it where the other settings of the server are, as `SIA_KEY_ANTHROPIC`. On a development computer that is `.env.sia` in this folder, which Git ignores. Any other name works as long as it begins with `SIA_KEY_` and "Models and routing" names it.
3. Start SIA again. As platform admin open "Models and routing" and select "Check key". It costs nothing.
4. Open "Calls by SIA" of a project and set a monthly limit. Before that SIA sends nothing.

- **Who can read the file:** only the account of the server, and who runs it. On Windows: `icacls .env.sia /inheritance:r /grant:r "<account of the server>:R" "<your account>:F"`. On Linux: `chown` it to the account of the server, and `chmod 600`.
- **To replace a key:** enter the new one, start SIA again, "Check key", then withdraw the old one at the provider.
- **A key that became known:** withdraw it at the provider first, then replace it.
- Everything in the environment that begins with `ANTHROPIC_` is ignored.

| Line in the server log | Meaning |
|---|---|
| `settings_wrong` | A variable with a key is empty, or has a space or a hidden character. SIA does not start. The line names the variable, never its value |
| `key_not_accepted` | The provider refused the key with this name |
| `model_call_failed` | A model did not answer. `word` says why: `no_answer`, `account` (the amount at the provider is used up), `key`, `wrong` (a mistake in SIA or in "Models and routing"), `declined`, `too_long`, `broken`. `request` is the number for the support of the provider |
| `model_call_not_begun` | A call could not be saved for a minute before anything was sent. It has failed and cost nothing |
| `model_call_not_saved` | The result could not be saved for a minute, for example because the disk is full. The line has the tokens. What the call can cost stays set aside |

## Backup

Every night at 02:00 on the clock of the server, or after the start when that one was missed, and before each update. The names are in UTC, for example `sia-20261227-203000-nightly.db`.

- After a new nightly backup, the server removes the ones of the same application that are older than 30 days. It knows them by their name, so a backup that is to stay gets another name.
- SIA and RAM of one project can share the folder. Two installations of the same application, for example test and live, cannot.
- A backup holds everything, also personal data. Only the account of the server and the technicians may read the folder.

**To restore:** stop the server and move `sia.db`, and `sia.db-wal` and `sia.db-shm` if they are there, to another place. An earlier `-wal` file next to a restored database damages it. Copy the backup to the place of `sia.db` and start. Jobs that were open in the backup run again, except one that was running and has `repeatable: false`.

## Project folders and exchange folder

The folders module is the only way to these files (AD-11). Modules import `folders.mjs` (only SIA has a workspace) and `exchange.mjs`, never `files.mjs` or `paths.mjs`. Both throw a `FolderProblem` with a `reason`. Its message never holds a path.

| Of `folders` | Does |
|---|---|
| `list(near)` | Folders for choosing, without rights and without a limit. The caller filters, then cuts |
| `locate(path)` | Gives the real path of what a person typed, and whether it exists. The project keeps this path. Reads and creates nothing |
| `inspect(path)` | The same, and fails when SIA cannot read the folder |
| `kept(path)`, `isIncomplete(repository)` | For a real path that a project keeps: fails when it leads somewhere else by now. Whether standard folders would be added |
| `create({ repository, output })` | Makes what is missing. Both are paths that the project keeps |
| `tryOutput(output)` | Fails when SIA cannot write there |
| `root()` | The real path of the workspace |
| `write`, `read`, `remove` | One file in an output folder. `known` are the hashes of what SIA wrote. Another content gives `changed_by_hand`. `remove` also takes what an interrupted write left, and the folder when it is empty then |

| Of `exchange` | Does |
|---|---|
| `highest(kind, project)`, `highestOfEach(kind)`, `write(content, schemas)` | In the own half. `highestOfEach` gives a Map with the highest number of every project. A used number with other content is refused, the same content counts as done. The last 20 stay |
| `removeEarlier(kind, project, isUnwanted)` | In the own half: files that nobody needs any more, before 20 newer ones are there. Never the newest one |
| `newest(kind)`, `read(file, schemas)` | From the other half. A reader compares `mark` with the one it copied last, and copies when it differs. A wrong file is in the log once |

`schemas` holds one schema for each format number, for example `{ 1: schema }`. `project` is `null` for a file about all projects. `npm run contracts` copies the schema next to the code, see `contract-files.mjs`.

SIA writes the list of approved and archived projects, `project-list-<number>.json`, after each change of it and every night at 03:00 ([design](../02_design/01_project/01_solution/solution.md#project-list-for-ram)). While the folder is missing the log says `job_repeats` or `job_failed` with the kind `project_list_publish`. Nobody has to do anything after the folder is back: the next night, or the next start of SIA, brings the list.

SIA writes a published run to `run-<project>-<number>.json` with the job `run_publish`. The job `run_publish_check` runs at each start and every night at 05:00: it marks a publish that nobody writes any more as failed, and looks for a later file than SIA knows ([design](../02_design/02_run/01_solution/solution.md#publishing)). After three attempts the log says `publish_failed`, and the page of the run says so too. A person then publishes again, SIA does not do it by itself.

Folders are compared by their real paths. The same folder under a network name, for example `\\localhost\C$\...`, looks like another one. So write all settings of folders in the same way.

A path on another computer is refused without looking there, except on the share of `WORKSPACE_DIR`.

SIA writes each document of a run to `runs/<run>/<document>-<revision>.md` in the output folder, with the job `run_file_write` after a save and `run_file_check` every night at 04:00 ([design](../02_design/02_run/01_solution/solution.md#saving-a-chunk)). A file that a person changed is left alone. To let SIA write it again, put it back or remove it.

After a run was deleted, the job `run_file_removal` removes its files from both folders, and `run_file_removal_check` tries every night at 04:00 what is left ([design](../02_design/02_run/01_solution/solution.md#deleting)). A file that a person changed stays for good, and SIA does not come back to it.

Two installations, for example test and live, never share an exchange folder. Only the accounts of the two servers may open it.

## Folders

```text
<capability>/01_tests/        tests
<capability>/02_code/sia/     only in SIA
<capability>/02_code/ram/     only in RAM
<capability>/02_code/packages/   in both: the build copies it into each application
```

Database scripts are in a folder `database`: `001_tables.sql`, `002_...`. They run once at start, all in one transaction, after a backup. An installed script is never edited, a change is a new script. To go back to an earlier build, use the backup that was made before the update: an earlier build does not open a changed database. Tables change only there: inside `change` and `housekeeping` only rows can be read and written, and rows of `activity` can only be added. The database holds no rules ([ADR-010](../02_design/00_foundation/04_adr/ADR-010-database-holds-entities-only.md)): no triggers, no foreign keys. The service of a module keeps them.

A capability offers its service in `service.mjs`. Others import only that file.

## Pages

Browser code is in a folder `browser` of each part. `pages.mjs` makes the pages from it: `sign-in.mjs` for everybody, and `application.mjs`, which the server gives only to somebody who is signed in. The server reads the files once at its start. When they are missing, the log says `pages_missing` and only the API works.

| Topic | Rule |
|---|---|
| HTML | Only with `` html`...` `` of `html.mjs`. It shows every value as text. Browsers refuse other ways (S05-6) |
| Styles | Classes, never `style="..."`. Colours only from the theme (S05-7, S11-2) |
| Before sign-in | Only code of the foundation, and of a capability only from its folder `browser/sign-in`. Otherwise the build stops (AD-3) |
| Stored in the browser | Only through `keep.mjs` (AD-12) |
| Text that is not saved | A page with a form takes `textOf('project/SDC')` of `unsaved.mjs`: `open` once it is shown, `keep` with every change, `drop` after saving. Leaving, closing and signing out then ask by themselves. With `mayWait` leaving asks only while the storage does not have the text: for one that cannot be saved now, or that nobody has to save. An empty name in `keep` means that nobody typed it, so signing out does not ask about it |
| History of the browser | The frame keeps the place of each page in `history.state`. Whoever calls `replaceState` hands on `history.state` |
| Forms | With `form.mjs`: labels, lists (`choice`), ticks (`ticks` with a `hintPlace`), a button beside a field, errors at their field, sending only once, no typing while it is sent. `mark` and `markAll` put errors at fields while somebody types. `dialog.mjs` shows one on top of the page, and `start` makes its own content work |
| First page and menu | `application.mjs` chooses them by the approved projects and `can` of the own account. Runs is the first page once a project is approved. `home`, `nav` and `selector` of `openFrame` are functions, and `refreshNavigation` shows them as they are now. An entry with `isHere(path)` says itself on which pages it is marked, and is then the only one. An entry of the menu is hidden only when the server also refuses what its page asks for |
| Approved projects | `approvedProjects` of `01_project`. A page that changes one calls `askApproved` afterwards |
| Number in the menu | `countInNavigation` of `frame.mjs`, with the address of the entry and a number, or a text such as "2 of 4". A module asks for its own number, as `waiting.mjs` of `01_project` does. Whoever changes something that can wait for a review or a confirmation calls `askWhatWaits` of `waits.mjs`, and the start says who asks |
| Status | With `badge` of `status.mjs`: colour, symbol and word |
| Text of a document | In an element with `data-text`, which keeps spaces and line breaks. To read it as a document: `documentView` of `document-view.mjs` |
| Answers of the server | With `ask` of `api.mjs`. It names the person of the page in each request. When the session ended, it lets the person sign in again and repeats the request. When somebody else is signed in, the page is covered. `loadPage` shows grey bars until the answer is there |
| Messages | `say` of `message.mjs`, only for something that went well |
| A page of a capability | In its `browser/pages.mjs`, the only file that others import there |
| Addresses | Nothing from another address (S11-9) |
| A frame | Only with a mockup, see `mockups/frame.mjs` of `09_discovery`. The page sees nothing of its inside, so a test asks the browser with `insideFrames` of `browser.mjs` |

`npm run check` looks for all of this. Tests in Edge and Chrome use `01_tests/browser.mjs`. A browser that is not installed is left out.

**The key flow of a capability** (`flow-edge.browser-test.mjs`, `flow-chrome.browser-test.mjs`) runs with SIA as a process of its own, only with the keyboard, on a wide screen in light and on a phone in dark. What the flows share is in `01_project/01_tests/flow.mjs`. Only one process can open the database. So what colleagues do meanwhile, or a stage that is not built yet, happens while SIA is stopped: the test opens the database with the same modules, saves by their rules and closes it. After its start SIA does the jobs that wait. See `meanwhile` in `02_run/01_tests/flow-parts.mjs`, which also has what the flows of the stages share.

**How long a browser test waits:** a page has 20 seconds. The time between the answer of the server and the moment the browser shows the page does not count. This holds for all pages of the same browser, because the others wait too. The browser starts a program for the page then, and on a computer that checks every program this took up to 48 seconds. That time has its own limit of 100 seconds and its own message. When the browser is gone, for example after a standby, every open question to it fails at once. Each address that a test opens can start a program, so a test opens few.

## Routes

The routes of a capability come from its contract. `contract-files.mjs` has one line for each contract that has code. The start gives the frame the contract with its handlers, named like the operations:

```js
createServer({ ..., check, features, apis: [{ contract, handlers: { createProject: async ({ person, body, change }) => { ... } } }] })
```

| Topic | Rule |
|---|---|
| Input | `{ person, path, query, body }`, checked and as plain values |
| Text for a wrong field | `x-text` next to the field in the contract, for a missing value or a wrong form. Without it the text is general |
| Answer | What the handler gives. The status comes from the contract |
| Name of a wrong field | Its own name: `title`. In a list with its place, `roles.0.level`. Deeper than two levels with the whole path, `price.rates.input`, because a name can be there more than once |
| Saying no | `throw new Refusal(422, 'RULE-PRJ-01', 'Another project already has this title.')` |
| Request key | The handler also gets `change`. It is `change` of the database, and what it gives inside is the answer. Rules that read the database belong inside, so a repeat gets the first answer and not a refusal |
| A page as the answer | Only a mockup: `x-page: true` in the contract. Its handler is `{ answer, problem }`, and both give `{ html, headers }`. Every error of the route is such a page too. Its headers take the place of the usual ones. The check refuses `x-page` for every other operation |
| Not built yet | An operation without a handler answers 404. A handler without an operation stops the start |
| Who is asking | `check` of `04_user-access`, in both applications. A project that a person may not open answers 404, like one that does not exist. Without it every route that needs a person answers 401. `person` in the input is `{ id, name, role }`, as an activity entry needs it. Without a project in the address the role can come from any project, so a change in a project finds it again for that project, with `roleWith`. The check runs before the content arrives, so every change asks again inside its transaction (RULE-ACC-10). A list takes its projects from `projectsOf` |
| Features | A module declares its features with `declareFeatures`, each with the roles that have it at first. `saveFeatures` writes them once every module has declared its own. A contract that names a feature nobody declared stops the start |
| Connecting | `sia/start.mjs` and `ram/start.mjs` make the modules of their application, in the function that they give to `runApplication`. What it gives can have `begin`, called when the server listens. It gives a function that ends what began. It gets the database, the settings, the folders, the exchange folder and the jobs. A command has none of the last three. The foundation itself knows no module. When two modules need each other, one gets functions of the other there, as `modules.mjs` does for user access and projects |

## Jobs

Slow work is a job (AD-10). A module makes its kinds of job known before the start opens them, and starts a job inside its change, so both are saved or neither:

```js
jobs.declare({ kind: 'run_publish', run: async ({ input, attempt, lastAttempt, signal, change }) => { ... } });
database.change((transaction) => { ...; jobs.start(transaction, 'run_publish', { publish: 7 }); });
```

| Topic | Rule |
|---|---|
| Input | Ids only. Never names, emails or text, because it stays for 30 days after the end |
| Failing | The work throws. The message gets into the table and the server log, so it holds no personal data (S06-4) |
| Attempts | Three, after 1 and 5 minutes. `waits: [1, 5, 25]` means four, with these minutes in between |
| `repeatable: false` | For work that costs money. When the server ends while it runs, it is failed. After an error it still gets its further attempts |
| Changing data | With `change`, once, as the last step. It is `change` of the database and also ends the job, so a job that is repeated has not changed anything. The entry has no person and gives a reason (RULE-ACT-05) |
| Activity log | What a person starts is recorded in the change that starts the job. The state of a job is only in the server log |
| Order | Jobs of one kind run one after the other, different kinds side by side |
| Stopping | The server waits 10 seconds. Then `signal` is aborted, and the job runs again after the next start. With `repeatable: false` it is failed |
| `hour: 2` | Starts the job every day at this hour of the server, or after the start when it was missed or the newest one had failed. With `eachStart: true` also at every start |
| `isOpen(from, kind, id)` | Whether a job still waits or runs. Also inside a change |

## Check by change

`npm run check:changed` runs everything of `npm run check` except browser tests that the change does not need. Run `git fetch` before: it compares with `origin/main` as this computer knows it, or with the own `main` when there is no other. What is not committed counts too. When it cannot compare, all browser tests run. Before the first test it says what changed, which browser tests run, and which it leaves out and why.

| Changed | Browser tests |
|---|---|
| Code, contract or example of a capability, and `library/` for `08_configuration` | Of the capability and of those that use it, in Edge and Chrome |
| The foundation, `04_user-access`, the theme in the mockup, the contracts of the foundation | Of the owner in both, of the others in Edge. In Chrome when Edge is not installed |
| A test helper | Those that import it. In its own capability both browsers, elsewhere one |
| Documents, checks, tools, tests without a browser, and the contract of a capability that has no code yet | None. `installed.mjs` and `built-pages.mjs` of the check count as shared code, because the browser tests use them |
| Anything else, for example `package.json` or a helper that is gone | All |

**A capability uses another one** when its code imports it, when `modules.mjs` of SIA or RAM hands something of it over, or when its browser tests import or name it, for example to read an example of a contract. That a test starts all of SIA does not count. Only direct use counts: what else could go wrong is found by the full check.

A new module is made in `modules.mjs` like the others, `const name = nameService({ ... })`. What it gets stands inside these brackets, and nowhere else in that file. Otherwise the command cannot see it, and every change of a capability runs everything. `start.mjs` hands nothing from one module to another. The choice is in `00_foundation/02_code/check/changed.mjs`.

Both commands name a browser that is not installed, and fail when there is none. A part that needs more than 15 minutes, or the browser tests more than 60, is ended with everything it started, and counts as failed.

**On trial:** `npm run check:changed -- --faster` and `npm run check -- --faster` run the same browser tests in a faster way. The check builds the pages of SIA and RAM once at its start and removes them at its end, and three test files run at a time instead of two. Without `--faster` each file builds its own pages, as before. Before a release the check runs without it, until story 51 is accepted ([stories](stories.md#faster-full-check)).

## What `npm run check` proves today

| Part | Rules |
|---|---|
| Versions | S10-4 |
| Format and lint | S02-9 |
| Module borders | S01-3, S01-4, S01-5, S02-1, S02-7, and that only delivered packages are used |
| Access to files | S08-3, and AD-11 for who may use the file system or start a program. It knows the usual ways to import. A program that hides what it does is seen by the reviewer |
| Tables and SQL | S04-1, S04-4, S04-5, S04-8, AD-2 for scripts that change a table of another module and for SQL that names one, RULE-ACT-03 for SQL, also in scripts, that changes, replaces or removes entries of the activity log, ADR-001. It also lists every use of `housekeeping`. The search for SQL that is put together knows texts that begin with a word like `SELECT`, `WHERE` or `AND` in capital letters. Other forms, and rows that a script writes into a table of another module, are seen by the reviewer |
| Tests | S10-6 and AD-1 for the build, and every rule that has a test |
| Contracts and examples | S03-10 for good answers and exchanged files, S05-1 in the contracts, and that every `contract.json` fits its contract |
| Library | That the files in `library/` have no mistake, also compared with `library.json` on `main`, and that `library.json` and its schema fit them (ADR-009). A branch that left the library alone may be behind `main`. On `main` its last change is compared with what was there before, because two branches can bring the same version |
| Requirements and tests | S09-2: in a capability that is built completely, every requirement (BR) and every rule (RULE) of its BRD has a test with the id at the beginning of its name. `COMPLETE` in `check/requirements.mjs` lists these capabilities, and the last story of a capability adds it. In all others only an id that no BRD has is a mistake. Whether the test really proves the rule is seen by the reviewer |
| Links and words in documents | S12-2, S12-7 (links) |
| Search for keys | S05-8 |

An edited script (S04-6) and a route without a feature or schema, or with a feature that nobody declared (S05-1), stop the start of the server. Whether a table needs `version` (S04-4) is seen by the reviewer, because only the design says which tables people change.

Other rules marked "Auto" are added by the story that builds what they are about: S05-7 and S11 with the first page, and the test that goes through all declared actions (BR-ACT-01) with the first module that declares some. Until then the reviewer checks them.

## Deviation

| Rule | Deviation | Reason | Ends |
|---|---|---|---|
| S05-10 | `npm run audit` is a command of its own, not a part of `npm run check` | It needs the network, and a check must also work without | With the first installation on the test server, when releases get a fixed procedure |
