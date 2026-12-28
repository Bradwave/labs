// Wheel Lab · car.js
// A car on two axles: the engine and the brakes turn the wheels, and only the friction of the road moves the car. Tested by
// tests/.
import { g } from "./wheel.js";
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export const CAR = { m: 1000, R: 0.32, k: 0.5, mw: 25, L: 2.6, h: 0.55, front: 0.55, drag: 0.42, crr: 0.012, push: 1200, power: 75000, top: 60, stop: 3800 };
// each axle: two wheels
const I = 2 * CAR.k * CAR.mw * CAR.R ** 2;

/** Friction as a part of μN against slipping, from −1 to 1 and beyond: it peaks at 0.12 and a locked wheel has 3/4 of it. */
export function grip(s) {
  const q = Math.abs(s) / 0.12;
  return Math.sign(s) * (q < 1 ? 1.5 * q - 0.5 * q ** 3 : 0.75 + 0.25 * Math.exp(-(q - 1) / 2.2));
}
export class Car {
  constructor({ v = 0, drive = "front", mu = 0.9, abs = true, cruise = false, plank = false } = {}) {
    Object.assign(this, { v, x: 0, drive, mu, abs, cruise, wf: v / CAR.R, wr: v / CAR.R, af: 0, ar: 0, a: 0, time: 0 });
    this.set = v;
    this.engine = this.air = this.tyres = this.brakes = this.slipHeat = 0;
    this.K0 = this.K;
    this.cut = [1, 1];
    this.f = [0, 0];
    this.N = this.loads(0);
    this.s = [0, 0];
    this.T = [0, 0];
    this.B = [0, 0];
    this.D = 0;
    // a loose plank under the driven wheels: 60 kg on rollers, 1.2 m long; x from the middle of the car
    this.plank = plank ? { x: drive === "rear" ? -CAR.L / 2 : CAR.L / 2, v: 0, m: 60 } : null;
  }
  get K() {
    return 0.5 * CAR.m * this.v ** 2 + 0.5 * I * (this.wf ** 2 + this.wr ** 2);
  }
  /** How the weight is shared: forwards when it brakes, backwards when it speeds up. */
  loads(a) {
    const W = CAR.m * g,
      move = (CAR.m * a * CAR.h) / CAR.L;
    return [Math.max(0, W * CAR.front - move), Math.max(0, W * (1 - CAR.front) + move)];
  }
  /** gas and brake: 0 to 1. */
  step(dt, gas, brake) {
    const { R } = CAR,
      { v } = this;
    if (this.cruise && !brake && !gas) gas = clamp(((this.set - v) * CAR.m * 0.8 + CAR.drag * v * v + CAR.crr * CAR.m * g) * R / CAR.push, 0, 1);
    this.gas = gas;
    const T = this.drive === "front" ? [1, 0] : this.drive === "rear" ? [0, 1] : [0.5, 0.5],
      w = [this.wf, this.wr];
    this.N = this.loads(this.a);
    // a tyre rolling on the road loses a little: its push passes in front of the axle
    const roll = this.N.map((n) => n * CAR.crr * R * Math.min(1, Math.abs(v) / 0.05));
    const now = [0, 0];
    const { plank } = this;
    let kick = 0;
    for (let i = 0; i < 2; i++) {
      // what the tyre stands on: the road, or the plank with its own speed
      const under = plank && Math.abs(this.x + (i ? -1 : 1) * (CAR.L / 2) - plank.x) < 0.6,
        rel = v - (under ? plank.v : 0),
        ref = Math.max(Math.abs(rel), Math.abs(w[i] * R), 0.6),
        s = (w[i] * R - rel) / ref;
      this.s[i] = s;
      const f = this.mu * this.N[i] * grip(s);
      now[i] = f;
      if (under) kick -= f;
      // the brakes, let go for an instant when the wheel is about to lock
      if (this.abs) this.cut[i] = clamp(this.cut[i] + (s < -0.13 && v > 1.2 ? -45 : 14) * dt, 0.05, 1);
      else this.cut[i] = 1;
      const B = brake * CAR.stop * (i ? 0.36 : 0.64) * this.cut[i],
        // the engine has a largest torque, a largest power and a limit to how fast it turns
        drive = gas * T[i] * Math.min(CAR.push, CAR.power / Math.max(1, w[i])) * clamp((CAR.top - w[i] * R) / 5, 0, 1);
      const free = drive - f * R - roll[i],
        hold = B * dt;
      let nw = w[i] + (free * dt) / I;
      // the brake can stop the wheel, not turn it back
      const took = Math.min(Math.abs(nw) * I, hold);
      nw -= (Math.sign(nw) * took) / I;
      const mid = (w[i] + nw) / 2;
      this.engine += drive * mid * dt;
      this.brakes += (took / dt) * Math.abs(mid) * dt;
      this.tyres += roll[i] * mid * dt;
      this.slipHeat += f * (mid * R - v) * dt;
      this.T[i] = drive;
      this.B[i] = -Math.sign(w[i] || 1) * (took / dt);
      if (i) this.wr = nw;
      else this.wf = nw;
    }
    if (plank) {
      // rolling friction of its own, enough to stop it in the end
      const drag = Math.min(Math.abs(plank.v) / dt, 0.25 * g) * Math.sign(plank.v);
      plank.v += (kick / plank.m - (kick ? 0 : drag)) * dt;
      plank.x += plank.v * dt;
    }
    this.D = CAR.drag * v * Math.abs(v);
    this.air += this.D * v * dt;
    const a = (now[0] + now[1] - this.D) / CAR.m;
    // the readings are smoothed over a few hundredths: they are for the eye
    const q = Math.min(1, dt * 40);
    this.f = this.f.map((o, i) => o + (now[i] - o) * q);
    this.a += (a - this.a) * q;
    this.v += a * dt;
    if (this.v < 0.02 && gas === 0 && (brake > 0 || this.v < 0)) this.v = this.wf = this.wr = 0;
    this.x += ((v + this.v) / 2) * dt;
    this.af += ((w[0] + this.wf) / 2) * dt;
    this.ar += ((w[1] + this.wr) / 2) * dt;
    this.time += dt;
  }
}
