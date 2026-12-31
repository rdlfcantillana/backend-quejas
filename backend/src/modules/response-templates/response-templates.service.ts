import { HttpStatus, Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/client';
import { PrismaService } from '../../config/prisma.service';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/exceptions/error-codes';
import {
  CreateResponseTemplateDto,
  ListResponseTemplatesQueryDto,
  UpdateResponseTemplateDto,
} from './response-templates.dto';

export interface ResponseTemplateItem {
  id: string;
  title: string;
  body: string;
  active: boolean;
}

const TEMPLATE_SELECT = {
  id: true,
  title: true,
  body: true,
  active: true,
} satisfies Prisma.ResponseTemplateSelect;

const TEMPLATE_NOT_FOUND_MESSAGE = 'Plantilla no encontrada';

@Injectable()
export class ResponseTemplatesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(
    query: ListResponseTemplatesQueryDto,
    role: string,
  ): Promise<ResponseTemplateItem[]> {
    const includeInactive = role === 'ADMIN' && query.includeInactive === true;
    const where: Prisma.ResponseTemplateWhereInput = includeInactive
      ? {}
      : { active: true };
    const rows = await this.prisma.responseTemplate.findMany({
      where,
      select: TEMPLATE_SELECT,
      orderBy: [{ title: 'asc' }, { id: 'asc' }],
    });
    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      body: row.body,
      active: row.active,
    }));
  }

  async create(
    dto: CreateResponseTemplateDto,
    actorId: string,
  ): Promise<ResponseTemplateItem> {
    const created = await this.prisma.responseTemplate.create({
      data: {
        title: dto.title,
        body: dto.body,
        active: true,
        createdById: actorId,
      },
      select: TEMPLATE_SELECT,
    });
    return {
      id: created.id,
      title: created.title,
      body: created.body,
      active: created.active,
    };
  }

  async update(
    id: string,
    dto: UpdateResponseTemplateDto,
  ): Promise<ResponseTemplateItem> {
    const existing = await this.prisma.responseTemplate.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) {
      throw new AppException(TEMPLATE_NOT_FOUND_MESSAGE, HttpStatus.NOT_FOUND, {
        code: ErrorCode.NOT_FOUND,
      });
    }
    const data: Prisma.ResponseTemplateUpdateInput = {};
    if (dto.title !== undefined) data.title = dto.title;
    if (dto.body !== undefined) data.body = dto.body;
    if (dto.active !== undefined) data.active = dto.active;
    const updated = await this.prisma.responseTemplate.update({
      where: { id },
      data,
      select: TEMPLATE_SELECT,
    });
    return {
      id: updated.id,
      title: updated.title,
      body: updated.body,
      active: updated.active,
    };
  }

  async remove(id: string): Promise<void> {
    const existing = await this.prisma.responseTemplate.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) {
      throw new AppException(TEMPLATE_NOT_FOUND_MESSAGE, HttpStatus.NOT_FOUND, {
        code: ErrorCode.NOT_FOUND,
      });
    }
    await this.prisma.responseTemplate.delete({ where: { id } });
  }
}
