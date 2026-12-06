import { isDip14Ic } from '../data/componentDefs';
import type { Circuit, ComponentResult, PlacedComponent, SimulationResult, TransientOptions, WireCurrent } from '../types';
import { buildNets, pinNodeOf, type Netlist } from './nets';
import { solveReal } from './solveLinear';
import {
  DIODE_RON,
  GOPEN,
  GSHORT,
  MnaMatrix,
  R_AMMETER,
  R_SCOPE,
  R_VOLTMETER,
  WIRE_R,
  clamp,
  ldrResistance,
  num,
} from './stamps';

interface VsStamp {
  id: string;
  pos: string;
  neg: string;
  voltage: number;
  seriesR: number;
}

const GMIN_OPEN = GOPEN;

const IC_OUTPUT_PINS: Record<string, string[]> = {
  and_gate: ['1y', '2y', '3y', '4y'],
  or_gate: ['1y', '2y', '3y', '4y'],
  nand_gate: ['1y', '2y', '3y', '4y'],
  nor_gate: ['1y', '2y', '3y', '4y'],
  xor_gate: ['1y', '2y', '3y', '4y'],
  not_gate: ['1y', '2y', '3y', '4y', '5y', '6y'],
  mux: ['1y', '2y'],
  decoder: ['y0', 'y1', 'y2', 'y3', 'y0n', 'y1n', 'y2n', 'y3n'],
  flip_flop: ['1q', '1qbar', '2q', '2qbar'],
};

function pickGround(circuit: Circuit, nets: Netlist): string | null {
  for (const c of circuit.components) {
    if (c.kind === 'ground') {
      const n = pinNodeOf(nets, c, 'a');
      if (n) return n;
    }
  }
  for (const c of circuit.components) {
    if (c.kind === 'battery') {
      const n = pinNodeOf(nets, c, '-');
      if (n) return n;
    }
  }
  for (const c of circuit.components) {
    if (c.kind === 'power_5v' || c.kind === 'arduino' || c.kind === 'clock' || c.kind === 'logic_bar') {
      const n = pinNodeOf(nets, c, 'gnd');
      if (n) return n;
    }
  }
  for (const c of circuit.components) {
    if (isDip14Ic(c.kind)) {
      const n = pinNodeOf(nets, c, 'gnd');
      if (n) return n;
    }
  }
  return nets.nodes[0] ?? null;
}

function diodeOn(comp: PlacedComponent, onSet: Set<string>): boolean {
  return onSet.has(comp.id);
}

function clockIsHigh(c: PlacedComponent, transient?: TransientOptions): boolean {
  if (c.props.mode === 'manual') {
    return Boolean(c.props.high);
  }
  const freq = Math.max(0.1, num(c.props.frequency, 1));
  const t = transient?.time ?? 0;
  const period = 1 / freq;
  const phase = (t % period) / period;
  return phase < 0.5;
}

