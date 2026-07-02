import { AppointmentStatus, Role } from '@prisma/client';
import { canTransition } from './appointment-status';

describe('appointment status state machine', () => {
  it('doctor may confirm a pending appointment', () => {
    expect(
      canTransition(
        AppointmentStatus.PENDING,
        AppointmentStatus.CONFIRMED,
        Role.DOCTOR,
      ),
    ).toBe(true);
  });

  it('patient may NOT confirm a pending appointment', () => {
    expect(
      canTransition(
        AppointmentStatus.PENDING,
        AppointmentStatus.CONFIRMED,
        Role.PATIENT,
      ),
    ).toBe(false);
  });

  it('patient may NOT complete an appointment (privilege escalation blocked)', () => {
    expect(
      canTransition(
        AppointmentStatus.CONFIRMED,
        AppointmentStatus.COMPLETED,
        Role.PATIENT,
      ),
    ).toBe(false);
  });

  it('doctor may complete a confirmed appointment', () => {
    expect(
      canTransition(
        AppointmentStatus.CONFIRMED,
        AppointmentStatus.COMPLETED,
        Role.DOCTOR,
      ),
    ).toBe(true);
  });

  it('patient may cancel a pending appointment', () => {
    expect(
      canTransition(
        AppointmentStatus.PENDING,
        AppointmentStatus.CANCELLED,
        Role.PATIENT,
      ),
    ).toBe(true);
  });

  it('COMPLETED and CANCELLED are terminal', () => {
    expect(
      canTransition(
        AppointmentStatus.COMPLETED,
        AppointmentStatus.CANCELLED,
        Role.ADMIN,
      ),
    ).toBe(false);
    expect(
      canTransition(
        AppointmentStatus.CANCELLED,
        AppointmentStatus.PENDING,
        Role.ADMIN,
      ),
    ).toBe(false);
  });
});
