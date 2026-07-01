import { AppointmentStatus, Role } from '@prisma/client';
import { AuthenticatedUser } from '../common/types/authenticated-user';

/**
 * Lightweight test data builders. Keep tests readable and resilient to schema
 * changes by centralizing default fixtures here.
 */
let seq = 0;
const nextId = (p: string) => `${p}-${++seq}`;

export function buildUser(
  overrides: Partial<AuthenticatedUser> = {},
): AuthenticatedUser {
  return {
    id: nextId('user'),
    email: `user${seq}@test.com`,
    firstName: 'Test',
    lastName: 'User',
    phone: null,
    avatar: null,
    role: Role.PATIENT,
    isActive: true,
    doctorProfile: null,
    ...overrides,
  };
}

export function buildDoctor(
  overrides: Partial<AuthenticatedUser> = {},
): AuthenticatedUser {
  return buildUser({
    role: Role.DOCTOR,
    doctorProfile: {
      id: nextId('profile'),
      specialization: 'Cardiology',
      isApproved: true,
    },
    ...overrides,
  });
}

export function buildAppointment(
  overrides: Partial<{
    id: string;
    patientId: string;
    doctorId: string;
    status: AppointmentStatus;
    deletedAt: Date | null;
  }> = {},
) {
  return {
    id: nextId('appt'),
    patientId: nextId('patient'),
    doctorId: nextId('doctor'),
    status: AppointmentStatus.PENDING,
    deletedAt: null,
    ...overrides,
  };
}