function collectVoltageSources(
  circuit: Circuit,
  nets: Netlist,
  onSet: Set<string>,
  transient?: TransientOptions,
): VsStamp[] {
  const list: VsStamp[] = [];
  for (const c of circuit.components) {
    if (c.kind === 'battery') {
      const pos = pinNodeOf(nets, c, '+');
      const neg = pinNodeOf(nets, c, '-');
      if (!pos || !neg || pos === neg) continue;
      list.push({ id: c.id, pos, neg, voltage: clamp(num(c.props.voltage, 9), 0, 220), seriesR: 0.05 });
    }
    if (c.kind === 'power_5v') {
      const enabled = c.props.enabled === undefined ? true : Boolean(c.props.enabled);
      const pos = pinNodeOf(nets, c, 'vcc');
      const neg = pinNodeOf(nets, c, 'gnd') || '0';
      if (enabled && pos && pos !== neg) {
        list.push({ id: c.id, pos, neg, voltage: clamp(num(c.props.voltage, 5), 0, 220), seriesR: 0.05 });
      }
    }
    if ((c.kind === 'led' || c.kind === 'diode') && diodeOn(c, onSet)) {
      const pos = pinNodeOf(nets, c, '+');
      const neg = pinNodeOf(nets, c, '-');
      if (!pos || !neg) continue;
      const vf = num(c.props.forwardVoltage, c.kind === 'led' ? 2 : 0.7);
      const isRev = onSet.has(`${c.id}:rev`);
      if (isRev) {
        list.push({ id: c.id, pos: neg, neg: pos, voltage: vf, seriesR: DIODE_RON });
      } else {
        list.push({ id: c.id, pos, neg, voltage: vf, seriesR: DIODE_RON });
      }
    }
    if (isDip14Ic(c.kind) && onSet.has(`${c.id}:pwr`)) {
      const gnd = pinNodeOf(nets, c, 'gnd') || '0';
      const outPins = IC_OUTPUT_PINS[c.kind] ?? [];
      for (const pinId of outPins) {
        const out = pinNodeOf(nets, c, pinId);
        if (out && out !== gnd) {
          const isHigh = onSet.has(`${c.id}:out:${pinId}`);
          list.push({ id: `${c.id}:${pinId}`, pos: out, neg: gnd, voltage: isHigh ? 5 : 0, seriesR: 50 });
        }
      }
    }
    if (c.kind === 'logic_input') {
      const out = pinNodeOf(nets, c, 'out');
      if (out) {
        list.push({ id: c.id, pos: out, neg: '0', voltage: c.props.high ? 5 : 0, seriesR: 25 });
      }
    }
    if (c.kind === 'dip_switch') {
      for (let i = 0; i < 4; i++) {
        const out = pinNodeOf(nets, c, `d${i}`);
        if (out) {
          const high = Boolean(c.props[`b${i}`]);
          list.push({ id: `${c.id}:d${i}`, pos: out, neg: '0', voltage: high ? 5 : 0, seriesR: 25 });
        }
      }
    }
    if (c.kind === 'clock') {
      const out = pinNodeOf(nets, c, 'out');
      const gnd = pinNodeOf(nets, c, 'gnd') || '0';
      if (out && out !== gnd) {
        const high = clockIsHigh(c, transient);
        const vAmp = num(c.props.voltage, 5);
        list.push({ id: c.id, pos: out, neg: gnd, voltage: high ? vAmp : 0, seriesR: 10 });
      }
    }
    if (c.kind === 'arduino') {
      const p5v = pinNodeOf(nets, c, '5v');
      const gnd = pinNodeOf(nets, c, 'gnd') || '0';
      const d13 = pinNodeOf(nets, c, 'd13');
      if (p5v && p5v !== gnd) list.push({ id: `${c.id}:5v`, pos: p5v, neg: gnd, voltage: 5, seriesR: 2 });
      if (d13 && d13 !== gnd) list.push({ id: `${c.id}:d13`, pos: d13, neg: gnd, voltage: 5, seriesR: 30 });
    }
    if (c.kind === 'ir_sensor') {
      const out = pinNodeOf(nets, c, 'out');
      const gnd = pinNodeOf(nets, c, 'gnd') || '0';
      if (out && out !== gnd) {
        const det = Boolean(c.props.detected);
        list.push({ id: c.id, pos: out, neg: gnd, voltage: det ? 0 : 5, seriesR: 50 });
      }
    }
  }
  return list;
}

