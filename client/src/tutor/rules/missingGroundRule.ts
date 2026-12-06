import type { CircuitSnapshot, DetectedIssue } from '../types';

/**
 * Flags circuits that contain components/voltage sources but have no ground reference.
 */
export function checkMissingGround(snapshot: CircuitSnapshot): DetectedIssue[] {
  if (snapshot.components.length === 0) return [];

  const hasGround = snapshot.components.some((c) => c.kind === 'ground');
  if (hasGround) return [];

  const hasRelevantCircuit =
    snapshot.powerState.hasVoltageSource || snapshot.components.length >= 2;
  if (!hasRelevantCircuit) return [];

  const firstComp = snapshot.components[0];
  const firstHole = Object.values(firstComp.pins)[0]?.hole;

  return [
    {
      id: 'missing-ground',
      rule: 'missing-ground',
      severity: 'warning',
      message: 'No ground reference (GND) is placed in the circuit.',
      componentIds: [firstComp.id],
      holes: firstHole ? [firstHole] : [],
    },
  ];
}
