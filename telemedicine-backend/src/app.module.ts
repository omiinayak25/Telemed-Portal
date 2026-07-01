import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { DoctorsModule } from './doctors/doctors.module';
import { AppointmentsModule } from './appointments/appointments.module';
import { PrescriptionsModule } from './prescriptions/prescriptions.module';
import { PaymentsModule } from './payments/payments.module';
import { ChatModule } from './chat/chat.module';
import { NotificationsModule } from './notifications/notifications.module';
import { AdminModule } from './admin/admin.module';
import { HealthModule } from './health/health.module';
import { MailModule } from './mail/mail.module';
import { AuditModule } from './common/audit/audit.module';
import { validateEnv } from './config/env.validation';
import { RequestContextMiddleware } from './common/middleware/request-context.middleware';
import {
  RATE_LIMIT_MAX,
  RATE_LIMIT_TTL_MS,
} from './common/constants/app.constants';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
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
