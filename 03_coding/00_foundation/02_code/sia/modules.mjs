import { randomBytes } from 'node:crypto';
import { projectService } from '../../../01_project/02_code/sia/server/service.mjs';
import { runService } from '../../../02_run/02_code/sia/server/service.mjs';
import { activityService } from '../../../03_activity-log/02_code/sia/server/service.mjs';
import { accessService } from '../../../04_user-access/02_code/packages/server/service.mjs';
import { visionService } from '../../../05_vision/02_code/sia/server/service.mjs';
import { usageService } from '../../../06_usage/02_code/sia/server/service.mjs';
import { libraryService, modelSender, modelService } from '../../../08_configuration/02_code/sia/server/service.mjs';
import { discoveryService } from '../../../09_discovery/02_code/sia/server/service.mjs';
import { reviewService } from '../../../10_review/02_code/sia/server/service.mjs';

const randomMark = () => randomBytes(12).toString('base64url');
const randomKey = () => randomBytes(24).toString('base64url');

/**
 * The modules of SIA, with the features of all of them declared but not saved. For the server and for
 * commands: a module that is missing here would lose its features when a command saves them.
 * folders: the project folders. exchange: the folder shared with RAM. jobs. log: the server log. Only the server has them.
 * keys: those of the model providers, which only "sender" gets. A test gives its own sender, with stored answers (S09-7).
 * pause(ms): waits, only for a test.
 * newMark: 16 random characters, which no text that a person wrote can contain (S05-9). A test gives its own.
 */
export function modulesOf({
  database,
  now,
  settings,
  folders,
  exchange,
  jobs,
  log,
  keys,
  sender = modelSender({ keys }),
  pause,
  newMark = randomMark,
}) {
  const activity = activityService({ database, now });
  const { ADDRESS: address, OWN_COMPANY: organization } = settings;
  // User access asks for projects, and the project module asks who somebody is. Neither imports the other's code
  // for it: these functions are called only after the start.
  let projects;
  const access = accessService({
    ...{ app: 'sia', database, now, activity, address, organization },
    findProject: (code) => projects.findProject(code),
    projectWithId: (id) => projects.projectWithId(id),
    projectsOfCustomer: (organization) => projects.projectsOfCustomer(organization),
    mayOpenSetup: (person) => projects.mayOpenSetup(person),
  });
  // The library asks which projects have a pack, and lets a stage make a prompt with a draft.
  const library = libraryService({
    ...{ database, now, activity, access, log },
    projects: {
      findProject: (code) => projects.findProject(code),
      projectWithId: (id) => projects.projectWithId(id),
      projectsWithPacks: () => projects.projectsWithPacks(),
      overviewOf: (ids) => projects.overviewOf(ids),
      describe: (code) => projects.describe(code),
    },
    stages: () => [vision.prompts, discovery.prompts, discovery.journeyPrompts, discovery.mockupPrompts],
  });
  projects = projectService({
    ...{ database, now, activity, access, folders, exchange, jobs },
    ...{ library: library.current, customerChanged: library.changeCustomer },
  });
  // The run service and the stages get functions of the models, which are built after them.
  let models;
  const runs = runService({
    ...{ database, now, activity, access, projects, folders, exchange, jobs, log },
    models: () => models.configurationOf(),
  });
  const usage = usageService({ database, now, activity, access, projects, runs, newMark });
  const { countAnswer, modelChoices, requireOffered } = usage;
  const vision = visionService({
    ...{ database, now, activity, access, projects, runs, newMark },
    usage: { countAnswer, modelChoices, requireOffered },
    library: {
      ...{ questionSet: library.questionSet, template: library.template, rulesFor: library.rulesFor },
      ...{ hadTemplate: library.hadTemplate, draftOf: library.draftOf, mayTry: library.mayTry },
    },
    isAnswerOf: (...given) => models.isAnswerOf(...given),
  });
  const discovery = discoveryService({
    ...{ database, now, activity, access, projects, runs, vision, newMark, newKey: randomKey },
    usage: { countAnswer, modelChoices, requireOffered },
    library: {
      ...{ template: library.template, hadTemplate: library.hadTemplate, rulesFor: library.rulesFor },
      ...{ draftOf: library.draftOf, mayTry: library.mayTry },
    },
    isAnswerOf: (...given) => models.isAnswerOf(...given),
  });
  models = modelService({
    ...{ database, now, activity, access, projects, runs, usage, sender, jobs, log, pause },
    stages: () => [vision.prompts, discovery.prompts, discovery.journeyPrompts, discovery.mockupPrompts],
  });
  const review = reviewService({
    ...{ database, now, activity, access, projects, runs },
    stages: [vision.forReview, discovery.journeysForReview, discovery.mockupsForReview],
    requirementsFor: discovery.waitingOf,
  });
  return { access, projects, library, runs, usage, vision, discovery, models, review };
}
