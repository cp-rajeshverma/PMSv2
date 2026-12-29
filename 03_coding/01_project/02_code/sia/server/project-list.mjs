// The project list for RAM: a job writes the complete list as a numbered file into the exchange folder (AD-6, AD-10).
import { timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import { customerName } from './answer.mjs';
import schema from './project-list.schema.json' with { type: 'json' };
import * as store from './store.mjs';

const JOB = 'project_list_publish';
const KIND = 'project-list';
const FORMAT = 1;

/** exchange, jobs: of the server. A command has none, and changes no project. */
export function projectList({ database, now, access, exchange, jobs }) {
  /** What RAM is told about a project. */
  const lineOf = (row) => ({
    code: row.code,
    title: row.title,
    customer: customerName(row, access),
    status: row.is_active === 0 ? 'archived' : 'approved',
  });

  /** Always what is true now. So a repeat, or a job that had to wait, never says something old. */
  const write = async () => {
    const projectsNow = () => store.approvedProjects(database).map(lineOf);
    // Such a project never leaves the list, so an empty one tells nothing. It can come from a wrong DATABASE_FILE.
    if (projectsNow().length === 0) return;
    // From the folder: after a restore the database can be behind. Jobs of one kind run one after the other.
    const sequence = (await exchange.highest(KIND, null)) + 1;
    const about = { format: FORMAT, kind: KIND, sequence, time: timeText(now()), project: null };
    // Only now: the folder can be slow, and somebody can have archived a project meanwhile.
    await exchange.write({ ...about, projects: projectsNow() }, { [FORMAT]: schema });
  };
  // Every night too: for a list whose attempts all failed, and after the exchange folder or the database was replaced.
  jobs?.declare({ kind: JOB, run: write, waits: [1, 5, 25, 125], hour: 3 });

  const textOf = (row) => (row.status === 'approved' ? JSON.stringify(lineOf(row)) : '');
  return {
    /** Inside a change. before and after: rows of findProject. Starts the job when RAM has to know about the difference. */
    startIfOther(transaction, before, after) {
      if (textOf(before) !== textOf(after)) jobs.start(transaction, JOB);
    },
  };
}
