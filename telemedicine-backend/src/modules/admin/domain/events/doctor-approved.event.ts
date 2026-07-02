/** Emitted when an admin approves a doctor profile. */
export class DoctorApprovedEvent {
  static readonly EVENT = 'doctor.approved';
  constructor(
    public readonly profileId: string,
    public readonly userId: string,
    public readonly actorId: string,
  ) {}
}
