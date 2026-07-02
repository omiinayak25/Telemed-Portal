/** Emitted when a doctor issues a prescription for an appointment. */
export class PrescriptionIssuedEvent {
  static readonly EVENT = 'prescription.issued';
  constructor(
    public readonly prescriptionId: string,
    public readonly appointmentId: string,
    public readonly patientId: string,
    public readonly diagnosis: string,
  ) {}
}
