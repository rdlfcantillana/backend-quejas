import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/client';
import { PrismaService } from '../../config/prisma.service';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { CreateResponseDto } from './complaints.dto';
import { ComplaintResponseItem } from './complaints.types';

const responseSelect = {
  id: true,
  response: true,
  createdAt: true,
  createdBy: { select: { id: true, name: true, lastname: true } },
} satisfies Prisma.ComplaintResponseSelect;

@Injectable()
export class ComplaintsResponsesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    complaintId: string,
    dto: CreateResponseDto,
    actor: AuthenticatedUser,
  ): Promise<ComplaintResponseItem> {
    const created = await this.prisma.complaintResponse.create({
      data: {
        complaintId,
        response: dto.response,
        createdById: actor.id,
      },
      select: responseSelect,
    });

    return {
      id: created.id,
      response: created.response,
      createdAt: created.createdAt,
      createdBy: {
        id: created.createdBy.id,
        name: created.createdBy.name,
        lastname: created.createdBy.lastname,
      },
    };
  }
}