function stampPassives(
  mna: MnaMatrix,
  circuit: Circuit,
  nets: Netlist,
  onSet: Set<string>,
  transient?: TransientOptions,
): void {
  for (const w of circuit.wires) {
    const a = nets.holeNode(w.from);
    const b = nets.holeNode(w.to);
    if (a === b) continue;
    mna.addConductance(a, b, 1 / WIRE_R);
  }

  for (const c of circuit.components) {
    if (c.kind === 'resistor') {
      const a = pinNodeOf(nets, c, 'a');
      const b = pinNodeOf(nets, c, 'b');
      const R = Math.max(num(c.props.resistance, 1000), 1e-6);
      mna.addConductance(a, b, 1 / R);
    } else if (c.kind === 'ldr') {
      const a = pinNodeOf(nets, c, 'a');
      const b = pinNodeOf(nets, c, 'b');
      mna.addConductance(a, b, 1 / Math.max(ldrResistance(c.props), 1e-6));
    } else if (c.kind === 'buzzer') {
      const a = pinNodeOf(nets, c, '+');
      const b = pinNodeOf(nets, c, '-');
      const R = Math.max(num(c.props.resistance, 100), 1);
      mna.addConductance(a, b, 1 / R);
    } else if (c.kind === 'potentiometer') {
      const a = pinNodeOf(nets, c, 'a');
      const w = pinNodeOf(nets, c, 'w');
      const b = pinNodeOf(nets, c, 'b');
      const R = Math.max(num(c.props.resistance, 10000), 2);
      const alpha = clamp(num(c.props.wiper, 0.5), 0.01, 0.99);
      mna.addConductance(a, w, 1 / (R * alpha));
      mna.addConductance(w, b, 1 / (R * (1 - alpha)));
    } else if (c.kind === 'pushbutton') {
      const a = pinNodeOf(nets, c, 'a');
      const b = pinNodeOf(nets, c, 'b');
      const closed = Boolean(c.props.closed);
      mna.addConductance(a, b, closed ? GSHORT : GMIN_OPEN);
    } else if (c.kind === 'capacitor') {
      const a = pinNodeOf(nets, c, '+');
      const b = pinNodeOf(nets, c, '-');
      const C = Math.max(num(c.props.capacitance, 100e-6), 1e-15);
      if (transient) {
        const g = C / transient.dt;
        const vOld = transient.capVoltage[c.id] ?? 0;
        mna.addConductance(a, b, g);
        mna.addCurrent(a, g * vOld);
        mna.addCurrent(b, -g * vOld);
      } else {
        mna.addConductance(a, b, GMIN_OPEN);
      }
    } else if (c.kind === 'inductor') {
      const a = pinNodeOf(nets, c, 'a');
      const b = pinNodeOf(nets, c, 'b');
      const L = Math.max(num(c.props.inductance, 0.01), 1e-12);
      if (transient) {
        const g = transient.dt / L;
        const iOld = transient.indCurrent[c.id] ?? 0;
        mna.addConductance(a, b, g);
        mna.addCurrent(a, -iOld);
        mna.addCurrent(b, iOld);
      } else {
        mna.addConductance(a, b, GSHORT);
      }
    } else if (c.kind === 'ammeter') {
      const a = pinNodeOf(nets, c, '+');
      const b = pinNodeOf(nets, c, '-');
      mna.addConductance(a, b, 1 / R_AMMETER);
    } else if (c.kind === 'multimeter') {
      const a = pinNodeOf(nets, c, '+');
      const b = pinNodeOf(nets, c, '-');
      const mode = String(c.props.mode ?? 'voltage');
      mna.addConductance(a, b, 1 / (mode === 'current' ? R_AMMETER : R_VOLTMETER));
    } else if (c.kind === 'oscilloscope') {
      const a = pinNodeOf(nets, c, '+');
      const b = pinNodeOf(nets, c, '-');
      mna.addConductance(a, b, 1 / R_SCOPE);
    } else if ((c.kind === 'led' || c.kind === 'diode') && !diodeOn(c, onSet)) {
      const a = pinNodeOf(nets, c, '+');
      const b = pinNodeOf(nets, c, '-');
      mna.addConductance(a, b, GMIN_OPEN);
    } else if (c.kind === 'seven_seg') {
      const gnd = pinNodeOf(nets, c, 'gnd') || '0';
      for (const pin of ['a', 'b', 'c', 'd']) {
        const node = pinNodeOf(nets, c, pin);
        if (node) mna.addConductance(node, gnd, 1 / 330);
      }
    } else if (c.kind === 'logic_probe') {
      const node = pinNodeOf(nets, c, 'in');
      if (node) mna.addConductance(node, '0', 1 / 100000);
    } else if (c.kind === 'logic_bar') {
      const gnd = pinNodeOf(nets, c, 'gnd') || '0';
      for (const pin of ['in0', 'in1', 'in2', 'in3']) {
        const node = pinNodeOf(nets, c, pin);
        if (node && node !== gnd) mna.addConductance(node, gnd, 1 / 100000);
      }
    } else if (isDip14Ic(c.kind)) {
      const vcc = pinNodeOf(nets, c, 'vcc');
      const gnd = pinNodeOf(nets, c, 'gnd');
      // Quiescent supply load (2kOhm) so disconnecting VCC or GND cleanly unpowers the IC
      if (vcc && gnd && vcc !== gnd) {
        mna.addConductance(vcc, gnd, 1 / 2000);
      }
    }
  }
}

