import { Module } from '@nestjs/common';
import { ComplaintsModule } from '../complaints/complaints.module';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  imports: [ComplaintsModule],
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
