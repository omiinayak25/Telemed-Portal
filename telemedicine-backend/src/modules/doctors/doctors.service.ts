import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { CreateDoctorProfileDto } from './dto/create-doctor-profile.dto';
import { SetAvailabilityDto } from './dto/set-availability.dto';
import { PaginationQueryDto } from '../../shared/dto/pagination-query.dto';
import { paginated } from '../../shared/dto/paginated-result';

@Injectable()
export class DoctorsService {
  constructor(private prisma: PrismaService) {}

  async createProfile(userId: string, dto: CreateDoctorProfileDto) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
    });

    if (!user || user.role !== Role.DOCTOR) {
      throw new ForbiddenException('Only doctors can create a profile');
    }

    return this.prisma.doctorProfile.upsert({
      where: { userId },
      // Resubmitting resurrects a previously-rejected (soft-deleted) profile.
      update: { ...dto, deletedAt: null },
      create: { userId, ...dto },
      include: {
        user: { select: { firstName: true, lastName: true, email: true } },
      },
    });
  }

  async findAll(query: PaginationQueryDto, specialization?: string) {
    const where: Prisma.DoctorProfileWhereInput = {
      isApproved: true,
      deletedAt: null,
      ...(specialization
        ? { specialization: { contains: specialization, mode: 'insensitive' } }
        : {}),
      ...(query.search
        ? { specialization: { contains: query.search, mode: 'insensitive' } }
        : {}),
    };

    const [total, items] = await this.prisma.$transaction([
      this.prisma.doctorProfile.count({ where }),
      this.prisma.doctorProfile.findMany({
        where,
        include: {
          user: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              avatar: true,
            },
          },
          availabilities: true,
        },
        skip: query.skip,
        take: query.take,
      }),
    ]);
    return paginated(items, total, query.page, query.limit);
  }

  async findOne(id: string) {
    const doctor = await this.prisma.doctorProfile.findFirst({
      where: { id, deletedAt: null },
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            avatar: true,
            phone: true,
          },
        },
        availabilities: true,
      },
    });

    if (!doctor) throw new NotFoundException('Doctor not found');
    return doctor;
  }

  async findByUserId(userId: string) {
    const doctor = await this.prisma.doctorProfile.findUnique({
      where: { userId },
      include: { availabilities: true },
    });

    if (!doctor) throw new NotFoundException('Doctor profile not found');
    return doctor;
  }

  async setAvailability(userId: string, dto: SetAvailabilityDto) {
    const profile = await this.prisma.doctorProfile.findUnique({
      where: { userId },
    });
    if (!profile) throw new NotFoundException('Create a doctor profile first');

    // Idempotent per-day slot via the (doctorProfileId, day) unique constraint.
    return this.prisma.availability.upsert({
      where: {
        doctorProfileId_day: { doctorProfileId: profile.id, day: dto.day },
      },
      update: { startTime: dto.startTime, endTime: dto.endTime },
      create: { doctorProfileId: profile.id, ...dto },
    });
  }

  async getAvailability(userId: string) {
    const profile = await this.prisma.doctorProfile.findUnique({
      where: { userId },
    });
    if (!profile) throw new NotFoundException('Doctor profile not found');

    return this.prisma.availability.findMany({
      where: { doctorProfileId: profile.id },
    });
  }

  async getSpecializations() {
    const profiles = await this.prisma.doctorProfile.findMany({
      where: { isApproved: true, deletedAt: null },
      select: { specialization: true },
      distinct: ['specialization'],
    });
    return profiles.map((p) => p.specialization);
  }
}
