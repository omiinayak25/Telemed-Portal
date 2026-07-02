import { Module } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { NotificationsController } from './notifications.controller';
import { NotificationsGateway } from './notifications.gateway';
import { NotificationsEventHandler } from './notifications.events';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [AuthModule], // for JwtService (socket auth)
  controllers: [NotificationsController],
  // NotificationsEventHandler subscribes to domain events (@OnEvent) and
  // creates notifications off the request path.
  providers: [
    NotificationsService,
    NotificationsGateway,
    NotificationsEventHandler,
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
