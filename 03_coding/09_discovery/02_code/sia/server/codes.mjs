// The ids that people see: EXP-008, NT-0012 for a business requirement and T-0012 for a technical one.
const PREFIX = { business: 'NT', technical: 'T' };
/** As in the contract: nothing behind it has a place for another digit. */
export const HIGHEST = 9999;

export const expectationCode = (number) => `EXP-${String(number).padStart(3, '0')}`;
export const requirementCode = ({ kind, number }) => `${PREFIX[kind]}-${String(number).padStart(4, '0')}`;
export const numberOf = (code) => Number(code.split('-')[1]);
