import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { ComplaintTypesController } from './complaint-types.controller';
import { ComplaintTypesService } from './complaint-types.service';
import { ComplaintsController } from './complaints.controller';
import { ComplaintsService } from './complaints.service';
import { ComplaintsResponsesService } from './complaints-responses.service';

@Module({
  imports: [NotificationsModule],
  controllers: [ComplaintTypesController, ComplaintsController],
  providers: [
    ComplaintTypesService,
    ComplaintsService,
    ComplaintsResponsesService,
  ],
  exports: [ComplaintTypesService, ComplaintsService],
})
export class ComplaintsModule {}
