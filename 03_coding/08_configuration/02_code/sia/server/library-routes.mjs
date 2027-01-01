// The routes of packs and templates. Those below /projects are for what belongs to one project, and do the same there.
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

    listProjectPacks: ({ person, path }) => library.ofProject(path.code).listPacks(person),
    addProjectPack: ({ person, path, body, change }) => library.ofProject(path.code).addPack(person, body, change),
    readProjectPack: ({ person, path, query }) =>
      library.ofProject(path.code).readPack(person, path.pack, query.revision),
    saveProjectPackDraft: ({ person, path, body }) =>
      library.ofProject(path.code).savePackDraft(person, path.pack, body),
    discardProjectPackDraft: ({ person, path, query }) =>
      library.ofProject(path.code).discardPackDraft(person, path.pack, query.version),
    useProjectPack: ({ person, path, body, change }) =>
      library.ofProject(path.code).usePack(person, path.pack, body, change),
    confirmProjectPack: ({ person, path, body, change }) =>
      library.ofProject(path.code).confirmPack(person, path.pack, body, change),
    setProjectPackOffered: ({ person, path, body }) =>
      library.ofProject(path.code).setPackOffered(person, path.pack, body),
    attachProjectPdf: ({ person, path, body, change }) =>
      library.ofProject(path.code).attachPdf(person, path.pack, body, change),
    readProjectPdf: ({ person, path }) => library.ofProject(path.code).readPdf(person, path.pack, path.revision),
    listProjectTemplates: ({ person, path }) => library.ofProject(path.code).listTemplates(person),
    readProjectTemplate: ({ person, path, query }) =>
      library.ofProject(path.code).readTemplate(person, path.template, query.revision),
    beginOwnTemplate: ({ person, path, change }) =>
      library.ofProject(path.code).beginOwnTemplate(person, path.template, change),
    endOwnTemplate: ({ person, path, query }) =>
      library.ofProject(path.code).endOwnTemplate(person, path.template, query.version),
    saveProjectTemplateDraft: ({ person, path, body }) =>
      library.ofProject(path.code).saveTemplateDraft(person, path.template, body),
    discardProjectTemplateDraft: ({ person, path, query }) =>
      library.ofProject(path.code).discardTemplateDraft(person, path.template, query.version),
    useProjectTemplate: ({ person, path, body, change }) =>
      library.ofProject(path.code).useTemplate(person, path.template, body, change),
    tryProjectTemplate: ({ person, path, body }) =>
      library.ofProject(path.code).tryTemplate(person, path.template, body),
    checkProjectTrial: ({ person, path, body }) => library.ofProject(path.code).checkTrial(person, path.template, body),
  },
});
