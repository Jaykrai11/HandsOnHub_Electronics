import type { CircuitSnapshot, DetectedIssue } from '../types';
import { buildWireSuperNodes, getVoltageSources } from './netGraph';

const NON_RESISTIVE_PASS_THROUGH = new Set([
  'ammeter',
  'diode',
  'led',
  'inductor',
  'pushbutton',
]);

/**
 * Checks whether any LED is connected across a voltage source without a series
 * current-limiting resistor (or potentiometer).
 */
export function checkLedWithoutResistor(snapshot: CircuitSnapshot): DetectedIssue[] {
  const leds = snapshot.components.filter((c) => c.kind === 'led');
  if (leds.length === 0) return [];

  const sources = getVoltageSources(snapshot);
  if (sources.length === 0) return [];

  // Build super-nodes including wires and low-resistance / non-limiting pass-throughs
  // (excluding resistors and potentiometers, which act as current limiters).
  const ds = buildWireSuperNodes(snapshot);
  for (const comp of snapshot.components) {
    if (comp.kind === 'pushbutton' && comp.props.closed !== true) {
      continue;
    }
    if (NON_RESISTIVE_PASS_THROUGH.has(comp.kind)) {
      const pinList = Object.values(comp.pins);
      for (let i = 1; i < pinList.length; i++) {
        ds.union(pinList[0].stripNet, pinList[i].stripNet);
      }
    }
  }

  const issues: DetectedIssue[] = [];

  for (const led of leds) {
    const anode = led.pins['+'];
    const cathode = led.pins['-'];
    if (!anode || !cathode) continue;

    // If we temporarily exclude this LED from the union, check if its two sides
    // still connect directly to opposite poles of any voltage source without a resistor.
    const dsWithoutLed = buildWireSuperNodes(snapshot);
    for (const comp of snapshot.components) {
      if (comp.id === led.id) continue;
      if (comp.kind === 'pushbutton' && comp.props.closed !== true) continue;
      if (NON_RESISTIVE_PASS_THROUGH.has(comp.kind)) {
        const pinList = Object.values(comp.pins);
        for (let i = 1; i < pinList.length; i++) {
          dsWithoutLed.union(pinList[0].stripNet, pinList[i].stripNet);
        }
      }
    }

    const anodeRoot = dsWithoutLed.find(anode.stripNet);
    const cathodeRoot = dsWithoutLed.find(cathode.stripNet);

    const hasDirectSourcePath = sources.some((src) => {
      const posRoot = dsWithoutLed.find(src.posNet);
      const negRoot = dsWithoutLed.find(src.negNet);
      const forward = anodeRoot === posRoot && cathodeRoot === negRoot;
      const reverse = anodeRoot === negRoot && cathodeRoot === posRoot;
      return forward || reverse;
    });

    if (hasDirectSourcePath) {
      issues.push({
        id: `led-no-resistor:${led.id}`,
        rule: 'led-no-resistor',
        severity: 'error',
        message: `LED ${led.label} (pins at ${anode.hole} and ${cathode.hole}) is connected across the voltage source without a series resistor.`,
        componentIds: [led.id],
        holes: [anode.hole, cathode.hole],
      });
    }
  }

  return issues;
}
