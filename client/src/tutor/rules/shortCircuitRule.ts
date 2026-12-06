import type { CircuitSnapshot, DetectedIssue } from '../types';
import { buildWireSuperNodes, getVoltageSources } from './netGraph';

/**
 * Flags any voltage source whose positive and negative terminals are directly
 * shorted together through breadboard strips or jumper wires.
 */
export function checkShortCircuit(snapshot: CircuitSnapshot): DetectedIssue[] {
  const sources = getVoltageSources(snapshot);
  if (sources.length === 0) return [];

  const ds = buildWireSuperNodes(snapshot);
  const issues: DetectedIssue[] = [];

  for (const src of sources) {
    if (ds.find(src.posNet) === ds.find(src.negNet)) {
      issues.push({
        id: `short-circuit:${src.component.id}`,
        rule: 'short-circuit',
        severity: 'error',
        message: `Short circuit across ${src.component.label}: positive (${src.posHole}) and negative (${src.negHole}) terminals are connected directly together.`,
        componentIds: [src.component.id],
        holes: [src.posHole, src.negHole],
      });
    }
  }

  return issues;
}
