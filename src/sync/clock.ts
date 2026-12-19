export type Calibration = { offset: number; measuredAt: number; latency: number };

export class StationClock {
  private wall = Date.now();
  private tick = performance.now();

  constructor(public calibration?: Calibration) {}

  // Between measurements, changing the phone's date cannot change a tap's time.
  now = () =>
    Math.round(this.wall + (performance.now() - this.tick) + (this.calibration?.offset ?? 0));

  private get jumped() {
    return Math.abs(Date.now() - this.wall - (performance.now() - this.tick)) > 1000;
  }

  get uncertain() {
    if (!this.calibration) return true;
    const age = Date.now() - this.calibration.measuredAt;
    return this.jumped || this.calibration.latency > 500 || age < 0 || age > 15 * 60_000;
  }

  measure(serverTime: number, sent: number, receivedAt = serverTime) {
    // Remove server processing time before estimating the return trip.
    const received = performance.now();
    const latency = Math.max(0, received - sent - (serverTime - receivedAt));
    const current = this.calibration;
    // Keep the quickest round trip each minute. A stalled request must not
    // displace a recent, accurate sample on a phone with a weak signal.
    if (
      current &&
      !this.uncertain &&
      current.latency <= latency &&
      (Date.now() - current.measuredAt < 60_000 || latency > 500)
    )
      return;

    this.wall = Date.now();
    this.tick = received;
    this.calibration = {
      offset: serverTime + latency / 2 - this.wall,
      measuredAt: this.wall,
      latency,
    };
  }
}
