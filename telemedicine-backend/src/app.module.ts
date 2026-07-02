import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { PrismaModule } from './infrastructure/database/prisma.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { DoctorsModule } from './modules/doctors/doctors.module';
import { AppointmentsModule } from './modules/appointments/appointments.module';
import { PrescriptionsModule } from './modules/prescriptions/prescriptions.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { ChatModule } from './modules/chat/chat.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { AdminModule } from './modules/admin/admin.module';
import { HealthModule } from './modules/health/health.module';
import { MailModule } from './infrastructure/mail/mail.module';
import { AuditModule } from './shared/audit/audit.module';
import { validateEnv } from './config/env.validation';
import { RequestContextMiddleware } from './shared/middleware/request-context.middleware';
import {
  RATE_LIMIT_MAX,
  RATE_LIMIT_TTL_MS,
} from './shared/constants/app.constants';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    EventEmitterModule.forRoot(), // in-process domain event bus
    ThrottlerModule.forRoot([
      { ttl: RATE_LIMIT_TTL_MS, limit: RATE_LIMIT_MAX },
    ]),
    PrismaModule,
    MailModule,
    AuditModule,
    AuthModule,
    UsersModule,
    DoctorsModule,
    AppointmentsModule,
    PrescriptionsModule,
    PaymentsModule,
    ChatModule,
    NotificationsModule,
    AdminModule,
    HealthModule,
  ],
  providers: [
    // Global rate limiting.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestContextMiddleware).forRoutes('*');
  }
}
