import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService, JwtSignOptions } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Role } from '@prisma/client';
import { createHash, randomBytes } from 'crypto';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import {
  ACCESS_TOKEN_TTL,
  REFRESH_TOKEN_TTL_DAYS,
} from '../../shared/constants/app.constants';

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

interface RequestMeta {
  userAgent?: string;
  ip?: string;
}

/**
 * Issues short-lived access tokens (JWT) and long-lived opaque refresh tokens.
 * Refresh tokens are stored only as SHA-256 hashes and are rotated on use.
 */
@Injectable()
export class TokenService {
  private readonly accessTtl: string;
  private readonly refreshTtlDays: number;

  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    config: ConfigService,
  ) {
    this.accessTtl = config.get<string>('JWT_ACCESS_TTL') ?? ACCESS_TOKEN_TTL;
    this.refreshTtlDays = Number(
      config.get<string>('JWT_REFRESH_TTL_DAYS') ?? REFRESH_TOKEN_TTL_DAYS,
    );
  }

  signAccessToken(userId: string, email: string, role: Role): string {
    const options = { expiresIn: this.accessTtl } as unknown as JwtSignOptions;
    return this.jwt.sign({ sub: userId, email, role }, options);
  }

  async issueTokenPair(
    userId: string,
    email: string,
    role: Role,
    meta: RequestMeta = {},
  ): Promise<TokenPair> {
    const accessToken = this.signAccessToken(userId, email, role);
    const refreshToken = randomBytes(48).toString('hex');
    const expiresAt = new Date(
      Date.now() + this.refreshTtlDays * 24 * 60 * 60 * 1000,
    );

    await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash: this.hash(refreshToken),
        expiresAt,
        userAgent: meta.userAgent?.slice(0, 255),
        ip: meta.ip,
      },
    });

    return { accessToken, refreshToken };
  }

  /** Validates + rotates a refresh token, returning a fresh pair. */
  async rotate(
    refreshToken: string,
    meta: RequestMeta = {},
  ): Promise<TokenPair> {
    const tokenHash = this.hash(refreshToken);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            role: true,
            isActive: true,
            deletedAt: true,
          },
        },
      },
    });

    if (
      !stored ||
      stored.revokedAt ||
      stored.expiresAt < new Date() ||
      !stored.user ||
      !stored.user.isActive ||
      stored.user.deletedAt
    ) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    // Rotate: revoke the used token, issue a new pair.
    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    return this.issueTokenPair(
      stored.user.id,
      stored.user.email,
      stored.user.role,
      meta,
    );
  }

  /** Revoke a single refresh token (logout). */
  async revoke(refreshToken: string): Promise<void> {
    const tokenHash = this.hash(refreshToken);
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /** Revoke all refresh tokens for a user (password reset / force logout). */
  async revokeAllForUser(userId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private hash(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
