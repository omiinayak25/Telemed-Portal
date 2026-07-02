import { PrescriptionsService } from './prescriptions.service';
import { buildUser } from '../../shared/testing/factories';
import { Role } from '@prisma/client';

describe('PrescriptionsService authorization (IDOR protection)', () => {
  let prisma: any;
  let notifications: any;
  let service: PrescriptionsService;

  beforeEach(() => {
    prisma = { prescription: { findFirst: jest.fn() } };
    notifications = { create: jest.fn() };
    service = new PrescriptionsService(prisma, notifications);
    prisma.prescription.findFirst.mockResolvedValue({
      id: 'rx1',
      appointment: { patientId: 'p1', doctorId: 'd1' },
    });
  });

  it('allows the appointment patient to read their prescription', async () => {
    const patient = buildUser({ id: 'p1' });
    await expect(service.findById('rx1', patient)).resolves.toMatchObject({
      id: 'rx1',
    });
  });

  it('allows the treating doctor to read the prescription', async () => {
    const doctor = buildUser({ id: 'd1', role: Role.DOCTOR });
    await expect(service.findById('rx1', doctor)).resolves.toBeTruthy();
  });

  it('allows an admin to read any prescription', async () => {
    const admin = buildUser({ id: 'zzz', role: Role.ADMIN });
    await expect(service.findById('rx1', admin)).resolves.toBeTruthy();
  });

  it('blocks an unrelated patient (IDOR) with a 403', async () => {
    const stranger = buildUser({ id: 'p2' });
    await expect(service.findById('rx1', stranger)).rejects.toThrow(
      /not authorized/i,
    );
  });
});
