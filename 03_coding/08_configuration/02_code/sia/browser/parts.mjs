// A content that several people change, as a list of parts: what differs, and one on top of the other (AD-9). Plain values,
// nothing here knows the page. A part is { key, label, value }, and textOf(part) is how a person reads its value.

export const isSame = (one, other) => JSON.stringify(one) === JSON.stringify(other);
const byKey = (parts) => new Map(parts.map((part) => [part.key, part]));

/**
 * The changes of a person on top of what is there now: every part that the person did not change is taken over from now. A part
 * that is gone now stays only when the person changed it. base: what was there when the person began.
 */
export function mergedParts({ base, mine, now }) {
  const [before, own, there] = [base, mine, now].map(byKey);
  const hasChanged = (key) => !isSame(before.get(key)?.value, own.get(key)?.value);
  const kept = now.filter(({ key }) => !hasChanged(key) || own.has(key));
  const all = kept.map((part) => (hasChanged(part.key) ? own.get(part.key) : part));
  return [...all, ...mine.filter(({ key }) => hasChanged(key) && !there.has(key))];
}

/** Where two contents differ: [{ label, mine, now }], with texts. base: only parts that both sides changed since then. */
export function differentParts({ base, mine, now }, textOf) {
  const [before, own, there] = [base ?? [], mine, now].map(byKey);
  const keys = new Set([...there.keys(), ...own.keys()]);
  const isChanged = (parts, key) => !isSame(parts.get(key)?.value, before.get(key)?.value);
  return [...keys]
    .filter((key) => !isSame(own.get(key)?.value, there.get(key)?.value))
    .filter((key) => !base || (isChanged(own, key) && isChanged(there, key)))
    .map((key) => {
      const text = (part) => (part ? textOf(part) : 'Not there');
      return { label: (there.get(key) ?? own.get(key)).label, mine: text(own.get(key)), now: text(there.get(key)) };
    });
}

/** r0.1 is r0.2 then. Null: it was never in use. */
export const revisionAfter = (revision) => `r0.${revision === null ? 1 : Number(revision.slice('r0.'.length)) + 1}`;
