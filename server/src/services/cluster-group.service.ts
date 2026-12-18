import { BadRequestException, Injectable } from '@nestjs/common';
import { MaybeDuplicate } from 'src/dtos/activity.dto.js';
import { AuthDto } from 'src/dtos/auth.dto.js';
import {
  ClusterGroupRequestCreateDto,
  ClusterGroupRequestResponseDto,
  mapClusterGroupRequest,
} from 'src/dtos/cluster-group.dto.js';
import { UserResponseDto, mapUser } from 'src/dtos/user.dto.js';
import { JobName, Permission } from 'src/enum.js';
import type { ArgOf } from 'src/repositories/event.repository.js';
import { BaseService } from 'src/services/base.service.js';
import { findOrFail } from 'src/utils/misc.js';

type ResetFeatureFace = ArgOf<'PersonFeatureFaceReset'>['people'][number];

@Injectable()
export class ClusterGroupService extends BaseService {
  async getRequests(auth: AuthDto): Promise<ClusterGroupRequestResponseDto[]> {
    const requests = await this.clusterGroupRepository.searchRequests({ userId: auth.user.id });
    return requests.map((request) => mapClusterGroupRequest(request));
  }

  async getRequestsForGroup(auth: AuthDto, clusterGroupId: string): Promise<ClusterGroupRequestResponseDto[]> {
    await this.requireAccess({ auth, permission: Permission.ClusterGroupRead, ids: [clusterGroupId] });

    const requests = await this.clusterGroupRepository.searchRequests({ clusterGroupId });
    return requests.map((request) => mapClusterGroupRequest(request));
  }

  async getUsers(auth: AuthDto, clusterGroupId: string): Promise<UserResponseDto[]> {
    await this.requireAccess({ auth, permission: Permission.ClusterGroupRead, ids: [clusterGroupId] });

    const users = await this.clusterGroupRepository.getUsers({ clusterGroupId, userId: auth.user.id });
    return users.map((user) => mapUser(user));
  }

  async createRequest(
    auth: AuthDto,
    clusterGroupId: string,
    { userId }: ClusterGroupRequestCreateDto,
  ): Promise<MaybeDuplicate<ClusterGroupRequestResponseDto>> {
    await this.requireAccess({ auth, permission: Permission.ClusterGroupRequestCreate, ids: [clusterGroupId] });

    if (userId === auth.user.id) {
      throw new BadRequestException('Cannot request to join your own cluster group');
    }

    await findOrFail(() => this.userRepository.get(userId, {}), 'User');

    const request = await findOrFail(
      () => this.clusterGroupRepository.createRequest({ clusterGroupId, userId }),
      'Request',
    );

    if (request.isInserted) {
      await this.eventRepository.emit('ClusterGroupRequest', { clusterGroupId, userId, senderName: auth.user.name });
    }

    return { duplicate: !request.isInserted, value: mapClusterGroupRequest(request) };
  }

  async acceptRequest(auth: AuthDto, id: string): Promise<void> {
    await this.requireAccess({ auth, permission: Permission.ClusterGroupRequestRead, ids: [id] });

    const request = await findOrFail(() => this.clusterGroupRepository.getRequest(id), 'Request');
    const user = await findOrFail(() => this.userRepository.get(auth.user.id, {}), 'User');

    const people = await this.personRepository.resetInvalidFeatureFaces({ clusterGroupId: user.clusterGroupId });
    await this.personRepository.reassignCluster({ userId: auth.user.id, newClusterId: request.clusterGroupId });
    await this.userRepository.update(auth.user.id, { clusterGroupId: request.clusterGroupId });
    await this.clusterGroupRepository.deleteRequest(request.id);
    await this.replaceFeaturePhotos(people);
  }

  async deleteRequest(auth: AuthDto, id: string): Promise<void> {
    await this.requireAccess({ auth, permission: Permission.ClusterGroupRequestDelete, ids: [id] });
    await this.clusterGroupRepository.deleteRequest(id);
  }

  async regeneratePeople(auth: AuthDto, id: string) {
    await this.requireAccess({ auth, permission: Permission.ClusterGroupAdmin, ids: [id] });

    await this.jobRepository.queue({
      name: JobName.FacialRecognitionQueueAll,
      data: { clusterGroupId: id, force: true },
    });
  }

  async leave(auth: AuthDto, clusterGroupId: string): Promise<void> {
    await this.requireAccess({ auth, permission: Permission.ClusterGroupLeave, ids: [clusterGroupId] });

    const hasOtherMembers = await this.clusterGroupRepository.hasOtherMembers({
      clusterGroupId,
      userId: auth.user.id,
    });
    if (!hasOtherMembers) {
      throw new BadRequestException('Cannot leave a cluster group without any other members');
    }

    const people = await this.personRepository.resetInvalidFeatureFaces({ clusterGroupId });
    const clusterGroup = await this.clusterGroupRepository.create();
    await this.personRepository.reassignCluster({ userId: auth.user.id, newClusterId: clusterGroup.id });
    await this.userRepository.update(auth.user.id, { clusterGroupId: clusterGroup.id });
    await this.replaceFeaturePhotos(people);
  }

  private async replaceFeaturePhotos(people: ResetFeatureFace[]) {
    if (people.length > 0) {
      await this.eventRepository.emit('PersonFeatureFaceReset', { people });
    }
  }
}
