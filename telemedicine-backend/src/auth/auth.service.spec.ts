import { AuthService } from './auth.service';

describe('AuthService', () => {
  let prisma: any;
  let tokenService: any;
  let mail: any;
  let audit: any;
  let config: any;
  let service: AuthService;

  beforeEach(() => {
    prisma = {
      user: { findUnique: jest.fn(), create: jest.fn() },
      verificationToken: { create: jest.fn().mockResolvedValue({}) },
    };
    tokenService = {
      issueTokenPair: jest
        .fn()
        .mockResolvedValue({ accessToken: 'access', refreshToken: 'refresh' }),
    };
    mail = { sendVerificationEmail: jest.fn().mockResolvedValue(undefined) };
    audit = { record: jest.fn().mockResolvedValue(undefined) };
    config = { get: jest.fn().mockReturnValue('http://localhost:5173') };
    service = new AuthService(prisma, tokenService, mail, audit, config);
  });

  describe('register', () => {
    const dto = {
      email: 'a@b.com',
      password: 'password123',
      firstName: 'A',
      lastName: 'B',
      role: 'PATIENT',
    } as any;

    it('rejects a duplicate email', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'existing' });
      await expect(service.register(dto)).rejects.toMatchObject({
        errorCode: 'EMAIL_TAKEN',
      });
    });

    it('creates the user, issues tokens, and never returns the password', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockResolvedValue({
        id: 'u1',
        email: 'a@b.com',
        firstName: 'A',
        lastName: 'B',
        role: 'PATIENT',
        password: 'hashed',
      });

      const res = await service.register(dto);

      expect(res.accessToken).toBe('access');
      expect(res.refreshToken).toBe('refresh');
      expect(res.user).not.toHaveProperty('password');
      expect(mail.sendVerificationEmail).toHaveBeenCalled();
    });
  });

  describe('login', () => {
    it('rejects an unknown user with INVALID_CREDENTIALS', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      await expect(
        service.login({ email: 'no@one.com', password: 'password123' } as any),
      ).rejects.toMatchObject({ errorCode: 'INVALID_CREDENTIALS' });
    });
  });
});
