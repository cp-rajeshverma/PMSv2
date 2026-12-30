// Invented texts of the chunks that pass every check, and answers of an assistant around them.

const table = (columns, ...rows) =>
  [columns, columns.map(() => '---'), ...rows].map((cells) => `| ${cells.join(' | ')} |`).join('\n');
const NONE = 'Not applicable: for internal use only.';

const A = `## 1. Document control

StaffDesk, first draft.

## 2. Introduction

An application for attendance, leave and payroll.

## 3. Vision statement

Employees record their attendance and apply for leave in one place.

## 4. Business domain and context

Human resources of an IT services company in India.
`;

/** goals: [id, objective, target]. */
export const objectives = (...goals) => `## 5. Objectives

${table(
  ['Id', 'Objective', 'How it is measured', 'Target', 'Priority'],
  ...goals.map(([id, objective, target]) => [id, objective, 'Counted each month', target, 'Must']),
)}

## 6. Products and services

${NONE}

## 7. Market

${NONE}
`;
const B = objectives(
  ['OBJ-01', 'Salaries are ready faster', '1 day instead of 4'],
  ['OBJ-02', 'No paper registers for leave', 'Open'],
);

const C = `## 8. Users

### 8.1 Kinds of users

${table(
  ['Id', 'User', 'Who they are', 'Main goals', 'Problems today', 'Comfort with technology', 'How often', 'Devices'],
  ['PER-01', 'Employee', 'Everybody in the company', 'Apply for leave', 'Paper forms', 'Medium', 'Every day', 'Phone'],
)}

### 8.2 Who uses what

${table(['Feature', 'PER-01'], ['FEAT-01', 'Uses'])}

## 9. Key features

${table(
  ['Id', 'Feature', 'In plain words', 'Users', 'Objectives', 'Priority', 'Phase'],
  ['FEAT-01', 'Apply for leave', 'An employee asks for days off', 'PER-01', 'OBJ-01, OBJ-02', 'Must', 'First version'],
)}
`;

const E = `## 11. Expectations

${table(['Id', 'Expectation, in the words of the person', 'Raised by'], ['EXP-01', 'It must be easy', 'Employees'])}

## 12. Constraints and givens

### 12.1 Business constraints

${table(['Id', 'Kind', 'Statement'], ['CON-01', 'Time', 'First version by March'])}

### 12.2 Technical givens

${table(['Id', 'Statement', 'Area'], ['TG-01', 'It must use the sign-in of our company', 'Security'])}

## 13. Scope

${table(['In the first version', 'Later', 'Not included, and why'], ['FEAT-01 Apply for leave', 'None', 'Travel claims'])}

## 14. Assumptions, risks and dependencies

${table(['Id', 'Kind', 'Statement', 'Effect'], ['ARD-01', 'Risk', 'Few people answer', 'Later start'])}

## 15. Forward traceability

${table(['Objective', 'Feature', 'Journey', 'Requirement'], ['OBJ-02', 'FEAT-01', '', ''])}

## 16. Open questions

The open questions of this document are records of their own, with owner, answer used for now and what they block.
`;

/** Without D: its tables come from the prompt. */
export const TEXTS = { A, B, C, E };

/** As an assistant gives it: a polite sentence around a code block. */
export const answerWith = (text, questions = []) =>
  `Here you are:\n\`\`\`\n=== SIA TEXT ===\n${text.trim()}\n=== SIA QUESTIONS ===\n${JSON.stringify(questions)}\n=== SIA END ===\n\`\`\`\n`;
