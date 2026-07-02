import { NestFactory } from '@nestjs/core';
import { Logger, LogLevel } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { StructuredLogger } from './shared/logging/structured-logger.service';

async function bootstrap() {
  const logLevel = (process.env.LOG_LEVEL as LogLevel) || 'log';
  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
    rawBody: true, // needed for Stripe webhook signature verification
    logger: new StructuredLogger(logLevel),
  });
  const logger = new Logger('Bootstrap');

  // All cross-cutting config (helmet, cors, pipes, filters, interceptors,
  // prefix, versioning, shutdown hooks) — shared with e2e tests.
  configureApp(app);

  // OpenAPI / Swagger
  const config = new DocumentBuilder()
    .setTitle('Telemedicine Platform API')
    .setDescription(
      'Enterprise telemedicine API — auth, doctors, appointments, prescriptions, payments, chat, notifications, admin. All responses are wrapped in a standard envelope: `{ success, data, meta?, timestamp, path, requestId }`.',
    )
    .setVersion('1.0')
    .addBearerAuth()
    .addServer('/')
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document, {
    swaggerOptions: { persistAuthorization: true },
  });

  const port = process.env.PORT || 3000;
  await app.listen(port);
  logger.log(`Server running on http://localhost:${port}`);
  logger.log(`Swagger docs: http://localhost:${port}/api/docs`);
}

void bootstrap();
