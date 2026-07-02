import 'dotenv/config';
import { PrismaClient, Role } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import * as bcrypt from 'bcrypt';

// Prisma 7: runtime connection goes through a driver adapter.
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

// Align with the application's BCRYPT_SALT_ROUNDS.
const SALT_ROUNDS = 12;

async function main() {
  // --- Admin ---
  const adminPassword = await bcrypt.hash('admin123', SALT_ROUNDS);
  const admin = await prisma.user.upsert({
    where: { email: 'admin@telemedicine.com' },
    // Reset demo credentials on every seed so documented logins always work.
    update: { password: adminPassword, emailVerified: true, isActive: true, deletedAt: null },
    create: {
      email: 'admin@telemedicine.com',
      password: adminPassword,
      firstName: 'Admin',
      lastName: 'User',
      phone: '+1234567890',
      role: Role.ADMIN,
      emailVerified: true,
    },
  });
  console.log('Admin created:', admin.email);

  // --- Doctors ---
  const doctorPassword = await bcrypt.hash('doctor123', SALT_ROUNDS);
  const doctors = [
    { email: 'dr.smith@telemedicine.com', firstName: 'John', lastName: 'Smith', specialization: 'Cardiology', experience: 10, qualification: 'MBBS, MD Cardiology', bio: 'Experienced cardiologist with 10+ years of practice', fee: 500 },
    { email: 'dr.patel@telemedicine.com', firstName: 'Priya', lastName: 'Patel', specialization: 'Dermatology', experience: 7, qualification: 'MBBS, MD Dermatology', bio: 'Specialist in skin care and cosmetic dermatology', fee: 400 },
    { email: 'dr.kumar@telemedicine.com', firstName: 'Rahul', lastName: 'Kumar', specialization: 'General Medicine', experience: 12, qualification: 'MBBS, MD General Medicine', bio: 'General practitioner with expertise in chronic diseases', fee: 300 },
    { email: 'dr.wilson@telemedicine.com', firstName: 'Sarah', lastName: 'Wilson', specialization: 'Pediatrics', experience: 8, qualification: 'MBBS, MD Pediatrics', bio: 'Child specialist with experience in neonatal care', fee: 450 },
  ];

  const days = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'];

  for (const doc of doctors) {
    const user = await prisma.user.upsert({
      where: { email: doc.email },
      update: { password: doctorPassword, emailVerified: true, isActive: true, deletedAt: null },
      create: {
        email: doc.email,
        password: doctorPassword,
        firstName: doc.firstName,
        lastName: doc.lastName,
        role: Role.DOCTOR,
        emailVerified: true,
      },
    });

    const profile = await prisma.doctorProfile.upsert({
      where: { userId: user.id },
      update: {
        specialization: doc.specialization,
        experience: doc.experience,
        qualification: doc.qualification,
        bio: doc.bio,
        fee: doc.fee,
        isApproved: true,
        deletedAt: null,
      },
      create: {
        userId: user.id,
        specialization: doc.specialization,
        experience: doc.experience,
        qualification: doc.qualification,
        bio: doc.bio,
        fee: doc.fee,
        isApproved: true,
      },
    });

    // Availability (Mon-Fri 09:00-17:00) — idempotent via (doctorProfileId, day).
    for (const day of days) {
      await prisma.availability.upsert({
        where: { doctorProfileId_day: { doctorProfileId: profile.id, day } },
        update: { startTime: '09:00', endTime: '17:00' },
        create: { doctorProfileId: profile.id, day, startTime: '09:00', endTime: '17:00' },
      });
    }

    console.log(`Doctor created: Dr. ${doc.firstName} ${doc.lastName} (${doc.specialization})`);
  }

  // --- Patients ---
  const patientPassword = await bcrypt.hash('patient123', SALT_ROUNDS);
  const patients = [
    { email: 'patient1@test.com', firstName: 'Alice', lastName: 'Johnson', phone: '+1111111111' },
    { email: 'patient2@test.com', firstName: 'Bob', lastName: 'Williams', phone: '+2222222222' },
  ];

  for (const pat of patients) {
    const patient = await prisma.user.upsert({
      where: { email: pat.email },
      update: { password: patientPassword, emailVerified: true, isActive: true, deletedAt: null },
      create: {
        email: pat.email,
        password: patientPassword,
        firstName: pat.firstName,
        lastName: pat.lastName,
        phone: pat.phone,
        role: Role.PATIENT,
        emailVerified: true,
      },
    });
    console.log(`Patient created: ${patient.firstName} ${patient.lastName}`);
  }

  console.log('\nSeed completed successfully!');
  console.log('\nLogin Credentials:');
  console.log('Admin:   admin@telemedicine.com / admin123');
  console.log('Doctor:  dr.smith@telemedicine.com / doctor123');
  console.log('Patient: patient1@test.com / patient123');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => {
    void prisma.$disconnect();
  });
