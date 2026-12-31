import { Module } from '@nestjs/common';
import { ComplaintTypesController } from './complaint-types.controller';
import { ComplaintTypesService } from './complaint-types.service';
import { ComplaintsController } from './complaints.controller';
import { ComplaintsService } from './complaints.service';

@Module({
  controllers: [ComplaintTypesController, ComplaintsController],
  providers: [ComplaintTypesService, ComplaintsService],
  exports: [ComplaintTypesService, ComplaintsService],
})
export class ComplaintsModule {}
