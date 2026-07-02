import { Injectable, Logger } from '@nestjs/common';
import { NotificationType } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { NotificationsGateway } from './notifications.gateway';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger('NotificationsService');

  constructor(
    private prisma: PrismaService,
    private gateway: NotificationsGateway,
  ) {}

  /**
   * Persists a notification and pushes it to the recipient in real time.
   * Best-effort: a delivery failure must never break the triggering action.
   */
  async create(
    userId: string,
    title: string,
    message: string,
    type: NotificationType = 'GENERAL',
  ) {
    try {
      const notification = await this.prisma.notification.create({
        data: { userId, title, message, type },
      });
      this.gateway.emitToUser(userId, notification);
      return notification;
    } catch (err) {
      this.logger.warn(
        `Failed to create notification for ${userId}: ${String(err)}`,
      );
      return null;
    }
  }

  async findUserNotifications(userId: string) {
    return this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async markAsRead(id: string, userId: string) {
    return this.prisma.notification.updateMany({
      where: { id, userId },
      data: { isRead: true },
    });
  }

  async markAllAsRead(userId: string) {
    return this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });
  }

  async getUnreadCount(userId: string) {
    return this.prisma.notification.count({
      where: { userId, isRead: false },
    });
  }
}
