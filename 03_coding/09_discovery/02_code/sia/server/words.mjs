// Sentences about ids for people.
import { someOf } from '../../../../00_foundation/02_code/packages/words.mjs';

/** "1 expectation", "4 expectations" */
export const countOf = (count, one) => `${count} ${one}${count === 1 ? '' : 's'}`;
/** "NT-0001 is", "NT-0001 and NT-0002 are": codes with the form of a verb. */
export const codesWith = (codes, one, many) => `${someOf(codes)} ${codes.length === 1 ? one : many}`;
