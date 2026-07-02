import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Role } from '@prisma/client';
import { EventEmitter2 } from '@nestjs/event-emitter';
import Stripe from 'stripe';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { AuditService } from '../../shared/audit/audit.service';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { PaymentCompletedEvent } from './domain/events/payment-completed.event';
import { PaymentRefundedEvent } from './domain/events/payment-refunded.event';
import { DomainException } from '../../shared/errors/domain.exception';
import { ErrorCode } from '../../shared/errors/error-codes';
import { AuthenticatedUser } from '../../shared/types/authenticated-user';

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger('PaymentsService');
  private stripe: Stripe | null = null;
  private readonly stripeEnabled: boolean;

  constructor(
    private prisma: PrismaService,
    private configService: ConfigService,
    private audit: AuditService,
    private events: EventEmitter2,
  ) {
    const stripeKey = this.configService.get<string>('STRIPE_SECRET_KEY') ?? '';
    // Only use real Stripe when a genuine key is configured (not the placeholder).
    this.stripeEnabled =
      /^sk_(test|live)_/.test(stripeKey) && !stripeKey.includes('your');
    if (this.stripeEnabled) {
      this.stripe = new Stripe(stripeKey);
    }
  }

  get isStripeEnabled(): boolean {
    return this.stripeEnabled;
  }

  async createPaymentIntent(userId: string, dto: CreatePaymentDto) {
    const appointment = await this.prisma.appointment.findUnique({
      where: { id: dto.appointmentId },
      include: {
        payment: true,
        doctor: { include: { doctorProfile: true } },
      },
    });

    if (!appointment) throw new NotFoundException('Appointment not found');
    if (appointment.patientId !== userId) {
      throw new ForbiddenException(
        'You can only pay for your own appointments',
      );
    }
    if (appointment.payment?.status === 'COMPLETED') {
      throw new DomainException(
        ErrorCode.PAYMENT_ALREADY_COMPLETED,
        'Payment already completed',
      );
    }

    // The charge amount is ALWAYS the doctor's server-side consultation fee —
    // never a client-supplied value (prevents underpayment / price tampering).
    const fee = appointment.doctor?.doctorProfile?.fee;
    if (fee == null) {
      throw new DomainException(
        ErrorCode.BAD_REQUEST,
        'Consultation fee is not configured for this doctor',
      );
    }
    const amount = fee;

    // Idempotency key: client-supplied or derived from the appointment so a
    // retried request never creates duplicate charges.
    const idempotencyKey = dto.idempotencyKey ?? `appt_${dto.appointmentId}`;

    let transactionId: string;
    let clientSecret: string;

    if (this.stripeEnabled && this.stripe) {
      const paymentIntent = await this.stripe.paymentIntents.create(
        {
          amount: Math.round(amount * 100),
          currency: 'usd',
          metadata: { appointmentId: dto.appointmentId, userId },
        },
        { idempotencyKey },
      );
      transactionId = paymentIntent.id;
      clientSecret = paymentIntent.client_secret ?? '';
    } else {
      // Demo mode: deterministic-ish but unique per appointment attempt.
      const unique = `${dto.appointmentId.slice(0, 8)}_${idempotencyKey.slice(-6)}`;
      transactionId = `demo_pi_${unique}`;
      clientSecret = `demo_secret_${unique}`;
    }

    const payment = await this.prisma.payment.upsert({
      where: { appointmentId: dto.appointmentId },
      update: { amount, transactionId, idempotencyKey },
      create: {
        appointmentId: dto.appointmentId,
        userId,
        amount,
        transactionId,
        idempotencyKey,
        method: this.stripeEnabled ? 'stripe' : 'demo',
      },
    });

    return { payment, clientSecret, demo: !this.stripeEnabled };
  }

  async confirmPayment(transactionId: string, userId: string) {
    const payment = await this.prisma.payment.findFirst({
      where: { transactionId },
      include: { appointment: true },
    });
    if (!payment) {
      throw new DomainException(
        ErrorCode.PAYMENT_NOT_FOUND,
        'Payment not found',
        404,
      );
    }
    if (payment.userId !== userId) {
      throw new ForbiddenException('You can only confirm your own payments');
    }

    // With a real Stripe key, verify server-side that the intent actually
    // succeeded before marking the payment complete (never trust the client).
    if (this.stripeEnabled && this.stripe) {
      const intent = await this.stripe.paymentIntents.retrieve(transactionId);
      if (intent.status !== 'succeeded') {
        throw new DomainException(
          ErrorCode.BAD_REQUEST,
          `Payment not completed (status: ${intent.status})`,
        );
      }
    }

    const updated = await this.prisma.payment.update({
      where: { id: payment.id },
      data: { status: 'COMPLETED' },
    });

    await this.audit.record({
      userId,
      action: 'PAYMENT_COMPLETED',
      entity: 'Payment',
      entityId: payment.id,
      metadata: { amount: payment.amount },
    });
    this.events.emit(
      PaymentCompletedEvent.EVENT,
      new PaymentCompletedEvent(payment.id, userId, payment.amount),
    );

    return updated;
  }

  /** Stripe webhook handler — server-authoritative payment confirmation. */
  async handleWebhook(signature: string | undefined, rawBody: Buffer) {
    const webhookSecret = this.configService.get<string>(
      'STRIPE_WEBHOOK_SECRET',
    );
    if (!this.stripeEnabled || !this.stripe || !webhookSecret || !signature) {
      // In demo mode there is nothing to verify.
      return { received: true, demo: true };
    }

    let event: Stripe.Event;
    try {
      event = this.stripe.webhooks.constructEvent(
        rawBody,
        signature,
        webhookSecret,
      );
    } catch (err) {
      throw new DomainException(
        ErrorCode.BAD_REQUEST,
        `Webhook signature verification failed: ${String(err)}`,
      );
    }

    if (event.type === 'payment_intent.succeeded') {
      const intent = event.data.object;
      await this.prisma.payment.updateMany({
        where: { transactionId: intent.id },
        data: { status: 'COMPLETED' },
      });
      await this.audit.record({
        action: 'PAYMENT_WEBHOOK_SUCCEEDED',
        entity: 'Payment',
        entityId: intent.id,
      });
    } else if (event.type === 'payment_intent.payment_failed') {
      const intent = event.data.object;
      await this.prisma.payment.updateMany({
        where: { transactionId: intent.id },
        data: { status: 'FAILED' },
      });
    }

    return { received: true };
  }

  async refund(paymentId: string, actor: AuthenticatedUser) {
    if (actor.role !== Role.ADMIN) {
      throw new ForbiddenException('Only admins can issue refunds');
    }
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
    });
    if (!payment) {
      throw new DomainException(
        ErrorCode.PAYMENT_NOT_FOUND,
        'Payment not found',
        404,
      );
    }
    if (payment.status !== 'COMPLETED') {
      throw new DomainException(
        ErrorCode.BAD_REQUEST,
        'Only completed payments can be refunded',
      );
    }

    let refundId = `demo_re_${payment.id.slice(0, 8)}`;
    if (this.stripeEnabled && this.stripe && payment.transactionId) {
      const refund = await this.stripe.refunds.create({
        payment_intent: payment.transactionId,
      });
      refundId = refund.id;
    }

    const updated = await this.prisma.payment.update({
      where: { id: payment.id },
      data: { status: 'REFUNDED', refundId, refundedAt: new Date() },
    });

    await this.audit.record({
      userId: actor.id,
      action: 'PAYMENT_REFUNDED',
      entity: 'Payment',
      entityId: payment.id,
      metadata: { amount: payment.amount, refundId },
    });
    this.events.emit(
      PaymentRefundedEvent.EVENT,
      new PaymentRefundedEvent(payment.id, payment.userId, payment.amount),
    );

    return updated;
  }

  async getMyPayments(userId: string) {
    return this.prisma.payment.findMany({
      where: { userId },
      include: {
        appointment: {
          include: { doctor: { select: { firstName: true, lastName: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }
}
