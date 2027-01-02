import { join } from 'node:path';
import { projectApi } from '../../../01_project/02_code/sia/server/service.mjs';
import { questionApi, runApi } from '../../../02_run/02_code/sia/server/service.mjs';
import { accessApi } from '../../../04_user-access/02_code/sia/server/service.mjs';
import { visionApi } from '../../../05_vision/02_code/sia/server/service.mjs';
import { usageApi } from '../../../06_usage/02_code/sia/server/service.mjs';
import { libraryApi, modelApi } from '../../../08_configuration/02_code/sia/server/service.mjs';
import { discoveryApi, journeyApi } from '../../../09_discovery/02_code/sia/server/service.mjs';
import { reviewApi } from '../../../10_review/02_code/sia/server/service.mjs';
import { runApplication } from '../packages/application.mjs';
import { modulesOf } from './modules.mjs';

await runApplication('sia', (parts) => {
  const { access, projects, library, runs, usage, vision, discovery, models, review } = modulesOf(parts);
  const { check } = access;
  const pages = join(import.meta.dirname, 'pages');
  const apis = [
    ...[accessApi(access), projectApi(projects), runApi(runs), questionApi(runs)],
    ...[
      visionApi(vision),
      discoveryApi(discovery),
      journeyApi(discovery),
      reviewApi(review),
      usageApi(usage),
      modelApi(models),
      libraryApi(library),
    ],
  ];
  const removeOld = (transaction) => {
    access.removeOld(transaction);
    models.removeOld(transaction);
  };
  const lostRows = () => [
    ...access.lostRows(),
    ...projects.lostRows(),
    ...library.lostRows(),
    ...runs.lostRows(),
    ...vision.lostRows(),
    ...discovery.lostRows(),
    ...review.lostRows(),
    ...usage.lostRows(),
    ...models.lostRows(),
  ];
  const features = access.saveFeatures();
  library.loadFirst(); // so whoever can sign in has the lists
  usage.loadFirst();
  models.loadFirst();
  models.endInterrupted(); // before the jobs begin
  return { check, pages, features, apis, removeOld, lostRows };
});
