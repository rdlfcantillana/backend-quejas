import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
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
  AssignComplaintDto,
  CreateComplaintDto,
  CreateResponseDto,
  ListAssignedQueryDto,
  ListComplaintsQueryDto,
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

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.complaintsService.findOne(id, user);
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
  @Roles('SE', 'ADMIN')
  changeStatus(
    @Param('id') id: string,
    @Body() dto: UpdateComplaintStatusDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.complaintsService.changeStatus(id, dto, user);
  }

  @Post(':id/responses')
  @Roles('SE', 'ADMIN')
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