interface LinearSolve {
  ok: boolean;
  error?: string;
  getV: (net: string | undefined) => number;
  vsCurrent: Map<string, number>;
  ground: string;
  nets: Netlist;
}

function solveLinearOnce(circuit: Circuit, onSet: Set<string>, transient?: TransientOptions): LinearSolve {
  const nets = buildNets(circuit);
  const emptyGet = () => 0;
  if (nets.nodes.length === 0) {
    return {
      ok: true,
      getV: emptyGet,
      vsCurrent: new Map(),
      ground: '',
      nets,
    };
  }
  const ground = pickGround(circuit, nets);
  if (!ground) {
    return { ok: false, error: 'No ground reference found.', getV: emptyGet, vsCurrent: new Map(), ground: '', nets };
  }

  const vs = collectVoltageSources(circuit, nets, onSet, transient);
  const unknown = nets.nodes.filter((n) => n !== ground);
  const mna = new MnaMatrix(unknown, vs.length, ground);
  stampPassives(mna, circuit, nets, onSet, transient);
  vs.forEach((s, i) => mna.stampVoltageSource(s.pos, s.neg, s.voltage, i, s.seriesR));

  if (mna.size === 0) {
    return { ok: true, getV: emptyGet, vsCurrent: new Map(), ground, nets };
  }

  const sol = solveReal(mna.G, mna.I);
  if (!sol) {
    return {
      ok: false,
      error: 'Circuit has no unique solution. Check for shorted batteries or missing connections.',
      getV: emptyGet,
      vsCurrent: new Map(),
      ground,
      nets,
    };
  }

  const getV = (net: string | undefined) => {
    if (!net || net === ground) return 0;
    const i = mna.nodeIndex(net);
    return i >= 0 ? sol[i] : 0;
  };

  const vsCurrent = new Map<string, number>();
  vs.forEach((s, i) => {
    vsCurrent.set(s.id, sol[mna.nNodes + i] ?? 0);
  });

  return { ok: true, getV, vsCurrent, ground, nets };
}

