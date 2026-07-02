import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { NotificationsService } from './notifications.service';
import { AppointmentCreatedEvent } from '../appointments/domain/events/appointment-created.event';
import { AppointmentStatusChangedEvent } from '../appointments/domain/events/appointment-status-changed.event';
import { PaymentCompletedEvent } from '../payments/domain/events/payment-completed.event';
import { PaymentRefundedEvent } from '../payments/domain/events/payment-refunded.event';
import { PrescriptionIssuedEvent } from '../prescriptions/domain/events/prescription-issued.event';
import { DoctorApprovedEvent } from '../admin/domain/events/doctor-approved.event';
import { DoctorRejectedEvent } from '../admin/domain/events/doctor-rejected.event';

/**
 * Turns domain events into user notifications. This decouples the producing
 * modules (appointments, payments, prescriptions, admin) from the notification
 * concern — they emit an event and return; delivery happens here, off the
 * request path (async, best-effort).
 */
@Injectable()
export class NotificationsEventHandler {
  constructor(private readonly notifications: NotificationsService) {}

  @OnEvent(AppointmentCreatedEvent.EVENT)
  async onAppointmentCreated(e: AppointmentCreatedEvent) {
    await this.notifications.create(
      e.doctorId,
      'New appointment booked',
      `${e.patientName} booked an appointment on ${e.date.toDateString()} at ${e.time}.`,
      'APPOINTMENT',
    );
  }

  @OnEvent(AppointmentStatusChangedEvent.EVENT)
  async onAppointmentStatusChanged(e: AppointmentStatusChangedEvent) {
    const recipientId = e.actorId === e.patientId ? e.doctorId : e.patientId;
    await this.notifications.create(
      recipientId,
      `Appointment ${e.status.toLowerCase()}`,
      `An appointment was marked ${e.status}.`,
      'APPOINTMENT',
    );
  }

  @OnEvent(PaymentCompletedEvent.EVENT)
  async onPaymentCompleted(e: PaymentCompletedEvent) {
    await this.notifications.create(
      e.userId,
      'Payment successful',
      `Your payment of $${e.amount} was successful.`,
      'PAYMENT',
    );
  }

  @OnEvent(PaymentRefundedEvent.EVENT)
  async onPaymentRefunded(e: PaymentRefundedEvent) {
    await this.notifications.create(
      e.userId,
      'Payment refunded',
      `Your payment of $${e.amount} has been refunded.`,
      'PAYMENT',
    );
  }

  @OnEvent(PrescriptionIssuedEvent.EVENT)
  async onPrescriptionIssued(e: PrescriptionIssuedEvent) {
    await this.notifications.create(
      e.patientId,
      'New prescription available',
      `A prescription (${e.diagnosis}) has been issued for your appointment.`,
      'PRESCRIPTION',
    );
  }

  @OnEvent(DoctorApprovedEvent.EVENT)
  async onDoctorApproved(e: DoctorApprovedEvent) {
    await this.notifications.create(
      e.userId,
      'Profile approved',
      'Congratulations! Your doctor profile has been approved. You can now receive appointments.',
      'GENERAL',
    );
  }

  @OnEvent(DoctorRejectedEvent.EVENT)
  async onDoctorRejected(e: DoctorRejectedEvent) {
    await this.notifications.create(
      e.userId,
      'Profile rejected',
      'Your doctor profile application was not approved. Please contact support for details.',
      'GENERAL',
    );
  }
}
