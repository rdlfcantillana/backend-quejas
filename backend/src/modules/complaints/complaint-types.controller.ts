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
import { ComplaintTypesService } from './complaint-types.service';
import {
  CreateComplaintTypeDto,
  UpdateComplaintTypeDto,
} from './complaint-types.dto';

@Controller('complaints/types')
@UseGuards(JwtAuthGuard, RolesGuard, PasswordChangeGuard)
export class ComplaintTypesController {
  constructor(private readonly complaintTypesService: ComplaintTypesService) {}

  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('includeInactive') includeInactive?: string,
  ) {
    return this.complaintTypesService.list(
      user.role,
      includeInactive === 'true',
    );
  }

  @Post()
  @Roles('ADMIN')
  create(@Body() dto: CreateComplaintTypeDto) {
    return this.complaintTypesService.create(dto);
  }

  @Patch(':id')
  @Roles('ADMIN')
  update(@Param('id') id: string, @Body() dto: UpdateComplaintTypeDto) {
    return this.complaintTypesService.update(id, dto);
  }

  @Delete(':id')
  @Roles('ADMIN')
  async remove(@Param('id') id: string): Promise<void> {
    await this.complaintTypesService.remove(id);
  }
}
