import type { CircuitSnapshot, SnapshotComponent } from '../types';

export interface VoltageSourceTerminals {
  component: SnapshotComponent;
  posPinId: string;
  negPinId: string;
  posNet: string;
  negNet: string;
  posHole: string;
  negHole: string;
}

export class DisjointSet {
  private readonly parent = new Map<string, string>();

  find(item: string): string {
    const existing = this.parent.get(item);
    if (!existing) {
      this.parent.set(item, item);
      return item;
    }
    if (existing === item) return item;
    const root = this.find(existing);
    this.parent.set(item, root);
    return root;
  }

  union(a: string, b: string): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) {
      this.parent.set(rb, ra);
    }
  }
}

export function buildWireSuperNodes(snapshot: CircuitSnapshot): DisjointSet {
  const ds = new DisjointSet();
  for (const comp of snapshot.components) {
    for (const pin of Object.values(comp.pins)) {
      ds.find(pin.stripNet);
    }
  }
  for (const wire of snapshot.wires) {
    ds.union(wire.fromNet, wire.toNet);
  }
  return ds;
}

export function getVoltageSources(snapshot: CircuitSnapshot): VoltageSourceTerminals[] {
  const sources: VoltageSourceTerminals[] = [];
  for (const comp of snapshot.components) {
    if (comp.kind === 'battery') {
      const pos = comp.pins['+'];
      const neg = comp.pins['-'];
      if (pos && neg) {
        sources.push({
          component: comp,
          posPinId: '+',
          negPinId: '-',
          posNet: pos.stripNet,
          negNet: neg.stripNet,
          posHole: pos.hole,
          negHole: neg.hole,
        });
      }
    } else if (comp.kind === 'power_5v' && comp.props.enabled !== false) {
      const pos = comp.pins['vcc'];
      const neg = comp.pins['gnd'];
      if (pos && neg) {
        sources.push({
          component: comp,
          posPinId: 'vcc',
          negPinId: 'gnd',
          posNet: pos.stripNet,
          negNet: neg.stripNet,
          posHole: pos.hole,
          negHole: neg.hole,
        });
      }
    }
  }
  return sources;
}
