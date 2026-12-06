import type { CircuitSnapshot, DetectedIssue } from '../types';
import { checkLedWithoutResistor } from './ledResistorRule';
import { checkMissingGround } from './missingGroundRule';
import { checkShortCircuit } from './shortCircuitRule';

export function detectCircuitMistakes(snapshot: CircuitSnapshot): DetectedIssue[] {
  return [
    ...checkShortCircuit(snapshot),
    ...checkLedWithoutResistor(snapshot),
    ...checkMissingGround(snapshot),
  ];
}
