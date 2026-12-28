// The projects of SIA. Every rule about them is here (ADR-010). Other modules use only this file.
import { timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { keyOf } from '../../../../00_foundation/02_code/packages/text.mjs';
import { projectAnswer } from './answer.mjs';
import contract from './contract.json' with { type: 'json' };
import { featuresOf } from './features.mjs';
import { readProfile } from './profile.mjs';
import * as store from './store.mjs';

const CREATE = 'project_create';
const CREATE_FEATURE = 'project.create';
const CUSTOMER = 'Customer';
const NEW_CUSTOMER = 'New customer';
const ACTIONS = [{ action: CREATE, area: 'setup', fields: [CUSTOMER, NEW_CUSTOMER] }];
const FIRST_REVISION = 1;

/** access: the service of 04_user-access. The start makes both, and hands findProject and projectWithId to access. */
export function projectService({ database, now, activity, access }) {
  activity.declare(ACTIONS);
  access.declareFeatures(featuresOf(access.rolesInProject));

  /** What is taken already, and a customer that this person cannot choose: { field: [rule, text] }. */
  const problemsOf = ({ code, titleKey, customer }, person) => {
    const problems = {};
    // Archived projects count too, so nobody confuses two of them (RULE-PRJ-01, RULE-PRJ-02).
    if (store.hasTitle(database, titleKey)) problems.title = ['RULE-PRJ-01', 'Another project already has this title.'];
    if (store.findByCode(database, code)) problems.code = ['RULE-PRJ-02', 'Another project already uses this code.'];
    const { only } = access.mayHaveCustomer({ person: person.id, organization: customer?.id ?? null });
    if (only) problems.customer = ['RULE-ACC-04', `You can create projects only for your own company, ${only}.`];
    return problems;
  };

  return {
    /** For 04_user-access: { id, org_id: the customer }, or undefined. */
    findProject: (code) => store.findByCode(database, code),
    /** For 04_user-access: { code, title }, or undefined. */
    projectWithId: (id) => store.findById(database, id),

    /**
     * Saves a new project as a draft in r0.1, with its creator as project admin.
     * person: what the check gave. given: { code, profile }. change: the one of the request key.
     */
    createProject(person, { code, profile }, change) {
      const values = readProfile(profile);
      return change((transaction) => {
        // Again: the check was before the content arrived, and a role that was taken away counts at once (RULE-ACC-10).
        if (!access.mayUse(person.id, CREATE_FEATURE)) {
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
          person: { id: person.id, name: person.name, role: person.role },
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
        access.addProjectAdmin(transaction, { id, org_id: org, code }, person);
        return projectAnswer(store.findProject(transaction, code), person, access);
      });
    },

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
    getProject: ({ person, path }) => projects.getProject(person, path.code),
  },
});
