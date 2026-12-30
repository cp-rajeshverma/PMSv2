// The filters of the usage of a project as they stand in the address: #/projects/SDC/usage/run=RUN-003&stage=0&page=2
// What the address says wrongly is ignored. What has no entries is ignored by the server.
const FORMS = {
  run: /^(?:RUN-\d{3,}|none)$/,
  stage: /^[0-8]$/,
  source: /^(?:measured|estimated)$/,
  page: /^[1-9]\d{0,5}$/,
};
const NAMES = Object.keys(FORMS);

/** Gives { run, stage, source, page }, each as a text, and empty when it is not there. */
export function filtersFrom(text = '') {
  const given = new URLSearchParams(text);
  return Object.fromEntries(
    NAMES.map((name) => [name, FORMS[name].test(given.get(name) ?? '') ? given.get(name) : '']),
  );
}
/** For the address and for the request. The first page needs no words. */
export function filtersText(filters) {
  const used = NAMES.filter((name) => filters[name] !== '' && !(name === 'page' && filters.page === '1'));
  return new URLSearchParams(used.map((name) => [name, filters[name]])).toString();
}
/** What the server used. answer: of listUsage. */
export const filtersOf = ({ filters: { run, stage, source }, page }) => ({
  ...{ run: run ?? '', stage: stage === null ? '' : String(stage) },
  ...{ source: source ?? '', page: String(page) },
});
export const isFiltered = ({ run, stage, source }) => `${run}${stage}${source}` !== '';
