import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import PDFDocument from 'pdfkit';
import { Role } from '@prisma/client';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { CreatePrescriptionDto } from './dto/create-prescription.dto';
import { PrescriptionIssuedEvent } from './domain/events/prescription-issued.event';
import { DomainException } from '../../shared/errors/domain.exception';
import { ErrorCode } from '../../shared/errors/error-codes';
import { AuthenticatedUser } from '../../shared/types/authenticated-user';

interface Medicine {
  name: string;
  dosage: string;
  duration: string;
  instructions: string;
}

@Injectable()
export class PrescriptionsService {
  constructor(
    private prisma: PrismaService,
    private events: EventEmitter2,
  ) {}

  async create(doctorId: string, dto: CreatePrescriptionDto) {
    const appointment = await this.prisma.appointment.findUnique({
      where: { id: dto.appointmentId },
      include: { prescription: true },
    });

    if (!appointment) {
      throw new NotFoundException('Appointment not found');
    }

    if (appointment.doctorId !== doctorId) {
      throw new ForbiddenException(
        'You can only prescribe for your own appointments',
      );
    }

    if (appointment.prescription) {
      throw new DomainException(
        ErrorCode.PRESCRIPTION_EXISTS,
        'Prescription already exists for this appointment',
      );
    }

    const prescription = await this.prisma.prescription.create({
      data: {
        appointmentId: dto.appointmentId,
        diagnosis: dto.diagnosis,
        medicines: dto.medicines,
        notes: dto.notes,
        createdBy: doctorId,
      },
      include: {
        appointment: {
          include: {
            patient: { select: { firstName: true, lastName: true } },
            doctor: { select: { firstName: true, lastName: true } },
          },
        },
      },
    });

    this.events.emit(
      PrescriptionIssuedEvent.EVENT,
      new PrescriptionIssuedEvent(
        prescription.id,
        dto.appointmentId,
        appointment.patientId,
        dto.diagnosis,
      ),
    );

    return prescription;
  }

