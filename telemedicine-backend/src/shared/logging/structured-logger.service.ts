import { LoggerService, LogLevel } from '@nestjs/common';

/**
 * Structured JSON logger. Emits one JSON object per line so logs are readily
 * ingested by ELK / Loki / CloudWatch / Datadog. Registered app-wide via
 * `app.useLogger(...)`, so every `new Logger(context)` call across the app
 * (including framework logs) is serialized as structured JSON.
 *
 * In non-production, output stays human-scannable JSON; a log shipper handles
 * parsing. Set LOG_LEVEL to control verbosity.
 */
export class StructuredLogger implements LoggerService {
  private readonly levelOrder: LogLevel[] = [
    'error',
    'warn',
    'log',
    'debug',
    'verbose',
  ];

  constructor(private readonly minLevel: LogLevel = 'log') {}

  private enabled(level: LogLevel): boolean {
    return (
      this.levelOrder.indexOf(level) <= this.levelOrder.indexOf(this.minLevel)
    );
  }

  private write(
    level: LogLevel,
    message: unknown,
    context?: string,
    meta?: Record<string, unknown>,
  ) {
    if (!this.enabled(level)) return;
    const entry = {
      timestamp: new Date().toISOString(),
      level,
      context: context ?? 'App',
      message: typeof message === 'string' ? message : safeStringify(message),
      ...meta,
    };
    const line = JSON.stringify(entry);
    if (level === 'error') process.stderr.write(line + '\n');
    else process.stdout.write(line + '\n');
  }

  log(message: unknown, context?: string) {
    this.write('log', message, context);
  }

  error(message: unknown, stackOrContext?: string, context?: string) {
    // Nest calls error(message, trace?, context?)
    this.write('error', message, context ?? stackOrContext, {
      trace: context ? stackOrContext : undefined,
    });
  }

  warn(message: unknown, context?: string) {
    this.write('warn', message, context);
  }

  debug(message: unknown, context?: string) {
    this.write('debug', message, context);
  }

  verbose(message: unknown, context?: string) {
    this.write('verbose', message, context);
  }
}

function safeStringify(value: unknown): string {
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}
