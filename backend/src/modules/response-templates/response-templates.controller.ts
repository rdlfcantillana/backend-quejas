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
import { ResponseTemplatesService } from './response-templates.service';
import {
  CreateResponseTemplateDto,
  ListResponseTemplatesQueryDto,
  UpdateResponseTemplateDto,
} from './response-templates.dto';

@Controller('response-templates')
@UseGuards(JwtAuthGuard, RolesGuard, PasswordChangeGuard)
export class ResponseTemplatesController {
  constructor(
    private readonly responseTemplatesService: ResponseTemplatesService,
  ) {}

  @Get()
  @Roles('ADMIN', 'SUPPORT', 'SE')
  findAll(
    @Query() query: ListResponseTemplatesQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.responseTemplatesService.findAll(query, user.role);
  }

  @Post()
  @Roles('ADMIN')
  create(
    @Body() dto: CreateResponseTemplateDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.responseTemplatesService.create(dto, actorId);
  }

  @Patch(':id')
  @Roles('ADMIN')
  update(@Param('id') id: string, @Body() dto: UpdateResponseTemplateDto) {
    return this.responseTemplatesService.update(id, dto);
  }

  @Delete(':id')
  @Roles('ADMIN')
  async remove(@Param('id') id: string) {
    await this.responseTemplatesService.remove(id);
    return { message: 'Plantilla eliminada correctamente' };
  }
}
