/** How long it takes until something that was sent shows up in an answer. All times are in seconds. */
export class RoundTrip {
  /** Smoothed */
  seconds: number;
  private measured = false;
  constructor(private readonly first = 0.05) { this.seconds = first; }

  /** Something sent then has been answered now */
  add(sent: number, now: number): void {
    const sample = Math.min(1, Math.max(0, now - sent));
    this.seconds = this.measured ? this.seconds + (sample - this.seconds) * 0.15 : sample;
    this.measured = true;
  }
  /** The next one counts completely */
  again(): void { this.measured = false; }
  reset(): void { this.seconds = this.first; this.measured = false; }
}