  async findByAppointment(appointmentId: string, user: AuthenticatedUser) {
    const prescription = await this.prisma.prescription.findFirst({
      where: { appointmentId, deletedAt: null },
      include: {
        appointment: {
          include: {
            patient: { select: { id: true, firstName: true, lastName: true } },
            doctor: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                doctorProfile: true,
              },
            },
          },
        },
      },
    });

    if (!prescription) {
      throw new NotFoundException('Prescription not found');
    }

    this.assertCanAccess(prescription.appointment, user);
    return prescription;
  }

  async findPatientPrescriptions(patientId: string) {
    return this.prisma.prescription.findMany({
      where: { appointment: { patientId }, deletedAt: null },
      include: {
        appointment: {
          include: {
            doctor: {
              select: { firstName: true, lastName: true, doctorProfile: true },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findById(id: string, user: AuthenticatedUser) {
    const prescription = await this.prisma.prescription.findFirst({
      where: { id, deletedAt: null },
      include: {
        appointment: {
          include: {
            patient: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
              },
            },
            doctor: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                doctorProfile: true,
              },
            },
          },
        },
      },
    });

    if (!prescription) {
      throw new NotFoundException('Prescription not found');
    }

    this.assertCanAccess(prescription.appointment, user);
    return prescription;
  }

  /** Only the appointment's patient, its doctor, or an admin may access a Rx. */
  private assertCanAccess(
    appointment: { patientId: string; doctorId: string },
    user: AuthenticatedUser,
  ) {
    const isParty =
      appointment.patientId === user.id || appointment.doctorId === user.id;
    if (!isParty && user.role !== Role.ADMIN) {
      throw new ForbiddenException(
        'You are not authorized to access this prescription',
      );
    }
  }

  /**
   * Generates a printable PDF document for a prescription and returns it as a Buffer.
   * Built with PDFKit — laid out like a clinical prescription sheet.
   */
  async generatePdf(id: string, user: AuthenticatedUser): Promise<Buffer> {
    const prescription = await this.findById(id, user);
    const { appointment } = prescription;
    const doctor = appointment.doctor;
    const patient = appointment.patient;
    const profile = doctor.doctorProfile;
    const medicines = (prescription.medicines as unknown as Medicine[]) || [];

    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    const chunks: Buffer[] = [];

    return new Promise<Buffer>((resolve, reject) => {
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const blue = '#2563eb';
      const gray = '#6b7280';
      const dark = '#111827';

      // ---- Header ----
      doc
        .fillColor(blue)
        .fontSize(24)
        .font('Helvetica-Bold')
        .text('MediConnect', 50, 50)
        .fontSize(10)
        .fillColor(gray)
        .font('Helvetica')
        .text('Telemedicine Platform — Digital Prescription', 50, 78);

      doc
        .fontSize(9)
        .fillColor(gray)
        .text(`Prescription ID: ${prescription.id}`, 300, 52, {
          width: 245,
          align: 'right',
        })
        .text(
          `Date: ${new Date(prescription.createdAt).toLocaleDateString(
            'en-IN',
            {
              year: 'numeric',
              month: 'long',
              day: 'numeric',
            },
          )}`,
          300,
          66,
          { width: 245, align: 'right' },
        );

      doc
        .moveTo(50, 100)
        .lineTo(545, 100)
        .strokeColor(blue)
        .lineWidth(2)
        .stroke();

      // ---- Doctor ----
      doc
        .fillColor(dark)
        .font('Helvetica-Bold')
        .fontSize(13)
        .text(`Dr. ${doctor.firstName} ${doctor.lastName}`, 50, 115);
      doc
        .font('Helvetica')
        .fontSize(10)
        .fillColor(gray)
        .text(
          profile?.qualification || 'Registered Medical Practitioner',
          50,
          133,
        )
        .text(
          `${profile?.specialization || 'General Physician'}` +
            (profile?.experience
              ? `  •  ${profile.experience} yrs experience`
              : ''),
          50,
          147,
        );

      // ---- Patient ----
      doc
        .fillColor(dark)
        .font('Helvetica-Bold')
        .fontSize(11)
        .text('Patient', 50, 185);
      doc
        .font('Helvetica')
        .fontSize(10)
        .fillColor(dark)
        .text(`${patient.firstName} ${patient.lastName}`, 50, 202)
        .fillColor(gray)
        .text(patient.email, 50, 216);

      doc
        .moveTo(50, 240)
        .lineTo(545, 240)
        .strokeColor('#e5e7eb')
        .lineWidth(1)
        .stroke();

      // ---- Diagnosis ----
      doc
        .fillColor(blue)
        .font('Helvetica-Bold')
        .fontSize(11)
        .text('Diagnosis', 50, 255);
      doc
        .fillColor(dark)
        .font('Helvetica')
        .fontSize(11)
        .text(prescription.diagnosis, 50, 272, { width: 495 });

      // ---- Rx / Medicines ----
      let y = doc.y + 20;
      doc.fillColor(blue).font('Helvetica-Bold').fontSize(20).text('Rx', 50, y);
      y += 30;

      // Table header
      doc.fontSize(9).fillColor('#ffffff');
      doc.rect(50, y, 495, 22).fill(blue);
      doc
        .fillColor('#ffffff')
        .font('Helvetica-Bold')
        .text('#', 58, y + 7)
        .text('Medicine', 85, y + 7)
        .text('Dosage', 235, y + 7)
        .text('Duration', 320, y + 7)
        .text('Instructions', 410, y + 7);
      y += 22;

      // Table rows
      doc.font('Helvetica').fontSize(9).fillColor(dark);
      medicines.forEach((med, i) => {
        const rowHeight = 26;
        if (i % 2 === 1) {
          doc.rect(50, y, 495, rowHeight).fill('#f3f4f6');
        }
        doc
          .fillColor(dark)
          .text(`${i + 1}`, 58, y + 8, { width: 20 })
          .text(med.name || '-', 85, y + 8, { width: 145 })
          .text(med.dosage || '-', 235, y + 8, { width: 80 })
          .text(med.duration || '-', 320, y + 8, { width: 85 })
          .text(med.instructions || '-', 410, y + 8, { width: 130 });
        y += rowHeight;
      });

      doc
        .moveTo(50, y)
        .lineTo(545, y)
        .strokeColor('#e5e7eb')
        .lineWidth(1)
        .stroke();
      y += 20;

      // ---- Notes ----
      if (prescription.notes) {
        doc
          .fillColor(blue)
          .font('Helvetica-Bold')
          .fontSize(11)
          .text('Doctor’s Notes', 50, y);
        y += 17;
        doc
          .fillColor(dark)
          .font('Helvetica')
          .fontSize(10)
          .text(prescription.notes, 50, y, { width: 495 });
        y = doc.y + 25;
      }

      // ---- Signature ----
      doc
        .fillColor(dark)
        .font('Helvetica-Bold')
        .fontSize(11)
        .text(`Dr. ${doctor.firstName} ${doctor.lastName}`, 380, y + 20, {
          width: 165,
          align: 'right',
        });
      doc
        .moveTo(380, y + 18)
        .lineTo(545, y + 18)
        .strokeColor(gray)
        .lineWidth(1)
        .stroke();
      doc
        .font('Helvetica')
        .fontSize(9)
        .fillColor(gray)
        .text('Signature', 380, y + 36, { width: 165, align: 'right' });

      // ---- Footer ----
      doc
        .fontSize(8)
        .fillColor(gray)
        .text(
          'This is a digitally generated prescription from MediConnect and is valid without a physical signature.',
          50,
          780,
          { width: 495, align: 'center' },
        );

      doc.end();
    });
  }
}
