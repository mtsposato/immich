import { JobName } from 'src/enum.js';
import { JobRepository } from 'src/repositories/job.repository.js';
import { PersonId, PersonRepository } from 'src/repositories/person.repository.js';
import { StorageRepository } from 'src/repositories/storage.repository.js';
import type { JobItem } from 'src/types.js';

type FeatureFaceRepositories = { job: JobRepository; person: PersonRepository; storage: StorageRepository };

export const replaceFeatureFaces = async (
  { job, person, storage }: FeatureFaceRepositories,
  people: (PersonId & { thumbnailPath: string })[],
) => {
  const jobs: JobItem[] = [];
  for (const { ownerId, personGroupId, thumbnailPath } of people) {
    const face = await person.getRandomFace({ ownerId, personGroupId });
    await person.update({ ownerId, personGroupId, faceAssetId: face?.id ?? null, thumbnailPath: '' });

    if (thumbnailPath) {
      await storage.unlink(thumbnailPath);
    }

    if (face) {
      jobs.push({ name: JobName.PersonGenerateThumbnail, data: { ownerId, personGroupId } });
    }
  }

  if (jobs.length > 0) {
    await job.queueAll(jobs);
  }
};
