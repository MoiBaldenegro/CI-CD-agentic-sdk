export class InvalidStateTransitionError extends Error {
  constructor(subject: string, currentStatus: string, nextStatus: string) {
    super(
      `Invalid ${subject} transition from ${currentStatus} to ${nextStatus}`,
    );
    this.name = 'InvalidStateTransitionError';
  }
}
