import { stripLabel, stripNetKey } from '../../features/ec-simulator/lib/breadboard';
import type { PlacedComponent, SimulationResult, Wire } from '../../features/ec-simulator/types';
import type {
  CircuitSnapshot,
  SnapshotComponent,
  SnapshotPin,
  SnapshotPowerState,
  SnapshotWire,
} from '../types';

function formatComponentValue(comp: PlacedComponent): string {
  const { kind, props } = comp;
  if (typeof props.resistance === 'number') return `${props.resistance} Ω`;
  if (typeof props.capacitance === 'number') return `${props.capacitance} F`;
  if (typeof props.inductance === 'number') return `${props.inductance} H`;
  if (typeof props.voltage === 'number') return `${props.voltage} V`;
  if (kind === 'led' && typeof props.color === 'string') return `${props.color} LED`;
  if (typeof props.label === 'string' && props.label.trim().length > 0) return props.label;
  return kind;
}

function isActiveVoltageSource(comp: PlacedComponent): boolean {
  if (comp.kind === 'battery') return true;
  if (comp.kind === 'power_5v') {
    return comp.props.enabled !== false;
  }
  return false;
}

function computePowerState(
  components: readonly PlacedComponent[],
  simResult: SimulationResult | null,
): SnapshotPowerState {
  const hasVoltageSource = components.some(isActiveVoltageSource);
  const hasRunSimulation = simResult !== null;
  return {
    hasVoltageSource,
    hasRunSimulation,
    isPowered: hasVoltageSource && hasRunSimulation,
  };
}

export function exportCircuitSnapshot(
  components: readonly PlacedComponent[],
  wires: readonly Wire[],
  simResult: SimulationResult | null,
): CircuitSnapshot {
  const componentResultMap = new Map(
    (simResult?.componentResults ?? []).map((r) => [r.componentId, { ...r }]),
  );
  const wireCurrentMap = new Map(
    (simResult?.wireCurrents ?? []).map((w) => [w.wireId, w.current]),
  );

  const snapshotComponents: SnapshotComponent[] = components.map((comp) => {
    const pins: Record<string, SnapshotPin> = {};
    for (const [pinId, hole] of Object.entries(comp.leads)) {
      const voltage = simResult?.pinVoltages[`${comp.id}:${pinId}`];
      pins[pinId] = {
        pinId,
        hole: stripLabel(hole),
        stripNet: stripNetKey(hole),
        ...(typeof voltage === 'number' ? { voltage } : {}),
      };
    }

    const label =
      typeof comp.props.label === 'string' && comp.props.label.trim().length > 0
        ? comp.props.label
        : comp.id;

    const result = componentResultMap.get(comp.id);
    return {
      id: comp.id,
      kind: comp.kind,
      label,
      value: formatComponentValue(comp),
      props: { ...comp.props },
      pins,
      ...(result ? { result } : {}),
    };
  });

  const snapshotWires: SnapshotWire[] = wires.map((wire) => {
    const current = wireCurrentMap.get(wire.id);
    return {
      id: wire.id,
      fromHole: stripLabel(wire.from),
      toHole: stripLabel(wire.to),
      fromNet: stripNetKey(wire.from),
      toNet: stripNetKey(wire.to),
      ...(typeof current === 'number' ? { current } : {}),
    };
  });

  const solverWarnings = simResult ? [...simResult.warnings] : [];
  if (simResult?.error) {
    solverWarnings.unshift(simResult.error);
  }

  return {
    capturedAt: new Date().toISOString(),
    components: snapshotComponents,
    wires: snapshotWires,
    nodeVoltages: (simResult?.nodeVoltages ?? []).map((nv) => ({ ...nv })),
    wireCurrents: (simResult?.wireCurrents ?? []).map((wc) => ({ ...wc })),
    powerState: computePowerState(components, simResult),
    solverWarnings,
    ...(simResult?.error ? { solverError: simResult.error } : {}),
  };
}