function evaluateDip14Ic(
  c: PlacedComponent,
  lin: LinearSolve,
  transient?: TransientOptions,
): { powered: boolean; vSup: number; highPins: string[] } {
  const vccNode = pinNodeOf(lin.nets, c, 'vcc');
  const gndNode = pinNodeOf(lin.nets, c, 'gnd');
  const vVcc = lin.getV(vccNode);
  const vGnd = lin.getV(gndNode);
  const vSup = vVcc - vGnd;
  const powered = Boolean(vccNode && gndNode && vccNode !== gndNode && vSup >= 2.5);

  if (!powered) {
    return { powered: false, vSup, highPins: [] };
  }

  const isWired = (pinId: string): boolean => {
    const n = pinNodeOf(lin.nets, c, pinId);
    if (!n) return false;
    return (lin.nets.nodeTouchCount.get(n) ?? 0) > 1;
  };

  const hi = (pinId: string): boolean => {
    const n = pinNodeOf(lin.nets, c, pinId);
    return n ? lin.getV(n) - vGnd >= 2.0 : false;
  };

  const highPins: string[] = [];

  if (c.kind === 'and_gate' || c.kind === 'or_gate' || c.kind === 'nand_gate' || c.kind === 'nor_gate' || c.kind === 'xor_gate') {
    for (const g of ['1', '2', '3', '4']) {
      const a = hi(`${g}a`);
      const b = hi(`${g}b`);
      let y = false;
      if (c.kind === 'and_gate') y = a && b;
      else if (c.kind === 'or_gate') y = a || b;
      else if (c.kind === 'nand_gate') y = !(a && b);
      else if (c.kind === 'nor_gate') y = !(a || b);
      else if (c.kind === 'xor_gate') y = a !== b;
      if (y) highPins.push(`${g}y`);
    }
  } else if (c.kind === 'not_gate') {
    for (const g of ['1', '2', '3', '4', '5', '6']) {
      if (!hi(`${g}a`)) highPins.push(`${g}y`);
    }
  } else if (c.kind === 'mux') {
    for (const ch of ['1', '2']) {
      const enabled = isWired(`${ch}g`) ? !hi(`${ch}g`) : true;
      const sel = hi(`${ch}s`);
      const d0 = hi(`${ch}d0`);
      const d1 = hi(`${ch}d1`);
      if (enabled && (sel ? d1 : d0)) {
        highPins.push(`${ch}y`);
      }
    }
  } else if (c.kind === 'decoder') {
    const en = isWired('en') ? hi('en') : true;
    const a0 = hi('a0') ? 1 : 0;
    const a1 = hi('a1') ? 1 : 0;
    const idx = a0 + a1 * 2;
    for (let k = 0; k < 4; k++) {
      const active = en && idx === k;
      if (active) highPins.push(`y${k}`);
      if (!active) highPins.push(`y${k}n`);
    }
  } else if (c.kind === 'flip_flop') {
    const mem = transient?.ffMemory[c.id] ?? { q1: false, prevClk1: false, q2: false, prevClk2: false };
    // Channel 1
    const clr1 = isWired('1clr') ? hi('1clr') : true;
    const pre1 = isWired('1pre') ? hi('1pre') : true;
    const clk1 = hi('1clk');
    const d1 = hi('1d');
    let q1 = mem.q1;
    let q1bar = !q1;
    if (!clr1 && !pre1) {
      q1 = true;
      q1bar = true;
    } else if (!clr1) {
      q1 = false;
      q1bar = true;
    } else if (!pre1) {
      q1 = true;
      q1bar = false;
    } else {
      if (!mem.prevClk1 && clk1) q1 = d1;
      q1bar = !q1;
    }
    if (q1) highPins.push('1q');
    if (q1bar) highPins.push('1qbar');

    // Channel 2
    const clr2 = isWired('2clr') ? hi('2clr') : true;
    const pre2 = isWired('2pre') ? hi('2pre') : true;
    const clk2 = hi('2clk');
    const d2 = hi('2d');
    let q2 = mem.q2;
    let q2bar = !q2;
    if (!clr2 && !pre2) {
      q2 = true;
      q2bar = true;
    } else if (!clr2) {
      q2 = false;
      q2bar = true;
    } else if (!pre2) {
      q2 = true;
      q2bar = false;
    } else {
      if (!mem.prevClk2 && clk2) q2 = d2;
      q2bar = !q2;
    }
    if (q2) highPins.push('2q');
    if (q2bar) highPins.push('2qbar');
  }

  return { powered: true, vSup, highPins };
}

function nextDiodeState(
  circuit: Circuit,
  lin: LinearSolve,
  onSet: Set<string>,
  transient?: TransientOptions,
): Set<string> {
  const next = new Set<string>();
  for (const c of circuit.components) {
    if (c.kind !== 'led' && c.kind !== 'diode') continue;
    const pos = pinNodeOf(lin.nets, c, '+');
    const neg = pinNodeOf(lin.nets, c, '-');
    const vf = num(c.props.forwardVoltage, c.kind === 'led' ? 2 : 0.7);
    const vac = lin.getV(pos) - lin.getV(neg);

    if (c.kind === 'led') {
      if (onSet.has(c.id)) {
        const i = lin.vsCurrent.get(c.id) ?? 0;
        if (i > -1e-8) {
          next.add(c.id);
          if (onSet.has(`${c.id}:rev`)) next.add(`${c.id}:rev`);
        }
      } else {
        if (vac > vf - 0.02) {
          next.add(c.id);
        } else if (-vac > vf - 0.02) {
          next.add(c.id);
          next.add(`${c.id}:rev`);
        }
      }
    } else {
      if (onSet.has(c.id)) {
        const i = lin.vsCurrent.get(c.id) ?? 0;
        if (i > -1e-8) next.add(c.id);
      } else if (vac > vf - 0.02) {
        next.add(c.id);
      }
    }
  }

  for (const c of circuit.components) {
    if (isDip14Ic(c.kind)) {
      const ev = evaluateDip14Ic(c, lin, transient);
      if (ev.powered) {
        next.add(`${c.id}:pwr`);
        for (const p of ev.highPins) {
          next.add(`${c.id}:out:${p}`);
        }
      }
    }
  }
  return next;
}

