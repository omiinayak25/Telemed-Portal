import { Role } from '@prisma/client';

/**
 * Shape of `req.user` after JWT authentication. Deliberately excludes the
 * password hash and other sensitive columns — the JwtStrategy strips them.
 */
export interface AuthenticatedUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  avatar: string | null;
  role: Role;
  isActive: boolean;
  doctorProfile?: {
    id: string;
    specialization: string;
    isApproved: boolean;
  } | null;
}
