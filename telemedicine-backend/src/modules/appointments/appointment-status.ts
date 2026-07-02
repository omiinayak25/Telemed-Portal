import { AppointmentStatus, Role } from '@prisma/client';

/**
 * Allowed appointment status transitions keyed by the role permitted to make
 * them. COMPLETED and CANCELLED are terminal. This is the single source of
 * truth for the appointment lifecycle (replacing the previous "any party can
 * set any status" behaviour).
 */
const TRANSITIONS: Record<
  AppointmentStatus,
  Partial<Record<AppointmentStatus, Role[]>>
> = {
  [AppointmentStatus.PENDING]: {
    [AppointmentStatus.CONFIRMED]: [Role.DOCTOR, Role.ADMIN],
    [AppointmentStatus.CANCELLED]: [Role.DOCTOR, Role.PATIENT, Role.ADMIN],
  },
  [AppointmentStatus.CONFIRMED]: {
    [AppointmentStatus.IN_PROGRESS]: [Role.DOCTOR, Role.ADMIN],
    [AppointmentStatus.COMPLETED]: [Role.DOCTOR, Role.ADMIN],
    [AppointmentStatus.CANCELLED]: [Role.DOCTOR, Role.PATIENT, Role.ADMIN],
  },
  [AppointmentStatus.IN_PROGRESS]: {
    [AppointmentStatus.COMPLETED]: [Role.DOCTOR, Role.ADMIN],
  },
  [AppointmentStatus.COMPLETED]: {},
  [AppointmentStatus.CANCELLED]: {},
};

export function canTransition(
  from: AppointmentStatus,
  to: AppointmentStatus,
  role: Role,
): boolean {
  const allowedRoles = TRANSITIONS[from]?.[to];
  return !!allowedRoles && allowedRoles.includes(role);
}
