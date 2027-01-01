// The projects of SIA. Every rule about them is here (ADR-010). Other modules use only this file.
import { timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import { isSame, pathKey } from '../../../../00_foundation/02_code/packages/folders.mjs';
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { keyOf } from '../../../../00_foundation/02_code/packages/text.mjs';
import { customerName, lockOf, projectAnswer, projectRows, revisionNumber, revisionText, wasSaved } from './answer.mjs';
import { approvalSteps, STEP_ACTIONS } from './approval.mjs';
import {
  areSameChoices,
  CHOICE_FIELDS,
  choiceTexts,
  lostChoices,
  namesOfChoices,
  neededChoices,
  optionsOf,
  problemsOfChoices,
  removedPacks,
} from './choices.mjs';
import contract from './contract.json' with { type: 'json' };
import { featuresOf } from './features.mjs';
import { FOLDERS, KINDS, problemText, ruleOf, savedLines } from './folder-texts.mjs';
import { readProfile } from './profile.mjs';
import { isUsed, projectFolders } from './project-folders.mjs';
import { projectList } from './project-list.mjs';
import { snapshotOf } from './snapshot.mjs';
import * as store from './store.mjs';
import { notCovered, suggestCode, suggestDomains, suggestPacks } from './suggest.mjs';

const CREATE = 'project_create';
const SAVE = 'project_save';
const SAVE_REVISION = 'project_save_revision';
const PREPARE_FOLDERS = 'project_prepare_folders';
const CREATE_FEATURE = 'project.create';
const READ_FEATURE = 'project.read';
const SAVE_FEATURE = 'project.update';
const SEND_FEATURE = 'project.send';
const CUSTOMER = 'Customer';
const NEW_CUSTOMER = 'New customer';
const TITLE = 'Title';
const DESCRIPTION = 'Description';
const OWNER = 'Compliance owner';
const REVISION = 'Revision';
const FOLDER_CHECK = 'Folder check';
const FOLDER_NAMES = KINDS.map((kind) => FOLDERS[kind].name);
const SAVED = [REVISION, TITLE, DESCRIPTION, CUSTOMER, NEW_CUSTOMER, ...CHOICE_FIELDS, OWNER, ...FOLDER_NAMES];
const ACTIONS = [
  { action: CREATE, area: 'setup', fields: [CUSTOMER, NEW_CUSTOMER] },
  { action: SAVE, area: 'setup', fields: SAVED },
  { action: SAVE_REVISION, area: 'setup', fields: SAVED },
  { action: PREPARE_FOLDERS, area: 'setup', fields: [FOLDER_CHECK] },
  ...STEP_ACTIONS,
];
const FIRST_REVISION = 1;
const TITLE_TAKEN = ['RULE-PRJ-01', 'Another project already has this title.'];
/** Ends a change in which there is nothing to do. It would need an entry otherwise (AD-8). */
const NOTHING_TO_SAVE = new Error('Nothing was saved, because it is saved already');
/** Ends a change that only looked whether everything is right. */
const ONLY_TRIED = new Error('Nothing was saved, because this was only a try');

/**
 * access: the service of 04_user-access. The start makes both, and hands functions of this one to access.
 * folders, exchange, jobs: the folders module, the folder shared with RAM, and the jobs. A command has none of them.
 * library(project): what every project can choose from, and with the id of a project also its own packs, as current() of
 * 08_configuration gives it. customerChanged: see onCustomerChange, also of 08_configuration, which is made before this one.
 */
export function projectService(given) {
  const { database, now, activity, access, folders, exchange, jobs, library, customerChanged } = given;
  activity.declare(ACTIONS);
  access.declareFeatures(featuresOf(access.rolesInProject));
  const ofProjects = projectFolders(folders);
  const list = projectList({ database, now, access, exchange, jobs });
  const archiving = othersInChange('onArchive');
  const customerChange = othersInChange('onCustomerChange');
  if (customerChanged) customerChange.add(customerChanged);
  const steps = approvalSteps({ database, now, activity, access, list, onArchived: archiving.tell });
  /** The project for this person, in its current revision or in another one. row: of findProject. from: where to read. */
  const answerOf = (row, person, from = database) => {
    const revision = row.number === row.revision ? undefined : row.revision_id;
    return projectAnswer(row, store.lastStep(from, row.id, revision), person, access);
  };

  /**
   * The folders to save, inside the change: { repository: { path } or { problem }, output, isOther }. found: what "find"
   * gave for the same texts before the change, because a change cannot wait for the disk. saved: the row of the project.
   */
  const foldersToSave = (values, found, saved) => {
    const inUse = store.foldersInUse(database, saved?.id);
    const parts = KINDS.map((kind) => {
      const { field } = FOLDERS[kind];
      const text = values[field];
      if (text === (saved?.[field] ?? '')) return [kind, found?.[kind] ?? { path: text }];
      if (text === '') return [kind, { path: '' }];
      if (found?.[kind]?.text !== text) throw new Error(`The ${kind} folder was not looked up before the change`);
      const { path, problem } = found[kind];
      // Again: somebody else can have saved it a moment ago (RULE-PRJ-10).
      return [kind, path && isUsed(path, inUse) ? { problem: { reason: 'used' } } : { path, problem }];
    });
    const isOther = parts.some(([kind, { path }]) => !isSame(path ?? '\0', saved?.[FOLDERS[kind].field] ?? ''));
    return { ...Object.fromEntries(parts), isOther };
  };
  /** Only for other folders: a project keeps those that it has. */
  const problemsOfFolders = (given) =>
    Object.fromEntries(
      KINDS.filter((kind) => given.isOther && given[kind].problem).map((kind) => {
        const { problem } = given[kind];
        return [FOLDERS[kind].field, [ruleOf(problem), problemText(problem)]];
      }),
    );
  const repositoryKey = ({ repository }) => (repository.path ? pathKey(repository.path) : null);
  const textsOf = (values) => Object.fromEntries(KINDS.map((kind) => [kind, values[FOLDERS[kind].field]]));

  /** What a project of this person cannot have. except: the id of the project itself. A function, because it asks the disk. */
  const closedFor =
    (person, except = null) =>
    () =>
      ofProjects.closedFor(store.foldersInUse(database), {
        except,
        isForeign: (organization) => access.mayHaveCustomer({ person: person.id, organization }).only !== undefined,
      });

  /** Which project this person may leave out, because it is the one of the page. Any other code changes nothing. */
  const ownId = (person, code) => {
    const project = code && store.findByCode(database, code);
    return project && access.mayUse(person.id, READ_FEATURE, project) ? project.id : null;
  };

  /**
   * After a save: creates the missing folders and keeps how the check ended (RULE-PRJ-13, RULE-PRJ-22). The project stays
   * saved whatever happens here, and the next save tries it again. role: the one that allowed the save.
   */
  const prepareFolders = async (person, code, role) => {
    const project = store.findProject(database, code);
    const { repository_folder: repository, output_folder: output } = project;
    if (!repository || !output || project.folders_passed_at || project.approved_at || lockOf(project)) return;
    const problems = await ofProjects.prepare({ repository, output });
    const isSameResult = KINDS.every((kind) => problems[kind] === project[`${kind}_problem`]);
    if (isSameResult && !hasPassed(problems)) return;
    keepFolderCheck(person, project, problems, role);
  };
  const hasPassed = ({ repository, output }) => !repository && !output;
  /** How the check of these folders ended. Nothing when the project has other ones by now, or was sent meanwhile. */
  const keepFolderCheck = (person, project, problems, role) => {
    const { code, repository_folder: repository, output_folder: output, revision: number, title } = project;
    const at = timeText(now());
    try {
      database.change((transaction) => {
        if (lockOf(store.findProject(transaction, code))) throw NOTHING_TO_SAVE; // nothing changes in review (RULE-PRJ-15)
        const result = { repository, output, passedAt: hasPassed(problems) ? at : null, problems };
        if (!store.setFolderCheck(transaction, { project: project.id, number, ...result })) throw NOTHING_TO_SAVE;
        activity.write(transaction, {
          action: PREPARE_FOLDERS,
          person: { id: person.id, name: person.name, role },
          text: `prepared the folders of the project ${title}`,
          project: { id: project.id, code },
          item: { kind: 'project', code },
          changed: [
            { field: FOLDER_CHECK, before: checkText(project), after: checkText(store.findProject(transaction, code)) },
          ],
        });
      });
    } catch (error) {
      if (error !== NOTHING_TO_SAVE) throw error;
    }
  };

  /** What is taken already, and a customer that this person cannot choose: { field: [rule, text] }. */
  const problemsOf = ({ code, titleKey, customer }, person) => {
    const problems = {};
    // Archived projects count too, so nobody confuses two of them (RULE-PRJ-01, RULE-PRJ-02).
    if (store.hasTitle(database, titleKey)) problems.title = TITLE_TAKEN;
    if (store.findByCode(database, code)) problems.code = ['RULE-PRJ-02', 'Another project already uses this code.'];
    const { only } = access.mayHaveCustomer({ person: person.id, organization: customer?.id ?? null });
    if (only) problems.customer = ['RULE-ACC-04', `You can create projects only for your own company, ${only}.`];
    return problems;
  };

  /** Whether the form holds what the current revision has. The customer is compared by its name, as access does it. */
  const isSaved = (project, values) =>
    project.title === values.title &&
    project.description === values.description &&
    project.compliance_owner === values.compliance_owner &&
    project.other_domain === values.other_domain &&
    project.other_sub_domains === values.other_sub_domains &&
    areSameChoices(project, values) &&
    !values.folders.isOther &&
    keyOf(customerName(project, access)) === keyOf(values.customer);

  /** What a save of this project may not do: { field: [rule, text] }. customer: undefined when it stays. */
  const problemsOfSave = (project, { values, titleKey, customer }, person) => {
    const problems = {}; // the first one gives the message
    if (store.hasTitle(database, titleKey, project.id)) problems.title = TITLE_TAKEN;
    if (customer !== undefined) {
      const organization = customer?.id ?? null;
      const { ok, only, people } = access.mayHaveCustomer({ person: person.id, organization, project });
      if (!ok) problems.customer = ['RULE-ACC-04', only ? ownCompany(only) : peopleStay(people)];
    }
    Object.assign(problems, problemsOfChoices(values, project, library(project.id)), problemsOfFolders(values.folders));
    // After the approval nobody checks again, so what was needed for it stays (RULE-PRJ-14, RULE-PRJ-17).
    if (project.status === 'approved') {
      if (!values.description) problems.description = ['RULE-PRJ-14', 'An approved project needs a short description.'];
      if (!values.customer) problems.customer = ['RULE-PRJ-14', 'An approved project needs its customer.'];
      const had = new Map(neededChoices(project).map(({ field, isThere }) => [field, isThere]));
      for (const { field, isThere, text } of neededChoices(values))
        if (!isThere && had.get(field)) problems[field] = ['RULE-PRJ-14', `An approved project needs ${text}.`];
      for (const kind of KINDS) {
        const { field, name } = FOLDERS[kind];
        if ((project[field] || values.folders.isOther) && values.folders[kind].path === '')
          problems[field] = ['RULE-PRJ-14', `An approved project needs its folder: ${name}.`];
      }
    }
    return problems;
  };

  /** Writes what was checked. Gives the number of the revision that holds it. */
  const writeSave = (transaction, project, { values, titleKey, customer, startsNext, hasPassed }, stamp) => {
    const number = startsNext ? project.revision + 1 : project.revision;
    if (startsNext)
      store.copyRevision(transaction, { project: project.id, from: project.revision, to: number, ...stamp });
    store.updateRevision(transaction, {
      ...{ project: project.id, number, ...stamp },
      ...columnsOf(values),
      customer: customer === undefined ? project.customer_id : (customer?.id ?? null),
    });
    store.saveTicks(transaction, { project: project.id, number, lists: values, ...stamp });
    store.updateProject(transaction, { project: project.id, titleKey, number, ...stamp });
    const { repository, output, isOther } = values.folders;
    if (isOther) {
      store.updateFolders(transaction, {
        ...{ project: project.id, number, repository: repository.path, output: output.path },
        ...{ repositoryKey: repositoryKey(values.folders), passedAt: hasPassed ? stamp.at : null },
      });
    }
    const org = customer === undefined ? project.org_id : (customer?.id ?? access.ownerId());
    if (org !== project.org_id) {
      store.changeOrganization(transaction, { project: project.id, org });
      activity.customerChanged(transaction, project.id, org);
      customerChange.tell(transaction, { project: { id: project.id, org_id: org, code: project.code } });
    }
    return number;
  };

  /** Project setup is for those who may open or create a project, whichever project it is. */
  const mayOpenSetup = (id) => access.mayUse(id, READ_FEATURE) || access.mayUse(id, CREATE_FEATURE);

  const service = {
    /** For 04_user-access: whether the menu of this person has Project setup. */
    mayOpenSetup,
    /**
     * For modules that are built on this one, at their start: act(transaction, { project: { id, org_id, code }, person:
     * { id, name, role } }) runs inside the change that archives a project. When it throws, nothing is archived.
     */
    onArchive: archiving.add,
    /**
     * The same for the change that gives a project another customer: act(transaction, { project: { id, org_id: the new
     * customer, code } }). For the org_id of everything that belongs to the project (S04-4).
     */
    onCustomerChange: customerChange.add,
    /**
     * For modules that work in a project: { id, org_id, code }, or a refusal that says why nobody can work in it now
     * (BR-PRJ-11). Inside a change it sees what the change sees.
     */
    requireApproved(code) {
      const project = store.findProject(database, code);
      if (!project) throw new Refusal(404, 'not_found', 'This project does not exist, or you cannot open it.');
      if (project.is_active === 0) {
        throw new Refusal(422, 'RULE-PRJ-20', 'The project is archived. Restore it first.');
      }
      if (project.status !== 'approved') throw new Refusal(422, 'not_approved', 'The project is not approved yet.');
      return { id: project.id, org_id: project.org_id, code };
    },
    /**
     * What a run records when it starts: { revision, saved_at, mark, packs: [{ id, short_name, revision, mark }] }, packs in
     * the order of the library. The mark is another one after every save, and the same after archiving and restoring. Times
     * have whole seconds, so a save that is taken back within the same second gives the first mark again.
     */
    snapshot(code) {
      const project = store.findProject(database, code);
      return snapshotOf(project, library(project.id).packs);
    },
    /**
     * For the prompts of a stage, and for what it can suggest: { title, description, customer, domains, regions, data_types,
     * packs: [{ id, short_name, name }] }. The others are texts or lists of texts, empty when nothing was entered.
     */
    describe(code) {
      const project = store.findProject(database, code);
      const { title, description } = project;
      return {
        title,
        description,
        customer: customerName(project, access),
        ...namesOfChoices(project, library(project.id)),
      };
    },
    /**
     * For modules that write documents: the real path of the output folder of now, also of an archived project, or null when
     * it has none. It is the only folder in which SIA writes (RULE-PRJ-13).
     */
    outputFolder: (code) => store.findProject(database, code)?.output_folder || null,
    /** For 04_user-access: { id, org_id: the customer }, or undefined. */
    findProject: (code) => store.findByCode(database, code),
    /** For 04_user-access: { code, title }, or undefined. */
    projectWithId: (id) => store.findById(database, id),
    /**
     * For lists of other modules, of these ids: [{ id, code, title, customer: its name, or null when the project names none,
     * archived }]. An id that does not exist is left out.
     */
    overviewOf: (ids) =>
      store.overviews(database, ids).map((row) => ({
        ...{ id: row.id, code: row.code, title: row.title },
        ...{ customer: customerName(row, access) || null, archived: row.is_active === 0 },
      })),
    /** For 08_configuration: [{ id, title, packs: ids }] of every project that has a pack now. Not archived ones. */
    projectsWithPacks: () =>
      [...Map.groupBy(store.packsInUse(database), ({ id }) => id)].map(([id, rows]) => ({
        ...{ id, title: rows[0].title, packs: rows.map(({ pack }) => pack) },
      })),
    /** For 04_user-access: the ids of the projects of an organization, also of archived ones. */
    projectsOfCustomer: (organization) => store.idsOfCustomer(database, organization),

    /** The projects that this person may see. query: { status, limit, for_setup }. */
    listProjects(person, { status, limit, for_setup }) {
      if (for_setup && !mayOpenSetup(person.id)) {
        throw new Refusal(403, 'not_allowed', 'Ask a project admin to make a change, or to give you access.');
      }
      const ids = access.projectsOf(person.id, 'project.list');
      const rows = store.listProjects(database, { ids, status, limit: limit + 1 });
      const canOpen = access.projectsOf(person.id, READ_FEATURE);
      const opened = new Set(canOpen);
      const mayCreate = access.mayUse(person.id, CREATE_FEATURE);
      return {
        data: projectRows(rows.slice(0, limit), {
          access,
          domains: library().domains,
          mayOpen: (id) => canOpen === 'all' || opened.has(id),
        }),
        more: rows.length > limit,
        waiting: store.countInReview(database, access.projectsOf(person.id, 'project.approve')),
        can: { create: mayCreate ? { ok: true } : { ok: false, why: 'Ask a project admin or a platform admin.' } },
      };
    },

    /**
     * Saves a new project as a draft in r0.1, with its creator as project admin.
     * person: what the check gave. given: { code, profile }. change: the one of the request key. found: its folders, see
     * createWithFolders.
     */
    createProject(person, { code, profile }, change, found) {
      const values = readProfile(profile);
      return change((transaction) => {
        // Again: the check was before the content arrived, and a role that was taken away counts at once (RULE-ACC-10).
        const role = access.roleWith(person.id, CREATE_FEATURE);
        if (!role) {
          throw new Refusal(403, 'not_allowed', 'You cannot create a project any more. Ask a project admin.');
        }
        const stamp = { at: timeText(now()), by: person.id };
        const customer = values.customer && access.organizationNamed(transaction, values.customer, person.id);
        const titleKey = keyOf(values.title);
        const folders = foldersToSave(values, found);
        values.packs_removed = removedPacks(values);
        refuse({
          ...problemsOf({ code, titleKey, customer }, person),
          ...problemsOfFolders(folders),
          ...problemsOfChoices(values, undefined, library()),
        });
        const org = customer ? customer.id : access.ownerId();
        const id = store.addProject(transaction, {
          ...{ org, code, titleKey, repositoryKey: repositoryKey(folders) },
          ...stamp,
        });
        store.addRevision(transaction, {
          ...{ org, project: id, number: FIRST_REVISION, ...stamp },
          ...columnsOf(values),
          customer: customer ? customer.id : null,
          ...{ repository: folders.repository.path, output: folders.output.path },
        });
        store.saveTicks(transaction, { project: id, number: FIRST_REVISION, lists: values, ...stamp });
        activity.write(transaction, {
          action: CREATE,
          person: { id: person.id, name: person.name, role },
          text: `created the project ${values.title}`,
          project: { id, code },
          item: { kind: 'project', code },
          changed: customer
            ? [
                {
                  field: customer.isNew ? NEW_CUSTOMER : CUSTOMER,
                  before: '',
                  after: access.nameOfOrganization(customer.id),
                },
              ]
            : [],
        });
        access.addProjectAdmin(transaction, { id, org_id: org, code }, { id: person.id, name: person.name, role });
        return answerOf(store.findProject(transaction, code), person, transaction);
      });
    },

    /**
     * The same with its folders. They are created after the save, which is what counts. The answer that a repeat gets too
     * is from before that, so the page reads the project afterwards (S03-5).
     */
    async createWithFolders(person, given, change) {
      const values = readProfile(given.profile);
      const found = await ofProjects.find(textsOf(values), { inUse: closedFor(person) });
      service.createProject(person, given, change, found);
      await prepareFolders(person, given.code, access.roleWith(person.id, CREATE_FEATURE) ?? person.role);
    },

    /**
     * Saves the whole form (RULE-PRJ-18). person: what the check gave. given: { version: the one that the page saw,
     * save: update or revision, profile }. found: its folders, see saveWithFolders. hasPassed: other folders are there and
     * have passed the check. isTry: says no as a save would, and writes nothing.
     */
    saveProject(person, code, { version, save, profile }, { found, hasPassed = false, isTry = false } = {}) {
      const values = readProfile(profile);
      try {
        return database.change((transaction) => {
          const project = store.findProject(transaction, code);
          values.folders = foldersToSave(values, found, project);
          values.packs_removed = removedPacks(values, project);
          // Again: a role that was taken away while the content was on its way counts at once (RULE-ACC-10).
          const role = access.roleWith(person.id, SAVE_FEATURE, project);
          if (!role) {
            throw new Refusal(403, 'not_allowed', 'You cannot change this project any more. Ask a project admin.');
          }
          const isSame = isSaved(project, values);
          if (isSame && isRepeat(project, { version, save }, person)) throw NOTHING_TO_SAVE;
          if (project.version !== version) throw conflict(project, person, access);
          const lock = lockOf(project);
          if (lock) throw new Refusal(422, ...lock);
          if (isSame && save === 'update') throw NOTHING_TO_SAVE;

          let customer; // undefined: it stays. null: none any more
          if (keyOf(customerName(project, access)) !== keyOf(values.customer)) {
            customer = values.customer ? access.organizationNamed(transaction, values.customer, person.id) : null;
          }
          const form = {
            ...{ values, customer, titleKey: keyOf(values.title) },
            // RULE-PRJ-17. And runs may have written in the folders of an approved project, so their revision stays (RULE-PRJ-10).
            startsNext:
              save === 'revision' ||
              project.approved_at !== null ||
              (project.status === 'approved' && values.folders.isOther),
            hasPassed,
          };
          refuse(problemsOfSave(project, form, person));
          if (isTry) throw ONLY_TRIED;
          // Nobody checks an approved project again, so its folders have to be ready before (RULE-PRJ-14).
          if (project.status === 'approved' && values.folders.isOther && !hasPassed)
            throw new Error('The folders of an approved project were not prepared before the save');
          const number = writeSave(transaction, project, form, { at: timeText(now()), by: person.id });
          const after = store.findProject(transaction, code);
          list.startIfOther(transaction, project, after);
          activity.write(transaction, {
            action: save === 'revision' ? SAVE_REVISION : SAVE,
            person: { id: person.id, name: person.name, role },
            text: `saved the project ${values.title} ${form.startsNext ? 'as the new revision' : 'in'} ${revisionText(number)}`,
            project: { id: project.id, code },
            item: { kind: 'project', code },
            changed: differences(project, after, {
              access,
              library: library(project.id),
              customerField: customer?.isNew ? NEW_CUSTOMER : CUSTOMER,
            }),
          });
          return answerOf(after, person, transaction);
        });
      } catch (error) {
        if (error === ONLY_TRIED) return undefined;
        if (error !== NOTHING_TO_SAVE) throw error;
        return service.getProject(person, code);
      }
    },

    /**
     * The same with its folders. Missing ones are created after the save, and the answer says how that went. The next save
     * tries it again, also without another change.
     */
    async saveWithFolders(person, code, given) {
      const values = readProfile(given.profile);
      const project = store.findProject(database, code);
      const saved = Object.fromEntries(KINDS.map((kind) => [kind, project[FOLDERS[kind].field]]));
      const found = await ofProjects.find(textsOf(values), {
        inUse: closedFor(person, project.id),
        saved,
      });
      const isOther = KINDS.some((kind) => found[kind].path && !isSame(found[kind].path, saved[kind]));
      let hasPassed = false;
      if (project.status === 'approved' && isOther) {
        service.saveProject(person, code, given, { found, isTry: true });
        const problems = await ofProjects.prepare({ repository: found.repository.path, output: found.output.path });
        // The disk can be slow. When the project has changed meanwhile, that is the answer, and not the folders.
        if (KINDS.some((kind) => problems[kind])) service.saveProject(person, code, given, { found, isTry: true });
        refuse(
          Object.fromEntries(
            KINDS.filter((kind) => problems[kind]).map((kind) => [
              FOLDERS[kind].field,
              ['RULE-PRJ-14', problemText({ reason: problems[kind] })],
            ]),
          ),
        );
        hasPassed = true;
      }
      service.saveProject(person, code, given, { found, hasPassed });
      await prepareFolders(person, code, access.roleWith(person.id, SAVE_FEATURE, project) ?? person.role);
      return service.getProject(person, code);
    },

    /**
     * What fits so far. given: { title, description, customer, code: only for a project that is saved, chosen_code: typed
     * for a new one, repository_folder: the one that the person chose, and the domains, regions, data types and packs }.
     */
    async suggest(person, given) {
      const { title, customer, code, chosen_code, repository_folder: chosen } = given;
      // The code of a saved project is fixed (RULE-PRJ-03).
      const free = code ? null : suggestCode(title, (one) => store.findByCode(database, one) !== undefined);
      const about = { title, customer, code: code ?? chosen_code ?? free, chosen };
      const own = ownId(person, code);
      const saved = own ? store.findProject(database, code).packs : [];
      const { domains, packs, not_covered: notices } = library(own);
      const suggested = {
        code: free,
        domains: suggestDomains(given, domains),
        packs: suggestPacks(given, saved, packs),
        not_covered: notCovered(given, notices),
      };
      return { data: { ...suggested, ...(await ofProjects.suggest(about, closedFor(person, own))) } };
    },

    /** What can be chosen in the form, and where the folders are. code: of a saved project, for the packs that only it has. */
    async getProjectOptions(person, code) {
      return { data: { ...optionsOf(library(ownId(person, code))), workspace: await ofProjects.workspace() } };
    },

    /** The folders inside one, for choosing (PRJ-15). Folders of projects that this person may not open are left out. */
    async listFolders(person, near) {
      const canOpen = access.projectsOf(person.id, READ_FEATURE);
      const { open = [], hidden = [] } = Object.groupBy(store.foldersInUse(database), ({ id }) =>
        canOpen === 'all' || canOpen.includes(id) ? 'open' : 'hidden',
      );
      return { data: await ofProjects.list(near, { open, hidden }) };
    },

    /** One line for each folder, before it is saved. given: { code: only for a project that is saved, both folders }. */
    async checkFolders(person, given) {
      const texts = Object.fromEntries(KINDS.map((kind) => [kind, given[FOLDERS[kind].field].trim()]));
      return { data: await ofProjects.check(texts, closedFor(person, ownId(person, given.code))) };
    },

    /** One project in its current revision. The check has found it already. */
    getProject: (person, code) => answerOf(store.findProject(database, code), person),

    /** The project as it was in one revision, for example r0.1. Its names are those of today. */
    getRevision(person, code, revision) {
      const row = store.findProject(database, code, revisionNumber(revision));
      if (!row) throw new Refusal(404, 'not_found', 'This revision does not exist.');
      return answerOf(row, person);
    },

    /** The newest revisions first (BR-PRJ-13). */
    listRevisions(code, { limit }) {
      const rows = store.listRevisions(database, code, limit + 1);
      return {
        data: rows.slice(0, limit).map(({ number, changed_at, changed_by, approved_at }) => ({
          revision: revisionText(number),
          saved_at: changed_at,
          saved_by: access.nameOfUser(changed_by),
          approved_at,
        })),
        more: rows.length > limit,
      };
    },

    /**
     * Sends a complete draft for approval. Its folders are made and checked again first, because nobody checks them
     * after the approval (RULE-PRJ-14). given: { version }.
     */
    async sendProject(person, code, given) {
      const isRepeat = steps.take(person, code, 'sent', given, { isTry: true });
      if (!isRepeat) {
        const project = store.findProject(database, code);
        const { repository_folder: repository, output_folder: output } = project;
        const problems = await ofProjects.prepare({ repository, output });
        if (!hasPassed(problems)) {
          // The disk can be slow. When the project has changed meanwhile, that is the answer, and not the folders of before.
          if (steps.take(person, code, 'sent', given, { isTry: true })) return service.getProject(person, code);
          keepFolderCheck(person, project, problems, access.roleWith(person.id, SEND_FEATURE, project) ?? person.role);
          const lines = savedLines({ repository_problem: problems.repository, output_problem: problems.output });
          const texts = lines.filter(({ result }) => result === 'blocking').map(({ text }) => text);
          throw new Refusal(422, 'RULE-PRJ-14', `The folder check does not pass any more. ${texts.join(' ')}`);
        }
        steps.take(person, code, 'sent', given);
      }
      return service.getProject(person, code);
    },
    withdrawProject(person, code, given) {
      steps.take(person, code, 'withdrawn', given);
      return service.getProject(person, code);
    },
    /** RULE-PRJ-17: the revision never changes from then on. */
    approveProject(person, code, given) {
      steps.take(person, code, 'approved', given);
      return service.getProject(person, code);
    },
    /** given: { version, comment }. */
    sendProjectBack(person, code, given) {
      steps.sendBack(person, code, given);
      return service.getProject(person, code);
    },
    /** RULE-PRJ-20. Nothing is deleted: there is no way to do that. given: { version }, as for the other steps. */
    archiveProject(person, code, given) {
      steps.take(person, code, 'archived', given);
      return service.getProject(person, code);
    },
    restoreProject(person, code, given) {
      steps.take(person, code, 'restored', given);
      return service.getProject(person, code);
    },

    /** Every night: rows in use that point to nothing (S04-2). Gives [{ table, column, rows }]. */
    lostRows() {
      const nameOf = (column, id) =>
        ['org_id', 'customer_id'].includes(column) ? access.nameOfOrganization(id) : access.nameOfUser(id);
      const lost = store.idsOfOthers(database).filter(({ column, id }) => nameOf(column, id) === undefined);
      const places = Map.groupBy(lost, ({ table, column }) => `${table} ${column}`);
      const sums = [...places.values()].map(sumOf);
      // A pack of one project is there only for that one.
      const unknown = Map.groupBy(lostChoices(store.idsOfLibrary(database), library()), ({ project }) => project);
      const choices = Map.groupBy(
        [...unknown].flatMap(([project, used]) => lostChoices(used, library(project))),
        ({ table, column }) => `${table} ${column}`,
      );
      return [...sums, ...[...choices.values()].map(sumOf), ...store.lostRows(database).map((row) => ({ ...row }))];
    },
  };
  return service;
}

/** What other modules do inside a change of this one. name: of the function with which they say so. */
function othersInChange(name) {
  const acts = [];
  return {
    add: (act) => {
      acts.push(act);
    },
    tell(...given) {
      for (const act of acts) {
        const result = act(...given);
        if (typeof result?.then !== 'function') continue;
        result.then(undefined, () => {}); // its own error would stop the server
        throw new Error(`What is done with ${name} cannot be waited for, so it has to be part of the change`);
      }
    },
  };
}

/** list: rows of the same table and column. */
const sumOf = (list) => {
  const [{ table, column }] = list;
  return { table, column, rows: list.reduce((sum, { rows }) => sum + rows, 0) };
};

/** What the form says, as the store names it. Ticks, customer and folders are saved in other ways. */
const columnsOf = (values) => ({
  ...{ title: values.title, description: values.description, owner: values.compliance_owner },
  ...{ primary: values.primary_domain, otherDomain: values.other_domain, secondary: values.secondary_domain },
  otherSubDomains: values.other_sub_domains,
});

/** For the entry: never a path. */
const checkText = (row) =>
  savedLines(row)
    .filter(({ result }) => result === 'blocking')
    .map(({ text }) => text)
    .join(' ') || (row.folders_passed_at ? 'Passed' : 'Not checked yet');

const ownCompany = (name) => `The customer has to stay your own company, ${name}.`;
const peopleStay = (people) =>
  people === 1
    ? '1 person of another company has a role in this project. Take the role away first.'
    : `${people} people of another company have a role in this project. Take their roles away first.`;

/**
 * Whether this person made this save before, as the last change, and only the answer was lost (S03-4). A save changes
 * project and revision with one stamp, and "revision" also makes the revision with it. The caller compares the content.
 * A stamp has whole seconds. So when one person starts a revision and changes it again within a second, a third request
 * for another revision with that same text counts as a repeat. Its text is saved then, only not in a further revision.
 */
function isRepeat(project, { version, save }, person) {
  const startedNext = project.revision > FIRST_REVISION && project.created_at === project.changed_at;
  return (
    project.version === version + 1 &&
    project.project_changed_by === person.id &&
    wasSaved(project) &&
    (save === 'update' || startedNext)
  );
}

/** AD-9: who changed it and when. */
function conflict(project, person, access) {
  const by = access.nameOfUser(project.project_changed_by);
  const message =
    project.project_changed_by === person.id
      ? 'You changed this project in the meantime, for example in another window. Your text is still on this page.'
      : `${by} changed this project while you were working on it. Your text is still on this page.`;
  return new Refusal(409, 'changed', message, { changed: { at: project.project_changed_at, by } });
}

/** BR-ACT-04: what is different after a save, for its entry. before and after: rows of findProject. */
function differences(before, after, { access, library, customerField }) {
  const textsOf = (row) => [
    [REVISION, revisionText(row.revision)],
    [TITLE, row.title],
    [DESCRIPTION, row.description],
    [customerField, customerName(row, access)],
    ...choiceTexts(row, library),
    [OWNER, row.compliance_owner],
    ...KINDS.map((kind) => [FOLDERS[kind].name, row[FOLDERS[kind].field]]),
  ];
  const now = new Map(textsOf(after));
  return textsOf(before)
    .map(([field, text]) => ({ field, before: text, after: now.get(field) }))
    .filter((one) => one.before !== one.after);
}

/** Names every wrong field at once. The first one gives the code and the message. */
function refuse(problems) {
  const [first] = Object.values(problems);
  if (!first) return;
  const fields = Object.fromEntries(Object.entries(problems).map(([field, [, text]]) => [field, text]));
  throw new Refusal(422, first[0], first[1], { fields });
}

/** The routes of the projects. An operation without a handler is not built yet. */
export const projectApi = (projects) => ({
  contract,
  handlers: {
    createProject: ({ person, body, change }) => projects.createWithFolders(person, body, change),
    listProjects: ({ person, query }) => projects.listProjects(person, query),
    saveProject: ({ person, path, body }) => projects.saveWithFolders(person, path.code, body),
    getProject: ({ person, path }) => projects.getProject(person, path.code),
    getRevision: ({ person, path }) => projects.getRevision(person, path.code, path.revision),
    listRevisions: ({ path, query }) => projects.listRevisions(path.code, query),
    sendProject: ({ person, path, body }) => projects.sendProject(person, path.code, body),
    withdrawProject: ({ person, path, body }) => projects.withdrawProject(person, path.code, body),
    approveProject: ({ person, path, body }) => projects.approveProject(person, path.code, body),
    sendProjectBack: ({ person, path, body }) => projects.sendProjectBack(person, path.code, body),
    archiveProject: ({ person, path, body }) => projects.archiveProject(person, path.code, body),
    restoreProject: ({ person, path, body }) => projects.restoreProject(person, path.code, body),
    getProjectOptions: ({ person, query }) => projects.getProjectOptions(person, query.code),
    suggest: ({ person, body }) => projects.suggest(person, body),
    listFolders: ({ person, query }) => projects.listFolders(person, query.near),
    checkFolders: ({ person, body }) => projects.checkFolders(person, body),
  },
});