function sameSet(a: Set<string>, b: Set<string>): boolean {
  if (a.size !== b.size) return false;
  for (const x of a) if (!b.has(x)) return false;
  return true;
}

function twoPinCurrent(c: PlacedComponent, lin: LinearSolve): { v: number; i: number } {
  const pins = Object.keys(c.leads);
  const a = pinNodeOf(lin.nets, c, pins[0] ?? 'a');
  const b = pinNodeOf(lin.nets, c, pins[1] ?? 'b');
  const v = lin.getV(a) - lin.getV(b);
  return { v, i: 0 };
}

function extractResults(
  circuit: Circuit,
  lin: LinearSolve,
  onSet: Set<string>,
  transient?: TransientOptions,
): SimulationResult {
  const warnings: string[] = [];
  const nodeVoltages = lin.nets.nodes.map((nodeId) => ({ nodeId, voltage: lin.getV(nodeId) }));

  const pinVoltages: Record<string, number> = {};
  for (const [k, n] of lin.nets.pinNode) pinVoltages[k] = lin.getV(n);

  const wireCurrents: WireCurrent[] = circuit.wires.map((w) => {
    const a = lin.nets.holeNode(w.from);
    const b = lin.nets.holeNode(w.to);
    const v = lin.getV(a) - lin.getV(b);
    const i = a === b ? 0 : v / WIRE_R;
    return { wireId: w.id, current: i };
  });

  const componentResults: ComponentResult[] = [];

  for (const c of circuit.components) {
    let voltage = 0;
    let current = 0;
    let on: boolean | undefined;
    let brightness: number | undefined;
    let reading: number | undefined;

    if (c.kind === 'resistor') {
      const va = lin.getV(pinNodeOf(lin.nets, c, 'a'));
      const vb = lin.getV(pinNodeOf(lin.nets, c, 'b'));
      voltage = va - vb;
      current = voltage / Math.max(num(c.props.resistance, 1000), 1e-6);
    } else if (c.kind === 'ldr') {
      const va = lin.getV(pinNodeOf(lin.nets, c, 'a'));
      const vb = lin.getV(pinNodeOf(lin.nets, c, 'b'));
      voltage = va - vb;
      current = voltage / Math.max(ldrResistance(c.props), 1e-6);
    } else if (c.kind === 'buzzer') {
      const va = lin.getV(pinNodeOf(lin.nets, c, '+'));
      const vb = lin.getV(pinNodeOf(lin.nets, c, '-'));
      voltage = va - vb;
      current = voltage / Math.max(num(c.props.resistance, 100), 1);
      on = Math.abs(current) >= num(c.props.threshold, 0.005);
    } else if (c.kind === 'potentiometer') {
      const va = lin.getV(pinNodeOf(lin.nets, c, 'a'));
      const vw = lin.getV(pinNodeOf(lin.nets, c, 'w'));
      const vb = lin.getV(pinNodeOf(lin.nets, c, 'b'));
      voltage = va - vb;
      const R = Math.max(num(c.props.resistance, 10000), 2);
      const alpha = clamp(num(c.props.wiper, 0.5), 0.01, 0.99);
      const iaw = (va - vw) / (R * alpha);
      current = iaw;
    } else if (c.kind === 'pushbutton') {
      const va = lin.getV(pinNodeOf(lin.nets, c, 'a'));
      const vb = lin.getV(pinNodeOf(lin.nets, c, 'b'));
      voltage = va - vb;
      current = c.props.closed ? voltage * GSHORT : voltage * GMIN_OPEN;
    } else if (c.kind === 'capacitor') {
      const va = lin.getV(pinNodeOf(lin.nets, c, '+'));
      const vb = lin.getV(pinNodeOf(lin.nets, c, '-'));
      voltage = va - vb;
      if (transient) {
        const C = Math.max(num(c.props.capacitance, 100e-6), 1e-15);
        const g = C / transient.dt;
        const vOld = transient.capVoltage[c.id] ?? 0;
        current = g * voltage - g * vOld;
      } else {
        current = voltage * GMIN_OPEN;
      }
    } else if (c.kind === 'inductor') {
      const va = lin.getV(pinNodeOf(lin.nets, c, 'a'));
      const vb = lin.getV(pinNodeOf(lin.nets, c, 'b'));
      voltage = va - vb;
      if (transient) {
        const L = Math.max(num(c.props.inductance, 0.01), 1e-12);
        const g = transient.dt / L;
        const iOld = transient.indCurrent[c.id] ?? 0;
        current = g * voltage + iOld;
      } else {
        current = voltage * GSHORT;
      }
    } else if (c.kind === 'battery') {
      voltage = clamp(num(c.props.voltage, 9), 0, 220);
      current = lin.vsCurrent.get(c.id) ?? 0;
    } else if (c.kind === 'power_5v') {
      const enabled = c.props.enabled === undefined ? true : Boolean(c.props.enabled);
      on = enabled;
      voltage = enabled ? clamp(num(c.props.voltage, 5), 0, 220) : 0;
      current = enabled ? (lin.vsCurrent.get(c.id) ?? 0) : 0;
    } else if (c.kind === 'led' || c.kind === 'diode') {
      const va = lin.getV(pinNodeOf(lin.nets, c, '+'));
      const vb = lin.getV(pinNodeOf(lin.nets, c, '-'));
      on = onSet.has(c.id);
      if (on) {
        current = lin.vsCurrent.get(c.id) ?? 0;
        voltage = Math.abs(va - vb);
      } else {
        voltage = va - vb;
        current = voltage * GMIN_OPEN;
      }
      if (c.kind === 'led') {
        const rated = Math.max(num(c.props.iRated, 0.02), 1e-6);
        const absI = Math.abs(current);
        brightness = on ? clamp(absI / rated, 0, 1.5) : 0;
        if (absI > rated * 1.5) warnings.push(`${String(c.props.label ?? 'LED')} is overcurrent — add a series resistor.`);
      }
    } else if (c.kind === 'ammeter') {
      const va = lin.getV(pinNodeOf(lin.nets, c, '+'));
      const vb = lin.getV(pinNodeOf(lin.nets, c, '-'));
      voltage = va - vb;
      current = voltage / R_AMMETER;
      reading = current;
    } else if (c.kind === 'multimeter') {
      const va = lin.getV(pinNodeOf(lin.nets, c, '+'));
      const vb = lin.getV(pinNodeOf(lin.nets, c, '-'));
      voltage = va - vb;
      const mode = String(c.props.mode ?? 'voltage');
      if (mode === 'current') {
        current = voltage / R_AMMETER;
        reading = current;
      } else {
        current = voltage / R_VOLTMETER;
        reading = voltage;
      }
    } else if (c.kind === 'oscilloscope') {
      const va = lin.getV(pinNodeOf(lin.nets, c, '+'));
      const vb = lin.getV(pinNodeOf(lin.nets, c, '-'));
      voltage = va - vb;
      current = voltage / R_SCOPE;
      reading = voltage;
    } else if (c.kind === 'ground') {
      voltage = 0;
      current = 0;
    } else if (isDip14Ic(c.kind)) {
      const vVcc = lin.getV(pinNodeOf(lin.nets, c, 'vcc'));
      const vGnd = lin.getV(pinNodeOf(lin.nets, c, 'gnd'));
      const vSup = vVcc - vGnd;
      const powered = onSet.has(`${c.id}:pwr`);
      on = powered;
      voltage = vSup;
      current = powered ? Math.max(0.002, vSup / 2000) : 0;
      const outPins = IC_OUTPUT_PINS[c.kind] ?? [];
      const firstOut = outPins[0];
      reading = powered && firstOut && onSet.has(`${c.id}:out:${firstOut}`) ? 1 : 0;
      if (!powered) {
        warnings.push(`${String(c.props.label ?? c.kind)} is unpowered — connect Pin 14 (VCC) to +5V and Pin 7 (GND) to 0V.`);
      } else if (vSup > 6.5) {
        warnings.push(`${String(c.props.label ?? c.kind)} supply (${vSup.toFixed(1)}V) exceeds 5V TTL rating!`);
      }
    } else if (c.kind === 'logic_input') {
      const high = Boolean(c.props.high);
      on = high;
      voltage = high ? 5.0 : 0.0;
      current = Math.abs(lin.vsCurrent.get(c.id) ?? 0);
      reading = high ? 1 : 0;
    } else if (c.kind === 'dip_switch') {
      let val = 0;
      let totalI = 0;
      for (let i = 0; i < 4; i++) {
        if (c.props[`b${i}`]) val += 1 << i;
        totalI += Math.abs(lin.vsCurrent.get(`${c.id}:d${i}`) ?? 0);
      }
      on = val > 0;
      voltage = 5.0;
      current = totalI;
      reading = val;
    } else if (c.kind === 'logic_probe') {
      const v = lin.getV(pinNodeOf(lin.nets, c, 'in'));
      const wired = (lin.nets.nodeTouchCount.get(pinNodeOf(lin.nets, c, 'in') ?? '') ?? 0) > 1;
      voltage = v;
      current = v / 100000;
      on = wired && v >= 2.0;
      reading = wired ? (v >= 2.0 ? 1 : v <= 0.8 ? 0 : -1) : -1;
    } else if (c.kind === 'logic_bar') {
      const vg = lin.getV(pinNodeOf(lin.nets, c, 'gnd'));
      let val = 0;
      let iSum = 0;
      for (let i = 0; i < 4; i++) {
        const v = lin.getV(pinNodeOf(lin.nets, c, `in${i}`)) - vg;
        if (v >= 2.0) val += 1 << i;
        iSum += Math.abs(v) / 100000;
      }
      voltage = 5.0;
      current = iSum;
      on = val > 0;
      reading = val;
    } else if (c.kind === 'seven_seg') {
      const va = lin.getV(pinNodeOf(lin.nets, c, 'a')) >= 2.0 ? 1 : 0;
      const vb = lin.getV(pinNodeOf(lin.nets, c, 'b')) >= 2.0 ? 1 : 0;
      const vc = lin.getV(pinNodeOf(lin.nets, c, 'c')) >= 2.0 ? 1 : 0;
      const vd = lin.getV(pinNodeOf(lin.nets, c, 'd')) >= 2.0 ? 1 : 0;
      const val = va + vb * 2 + vc * 4 + vd * 8;
      reading = val;
      on = va + vb + vc + vd > 0;
      voltage = 5.0;
      current = 0.015 * (va + vb + vc + vd);
    } else if (c.kind === 'arduino') {
      voltage = 5.0;
      current = 0.045;
      on = true;
    } else if (c.kind === 'ir_sensor') {
      on = Boolean(c.props.detected);
      voltage = on ? 0.0 : 5.0;
      current = 0.01;
      reading = on ? 0 : 1;
    } else if (c.kind === 'clock') {
      const high = clockIsHigh(c, transient);
      voltage = high ? num(c.props.voltage, 5) : 0;
      current = Math.abs(lin.vsCurrent.get(c.id) ?? 0);
      on = high;
      reading = high ? 1 : 0;
    } else {
      const t = twoPinCurrent(c, lin);
      voltage = t.v;
    }

    componentResults.push({
      componentId: c.id,
      voltage,
      current,
      power: voltage * current,
      on,
      brightness,
      reading,
    });
  }

  return {
    ok: true,
    warnings,
    nodeVoltages,
    pinVoltages,
    componentResults,
    wireCurrents,
  };
}

/**
 * DC operating point. If `transient` is set, capacitors/inductors/clocks/FFs use transient state.
 */
export function solveDc(circuit: Circuit, transient?: TransientOptions): SimulationResult {
  let onSet = new Set<string>();
  let lin = solveLinearOnce(circuit, onSet, transient);
  if (!lin.ok) {
    return {
      ok: false,
      error: lin.error,
      warnings: [],
      nodeVoltages: [],
      pinVoltages: {},
      componentResults: [],
      wireCurrents: [],
    };
  }

  for (let iter = 0; iter < 16; iter++) {
    const next = nextDiodeState(circuit, lin, onSet, transient);
    if (sameSet(next, onSet)) break;
    onSet = next;
    lin = solveLinearOnce(circuit, onSet, transient);
    if (!lin.ok) {
      return {
        ok: false,
        error: lin.error,
        warnings: [],
        nodeVoltages: [],
        pinVoltages: {},
        componentResults: [],
        wireCurrents: [],
      };
    }
  }

  return extractResults(circuit, lin, onSet, transient);
}
