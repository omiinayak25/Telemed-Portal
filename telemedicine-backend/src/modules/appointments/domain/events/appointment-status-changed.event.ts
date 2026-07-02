import { AppointmentStatus } from '@prisma/client';

/** Emitted when an appointment transitions to a new status. */
export class AppointmentStatusChangedEvent {
  static readonly EVENT = 'appointment.status_changed';
  constructor(
    public readonly appointmentId: string,
    public readonly status: AppointmentStatus,
    public readonly actorId: string,
    public readonly patientId: string,
    public readonly doctorId: string,
  ) {}
}
