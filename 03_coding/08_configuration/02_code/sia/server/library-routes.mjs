// The routes of packs and templates. Those below /projects are not built yet: a project has nothing of its own so far.
import contract from './library-contract.json' with { type: 'json' };

/** library: of libraryService. */
export const libraryApi = (library) => ({
  contract,
  handlers: {
    listPacks: ({ person }) => library.listPacks(person),
    addPack: ({ person, body, change }) => library.addPack(person, body, change),
    readPack: ({ person, path, query }) => library.readPack(person, path.pack, query.revision),
    savePackDraft: ({ person, path, body }) => library.savePackDraft(person, path.pack, body),
    discardPackDraft: ({ person, path, query }) => library.discardPackDraft(person, path.pack, query.version),
    usePack: ({ person, path, body, change }) => library.usePack(person, path.pack, body, change),
    confirmPack: ({ person, path, body, change }) => library.confirmPack(person, path.pack, body, change),
    setPackOffered: ({ person, path, body }) => library.setPackOffered(person, path.pack, body),
    attachPdf: ({ person, path, body, change }) => library.attachPdf(person, path.pack, body, change),
    readPdf: ({ person, path }) => library.readPdf(person, path.pack, path.revision),
    listTemplates: ({ person }) => library.listTemplates(person),
    readTemplate: ({ person, path, query }) => library.readTemplate(person, path.template, query.revision),
    saveTemplateDraft: ({ person, path, body }) => library.saveTemplateDraft(person, path.template, body),
    discardTemplateDraft: ({ person, path, query }) =>
      library.discardTemplateDraft(person, path.template, query.version),
    useTemplate: ({ person, path, body, change }) => library.useTemplate(person, path.template, body, change),
    tryTemplate: ({ person, path, body }) => library.tryTemplate(person, path.template, body),
    checkTrial: ({ person, path, body }) => library.checkTrial(person, path.template, body),
  },
});
