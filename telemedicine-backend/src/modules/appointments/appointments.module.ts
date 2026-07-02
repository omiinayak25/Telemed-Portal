import { Module } from '@nestjs/common';
import { AppointmentsService } from './appointments.service';
import { AppointmentsController } from './appointments.controller';

// Side-effects (notifications) are decoupled via the global in-process event
// bus (EventEmitterModule, registered in AppModule) — no direct dependency on
// the notifications module.
@Module({
  controllers: [AppointmentsController],
  providers: [AppointmentsService],
  exports: [AppointmentsService],
})
export class AppointmentsModule {}
