// The projects of SIA. Every rule about them is here (ADR-010). Other modules use only this file.
import { timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { keyOf } from '../../../../00_foundation/02_code/packages/text.mjs';
import { customerName, lockOf, projectAnswer, projectRows, revisionText } from './answer.mjs';
import contract from './contract.json' with { type: 'json' };
import { featuresOf } from './features.mjs';
import { readProfile } from './profile.mjs';
import * as store from './store.mjs';
import { suggestCode } from './suggest.mjs';

const CREATE = 'project_create';
const SAVE = 'project_save';
const SAVE_REVISION = 'project_save_revision';
const CREATE_FEATURE = 'project.create';
const READ_FEATURE = 'project.read';
const CUSTOMER = 'Customer';
const NEW_CUSTOMER = 'New customer';
const TITLE = 'Title';
const DESCRIPTION = 'Description';
const OWNER = 'Compliance owner';
const REVISION = 'Revision';
const SAVED = [REVISION, TITLE, DESCRIPTION, CUSTOMER, NEW_CUSTOMER, OWNER];
const ACTIONS = [
  { action: CREATE, area: 'setup', fields: [CUSTOMER, NEW_CUSTOMER] },
  { action: SAVE, area: 'setup', fields: SAVED },
  { action: SAVE_REVISION, area: 'setup', fields: SAVED },
];
const FIRST_REVISION = 1;
const TITLE_TAKEN = ['RULE-PRJ-01', 'Another project already has this title.'];
/** Ends a change in which there is nothing to do. It would need an entry otherwise (AD-8). */
const NOTHING_TO_SAVE = new Error('Nothing was saved, because it is saved already');

/** access: the service of 04_user-access. The start makes both, and hands three functions of this one to access. */
export function projectService({ database, now, activity, access }) {
  activity.declare(ACTIONS);
  access.declareFeatures(featuresOf(access.rolesInProject));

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
    keyOf(customerName(project, access)) === keyOf(values.customer);

  /** What a save of this project may not do: { field: [rule, text] }. customer: undefined when it stays. */
  const problemsOfSave = (project, { values, titleKey, customer }, person) => {
    const problems = {};
    if (store.hasTitle(database, titleKey, project.id)) problems.title = TITLE_TAKEN;
    if (customer !== undefined) {
      const organization = customer?.id ?? null;
      const { ok, only, people } = access.mayHaveCustomer({ person: person.id, organization, project });
      if (!ok) problems.customer = ['RULE-ACC-04', only ? ownCompany(only) : peopleStay(people)];
    }
    // After the approval nobody checks again, so what was needed for it stays (RULE-PRJ-14, RULE-PRJ-17).
    if (project.status === 'approved') {
      if (!values.description) problems.description = ['RULE-PRJ-14', 'An approved project needs a short description.'];
      if (!values.customer) problems.customer = ['RULE-PRJ-14', 'An approved project needs its customer.'];
    }
    return problems;
  };

  /** Writes what was checked. Gives the number of the revision that holds it. */
  const writeSave = (transaction, project, { values, titleKey, customer, startsNext }, stamp) => {
    const number = startsNext ? project.revision + 1 : project.revision;
    if (startsNext)
      store.copyRevision(transaction, { project: project.id, from: project.revision, to: number, ...stamp });
    store.updateRevision(transaction, {
      ...{ project: project.id, number, ...stamp },
      ...{ title: values.title, description: values.description, owner: values.compliance_owner },
      customer: customer === undefined ? project.customer_id : (customer?.id ?? null),
    });
    store.updateProject(transaction, { project: project.id, titleKey, number, ...stamp });
    if (customer !== undefined) {
      store.changeOrganization(transaction, { project: project.id, org: customer?.id ?? access.ownerId() });
    }
    return number;
  };

  /** Project setup is for those who may open or create a project, whichever project it is. */
  const mayOpenSetup = (id) => access.mayUse(id, READ_FEATURE) || access.mayUse(id, CREATE_FEATURE);

  return {
    /** For 04_user-access: whether the menu of this person has Project setup. */
    mayOpenSetup,
    /** For 04_user-access: { id, org_id: the customer }, or undefined. */
    findProject: (code) => store.findByCode(database, code),
    /** For 04_user-access: { code, title }, or undefined. */
    projectWithId: (id) => store.findById(database, id),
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
        data: projectRows(rows.slice(0, limit), access, (id) => canOpen === 'all' || opened.has(id)),
        more: rows.length > limit,
        waiting: store.countInReview(database, access.projectsOf(person.id, 'project.approve')),
        can: { create: mayCreate ? { ok: true } : { ok: false, why: 'Ask a project admin or a platform admin.' } },
      };
    },

    /**
     * Saves a new project as a draft in r0.1, with its creator as project admin.
     * person: what the check gave. given: { code, profile }. change: the one of the request key.
     */
    createProject(person, { code, profile }, change) {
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
        refuse(problemsOf({ code, titleKey, customer }, person));
        const org = customer ? customer.id : access.ownerId();
        const id = store.addProject(transaction, { org, code, titleKey, ...stamp });
        store.addRevision(transaction, {
          ...{ org, project: id, number: FIRST_REVISION, ...stamp },
          ...{ title: values.title, description: values.description, owner: values.compliance_owner },
          customer: customer ? customer.id : null,
        });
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
        return projectAnswer(store.findProject(transaction, code), person, access);
      });
    },

    /**
     * Saves the whole form (RULE-PRJ-18). person: what the check gave. given: { version: the one that the page saw,
     * save: update or revision, profile }.
     */
    saveProject(person, code, { version, save, profile }) {
      const values = readProfile(profile);
      try {
        return database.change((transaction) => {
          const project = store.findProject(transaction, code);
          // Again: a role that was taken away while the content was on its way counts at once (RULE-ACC-10).
          const role = access.roleWith(person.id, 'project.update', project);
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
            startsNext: save === 'revision' || project.approved_at !== null, // RULE-PRJ-17
          };
          refuse(problemsOfSave(project, form, person));
          const number = writeSave(transaction, project, form, { at: timeText(now()), by: person.id });
          const after = store.findProject(transaction, code);
          activity.write(transaction, {
            action: save === 'revision' ? SAVE_REVISION : SAVE,
            person: { id: person.id, name: person.name, role },
            text: `saved the project ${values.title} ${form.startsNext ? 'as the new revision' : 'in'} ${revisionText(number)}`,
            project: { id: project.id, code },
            item: { kind: 'project', code },
            changed: differences(project, after, { access, customerField: customer?.isNew ? NEW_CUSTOMER : CUSTOMER }),
          });
          return projectAnswer(after, person, access);
        });
      } catch (error) {
        if (error !== NOTHING_TO_SAVE) throw error;
        return projectAnswer(store.findProject(database, code), person, access);
      }
    },

    /**
     * What fits the text so far. given: { title, code: only for a project that is saved, and what is chosen }.
     * Domains and packs come with the library, and the default folders with the story about folders.
     */
    suggest: ({ title, code }) => ({
      data: {
        // The code of a saved project is fixed (RULE-PRJ-03).
        code: code === undefined ? suggestCode(title, (one) => store.findByCode(database, one) !== undefined) : null,
        ...{ domains: [], packs: [], not_covered: [], repository_folder: '', output_folder: '' },
      },
    }),

    /** One project in its current revision. The check has found it already. */
    getProject: (person, code) => projectAnswer(store.findProject(database, code), person, access),

    /** Every night: rows in use that point to nothing (S04-2). Gives [{ table, column, rows }]. */
    lostRows() {
      const nameOf = (column, id) =>
        ['org_id', 'customer_id'].includes(column) ? access.nameOfOrganization(id) : access.nameOfUser(id);
      const lost = store.idsOfOthers(database).filter(({ column, id }) => nameOf(column, id) === undefined);
      const places = Map.groupBy(lost, ({ table, column }) => `${table} ${column}`);
      const sums = [...places.values()].map((list) => {
        const [{ table, column }] = list;
        return { table, column, rows: list.reduce((sum, { rows }) => sum + rows, 0) };
      });
      return [...sums, ...store.lostRows(database).map((row) => ({ ...row }))];
    },
  };
}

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
  const wasSave =
    project.changed_at === project.project_changed_at && project.changed_by === project.project_changed_by;
  const startedNext = project.revision > FIRST_REVISION && project.created_at === project.changed_at;
  return (
    project.version === version + 1 &&
    project.project_changed_by === person.id &&
    wasSave &&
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
function differences(before, after, { access, customerField }) {
  const parts = [
    [REVISION, (row) => revisionText(row.revision)],
    [TITLE, (row) => row.title],
    [DESCRIPTION, (row) => row.description],
    [customerField, (row) => customerName(row, access)],
    [OWNER, (row) => row.compliance_owner],
  ];
  return parts
    .map(([field, read]) => ({ field, before: read(before), after: read(after) }))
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
    createProject: ({ person, body, change }) => projects.createProject(person, body, change),
    listProjects: ({ person, query }) => projects.listProjects(person, query),
    saveProject: ({ person, path, body }) => projects.saveProject(person, path.code, body),
    getProject: ({ person, path }) => projects.getProject(person, path.code),
    suggest: ({ body }) => projects.suggest(body),
  },
});
