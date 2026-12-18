import { BadRequestException } from '@nestjs/common';
import { ClusterGroupService } from 'src/services/cluster-group.service.js';
import { AuthFactory } from 'test/factories/auth.factory.js';
import { newUuid } from 'test/small.factory.js';
import { ServiceMocks, newTestService } from 'test/utils.js';

describe(ClusterGroupService.name, () => {
  let sut: ClusterGroupService;
  let mocks: ServiceMocks;

  beforeEach(() => {
    ({ sut, mocks } = newTestService(ClusterGroupService));
  });

  describe('leave', () => {
    const auth = AuthFactory.create();
    const clusterGroupId = newUuid();

    beforeEach(() => {
      mocks.access.clusterGroup.checkOwnerAccess.mockResolvedValue(new Set([clusterGroupId]));
    });

    it('should not leave a group without other members', async () => {
      mocks.clusterGroup.hasOtherMembers.mockResolvedValue(false);

      await expect(sut.leave(auth, clusterGroupId)).rejects.toBeInstanceOf(BadRequestException);

      expect(mocks.person.resetFeatureFacesFromOtherOwner).not.toHaveBeenCalled();
      expect(mocks.person.reassignCluster).not.toHaveBeenCalled();
    });

    it('should reset feature faces taken from the leaving member and announce the reset people', async () => {
      const resetPeople = [
        { ownerId: newUuid(), personGroupId: newUuid(), faceAssetId: newUuid(), previousThumbnailPath: '/a.jpeg' },
      ];
      mocks.clusterGroup.hasOtherMembers.mockResolvedValue(true);
      mocks.person.resetFeatureFacesFromOtherOwner.mockResolvedValue(resetPeople);

      await sut.leave(auth, clusterGroupId);

      expect(mocks.person.resetFeatureFacesFromOtherOwner).toHaveBeenCalledWith(auth.user.id);
      expect(mocks.person.reassignCluster).toHaveBeenCalled();
      expect(mocks.event.emit).toHaveBeenCalledWith('PersonFeatureFacesReset', { people: resetPeople });
    });

    it('should not emit when no feature face was affected', async () => {
      mocks.clusterGroup.hasOtherMembers.mockResolvedValue(true);
      mocks.person.resetFeatureFacesFromOtherOwner.mockResolvedValue([]);

      await sut.leave(auth, clusterGroupId);

      expect(mocks.event.emit).not.toHaveBeenCalled();
    });
  });
});
