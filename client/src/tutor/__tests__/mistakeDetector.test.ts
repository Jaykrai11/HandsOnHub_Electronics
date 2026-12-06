import { describe, expect, it } from 'vitest';
import type { PlacedComponent, Wire } from '../../features/ec-simulator/types';
import { checkLedWithoutResistor } from '../rules/ledResistorRule';
import { checkMissingGround } from '../rules/missingGroundRule';
import { detectCircuitMistakes } from '../rules/mistakeDetector';
import { checkShortCircuit } from '../rules/shortCircuitRule';
import { exportCircuitSnapshot } from '../services/snapshotExporter';

const battery = (colPos = 2, colNeg = 5): PlacedComponent => ({
  id: 'bat_1',
  kind: 'battery',
  rotation: 0,
  flipH: false,
  leads: {
    '+': { kind: 'terminal', strip: 'upper', col: colPos, row: 'a' },
    '-': { kind: 'terminal', strip: 'upper', col: colNeg, row: 'a' },
  },
  props: { voltage: 9, label: 'BAT1' },
});

const ground = (col = 5): PlacedComponent => ({
  id: 'gnd_1',
  kind: 'ground',
  rotation: 0,
  flipH: false,
  leads: {
    a: { kind: 'terminal', strip: 'upper', col, row: 'c' },
  },
  props: { label: 'GND1' },
});

const resistor = (colA = 2, colB = 6): PlacedComponent => ({
  id: 'res_1',
  kind: 'resistor',
  rotation: 0,
  flipH: false,
  leads: {
    a: { kind: 'terminal', strip: 'upper', col: colA, row: 'b' },
    b: { kind: 'terminal', strip: 'upper', col: colB, row: 'b' },
  },
  props: { resistance: 330, label: 'R1' },
});

const led = (colPos = 6, colNeg = 5): PlacedComponent => ({
  id: 'led_1',
  kind: 'led',
  rotation: 0,
  flipH: false,
  leads: {
    '+': { kind: 'terminal', strip: 'upper', col: colPos, row: 'c' },
    '-': { kind: 'terminal', strip: 'upper', col: colNeg, row: 'c' },
  },
  props: { color: 'red', label: 'D1' },
});

describe('checkLedWithoutResistor', () => {
  it('flags an LED connected directly across a battery without a resistor', () => {
    const snapshot = exportCircuitSnapshot([battery(2, 5), led(2, 5), ground(5)], [], null);
    const issues = checkLedWithoutResistor(snapshot);
    expect(issues).toHaveLength(1);
    expect(issues[0].rule).toBe('led-no-resistor');
    expect(issues[0].severity).toBe('error');
    expect(issues[0].componentIds).toContain('led_1');
  });

  it('does not flag an LED when a series resistor is present', () => {
    const snapshot = exportCircuitSnapshot(
      [battery(2, 5), resistor(2, 6), led(6, 5), ground(5)],
      [],
      null,
    );
    expect(checkLedWithoutResistor(snapshot)).toEqual([]);
  });
});

describe('checkMissingGround', () => {
  it('flags when a voltage source is placed without a ground', () => {
    const snapshot = exportCircuitSnapshot([battery(2, 5)], [], null);
    const issues = checkMissingGround(snapshot);
    expect(issues).toHaveLength(1);
    expect(issues[0].rule).toBe('missing-ground');
    expect(issues[0].severity).toBe('warning');
  });

  it('does not flag when a ground component is present', () => {
    const snapshot = exportCircuitSnapshot([battery(2, 5), ground(5)], [], null);
    expect(checkMissingGround(snapshot)).toEqual([]);
  });
});

describe('checkShortCircuit', () => {
  it('flags when a jumper wire shorts battery positive and negative terminals', () => {
    const wires: Wire[] = [
      {
        id: 'w1',
        from: { kind: 'terminal', strip: 'upper', col: 2, row: 'd' },
        to: { kind: 'terminal', strip: 'upper', col: 5, row: 'd' },
      },
    ];
    const snapshot = exportCircuitSnapshot([battery(2, 5), ground(5)], wires, null);
    const issues = checkShortCircuit(snapshot);
    expect(issues).toHaveLength(1);
    expect(issues[0].rule).toBe('short-circuit');
    expect(issues[0].severity).toBe('error');
  });

  it('does not flag when battery terminals are separated by a load', () => {
    const snapshot = exportCircuitSnapshot(
      [battery(2, 5), resistor(2, 6), led(6, 5), ground(5)],
      [],
      null,
    );
    expect(checkShortCircuit(snapshot)).toEqual([]);
  });
});

describe('detectCircuitMistakes', () => {
  it('produces zero false alarms for a valid Battery + Resistor + LED + Ground circuit', () => {
    const snapshot = exportCircuitSnapshot(
      [battery(2, 5), resistor(2, 6), led(6, 5), ground(5)],
      [],
      null,
    );
    expect(detectCircuitMistakes(snapshot)).toEqual([]);
  });
});
