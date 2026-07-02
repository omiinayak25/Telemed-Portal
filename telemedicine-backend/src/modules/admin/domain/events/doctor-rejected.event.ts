/** Emitted when an admin rejects (soft-deletes) a doctor profile. */
export class DoctorRejectedEvent {
  static readonly EVENT = 'doctor.rejected';
  constructor(
    public readonly profileId: string,
    public readonly userId: string,
    public readonly actorId: string,
  ) {}
}
