import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PasswordChangeGuard } from '../../common/guards/password-change.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ListComplaintsQueryDto } from '../complaints/complaints.dto';
import { ComplaintsService } from '../complaints/complaints.service';
import { UsersService } from './users.service';
import { CreateUserDto, ListUsersQueryDto, UpdateUserDto } from './users.dto';

@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard, PasswordChangeGuard)
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly complaintsService: ComplaintsService,
  ) {}

  @Get()
  @Roles('ADMIN')
  findAll(@Query() query: ListUsersQueryDto) {
    return this.usersService.findAll(query);
  }

  @Get('se/workload')
  @Roles('SUPPORT', 'ADMIN')
  getSeWorkload() {
    return this.usersService.getSeWorkload();
  }

  @Get('export')
  @Roles('ADMIN')
  async exportCsv(
    @Query() query: ListUsersQueryDto,
    @Res() res: Response,
  ): Promise<void> {
    const { filename, content } = await this.usersService.exportCsv(query);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.status(200).send(content);
  }

  @Get(':id/complaints')
  @Roles('ADMIN', 'SUPPORT')
  async findComplaints(
    @Param('id') id: string,
    @Query() query: ListComplaintsQueryDto,
  ) {
    await this.usersService.findOne(id);
    return this.complaintsService.findAll({ ...query, createdById: id });
  }

  @Get(':id')
  @Roles('ADMIN')
  findOne(@Param('id') id: string) {
    return this.usersService.findOne(id);
  }

  @Post()
  @Roles('ADMIN')
  create(@Body() dto: CreateUserDto, @CurrentUser('id') actorId: string) {
    return this.usersService.create(dto, actorId);
  }

  @Patch(':id')
  @Roles('ADMIN')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.usersService.update(id, dto, actorId);
  }

  @Delete(':id')
  @Roles('ADMIN')
  async remove(@Param('id') id: string, @CurrentUser('id') actorId: string) {
    await this.usersService.remove(id, actorId);
    return { message: 'Usuario eliminado correctamente' };
  }

  @Post(':id/restore')
  @Roles('ADMIN')
  restore(@Param('id') id: string, @CurrentUser('id') actorId: string) {
    return this.usersService.restore(id, actorId);
  }

  @Post(':id/revoke-sessions')
  @HttpCode(200)
  @Roles('ADMIN')
  async revokeSessions(
    @Param('id') id: string,
    @CurrentUser('id') actorId: string,
  ) {
    await this.usersService.revokeSessions(id, actorId);
    return { message: 'Sesiones cerradas' };
  }

  @Post(':id/force-password-change')
  @HttpCode(200)
  @Roles('ADMIN')
  async forcePasswordChange(
    @Param('id') id: string,
    @CurrentUser('id') actorId: string,
  ) {
    await this.usersService.forcePasswordChange(id, actorId);
    return { message: 'Cambio de contraseña obligatorio activado' };
  }
}
