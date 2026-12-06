import type { Circuit, FlipFlopMemory, SimulationResult, TransientState } from '../types';
import { solveDc } from './dc';
import { num } from './stamps';

export const TRANSIENT_DT = 1 / 60;
const SCOPE_MAX = 400;

export function emptyTransient(): TransientState {
  return { time: 0, capVoltage: {}, indCurrent: {}, ffMemory: {}, scopeTraces: {} };
}

export function circuitNeedsTransient(circuit: Circuit): boolean {
  return circuit.components.some(
    (c) =>
      c.kind === 'capacitor' ||
      c.kind === 'inductor' ||
      c.kind === 'oscilloscope' ||
      c.kind === 'clock' ||
      c.kind === 'flip_flop',
  );
}

export function stepTransient(
  circuit: Circuit,
  prev: TransientState,
  dt = TRANSIENT_DT,
): {
  result: SimulationResult;
  state: TransientState;
} {
  const nextTime = prev.time + dt;
  const result = solveDc(circuit, {
    dt,
    time: nextTime,
    capVoltage: prev.capVoltage,
    indCurrent: prev.indCurrent,
    ffMemory: prev.ffMemory,
  });

  const capVoltage: Record<string, number> = { ...prev.capVoltage };
  const indCurrent: Record<string, number> = { ...prev.indCurrent };
  const ffMemory: Record<string, FlipFlopMemory> = { ...prev.ffMemory };
  const scopeTraces: Record<string, { t: number; v: number }[]> = { ...prev.scopeTraces };

  if (result.ok) {
    for (const c of circuit.components) {
      const cr = result.componentResults.find((r) => r.componentId === c.id);
      if (!cr) continue;
      if (c.kind === 'capacitor') capVoltage[c.id] = cr.voltage;
      if (c.kind === 'inductor') indCurrent[c.id] = cr.current;
      if (c.kind === 'flip_flop') {
        const vGnd = result.pinVoltages[`${c.id}:gnd`] ?? 0;
        const clk1 = (result.pinVoltages[`${c.id}:1clk`] ?? 0) - vGnd >= 2.0;
        const clk2 = (result.pinVoltages[`${c.id}:2clk`] ?? 0) - vGnd >= 2.0;
        const q1 = (result.pinVoltages[`${c.id}:1q`] ?? 0) - vGnd >= 2.0;
        const q2 = (result.pinVoltages[`${c.id}:2q`] ?? 0) - vGnd >= 2.0;
        ffMemory[c.id] = {
          q1: cr.on ? q1 : false,
          prevClk1: clk1,
          q2: cr.on ? q2 : false,
          prevClk2: clk2,
        };
      }
      if (c.kind === 'oscilloscope') {
        const series = (scopeTraces[c.id] ?? []).slice();
        series.push({ t: nextTime, v: cr.voltage });
        if (series.length > SCOPE_MAX) series.splice(0, series.length - SCOPE_MAX);
        scopeTraces[c.id] = series;
      }
    }
    // Drop traces for removed scopes
    for (const id of Object.keys(scopeTraces)) {
      if (!circuit.components.some((c) => c.id === id && c.kind === 'oscilloscope')) {
        delete scopeTraces[id];
      }
    }
  }

  return { result, state: { time: nextTime, capVoltage, indCurrent, ffMemory, scopeTraces } };
}

export function resetCapacitorGuess(circuit: Circuit): Record<string, number> {
  const capVoltage: Record<string, number> = {};
  for (const c of circuit.components) {
    if (c.kind === 'capacitor') capVoltage[c.id] = 0;
  }
  return capVoltage;
}

export { num };
