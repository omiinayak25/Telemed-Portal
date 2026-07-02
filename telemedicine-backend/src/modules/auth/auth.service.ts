import { Injectable, UnauthorizedException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TokenType } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { MailService } from '../../infrastructure/mail/mail.service';
import { AuditService } from '../../shared/audit/audit.service';
import { TokenService } from './token.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { BCRYPT_SALT_ROUNDS } from '../../shared/constants/app.constants';
import { DomainException } from '../../shared/errors/domain.exception';
import { ErrorCode } from '../../shared/errors/error-codes';

interface RequestMeta {
  userAgent?: string;
  ip?: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger('AuthService');
  // Valid-format bcrypt hash used for constant-time comparison when a user is
  // not found (mitigates user-enumeration via response timing).
  private static readonly DUMMY_HASH = bcrypt.hashSync(
    '__nonexistent_user__',
    BCRYPT_SALT_ROUNDS,
  );

  constructor(
    private prisma: PrismaService,
    private tokenService: TokenService,
    private mail: MailService,
    private audit: AuditService,
    private config: ConfigService,
  ) {}

  async register(dto: RegisterDto, meta: RequestMeta = {}) {
    const existingUser = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
    if (existingUser) {
      throw new DomainException(
        ErrorCode.EMAIL_TAKEN,
        'Email already registered',
        409,
      );
    }

    const hashedPassword = await bcrypt.hash(dto.password, BCRYPT_SALT_ROUNDS);
    const user = await this.prisma.user.create({
      data: { ...dto, password: hashedPassword },
    });

    await this.sendVerificationEmail(user.id, user.email);
    const tokens = await this.tokenService.issueTokenPair(
      user.id,
      user.email,
      user.role,
      meta,
    );
    await this.audit.record({
      userId: user.id,
      action: 'USER_REGISTERED',
      entity: 'User',
      entityId: user.id,
      ip: meta.ip,
    });

    return {
      message: 'Registration successful',
      user: this.publicUser(user),
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };
  }

  async login(dto: LoginDto, meta: RequestMeta = {}) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
      include: { doctorProfile: true },
    });

    // Same generic message + timing whether the user exists or not.
    const invalid = () =>
      new DomainException(
        ErrorCode.INVALID_CREDENTIALS,
        'Invalid credentials',
        401,
      );

    if (!user || user.deletedAt) {
      // Still run a bcrypt compare to reduce user-enumeration timing signal.
      await bcrypt.compare(dto.password, AuthService.DUMMY_HASH);
      throw invalid();
    }

    const isPasswordValid = await bcrypt.compare(dto.password, user.password);
    if (!isPasswordValid) throw invalid();

    if (!user.isActive) {
      throw new DomainException(
        ErrorCode.ACCOUNT_DEACTIVATED,
        'Account is deactivated',
        401,
      );
    }

    const tokens = await this.tokenService.issueTokenPair(
      user.id,
      user.email,
      user.role,
      meta,
    );
    await this.audit.record({
      userId: user.id,
      action: 'USER_LOGIN',
      entity: 'User',
      entityId: user.id,
      ip: meta.ip,
    });

    return {
      message: 'Login successful',
      user: { ...this.publicUser(user), doctorProfile: user.doctorProfile },
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };
  }

  async refresh(refreshToken: string, meta: RequestMeta = {}) {
    const tokens = await this.tokenService.rotate(refreshToken, meta);
    return {
      message: 'Token refreshed',
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };
  }

  async logout(refreshToken: string) {
    await this.tokenService.revoke(refreshToken);
    return { message: 'Logged out' };
  }

  async getProfile(userId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      include: { doctorProfile: true },
    });
    if (!user) throw new UnauthorizedException('User not found');
    return this.publicUser(user, user.doctorProfile);
  }

  async verifyEmail(token: string) {
    const record = await this.prisma.verificationToken.findUnique({
      where: { token },
    });
    if (
      !record ||
      record.type !== TokenType.EMAIL_VERIFICATION ||
      record.usedAt ||
      record.expiresAt < new Date()
    ) {
      throw new DomainException(
        ErrorCode.TOKEN_INVALID,
        'Invalid or expired verification token',
        400,
      );
    }

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: record.userId },
        data: { emailVerified: true },
      }),
      this.prisma.verificationToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
    ]);

    return { message: 'Email verified successfully' };
  }

  /** Always returns a generic success to avoid user enumeration. */
  async requestPasswordReset(email: string) {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (user && !user.deletedAt) {
      const token = randomBytes(32).toString('hex');
      await this.prisma.verificationToken.create({
        data: {
          userId: user.id,
          token,
          type: TokenType.PASSWORD_RESET,
          expiresAt: new Date(Date.now() + 60 * 60 * 1000), // 1h
        },
      });
      const link = `${this.frontendUrl()}/reset-password?token=${token}`;
      await this.mail.sendPasswordResetEmail(user.email, link);
    }
    return {
      message:
        'If an account exists for that email, a reset link has been sent.',
    };
  }

  async resetPassword(token: string, newPassword: string) {
    const record = await this.prisma.verificationToken.findUnique({
      where: { token },
    });
    if (
      !record ||
      record.type !== TokenType.PASSWORD_RESET ||
      record.usedAt ||
      record.expiresAt < new Date()
    ) {
      throw new DomainException(
        ErrorCode.TOKEN_INVALID,
        'Invalid or expired reset token',
        400,
      );
    }

    const hashedPassword = await bcrypt.hash(newPassword, BCRYPT_SALT_ROUNDS);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: record.userId },
        data: { password: hashedPassword },
      }),
      this.prisma.verificationToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
    ]);
    // Invalidate all sessions after a password change.
    await this.tokenService.revokeAllForUser(record.userId);
    await this.audit.record({
      userId: record.userId,
      action: 'PASSWORD_RESET',
      entity: 'User',
      entityId: record.userId,
    });

    return { message: 'Password reset successful. Please log in again.' };
  }

  // --- helpers ---

  private async sendVerificationEmail(userId: string, email: string) {
    const token = randomBytes(32).toString('hex');
    await this.prisma.verificationToken.create({
      data: {
        userId,
        token,
        type: TokenType.EMAIL_VERIFICATION,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24h
      },
    });
    const link = `${this.frontendUrl()}/verify-email?token=${token}`;
    try {
      await this.mail.sendVerificationEmail(email, link);
    } catch (err) {
      // Never fail registration because email delivery failed.
      this.logger.warn(`Verification email failed to send: ${String(err)}`);
    }
  }

  private frontendUrl(): string {
    return (
      this.config.get<string>('FRONTEND_URL') ??
      this.config.get<string>('APP_URL') ??
      'http://localhost:5173'
    );
  }

  private publicUser<T extends { password?: string }>(
    user: T,
    doctorProfile?: unknown,
  ) {
    const { password: _password, ...rest } = user;
    void _password;
    return doctorProfile !== undefined ? { ...rest, doctorProfile } : rest;
  }
}
