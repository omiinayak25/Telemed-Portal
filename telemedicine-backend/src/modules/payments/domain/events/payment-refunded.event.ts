/** Emitted when a completed payment is refunded. */
export class PaymentRefundedEvent {
  static readonly EVENT = 'payment.refunded';
  constructor(
    public readonly paymentId: string,
    public readonly userId: string,
    public readonly amount: number,
  ) {}
}
