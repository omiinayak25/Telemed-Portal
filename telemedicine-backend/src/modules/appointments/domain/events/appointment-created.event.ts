/** Emitted when a patient books an appointment. */
export class AppointmentCreatedEvent {
  static readonly EVENT = 'appointment.created';
  constructor(
    public readonly appointmentId: string,
    public readonly doctorId: string,
    public readonly patientId: string,
    public readonly patientName: string,
    public readonly date: Date,
    public readonly time: string,
  ) {}
}
