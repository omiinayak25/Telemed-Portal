import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { AppointmentStatus, Prisma, Role } from '@prisma/client';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { CreateAppointmentDto } from './dto/create-appointment.dto';
import { canTransition } from './appointment-status';
import { AppointmentCreatedEvent } from './domain/events/appointment-created.event';
import { AppointmentStatusChangedEvent } from './domain/events/appointment-status-changed.event';
import { DomainException } from '../../shared/errors/domain.exception';
import { ErrorCode } from '../../shared/errors/error-codes';
import { WEEK_DAYS } from '../../shared/constants/app.constants';
import { PaginationQueryDto } from '../../shared/dto/pagination-query.dto';
import { paginated } from '../../shared/dto/paginated-result';
import { AuthenticatedUser } from '../../shared/types/authenticated-user';

@Injectable()
export class AppointmentsService {
  constructor(
    private prisma: PrismaService,
    private events: EventEmitter2,
  ) {}

  async create(patientId: string, dto: CreateAppointmentDto) {
    const doctor = await this.prisma.user.findFirst({
      where: { id: dto.doctorId, deletedAt: null },
      include: { doctorProfile: true },
    });

    if (!doctor || doctor.role !== Role.DOCTOR || !doctor.doctorProfile) {
      throw new NotFoundException('Doctor not found');
    }
    if (!doctor.doctorProfile.isApproved || doctor.doctorProfile.deletedAt) {
      throw new DomainException(
        ErrorCode.DOCTOR_NOT_APPROVED,
        'Doctor is not approved yet',
      );
    }

    // Availability-aware booking: the requested time must fall inside the
    // doctor's declared availability for that weekday.
    await this.assertWithinAvailability(
      doctor.doctorProfile.id,
      dto.date,
      dto.time,
    );

    const meetingLink = `meeting-${randomUUID().slice(0, 8)}`;

    try {
      const appointment = await this.prisma.appointment.create({
        data: {
          patientId,
          doctorId: dto.doctorId,
          date: new Date(dto.date),
          time: dto.time,
          notes: dto.notes,
          meetingLink,
          createdBy: patientId,
        },
        include: {
          doctor: { select: { firstName: true, lastName: true, email: true } },
          patient: { select: { firstName: true, lastName: true, email: true } },
        },
      });

      this.events.emit(
        AppointmentCreatedEvent.EVENT,
        new AppointmentCreatedEvent(
          appointment.id,
          dto.doctorId,
          patientId,
          `${appointment.patient.firstName} ${appointment.patient.lastName}`,
          new Date(dto.date),
          dto.time,
        ),
      );

      return appointment;
    } catch (err) {
      // Unique partial index on (doctorId, date, time) for active appointments.
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new DomainException(
          ErrorCode.SLOT_UNAVAILABLE,
          'This time slot is already booked',
        );
      }
      throw err;
    }
  }

  async findPatientAppointments(patientId: string, query: PaginationQueryDto) {
    const where: Prisma.AppointmentWhereInput = { patientId, deletedAt: null };
    const [total, items] = await this.prisma.$transaction([
      this.prisma.appointment.count({ where }),
      this.prisma.appointment.findMany({
        where,
        include: {
          doctor: {
            select: {
              firstName: true,
              lastName: true,
              avatar: true,
              doctorProfile: true,
            },
          },
          prescription: true,
          payment: true,
        },
        orderBy: { date: 'desc' },
        skip: query.skip,
        take: query.take,
      }),
    ]);
    return paginated(items, total, query.page, query.limit);
  }

  async findDoctorAppointments(doctorId: string, query: PaginationQueryDto) {
    const where: Prisma.AppointmentWhereInput = { doctorId, deletedAt: null };
    const [total, items] = await this.prisma.$transaction([
      this.prisma.appointment.count({ where }),
      this.prisma.appointment.findMany({
        where,
        include: {
          patient: {
            select: {
              firstName: true,
              lastName: true,
              avatar: true,
              phone: true,
            },
          },
          prescription: true,
          payment: true,
        },
        orderBy: { date: 'desc' },
        skip: query.skip,
        take: query.take,
      }),
    ]);
    return paginated(items, total, query.page, query.limit);
  }

  async findOne(id: string, user: AuthenticatedUser) {
    const appointment = await this.prisma.appointment.findFirst({
      where: { id, deletedAt: null },
      include: {
        doctor: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            avatar: true,
            doctorProfile: true,
          },
        },
        patient: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            avatar: true,
          },
        },
        prescription: true,
        payment: true,
      },
    });

    if (!appointment) throw new NotFoundException('Appointment not found');
    this.assertParticipant(appointment, user);
    return appointment;
  }

  async updateStatus(
    id: string,
    status: AppointmentStatus,
    user: AuthenticatedUser,
  ) {
    const appointment = await this.prisma.appointment.findFirst({
      where: { id, deletedAt: null },
    });
    if (!appointment) throw new NotFoundException('Appointment not found');

    this.assertParticipant(appointment, user);

    if (!canTransition(appointment.status, status, user.role)) {
      throw new DomainException(
        ErrorCode.INVALID_STATUS_TRANSITION,
        `Cannot change status from ${appointment.status} to ${status} as ${user.role}`,
      );
    }

    const updated = await this.prisma.appointment.update({
      where: { id },
      data: { status, updatedBy: user.id },
    });

    // Notify the counterparty about the status change (via domain event).
    this.events.emit(
      AppointmentStatusChangedEvent.EVENT,
      new AppointmentStatusChangedEvent(
        id,
        status,
        user.id,
        appointment.patientId,
        appointment.doctorId,
      ),
    );

    return updated;
  }

  // --- helpers ---

  private assertParticipant(
    appointment: { patientId: string; doctorId: string },
    user: AuthenticatedUser,
  ) {
    const isParty =
      appointment.patientId === user.id || appointment.doctorId === user.id;
    if (!isParty && user.role !== Role.ADMIN) {
      throw new ForbiddenException(
        'You are not authorized to access this appointment',
      );
    }
  }

  private async assertWithinAvailability(
    doctorProfileId: string,
    date: string,
    time: string,
  ) {
    const weekday = WEEK_DAYS[(new Date(date).getUTCDay() + 6) % 7]; // Mon=0
    const slot = await this.prisma.availability.findUnique({
      where: { doctorProfileId_day: { doctorProfileId, day: weekday } },
    });
    if (!slot || time < slot.startTime || time >= slot.endTime) {
      throw new DomainException(
        ErrorCode.SLOT_UNAVAILABLE,
        'The doctor is not available at the selected time',
      );
    }
  }
}
