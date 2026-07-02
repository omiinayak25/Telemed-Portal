import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuditService } from '../../shared/audit/audit.service';
import { PaginationQueryDto } from '../../shared/dto/pagination-query.dto';
import { paginated } from '../../shared/dto/paginated-result';

@Injectable()
export class AdminService {
  constructor(
    private prisma: PrismaService,
    private notifications: NotificationsService,
    private audit: AuditService,
  ) {}

  async getDashboardStats() {
    const [
      totalPatients,
      totalDoctors,
      totalAppointments,
      totalRevenue,
      pendingDoctors,
    ] = await Promise.all([
      this.prisma.user.count({ where: { role: 'PATIENT', deletedAt: null } }),
      this.prisma.user.count({ where: { role: 'DOCTOR', deletedAt: null } }),
      this.prisma.appointment.count({ where: { deletedAt: null } }),
      this.prisma.payment.aggregate({
        _sum: { amount: true },
        where: { status: 'COMPLETED' },
      }),
      this.prisma.doctorProfile.count({
        where: { isApproved: false, deletedAt: null },
      }),
    ]);

    const recentAppointments = await this.prisma.appointment.findMany({
      where: { deletedAt: null },
      take: 10,
      orderBy: { createdAt: 'desc' },
      include: {
        doctor: { select: { firstName: true, lastName: true } },
        patient: { select: { firstName: true, lastName: true } },
      },
    });

    return {
      totalPatients,
      totalDoctors,
      totalAppointments,
      totalRevenue: totalRevenue._sum.amount || 0,
      pendingDoctors,
      recentAppointments,
    };
  }

  async getPendingDoctors() {
    return this.prisma.doctorProfile.findMany({
      where: { isApproved: false, deletedAt: null },
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            phone: true,
            createdAt: true,
          },
        },
      },
    });
  }

  async approveDoctor(profileId: string, actorId: string) {
    const profile = await this.prisma.doctorProfile.findFirst({
      where: { id: profileId, deletedAt: null },
    });
    if (!profile) throw new NotFoundException('Doctor profile not found');

    const updated = await this.prisma.doctorProfile.update({
      where: { id: profileId },
      data: { isApproved: true },
      include: {
        user: { select: { firstName: true, lastName: true, email: true } },
      },
    });

    await this.audit.record({
      userId: actorId,
      action: 'DOCTOR_APPROVED',
      entity: 'DoctorProfile',
      entityId: profileId,
    });
    await this.notifications.create(
      profile.userId,
      'Profile approved',
      'Congratulations! Your doctor profile has been approved. You can now receive appointments.',
      'GENERAL',
    );

    return updated;
  }

  /** Reject = soft delete (audit-preserving) + unapprove. */
  async rejectDoctor(profileId: string, actorId: string) {
    const profile = await this.prisma.doctorProfile.findFirst({
      where: { id: profileId, deletedAt: null },
    });
    if (!profile) throw new NotFoundException('Doctor profile not found');

    const updated = await this.prisma.doctorProfile.update({
      where: { id: profileId },
      data: { isApproved: false, deletedAt: new Date() },
    });

    await this.audit.record({
      userId: actorId,
      action: 'DOCTOR_REJECTED',
      entity: 'DoctorProfile',
      entityId: profileId,
    });
    await this.notifications.create(
      profile.userId,
      'Profile rejected',
      'Your doctor profile application was not approved. Please contact support for details.',
      'GENERAL',
    );

    return { id: updated.id, rejected: true };
  }

  async getAllUsers(query: PaginationQueryDto, role?: string) {
    const where: Prisma.UserWhereInput = {
      deletedAt: null,
      ...(role ? { role: role as Role } : {}),
      ...(query.search
        ? {
            OR: [
              { firstName: { contains: query.search, mode: 'insensitive' } },
              { lastName: { contains: query.search, mode: 'insensitive' } },
              { email: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [total, items] = await this.prisma.$transaction([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          phone: true,
          role: true,
          isActive: true,
          createdAt: true,
        },
        orderBy: { createdAt: query.sortOrder },
        skip: query.skip,
        take: query.take,
      }),
    ]);
    return paginated(items, total, query.page, query.limit);
  }

  async toggleUserStatus(userId: string, actorId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
    });
    if (!user) throw new NotFoundException('User not found');

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { isActive: !user.isActive },
    });

    await this.audit.record({
      userId: actorId,
      action: updated.isActive ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
      entity: 'User',
      entityId: userId,
    });

    return { id: updated.id, isActive: updated.isActive };
  }

  async getAllPayments(query: PaginationQueryDto) {
    const [total, items] = await this.prisma.$transaction([
      this.prisma.payment.count(),
      this.prisma.payment.findMany({
        include: {
          user: { select: { firstName: true, lastName: true } },
          appointment: {
            include: {
              doctor: { select: { firstName: true, lastName: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: query.skip,
        take: query.take,
      }),
    ]);
    return paginated(items, total, query.page, query.limit);
  }
}
