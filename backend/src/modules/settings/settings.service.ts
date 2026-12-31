import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../config/prisma.service';
import { AuditService } from '../audit/audit.service';
import { UpdateSettingsDto } from './settings.dto';

export const DEFAULT_ORG_NAME = 'Línea de Quejas';
export const ORG_NAME_KEY = 'org.name';
export const SUPPORT_EMAIL_KEY = 'org.supportEmail';

export interface Settings {
  orgName: string;
  supportEmail: string;
}

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async getSettings(): Promise<Settings> {
    const rows = await this.prisma.setting.findMany({
      where: { key: { in: [ORG_NAME_KEY, SUPPORT_EMAIL_KEY] } },
      select: { key: true, value: true },
    });
    const values = new Map<string, string>(
      rows.map((row: { key: string; value: string }) => [row.key, row.value]),
    );
    const orgName = values.get(ORG_NAME_KEY)?.trim();
    return {
      orgName: orgName ? orgName : DEFAULT_ORG_NAME,
      supportEmail: values.get(SUPPORT_EMAIL_KEY) ?? '',
    };
  }

  async getOrgName(): Promise<string> {
    const row = await this.prisma.setting.findUnique({
      where: { key: ORG_NAME_KEY },
      select: { value: true },
    });
    return row?.value.trim() ?? '';
  }

  async update(dto: UpdateSettingsDto, actorId: string): Promise<Settings> {
    const updates: Array<{ key: string; value: string }> = [];
    if (dto.orgName !== undefined) {
      updates.push({ key: ORG_NAME_KEY, value: dto.orgName });
    }
    if (dto.supportEmail !== undefined) {
      updates.push({ key: SUPPORT_EMAIL_KEY, value: dto.supportEmail });
    }
    for (const item of updates) {
      await this.prisma.setting.upsert({
        where: { key: item.key },
        update: { value: item.value },
        create: { key: item.key, value: item.value },
      });
    }
    const current = await this.getSettings();
    await this.audit.log({
      actorId,
      action: 'settings.update',
      entityType: 'Setting',
      entityId: 'org',
      details: { ...dto },
    });
    return current;
  }
}
