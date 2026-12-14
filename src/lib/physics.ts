/**
 * Real-time damped harmonic oscillator parameterized by Apple's Fluid Interfaces
 * model: (response, dampingFraction).
 *
 *   stiffness = (2π / response)²
 *   damping   = (4π * dampingFraction) / response
 *
 * Uses sub-stepped semi-implicit Euler integration so behavior is identical and
 * unconditionally stable across 60Hz, 90Hz, 120Hz, 144Hz, and 240Hz displays.
 */
export interface SpringConfig {
  /** Natural period in seconds (smaller = snappier, larger = plusher). */
  response: number;
  /** Bounciness: 1.0 = no overshoot, 0.72-0.80 = lush single bubble, <0.65 = lively ring. */
  dampingFraction: number;
}

const MAX_DT = 1 / 240;
const EPS_POS = 0.0005;
const EPS_VEL = 0.0005;

export class Spring {
  value: number;
  target: number;
  velocity = 0;
  private stiffness: number;
  private damping: number;

  constructor(initial: number, config: SpringConfig) {
    this.value = initial;
    this.target = initial;
    const omega = (2 * Math.PI) / config.response;
    this.stiffness = omega * omega;
    this.damping = 2 * config.dampingFraction * omega;
  }

  reconfigure(config: SpringConfig): void {
    const omega = (2 * Math.PI) / config.response;
    this.stiffness = omega * omega;
    this.damping = 2 * config.dampingFraction * omega;
  }

  snap(value: number): void {
    this.value = value;
    this.target = value;
    this.velocity = 0;
  }

  setTarget(target: number): void {
    this.target = target;
  }

  impulse(velocityDelta: number): void {
    this.velocity += velocityDelta;
  }

  get settled(): boolean {
    return (
      Math.abs(this.target - this.value) <= EPS_POS && Math.abs(this.velocity) <= EPS_VEL
    );
  }

  /** Advance the spring by `dt` seconds. Returns true if still moving. */
  step(dt: number): boolean {
    if (this.settled) {
      this.value = this.target;
      this.velocity = 0;
      return false;
    }

    // Clamp large frame gaps (e.g. tab switch) to 50ms to prevent blowup.
    let remaining = Math.min(dt, 0.05);
    while (remaining > 0) {
      const h = Math.min(remaining, MAX_DT);
      const accel = -this.stiffness * (this.value - this.target) - this.damping * this.velocity;
      this.velocity += accel * h;
      this.value += this.velocity * h;
      remaining -= h;
    }

    if (this.settled) {
      this.value = this.target;
      this.velocity = 0;
      return false;
    }

    return true;
  }
}
