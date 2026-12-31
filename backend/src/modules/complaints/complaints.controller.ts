import {
  Body,
  Controller,
  Delete,
  Get,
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
import {
  AuthenticatedUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { ComplaintsService } from './complaints.service';
import {
  AnalyticsQueryDto,
  AssignComplaintDto,
  BulkAssignComplaintsDto,
  BulkIdsDto,
  CancelComplaintDto,
  CreateComplaintDto,
  CreateMessageDto,
  CreateResponseDto,
  DuplicateComplaintDto,
  ListAssignedQueryDto,
  ListComplaintsQueryDto,
  RateComplaintDto,
  UpdateComplaintDto,
  UpdateComplaintStatusDto,
} from './complaints.dto';

@Controller('complaints')
@UseGuards(JwtAuthGuard, RolesGuard, PasswordChangeGuard)
export class ComplaintsController {
  constructor(private readonly complaintsService: ComplaintsService) {}

  @Post()
  @Roles('CIUDADANO')
  create(@CurrentUser('id') userId: string, @Body() dto: CreateComplaintDto) {
    return this.complaintsService.create(userId, dto);
  }

  @Get('mine')
  @Roles('CIUDADANO')
  findMine(@CurrentUser('id') userId: string, @Query() query: PaginationDto) {
    return this.complaintsService.findMine(userId, query);
  }

  @Get('mine/responses')
  @Roles('CIUDADANO')
  findMyResponses(
    @CurrentUser('id') userId: string,
    @Query() query: PaginationDto,
  ) {
    return this.complaintsService.findMyResponses(userId, query);
  }

  @Get()
  @Roles('SUPPORT', 'ADMIN')
  findAll(@Query() query: ListComplaintsQueryDto) {
    return this.complaintsService.findAll(query);
  }

  @Get('assigned')
  @Roles('SE')
  findAssigned(
    @CurrentUser('id') userId: string,
    @Query() query: ListAssignedQueryDto,
  ) {
    return this.complaintsService.findAssigned(userId, query);
  }

  @Get('stats')
  @Roles('SUPPORT', 'ADMIN', 'SE')
  getStats(@CurrentUser() user: AuthenticatedUser) {
    return this.complaintsService.getStats(user);
  }

  @Get('export')
  @Roles('SUPPORT', 'ADMIN')
  async exportCsv(
    @Query() query: ListComplaintsQueryDto,
    @Res() res: Response,
  ): Promise<void> {
    const { filename, content } = await this.complaintsService.exportCsv(query);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.status(200).send(content);
  }

  @Get('analytics/export')
  @Roles('SUPPORT', 'ADMIN')
  async exportAnalyticsCsv(
    @Query() query: AnalyticsQueryDto,
    @Res() res: Response,
  ): Promise<void> {
    const { filename, content } =
      await this.complaintsService.exportAnalyticsCsv(query);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.status(200).send(content);
  }

  @Get('analytics')
  @Roles('SUPPORT', 'ADMIN')
  analytics(@Query() query: AnalyticsQueryDto) {
    return this.complaintsService.analytics(query);
  }

  @Post('bulk-assign')
  @Roles('SUPPORT', 'ADMIN')
  bulkAssign(
    @Body() dto: BulkAssignComplaintsDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.complaintsService.bulkAssign(dto, user);
  }

  @Post('bulk-unassign')
  @Roles('SUPPORT', 'ADMIN')
  bulkUnassign(
    @Body() dto: BulkIdsDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.complaintsService.bulkUnassign(dto, user);
  }

  @Post('bulk-delete')
  @Roles('ADMIN')
  bulkDelete(@Body() dto: BulkIdsDto, @CurrentUser() user: AuthenticatedUser) {
    return this.complaintsService.bulkDelete(dto, user);
  }

  @Post(':id/duplicate')
  @Roles('ADMIN')
  duplicate(
    @Param('id') id: string,
    @Body() dto: DuplicateComplaintDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.complaintsService.duplicate(id, dto, user);
  }

  @Patch(':id')
  @Roles('ADMIN', 'SUPPORT')
  edit(
    @Param('id') id: string,
    @Body() dto: UpdateComplaintDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.complaintsService.edit(id, dto, user);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.complaintsService.findOne(id, user);
  }

  @Get(':id/history')
  history(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.complaintsService.history(id, user);
  }

  @Get(':id/messages')
  listMessages(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.complaintsService.listMessages(id, user);
  }

  @Post(':id/messages')
  @Roles('CIUDADANO')
  createMessage(
    @Param('id') id: string,
    @Body() dto: CreateMessageDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.complaintsService.createMessage(id, dto, user);
  }

  @Post(':id/reopen')
  @Roles('CIUDADANO')
  reopen(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.complaintsService.reopen(id, user);
  }

  @Post(':id/cancel')
  @Roles('ADMIN', 'SUPPORT')
  cancel(
    @Param('id') id: string,
    @Body() dto: CancelComplaintDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.complaintsService.cancel(id, dto, user);
  }

  @Post(':id/rating')
  @Roles('CIUDADANO')
  rate(
    @Param('id') id: string,
    @Body() dto: RateComplaintDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.complaintsService.rate(id, dto, user);
  }

  @Patch(':id/assign')
  @Roles('SUPPORT', 'ADMIN')
  assign(
    @Param('id') id: string,
    @Body() dto: AssignComplaintDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.complaintsService.assign(id, dto, user);
  }

  @Patch(':id/unassign')
  @Roles('SUPPORT', 'ADMIN')
  unassign(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.complaintsService.unassign(id, user);
  }

  @Patch(':id/status')
  @Roles('SE')
  changeStatus(
    @Param('id') id: string,
    @Body() dto: UpdateComplaintStatusDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.complaintsService.changeStatus(id, dto, user);
  }

  @Post(':id/responses')
  @Roles('SE')
  addResponse(
    @Param('id') id: string,
    @Body() dto: CreateResponseDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.complaintsService.addResponse(id, dto, user);
  }

  @Delete(':id')
  @Roles('ADMIN')
  async remove(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    await this.complaintsService.remove(id, user);
  }
}
