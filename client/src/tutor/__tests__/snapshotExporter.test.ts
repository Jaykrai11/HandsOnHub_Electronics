import { describe, expect, it } from 'vitest';
import type { PlacedComponent, SimulationResult, Wire } from '../../features/ec-simulator/types';
import { exportCircuitSnapshot } from '../services/snapshotExporter';

function makeSimpleCircuit(): {
  components: PlacedComponent[];
  wires: Wire[];
  simResult: SimulationResult;
} {
  const components: PlacedComponent[] = [
    {
      id: 'bat_1',
      kind: 'battery',
      rotation: 0,
      flipH: false,
      leads: {
        '+': { kind: 'terminal', strip: 'upper', col: 2, row: 'a' },
        '-': { kind: 'terminal', strip: 'upper', col: 5, row: 'a' },
      },
      props: { voltage: 9, label: 'BAT1' },
    },
    {
      id: 'res_1',
      kind: 'resistor',
      rotation: 0,
      flipH: false,
      leads: {
        a: { kind: 'terminal', strip: 'upper', col: 2, row: 'b' },
        b: { kind: 'terminal', strip: 'upper', col: 6, row: 'b' },
      },
      props: { resistance: 330, label: 'R1' },
    },
    {
      id: 'led_1',
      kind: 'led',
      rotation: 0,
      flipH: false,
      leads: {
        '+': { kind: 'terminal', strip: 'upper', col: 6, row: 'c' },
        '-': { kind: 'terminal', strip: 'upper', col: 8, row: 'c' },
      },
      props: { color: 'red', label: 'D1' },
    },
    {
      id: 'gnd_1',
      kind: 'ground',
      rotation: 0,
      flipH: false,
      leads: {
        a: { kind: 'terminal', strip: 'upper', col: 5, row: 'c' },
      },
      props: { label: 'GND1' },
    },
  ];

  const wires: Wire[] = [
    {
      id: 'wire_1',
      from: { kind: 'terminal', strip: 'upper', col: 8, row: 'd' },
      to: { kind: 'terminal', strip: 'upper', col: 5, row: 'd' },
    },
  ];

  const simResult: SimulationResult = {
    ok: true,
    warnings: [],
    nodeVoltages: [
      { nodeId: 'term:U:2', voltage: 9 },
      { nodeId: 'term:U:6', voltage: 2 },
      { nodeId: 'term:U:5', voltage: 0 },
    ],
    pinVoltages: {
      'bat_1:+': 9,
      'bat_1:-': 0,
      'res_1:a': 9,
      'res_1:b': 2,
      'led_1:+': 2,
      'led_1:-': 0,
    },
    componentResults: [
      { componentId: 'res_1', voltage: 7, current: 0.0212, power: 0.148 },
      { componentId: 'led_1', voltage: 2, current: 0.0212, power: 0.042, on: true, brightness: 1 },
    ],
    wireCurrents: [{ wireId: 'wire_1', current: 0.0212 }],
  };

  return { components, wires, simResult };
}

describe('exportCircuitSnapshot', () => {
  it('exports components, pin holes, wires, voltages, currents, and powerState', () => {
    const { components, wires, simResult } = makeSimpleCircuit();
    const snapshot = exportCircuitSnapshot(components, wires, simResult);

    expect(snapshot.components).toHaveLength(4);
    expect(snapshot.components[0]).toMatchObject({
      id: 'bat_1',
      kind: 'battery',
      label: 'BAT1',
      value: '9 V',
    });
    expect(snapshot.components[0].pins['+'].hole).toBe('a2');
    expect(snapshot.components[0].pins['+'].voltage).toBe(9);

    expect(snapshot.wires).toHaveLength(1);
    expect(snapshot.wires[0]).toMatchObject({
      id: 'wire_1',
      fromHole: 'd8',
      toHole: 'd5',
      current: 0.0212,
    });

    expect(snapshot.nodeVoltages).toHaveLength(3);
    expect(snapshot.wireCurrents).toEqual([{ wireId: 'wire_1', current: 0.0212 }]);
    expect(snapshot.powerState).toEqual({
      hasVoltageSource: true,
      hasRunSimulation: true,
      isPowered: true,
    });
    expect(snapshot.solverWarnings).toEqual([]);
  });

  it('reports unpowered when simulation has not run', () => {
    const { components, wires } = makeSimpleCircuit();
    const snapshot = exportCircuitSnapshot(components, wires, null);

    expect(snapshot.powerState).toEqual({
      hasVoltageSource: true,
      hasRunSimulation: false,
      isPowered: false,
    });
    expect(snapshot.nodeVoltages).toEqual([]);
    expect(snapshot.wireCurrents).toEqual([]);
  });

  it('does not mutate input components, wires, or simResult', () => {
    const { components, wires, simResult } = makeSimpleCircuit();
    const before = JSON.stringify({ components, wires, simResult });

    const snapshot = exportCircuitSnapshot(components, wires, simResult);
    snapshot.components[0].props.voltage = 999;
    snapshot.nodeVoltages[0].voltage = 999;

    const after = JSON.stringify({ components, wires, simResult });
    expect(after).toBe(before);
  });
});
