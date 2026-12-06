import { Circle, Group, Line, Rect, Text, Arc } from 'react-konva';
import { holeToPixel } from '../../lib/breadboard';
import { getComponentDef, isDip14Ic } from '../../data/componentDefs';
import type { PlacedComponent } from '../../types';

interface ComponentPin {
  id: string;
  label: string;
  x: number;
  y: number;
  badgeColor: string;
  textColor: string;
}

/** Extract all pins with their breadboard pixel positions and clear color-coded badges */
function getVisiblePins(comp: PlacedComponent): ComponentPin[] {
  const def = getComponentDef(comp.kind);
  const pins: ComponentPin[] = [];

  for (const [pinId, hole] of Object.entries(comp.leads)) {
    const pt = holeToPixel(hole);
    const pinDef = def?.pins.find((p) => p.id === pinId);
    let label = pinDef?.label ?? pinId;
    if (label.toLowerCase() === 'anode') label = 'A';
    if (label.toLowerCase() === 'cathode') label = 'K';

    // Color theme for pin badge
    let badgeColor = '#334155'; // default slate
    let textColor = '#ffffff';

    const l = label.toLowerCase();
    if (l === '+' || l === 'vcc' || l === '5v' || l === 'pos') {
      badgeColor = '#dc2626'; // Red for Positive / VCC / 5V
    } else if (l === '-' || l === '−' || l === 'gnd' || l === 'neg') {
      badgeColor = '#1d4ed8'; // Blue for Ground / Negative
    } else if (l === 'k') {
      badgeColor = '#2563eb'; // Blue for Cathode
    } else if (l === 'a' && (comp.kind === 'led' || comp.kind === 'diode')) {
      badgeColor = '#dc2626'; // Red for Anode
    } else if (l === 'y' || l === 'out' || l === 'q' || l === 'd13' || l === 'y0' || l === 'y1') {
      badgeColor = '#059669'; // Emerald for Outputs
    } else if (l === 'clk' || l === 'd2') {
      badgeColor = '#d97706'; // Amber for Clock / Signals
    } else if (l === 'wiper' || l === 'w') {
      badgeColor = '#7c3aed'; // Purple for Potentiometer Wiper
    } else if (l === 'a0') {
      badgeColor = '#0284c7'; // Sky Blue for Analog Input
    }

    pins.push({
      id: pinId,
      label,
      x: pt.x,
      y: pt.y,
      badgeColor,
      textColor,
    });
  }

  return pins;
}

/** Renders high-visibility, photorealistic pins inserted into breadboard holes with crisp badges */
function renderVisiblePins(comp: PlacedComponent, selected?: boolean) {
  const pins = getVisiblePins(comp);
  const pts = Object.values(comp.leads).map(holeToPixel);
  const c = centroid(pts);

  return (
    <Group listening={false}>
      {pins.map((pin) => {
        // Position badge above or below depending on component centroid
        const isAboveCentroid = pin.y < c.y;
        const badgeY = isAboveCentroid ? pin.y - 17 : pin.y + 7;
        const badgeW = Math.max(pin.label.length * 6.5 + 8, 14);
        const badgeX = pin.x - badgeW / 2;

        return (
          <Group key={pin.id}>
            {/* Outer dark breadboard hole shadow */}
            <Circle x={pin.x} y={pin.y} radius={4.6} fill="#020617" stroke="#1e293b" strokeWidth={0.8} />

            {/* Silver-plated metallic eyelet / contact pad */}
            <Circle
              x={pin.x}
              y={pin.y}
              radius={3.4}
              fill="#cbd5e1"
              stroke={selected ? '#38bdf8' : '#64748b'}
              strokeWidth={selected ? 1.2 : 0.8}
            />

            {/* Inner metallic pin tip */}
            <Circle x={pin.x} y={pin.y} radius={2.0} fill="#ffffff" stroke="#94a3b8" strokeWidth={0.5} />

            {/* Specular glint */}
            <Circle x={pin.x - 0.7} y={pin.y - 0.7} radius={0.8} fill="#ffffff" />

            {/* Pin Identification Badge */}
            <Rect
              x={badgeX}
              y={badgeY}
              width={badgeW}
              height={11}
              cornerRadius={2.5}
              fill={pin.badgeColor}
              stroke="#ffffff"
              strokeWidth={0.7}
              shadowBlur={3}
              shadowColor="rgba(0,0,0,0.5)"
            />
            <Text
              x={badgeX}
              y={badgeY + 1.5}
              width={badgeW}
              align="center"
              text={pin.label}
              fontSize={7}
              fontStyle="bold"
              fill={pin.textColor}
              fontFamily="monospace"
              listening={false}
            />
          </Group>
        );
      })}
    </Group>
  );
}

function leadPixels(comp: PlacedComponent): { x: number; y: number }[] {
  return Object.values(comp.leads).map(holeToPixel);
}

function centroid(pts: { x: number; y: number }[]): { x: number; y: number } {
  if (pts.length === 0) return { x: 0, y: 0 };
  const x = pts.reduce((s, p) => s + p.x, 0) / pts.length;
  const y = pts.reduce((s, p) => s + p.y, 0) / pts.length;
  return { x, y };
}

function bodyRect(
  pts: { x: number; y: number }[],
  extra = 10,
): { x: number; y: number; w: number; h: number } {
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const w = Math.max(maxX - minX, 28) + extra;
  const h = Math.max(maxY - minY, 16) + 10;
  return { x: (minX + maxX) / 2 - w / 2, y: (minY + maxY) / 2 - h / 2 - 16, w, h };
}

/** Standard 4-band resistor color codes based on resistance in Ohms */
function resistorColorBands(ohms: number): string[] {
  const colors = [
    '#0f172a', // 0 Black
    '#78350f', // 1 Brown
    '#dc2626', // 2 Red
    '#ea580c', // 3 Orange
    '#eab308', // 4 Yellow
    '#16a34a', // 5 Green
    '#2563eb', // 6 Blue
    '#9333ea', // 7 Violet
    '#64748b', // 8 Grey
    '#ffffff', // 9 White
  ];
  if (ohms <= 0) return [colors[0], colors[0], colors[0], '#d97706'];
  const s = ohms.toExponential();
  const match = s.match(/^(\d)(?:\.(\d))?e([+-]?\d+)$/);
  if (!match) return [colors[1], colors[0], colors[2], '#d97706'];

  const digit1 = parseInt(match[1], 10);
  const digit2 = match[2] ? parseInt(match[2], 10) : 0;
  const exp = parseInt(match[3], 10) - (match[2] ? 1 : 0);

  const b1 = colors[Math.min(9, Math.max(0, digit1))];
  const b2 = colors[Math.min(9, Math.max(0, digit2))];
  const b3 = colors[Math.min(9, Math.max(0, exp))];
  const b4 = '#d97706'; // 5% Gold tolerance

  return [b1, b2, b3, b4];
}

const SEGMENT_MAP: Record<number, number[]> = {
  0: [1, 1, 1, 1, 1, 1, 0],
  1: [0, 1, 1, 0, 0, 0, 0],
  2: [1, 1, 0, 1, 1, 0, 1],
  3: [1, 1, 1, 1, 0, 0, 1],
  4: [0, 1, 1, 0, 0, 1, 1],
  5: [1, 0, 1, 1, 0, 1, 1],
  6: [1, 0, 1, 1, 1, 1, 1],
  7: [1, 1, 1, 0, 0, 0, 0],
  8: [1, 1, 1, 1, 1, 1, 1],
  9: [1, 1, 1, 1, 0, 1, 1],
};

interface SpriteProps {
  comp: PlacedComponent;
  selected?: boolean;
  on?: boolean;
  reading?: string;
  rawReading?: number;
  dark?: boolean;
  labelColor?: string;
  brightness?: number;
  pinVoltages?: Record<string, number>;
  isSimulating?: boolean;
  eraseMode?: boolean;
  onToggleProp?: (propKey: string, val: boolean) => void;
}

export function ComponentSprite({
  comp,
  selected,
  on,
  reading,
  rawReading,
  dark,
  labelColor: propLabelColor,
  pinVoltages,
  isSimulating,
  eraseMode,
  onToggleProp,
}: SpriteProps) {
  const pts = leadPixels(comp);
  const c = centroid(pts);
  const sel = selected ? '#38bdf8' : '#475569';
  const label = String(comp.props.label ?? comp.kind);
  const labelColor = propLabelColor ?? (dark ? '#e2e8f0' : '#1e293b');

  // ─────────────────────────────────────────────────────────────────────────────
  // 1. LED (Real 5mm Diffused / Water-Clear Epoxy Dome with Specular & Glowing Halo)
  // ─────────────────────────────────────────────────────────────────────────────
  if (comp.kind === 'led') {
    const rawColor = String(comp.props.color ?? 'red').toLowerCase();
    const isLit = Boolean(on);

    const ledColors: Record<string, { body: string; lit: string; halo: string }> = {
      red: { body: '#dc2626', lit: '#ef4444', halo: 'rgba(239, 68, 68, 0.45)' },
      green: { body: '#16a34a', lit: '#22c55e', halo: 'rgba(34, 197, 94, 0.45)' },
      blue: { body: '#2563eb', lit: '#3b82f6', halo: 'rgba(59, 130, 246, 0.45)' },
      yellow: { body: '#ca8a04', lit: '#eab308', halo: 'rgba(234, 179, 8, 0.45)' },
      white: { body: '#cbd5e1', lit: '#ffffff', halo: 'rgba(255, 255, 255, 0.5)' },
    };

    const cfg = ledColors[rawColor] ?? ledColors.red;
    const p1 = pts[0];
    const p2 = pts[1] ?? pts[0];

    return (
      <Group>
        {/* Silver Leads bending into breadboard holes */}
        <Line points={[p1.x, p1.y, c.x - 4, c.y - 12]} stroke="#94a3b8" strokeWidth={2} lineCap="round" />
        <Line points={[p2.x, p2.y, c.x + 4, c.y - 12]} stroke="#94a3b8" strokeWidth={2} lineCap="round" />

        {/* Outer Glow Halo when illuminated */}
        {isLit && (
          <Circle
            x={c.x}
            y={c.y - 16}
            radius={22}
            fill={cfg.halo}
            shadowBlur={16}
            shadowColor={cfg.lit}
            listening={false}
          />
        )}

        {/* LED Plastic Rim Collar (Base Ring) */}
        <Rect
          x={c.x - 9}
          y={c.y - 10}
          width={18}
          height={3}
          cornerRadius={1}
          fill={cfg.body}
          stroke={sel}
          strokeWidth={selected ? 2 : 0.6}
        />

        {/* LED Epoxy Dome Head (5mm) */}
        <Circle
          x={c.x}
          y={c.y - 18}
          radius={9}
          fill={isLit ? cfg.lit : cfg.body}
          stroke={sel}
          strokeWidth={selected ? 2 : 0.8}
          shadowBlur={isLit ? 12 : 2}
          shadowColor={isLit ? cfg.lit : 'rgba(0,0,0,0.3)'}
        />

        {/* Internal Anode Post / Cathode Anvil Cup */}
        <Line points={[c.x - 2, c.y - 14, c.x - 2, c.y - 18, c.x + 3, c.y - 18]} stroke="rgba(255,255,255,0.7)" strokeWidth={1} />

        {/* Realistic Glossy Specular Highlight Curve */}
        <Arc
          x={c.x - 2}
          y={c.y - 20}
          innerRadius={4}
          outerRadius={6}
          angle={90}
          rotation={200}
          fill="rgba(255,255,255,0.75)"
        />

        {/* Component Label */}
        <Text x={c.x - 25} y={c.y + 12} width={50} align="center" text={label} fontSize={8.5} fill={labelColor} fontStyle="bold" />

        {/* High-Visibility Pin Contacts & Badges on Top */}
        {renderVisiblePins(comp, selected)}
      </Group>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 2. Battery (Realistic Cylindrical Cell with + / - Caps & Voltage Badge)
  // ─────────────────────────────────────────────────────────────────────────────
  if (comp.kind === 'battery') {
    const bounds = bodyRect(pts, 18);
    const cellW = Math.max(bounds.w, 84);
    const cellH = 30;
    const cellX = c.x - cellW / 2;
    const cellY = bounds.y + bounds.h - cellH - 4;
    const capW = Math.round(cellW * 0.22);
    const nubW = 4;
    const nubH = 12;
    const posP = pts[0];
    const negP = pts[1] ?? pts[0];
    const posLeadX = cellX - nubW + 2;
    const negLeadX = cellX + cellW - 2;
    const leadStartY = cellY + cellH / 2;
    const voltageText = `${comp.props.voltage ?? 9}V`;

    return (
      <Group>
        {/* Leads to breadboard pins */}
        <Line
          points={[posLeadX, leadStartY, posLeadX, posP.y, posP.x, posP.y]}
          stroke="#ef4444"
          strokeWidth={2.4}
          lineCap="round"
          lineJoin="round"
        />
        <Line
          points={[negLeadX, leadStartY, negLeadX, negP.y, negP.x, negP.y]}
          stroke="#475569"
          strokeWidth={2.4}
          lineCap="round"
          lineJoin="round"
        />

        {/* Positive terminal nub */}
        <Rect
          x={cellX - nubW}
          y={cellY + (cellH - nubH) / 2}
          width={nubW + 2}
          height={nubH}
          cornerRadius={[3, 0, 0, 3]}
          fillLinearGradientStartPoint={{ x: 0, y: 0 }}
          fillLinearGradientEndPoint={{ x: 0, y: nubH }}
          fillLinearGradientColorStops={[0, '#fef3c7', 0.45, '#f59e0b', 1, '#92400e']}
          stroke="#78350f"
          strokeWidth={0.8}
        />

        {/* Main cylindrical body */}
        <Rect
          x={cellX}
          y={cellY}
          width={cellW}
          height={cellH}
          cornerRadius={8}
          fillLinearGradientStartPoint={{ x: 0, y: 0 }}
          fillLinearGradientEndPoint={{ x: 0, y: cellH }}
          fillLinearGradientColorStops={[0, '#334155', 0.25, '#1e293b', 0.65, '#0f172a', 1, '#020617']}
          stroke={sel}
          strokeWidth={selected ? 2.5 : 1}
          shadowBlur={selected ? 10 : 6}
          shadowColor="rgba(0,0,0,0.42)"
        />

        {/* Positive copper/gold cap */}
        <Rect
          x={cellX + 1}
          y={cellY + 1}
          width={capW}
          height={cellH - 2}
          cornerRadius={[7, 0, 0, 7]}
          fillLinearGradientStartPoint={{ x: 0, y: 0 }}
          fillLinearGradientEndPoint={{ x: 0, y: cellH - 2 }}
          fillLinearGradientColorStops={[0, '#fde68a', 0.35, '#d97706', 0.85, '#92400e', 1, '#78350f']}
        />

        {/* Negative metallic silver cap */}
        <Rect
          x={cellX + cellW - Math.round(capW * 0.72) - 1}
          y={cellY + 1}
          width={Math.round(capW * 0.72)}
          height={cellH - 2}
          cornerRadius={[0, 7, 7, 0]}
          fillLinearGradientStartPoint={{ x: 0, y: 0 }}
          fillLinearGradientEndPoint={{ x: 0, y: cellH - 2 }}
          fillLinearGradientColorStops={[0, '#e2e8f0', 0.4, '#94a3b8', 0.85, '#475569', 1, '#334155']}
        />

        {/* Subtle cylindrical specular highlight */}
        <Rect
          x={cellX + 6}
          y={cellY + 3}
          width={cellW - 12}
          height={3}
          cornerRadius={2}
          fill="#ffffff"
          opacity={0.18}
        />

        {/* + and - polarity labels */}
        <Text
          x={cellX + 2}
          y={cellY + (cellH - 12) / 2}
          width={capW - 2}
          align="center"
          text="+"
          fontSize={12}
          fontStyle="bold"
          fill="#ffffff"
        />
        <Text
          x={cellX + cellW - Math.round(capW * 0.72) - 1}
          y={cellY + (cellH - 12) / 2}
          width={Math.round(capW * 0.72)}
          align="center"
          text="−"
          fontSize={12}
          fontStyle="bold"
          fill="#0f172a"
        />

        {/* Center voltage badge & component label */}
        <Rect
          x={cellX + capW + 4}
          y={cellY + 4}
          width={cellW - capW - Math.round(capW * 0.72) - 8}
          height={cellH - 8}
          cornerRadius={4}
          fill="rgba(37, 99, 235, 0.25)"
          stroke="rgba(96, 165, 250, 0.55)"
          strokeWidth={0.8}
        />
        <Text
          x={cellX + capW + 4}
          y={cellY + 6}
          width={cellW - capW - Math.round(capW * 0.72) - 8}
          align="center"
          text={voltageText}
          fontSize={9.5}
          fontStyle="bold"
          fill="#f8fafc"
        />
        <Text
          x={cellX + capW + 4}
          y={cellY + 16}
          width={cellW - capW - Math.round(capW * 0.72) - 8}
          align="center"
          text={label || 'V1'}
          fontSize={7.5}
          fontStyle="bold"
          fill="#93c5fd"
        />

        {renderVisiblePins(comp, selected)}
      </Group>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 3. Resistor (Real Carbon Film Cylinder with Bulged Ends & Accurate Color Bands)
  // ─────────────────────────────────────────────────────────────────────────────
  if (comp.kind === 'resistor') {
    const rVal = Number(comp.props.resistance ?? 1000);
    const bands = resistorColorBands(rVal);
    const p1 = pts[0];
    const p2 = pts[1] ?? pts[0];
    const bw = Math.max(Math.hypot(p2.x - p1.x, p2.y - p1.y) - 22, 28);
    const bh = 14;
    const bx = c.x - bw / 2;
    const by = c.y - bh / 2 - 12;

    return (
      <Group>
        {/* Silver Tinned Metal Leads */}
        <Line points={[p1.x, p1.y, bx, by + bh / 2]} stroke="#94a3b8" strokeWidth={2.2} lineCap="round" />
        <Line points={[p2.x, p2.y, bx + bw, by + bh / 2]} stroke="#94a3b8" strokeWidth={2.2} lineCap="round" />

        {/* Drop Shadow beneath body */}
        <Rect x={bx + 2} y={by + bh} width={bw - 4} height={3} fill="rgba(0,0,0,0.2)" cornerRadius={2} />

        {/* Resistor Body - Ceramic Tan Cylinder */}
        <Rect x={bx} y={by} width={bw} height={bh} cornerRadius={4} fill="#d4a373" stroke={sel} strokeWidth={selected ? 2 : 0.8} />

        {/* Left Bulged Bell End */}
        <Rect x={bx} y={by - 1} width={6} height={bh + 2} cornerRadius={3} fill="#c6905d" />
        {/* Right Bulged Bell End */}
        <Rect x={bx + bw - 6} y={by - 1} width={6} height={bh + 2} cornerRadius={3} fill="#c6905d" />

        {/* 4 Standard Color Bands */}
        <Rect x={bx + 8} y={by - 1} width={3.5} height={bh + 2} fill={bands[0]} />
        <Rect x={bx + 14} y={by} width={3.5} height={bh} fill={bands[1]} />
        <Rect x={bx + 20} y={by} width={3.5} height={bh} fill={bands[2]} />
        <Rect x={bx + bw - 11} y={by - 1} width={3} height={bh + 2} fill={bands[3]} stroke="#fef08a" strokeWidth={0.3} />

        {/* Glossy Lacquered Highlight Strip */}
        <Line points={[bx + 3, by + 2.5, bx + bw - 3, by + 2.5]} stroke="rgba(255,255,255,0.55)" strokeWidth={1.5} lineCap="round" />

        {/* Label */}
        <Text x={c.x - 25} y={by + bh + 4} width={50} align="center" text={label} fontSize={8.5} fontStyle="bold" fill={labelColor} />

        {/* High-Visibility Pin Contacts & Badges on Top */}
        {renderVisiblePins(comp, selected)}
      </Group>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 4. Capacitor (Electrolytic Aluminum Can with Negative Stripe & Vent Lines)
  // ─────────────────────────────────────────────────────────────────────────────
  if (comp.kind === 'capacitor') {
    const p1 = pts[0];
    const p2 = pts[1] ?? pts[0];
    const rad = 13;

    return (
      <Group>
        {/* Silver Leads */}
        <Line points={[p1.x, p1.y, c.x - 5, c.y - 12]} stroke="#94a3b8" strokeWidth={1.8} />
        <Line points={[p2.x, p2.y, c.x + 5, c.y - 12]} stroke="#94a3b8" strokeWidth={1.8} />

        {/* Electrolytic Can Body (Deep Blue Metallic Cylinder) */}
        <Circle x={c.x} y={c.y - 18} radius={rad} fill="#1e3a8a" stroke={sel} strokeWidth={selected ? 2 : 1} shadowBlur={4} shadowColor="rgba(0,0,0,0.3)" />

        {/* Metallic Top Scribe Circle */}
        <Circle x={c.x} y={c.y - 18} radius={rad - 2.5} fill="#3b82f6" opacity={0.6} />

        {/* Aluminum Top Cross Safety Vent */}
        <Line points={[c.x - 6, c.y - 18, c.x + 6, c.y - 18]} stroke="#cbd5e1" strokeWidth={1.2} />
        <Line points={[c.x, c.y - 24, c.x, c.y - 12]} stroke="#cbd5e1" strokeWidth={1.2} />

        {/* White Negative Stripe on Side */}
        <Rect x={c.x - 12} y={c.y - 22} width={4} height={8} fill="#ffffff" cornerRadius={1} />
        <Text x={c.x - 12} y={c.y - 22} text="−" fontSize={7} fontStyle="bold" fill="#0f172a" />

        {/* Label */}
        <Text x={c.x - 20} y={c.y - 2} width={40} align="center" text={label} fontSize={8.5} fill={labelColor} />

        {/* High-Visibility Pin Contacts & Badges on Top */}
        {renderVisiblePins(comp, selected)}
      </Group>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 5. Diode (Standard DO-41 Black Plastic Package with Silver Cathode Band)
  // ─────────────────────────────────────────────────────────────────────────────
  if (comp.kind === 'diode') {
    const p1 = pts[0];
    const p2 = pts[1] ?? pts[0];
    const bw = Math.max(Math.hypot(p2.x - p1.x, p2.y - p1.y) - 20, 24);
    const bh = 11;
    const bx = c.x - bw / 2;
    const by = c.y - bh / 2 - 10;

    return (
      <Group>
        {/* Silver Leads */}
        <Line points={[p1.x, p1.y, bx, by + bh / 2]} stroke="#94a3b8" strokeWidth={2} lineCap="round" />
        <Line points={[p2.x, p2.y, bx + bw, by + bh / 2]} stroke="#94a3b8" strokeWidth={2} lineCap="round" />

        {/* DO-41 Cylindrical Black Package Body */}
        <Rect x={bx} y={by} width={bw} height={bh} cornerRadius={3} fill="#090d16" stroke={sel} strokeWidth={selected ? 2 : 0.8} />

        {/* Silver / White Cathode Band near Pin 2 */}
        <Rect x={bx + bw - 7} y={by} width={4} height={bh} fill="#e2e8f0" stroke="#cbd5e1" strokeWidth={0.5} />

        {/* Laser Part Marking */}
        <Text x={bx + 2} y={by + 2} width={bw - 10} align="center" text="1N4007" fontSize={6.5} fontStyle="bold" fill="#64748b" fontFamily="monospace" />

        {/* Glossy Cylindrical Reflection */}
        <Line points={[bx + 2, by + 1.5, bx + bw - 2, by + 1.5]} stroke="rgba(255,255,255,0.5)" strokeWidth={1} />

        {/* Label */}
        <Text x={c.x - 20} y={by + bh + 4} width={40} align="center" text={label} fontSize={8.5} fill={labelColor} />

        {/* High-Visibility Pin Contacts & Badges on Top */}
        {renderVisiblePins(comp, selected)}
      </Group>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 6. Pushbutton (6x6mm Stainless Steel Tactile Switch with Plunger)
  // ─────────────────────────────────────────────────────────────────────────────
  if (comp.kind === 'pushbutton') {
    const isClosed = Boolean(on || comp.props.closed);
    return (
      <Group>
        {/* 4 Corner Silver Legs */}
        {pts.map((p, i) => (
          <Line key={i} points={[p.x, p.y, c.x, c.y - 18]} stroke="#94a3b8" strokeWidth={1.8} />
        ))}

        {/* Stainless Steel Outer Plate */}
        <Rect x={c.x - 14} y={c.y - 29} width={28} height={22} cornerRadius={3} fill="#e2e8f0" stroke={sel} strokeWidth={selected ? 2 : 1} shadowBlur={3} shadowColor="rgba(0,0,0,0.25)" />

        {/* 4 Corner Rivets */}
        <Circle x={c.x - 10} y={c.y - 25} radius={1.2} fill="#64748b" />
        <Circle x={c.x + 10} y={c.y - 25} radius={1.2} fill="#64748b" />
        <Circle x={c.x - 10} y={c.y - 11} radius={1.2} fill="#64748b" />
        <Circle x={c.x + 10} y={c.y - 11} radius={1.2} fill="#64748b" />

        {/* Circular Bezel Collar */}
        <Circle x={c.x} y={c.y - 18} radius={7.5} fill="#475569" stroke="#1e293b" strokeWidth={0.8} />

        {/* Central Tactile Plunger Button */}
        <Circle
          x={c.x}
          y={c.y - 18}
          radius={isClosed ? 5 : 6}
          fill={isClosed ? '#22c55e' : '#ef4444'}
          stroke="#ffffff"
          strokeWidth={0.8}
          shadowBlur={isClosed ? 8 : 2}
          shadowColor={isClosed ? '#22c55e' : 'rgba(0,0,0,0.4)'}
        />

        <Text x={c.x - 20} y={c.y - 2} width={40} align="center" text={label} fontSize={8.5} fill={labelColor} />

        {/* High-Visibility Pin Contacts & Badges on Top */}
        {renderVisiblePins(comp, selected)}
      </Group>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 7. Potentiometer (Blue Rotary Trim Pot with Dial Slot)
  // ─────────────────────────────────────────────────────────────────────────────
  if (comp.kind === 'potentiometer') {
    const b = bodyRect(pts, 10);
    const wiperVal = Number(comp.props.wiper ?? 0.5);
    const angle = -135 + wiperVal * 270; // Sweep angle from -135° to +135°
    const rad = 8;
    const bodyY = b.y - 10;
    const slotX = c.x + Math.cos((angle * Math.PI) / 180) * 4.5;
    const slotY = bodyY + 10 + Math.sin((angle * Math.PI) / 180) * 4.5;

    return (
      <Group>
        {/* 3 Vertical Metallic Leads extending from trimmer body to pins */}
        {pts.map((p, i) => (
          <Line key={i} points={[p.x, p.y, p.x, bodyY + 20]} stroke="#cbd5e1" strokeWidth={2.2} lineCap="square" />
        ))}

        {/* Trimmer Body (Blue Molded Plastic) */}
        <Rect x={b.x} y={bodyY} width={b.w} height={20} cornerRadius={4} fill="#2563eb" stroke={sel} strokeWidth={selected ? 2 : 1} shadowBlur={4} shadowColor="rgba(0,0,0,0.25)" />

        {/* Metallic Knob Base */}
        <Circle x={c.x} y={bodyY + 10} radius={rad} fill="#e2e8f0" stroke="#64748b" strokeWidth={1} />

        {/* Screwdriver / Finger Slot Indicator */}
        <Line points={[c.x - Math.cos((angle * Math.PI) / 180) * 5, bodyY + 10 - Math.sin((angle * Math.PI) / 180) * 5, slotX, slotY]} stroke="#1e293b" strokeWidth={2} lineCap="round" />

        <Text x={c.x - 25} y={bodyY + 24} width={50} align="center" text={label} fontSize={8.5} fill={labelColor} />

        {/* High-Visibility Pin Contacts & Badges on Top */}
        {renderVisiblePins(comp, selected)}
      </Group>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 8. LDR (Real Ceramic Disc with Red-Orange Serpentine Photocell Track)
  // ─────────────────────────────────────────────────────────────────────────────
  if (comp.kind === 'ldr') {
    const p1 = pts[0];
    const p2 = pts[1] ?? pts[0];
    return (
      <Group>
        <Line points={[p1.x, p1.y, c.x - 4, c.y - 14]} stroke="#94a3b8" strokeWidth={1.8} />
        <Line points={[p2.x, p2.y, c.x + 4, c.y - 14]} stroke="#94a3b8" strokeWidth={1.8} />

        {/* Ceramic Disc Substrate */}
        <Circle x={c.x} y={c.y - 18} radius={11} fill="#fed7aa" stroke={sel} strokeWidth={selected ? 2 : 1} shadowBlur={4} shadowColor="rgba(0,0,0,0.2)" />

        {/* Serpentine CdS Photoresistor Wave Track */}
        <Line
          points={[
            c.x - 6, c.y - 22,
            c.x + 6, c.y - 22,
            c.x + 6, c.y - 19,
            c.x - 6, c.y - 19,
            c.x - 6, c.y - 16,
            c.x + 6, c.y - 16,
            c.x + 6, c.y - 13,
            c.x - 6, c.y - 13,
          ]}
          stroke="#c2410c"
          strokeWidth={1.4}
          lineCap="round"
          lineJoin="round"
        />

        {/* Clear Epoxy Gloss Highlight */}
        <Circle x={c.x - 4} y={c.y - 22} radius={2} fill="rgba(255,255,255,0.75)" />

        <Text x={c.x - 25} y={c.y - 3} width={50} align="center" text={label} fontSize={8.5} fill={labelColor} fontStyle="bold" />

        {/* High-Visibility Pin Contacts & Badges on Top */}
        {renderVisiblePins(comp, selected)}
      </Group>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 9. Buzzer (Matte Black Round Piezo Chamber with Central Acoustic Hole)
  // ─────────────────────────────────────────────────────────────────────────────
  if (comp.kind === 'buzzer') {
    return (
      <Group>
        {pts.map((p, i) => (
          <Line key={i} points={[p.x, p.y, c.x, c.y - 14]} stroke="#94a3b8" strokeWidth={1.8} />
        ))}

        {/* Sound Waves Animation when Sounding */}
        {on && (
          <>
            <Circle x={c.x} y={c.y - 18} radius={20} stroke="#facc15" strokeWidth={1.2} opacity={0.4} />
            <Circle x={c.x} y={c.y - 18} radius={16} stroke="#facc15" strokeWidth={1.4} opacity={0.7} />
          </>
        )}

        {/* Piezo Casing */}
        <Circle x={c.x} y={c.y - 18} radius={12} fill="#090d16" stroke={sel} strokeWidth={selected ? 2 : 1} shadowBlur={5} shadowColor="rgba(0,0,0,0.3)" />

        {/* Central Acoustic Sound Hole */}
        <Circle x={c.x} y={c.y - 18} radius={4.5} fill="#020617" stroke="#334155" strokeWidth={0.8} />

        {/* Polarity Sign */}
        <Text x={c.x - 10} y={c.y - 26} text="+" fontSize={9} fontStyle="bold" fill="#ef4444" />

        <Text x={c.x - 20} y={c.y - 2} width={40} align="center" text={on ? '🔊 BEEP' : label} fontSize={8} fontStyle="bold" fill={on ? '#facc15' : labelColor} />

        {/* High-Visibility Pin Contacts & Badges on Top */}
        {renderVisiblePins(comp, selected)}
      </Group>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 10. Ammeter & Multimeter (Realistic Handheld / Panel Meter with LCD Display)
  // ─────────────────────────────────────────────────────────────────────────────
  if (comp.kind === 'ammeter' || comp.kind === 'multimeter' || comp.kind === 'oscilloscope') {
    const b = bodyRect(pts, 22);
    const isAmmeter = comp.kind === 'ammeter';
    const isScope = comp.kind === 'oscilloscope';
    const title = isAmmeter ? 'AMMETER' : isScope ? 'OSCILLOSCOPE' : 'MULTIMETER';
    const holsterColor = isAmmeter ? '#0284c7' : isScope ? '#6366f1' : '#f59e0b';
    const displayColor = isAmmeter ? '#38bdf8' : '#4ade80';

    return (
      <Group>
        {/* Shrouded Probe Wires */}
        <Line points={[pts[0].x, pts[0].y, b.x + 10, b.y + b.h]} stroke="#ef4444" strokeWidth={2.4} lineCap="round" />
        <Line points={[pts[1].x, pts[1].y, b.x + b.w - 10, b.y + b.h]} stroke="#1e293b" strokeWidth={2.4} lineCap="round" />

        {/* Protective Rubber Holster */}
        <Rect x={b.x} y={b.y - 8} width={b.w} height={36} cornerRadius={6} fill={holsterColor} stroke={sel} strokeWidth={selected ? 2.5 : 1} shadowBlur={6} shadowColor="rgba(0,0,0,0.3)" />

        {/* Inner Dark Instrument Bezel */}
        <Rect x={b.x + 3} y={b.y - 5} width={b.w - 6} height={30} cornerRadius={4} fill="#0f172a" />

        {/* Backlit Digital LCD Screen */}
        <Rect x={b.x + 6} y={b.y - 2} width={b.w - 12} height={17} cornerRadius={2} fill="#020617" stroke="#334155" strokeWidth={0.8} />

        {/* Model & Title */}
        <Text x={b.x + 7} y={b.y - 1} width={b.w - 14} text={title} fontSize={6.5} fontStyle="bold" fill="#94a3b8" letterSpacing={0.5} />

        {/* High-Contrast Monospace Readout */}
        <Text
          x={b.x + 7}
          y={b.y + 6}
          width={b.w - 14}
          align="right"
          text={reading ?? '0.00'}
          fontSize={10.5}
          fontStyle="bold"
          fill={displayColor}
          fontFamily="ui-monospace, monospace"
        />

        {/* Rotary Range Selector Knob */}
        <Circle x={c.x} y={b.y + 20} radius={4} fill="#334155" stroke="#64748b" strokeWidth={0.8} />
        <Line points={[c.x, b.y + 18, c.x, b.y + 22]} stroke="#ffffff" strokeWidth={1} />

        {/* High-Visibility Pin Contacts & Badges on Top */}
        {renderVisiblePins(comp, selected)}
      </Group>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 11. Standard 14-Pin DIP ICs (Straddling Central Breadboard Trough with VCC & GND)
  // ─────────────────────────────────────────────────────────────────────────────
  if (isDip14Ic(comp.kind)) {
    const gateNames: Record<string, { part: string; sub: string }> = {
      and_gate: { part: '74LS08', sub: 'QUAD 2-IN AND' },
      or_gate: { part: '74LS32', sub: 'QUAD 2-IN OR' },
      not_gate: { part: '74LS04', sub: 'HEX INVERTER' },
      nand_gate: { part: '74LS00', sub: 'QUAD 2-IN NAND' },
      nor_gate: { part: '74LS02', sub: 'QUAD 2-IN NOR' },
      xor_gate: { part: '74LS86', sub: 'QUAD 2-IN XOR' },
      mux: { part: '74157-14', sub: 'DUAL 2:1 MUX' },
      decoder: { part: '74139-14', sub: '2:4 DECODER' },
      flip_flop: { part: '74LS74', sub: 'DUAL D FLIP-FLOP' },
    };
    const meta = gateNames[comp.kind] ?? { part: '74LSxx', sub: 'DIP-14 IC' };

    const pins = getVisiblePins(comp);
    const xs = pins.map((p) => p.x);
    const ys = pins.map((p) => p.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const midY = (minY + maxY) / 2;

    const bodyX = minX - 8;
    const bodyW = Math.max(maxX - minX + 16, 120);
    const bodyY = minY + 5;
    const bodyH = Math.max(maxY - minY - 10, 38);

    const rot180 = ((comp.rotation % 360) + 360) % 360 === 180;
    const notchRight = rot180 !== comp.flipH;
    const powered = Boolean(on);
    const vccV = pinVoltages?.[`${comp.id}:vcc`] ?? 0;
    const gndV = pinVoltages?.[`${comp.id}:gnd`] ?? 0;

    return (
      <Group>
        {/* 14 Silver Gull-Wing DIP Legs entering breadboard holes */}
        {pins.map((pin) => {
          const isTop = pin.y < midY;
          const legEnd = isTop ? bodyY + 2 : bodyY + bodyH - 2;
          return (
            <Group key={pin.id}>
              {/* Outer dark socket + metallic pin tip */}
              <Circle x={pin.x} y={pin.y} radius={4.2} fill="#020617" stroke="#1e293b" strokeWidth={0.7} />
              <Circle x={pin.x} y={pin.y} radius={2.5} fill="#e2e8f0" stroke="#64748b" strokeWidth={0.6} />
              {/* Wide shoulder tab at IC package edge */}
              <Line points={[pin.x, pin.y, pin.x, legEnd]} stroke="#cbd5e1" strokeWidth={3.2} lineCap="butt" />
              <Line points={[pin.x - 0.8, pin.y, pin.x - 0.8, legEnd]} stroke="#f8fafc" strokeWidth={0.9} />
            </Group>
          );
        })}

        {/* Molded Matte-Black Epoxy DIP-14 Package Body */}
        <Rect
          x={bodyX}
          y={bodyY}
          width={bodyW}
          height={bodyH}
          cornerRadius={3}
          fill="#18181b"
          stroke={selected ? '#38bdf8' : '#3f3f46'}
          strokeWidth={selected ? 2 : 1}
          shadowBlur={6}
          shadowColor="rgba(0,0,0,0.45)"
          shadowOffsetY={2}
        />

        {/* Subtle beveled inner sheen */}
        <Rect
          x={bodyX + 2}
          y={bodyY + 2}
          width={bodyW - 4}
          height={bodyH - 4}
          cornerRadius={2}
          stroke="rgba(255,255,255,0.06)"
          strokeWidth={0.8}
        />

        {/* Standard U-Shaped Pin-1 Orientation Notch */}
        <Arc
          x={notchRight ? bodyX + bodyW : bodyX}
          y={bodyY + bodyH / 2}
          innerRadius={0}
          outerRadius={5}
          angle={180}
          rotation={notchRight ? 90 : 270}
          fill="#27272a"
          stroke="#3f3f46"
          strokeWidth={0.8}
        />

        {/* Pin 1 Indentation Dot */}
        <Circle
          x={notchRight ? bodyX + bodyW - 8 : bodyX + 8}
          y={notchRight ? bodyY + 12 : bodyY + bodyH - 12}
          radius={1.8}
          fill="#52525b"
        />

        {/* Laser-Etched IC Part Number & Function */}
        <Text
          x={bodyX + 10}
          y={bodyY + bodyH / 2 - 8}
          width={bodyW - 26}
          align="center"
          text={`${meta.part}  (${label})`}
          fontSize={8}
          fontStyle="bold"
          fill="#f4f4f5"
          fontFamily="ui-monospace, monospace"
        />
        <Text
          x={bodyX + 10}
          y={bodyY + bodyH / 2 + 1.5}
          width={bodyW - 26}
          align="center"
          text={meta.sub}
          fontSize={6.2}
          fill="#a1a1aa"
          fontFamily="ui-monospace, monospace"
        />

        {/* Power Status LED (Green = Powered VCC/GND, Amber = Unpowered) */}
        <Circle
          x={notchRight ? bodyX + 9 : bodyX + bodyW - 9}
          y={bodyY + bodyH / 2}
          radius={3.2}
          fill={
            !isSimulating
              ? '#27272a'
              : powered
              ? '#22c55e'
              : '#f59e0b'
          }
          stroke={
            !isSimulating
              ? '#52525b'
              : powered
              ? '#86efac'
              : '#fde68a'
          }
          strokeWidth={0.8}
          shadowBlur={isSimulating && powered ? 7 : 0}
          shadowColor="#22c55e"
        />

        {/* Crisp On-Package Pinout Labels for All 14 Pins */}
        {pins.map((pin) => {
          const isTop = pin.y < midY;
          const lblY = isTop ? bodyY + 2.5 : bodyY + bodyH - 10;
          const isVcc = pin.id === 'vcc';
          const isGnd = pin.id === 'gnd';
          const isOut =
            pin.id.endsWith('y') ||
            pin.id.includes('q') ||
            /^y\d/.test(pin.id);
          const vPin = pinVoltages?.[`${comp.id}:${pin.id}`];
          const pinHigh = isSimulating && powered && vPin !== undefined && vPin - gndV >= 2.0;

          let fg = '#cbd5e1';
          if (isVcc) fg = '#f87171';
          else if (isGnd) fg = '#60a5fa';
          else if (isOut) fg = pinHigh ? '#4ade80' : '#34d399';
          else if (pinHigh) fg = '#fde047';

          return (
            <Group key={`lbl-${pin.id}`} listening={false}>
              {isOut && isSimulating && powered && (
                <Circle
                  x={pin.x}
                  y={isTop ? bodyY + 11.5 : bodyY + bodyH - 11.5}
                  radius={1.5}
                  fill={pinHigh ? '#22c55e' : '#3f3f46'}
                />
              )}
              <Text
                x={pin.x - 9}
                y={lblY}
                width={18}
                align="center"
                text={pin.label}
                fontSize={pin.label.length > 3 ? 5.2 : 6}
                fontStyle="bold"
                fill={fg}
                fontFamily="ui-monospace, monospace"
              />
            </Group>
          );
        })}

        {/* Tooltip-style VCC voltage badge when unpowered during simulation */}
        {isSimulating && !powered && (
          <Group listening={false}>
            <Rect
              x={bodyX + bodyW / 2 - 42}
              y={bodyY - 13}
              width={84}
              height={11}
              cornerRadius={3}
              fill="rgba(245, 158, 11, 0.92)"
            />
            <Text
              x={bodyX + bodyW / 2 - 42}
              y={bodyY - 11.5}
              width={84}
              align="center"
              text={`NO PWR (${(vccV - gndV).toFixed(1)}V)`}
              fontSize={6.5}
              fontStyle="bold"
              fill="#0f172a"
              fontFamily="monospace"
            />
          </Group>
        )}
      </Group>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 11b. Digital Toolkit Hardware Modules (variable PSU, Metal Toggle, CTS DIP, Probe, Bargraph)
  // ─────────────────────────────────────────────────────────────────────────────
  if (comp.kind === 'power_5v') {
    const enabled = comp.props.enabled === undefined ? true : Boolean(comp.props.enabled);
    const supplyVoltage = Number(comp.props.voltage ?? 5);
    const supplyVoltageLabel = Number.isFinite(supplyVoltage) ? `${supplyVoltage}V` : '5V';
    const p1 = pts[0];
    const p2 = pts[1] ?? pts[0];
    const minY = Math.min(p1.y, p2.y);
    const maxY = Math.max(p1.y, p2.y);
    const placeBelow = minY > 240;
    const cx = (p1.x + p2.x) / 2;
    const bw = 58;
    const bh = 34;
    const bx = cx - bw / 2;
    const by = placeBelow ? maxY + 20 : minY - bh - 20;

    return (
      <Group>
        {/* Gold-Plated Header Pins into Breadboard Rails */}
        <Line points={[p1.x, p1.y, cx - 8, placeBelow ? by : by + bh]} stroke="#ef4444" strokeWidth={2.4} lineCap="round" />
        <Line points={[p2.x, p2.y, cx + 8, placeBelow ? by : by + bh]} stroke="#2563eb" strokeWidth={2.4} lineCap="round" />

        {/* MB102 Matte-Black FR-4 PCB */}
        <Rect
          x={bx}
          y={by}
          width={bw}
          height={bh}
          cornerRadius={4}
          fill="#0b1220"
          stroke={selected ? '#38bdf8' : '#334155'}
          strokeWidth={selected ? 2 : 1}
          shadowBlur={7}
          shadowColor="rgba(0,0,0,0.4)"
          shadowOffsetY={2}
        />
        {/* Gold PCB Edge Trace Accent */}
        <Rect x={bx + 2} y={by + 2} width={bw - 4} height={bh - 4} cornerRadius={3} stroke="rgba(251, 191, 36, 0.28)" strokeWidth={0.8} />

        {/* Silver DC Barrel Input Jack (Left Edge) */}
        <Rect x={bx - 3} y={by + 6} width={12} height={13} cornerRadius={2} fill="#18181b" stroke="#94a3b8" strokeWidth={0.8} />
        <Circle x={bx + 3} y={by + 12.5} radius={2.5} fill="#cbd5e1" />

        {/* AMS1117 5.0V Linear Regulator Chip (SOT-223) */}
        <Rect x={bx + 15} y={by + 5} width={10} height={8} cornerRadius={1} fill="#18181b" stroke="#475569" strokeWidth={0.6} />
        <Rect x={bx + 17} y={by + 3} width={6} height={2.5} fill="#cbd5e1" />

        {/* Filter Capacitor */}
        <Circle x={bx + 19} y={by + 22} radius={4.5} fill="#1e3a8a" stroke="#60a5fa" strokeWidth={0.7} />
        <Line points={[bx + 17, by + 22, bx + 21, by + 22]} stroke="#cbd5e1" strokeWidth={0.8} />

        {/* Glowing Green PWR LED */}
        <Circle
          x={bx + 33}
          y={by + 8}
          radius={2.6}
          fill={enabled && isSimulating ? '#22c55e' : enabled ? '#15803d' : '#1e293b'}
          stroke="#475569"
          strokeWidth={0.6}
          shadowBlur={enabled && isSimulating ? 8 : 0}
          shadowColor="#22c55e"
        />
        <Text
          x={bx + 27}
          y={by + 12}
          width={29}
          align="center"
          text={supplyVoltageLabel}
          fontSize={supplyVoltageLabel.length > 4 ? 5 : 6.5}
          fontStyle="bold"
          fill="#fbbf24"
          fontFamily="monospace"
        />

        {/* Real Tactile Latching ON/OFF Switch */}
        <Group
          onClick={(e) => {
            if (eraseMode) return;
            e.cancelBubble = true;
            onToggleProp?.('enabled', !enabled);
          }}
        >
          <Rect
            x={bx + 29}
            y={by + 20}
            width={24}
            height={10}
            cornerRadius={2}
            fill={enabled ? '#16a34a' : '#334155'}
            stroke="#94a3b8"
            strokeWidth={0.8}
          />
          <Rect x={enabled ? bx + 42 : bx + 31} y={by + 21.5} width={9} height={7} cornerRadius={1.5} fill="#f8fafc" />
          <Text
            x={bx + 30}
            y={by + 22}
            width={22}
            align={enabled ? 'left' : 'right'}
            text={enabled ? 'ON' : 'OFF'}
            fontSize={5.5}
            fontStyle="bold"
            fill="#ffffff"
            fontFamily="monospace"
          />
        </Group>
        {renderVisiblePins(comp, selected)}
      </Group>
    );
  }

  if (comp.kind === 'logic_input') {
    const high = Boolean(comp.props.high);
    const p = pts[0];
    const bw = 26;
    const bh = 30;
    const bx = p.x - bw / 2;
    const by = p.y - bh - 14;

    return (
      <Group>
        <Line points={[p.x, p.y, p.x, by + bh]} stroke="#cbd5e1" strokeWidth={2.4} />
        <Group
          onClick={(e) => {
            if (eraseMode) return;
            e.cancelBubble = true;
            onToggleProp?.('high', !high);
          }}
        >
          {/* Matte Black Breakout PCB */}
          <Rect
            x={bx}
            y={by}
            width={bw}
            height={bh}
            cornerRadius={3}
            fill="#111827"
            stroke={selected ? '#38bdf8' : high ? '#22c55e' : '#475569'}
            strokeWidth={selected ? 2 : 1}
            shadowBlur={6}
            shadowColor="rgba(0,0,0,0.4)"
            shadowOffsetY={2}
          />
          {/* SMD Status LED */}
          <Circle
            x={bx + 6}
            y={by + 6}
            radius={2.3}
            fill={high ? '#22c55e' : '#ef4444'}
            shadowBlur={high ? 7 : 3}
            shadowColor={high ? '#22c55e' : '#ef4444'}
          />
          <Text x={bx + 10} y={by + 3} width={14} align="center" text={high ? '1' : '0'} fontSize={7.5} fontStyle="bold" fill={high ? '#4ade80' : '#f87171'} fontFamily="monospace" />

          {/* Brushed Chrome Hex Mounting Nut & Bushing */}
          <Circle x={p.x} y={by + 18} radius={6.5} fill="#94a3b8" stroke="#475569" strokeWidth={0.8} />
          <Circle x={p.x} y={by + 18} radius={4} fill="#1e293b" />

          {/* Metallic Chrome Bat-Handle Toggle Lever */}
          <Line
            points={[p.x, by + 18, high ? p.x + 5 : p.x - 5, high ? by + 11 : by + 24]}
            stroke="#e2e8f0"
            strokeWidth={3.5}
            lineCap="round"
          />
          <Circle
            x={high ? p.x + 5.5 : p.x - 5.5}
            y={high ? by + 10.5 : by + 24.5}
            radius={2.4}
            fill="#f8fafc"
            stroke="#64748b"
            strokeWidth={0.6}
          />
        </Group>
        <Text x={p.x - 20} y={by - 10} width={40} align="center" text={label} fontSize={7.5} fontStyle="bold" fill={labelColor} />
        {renderVisiblePins(comp, selected)}
      </Group>
    );
  }

  if (comp.kind === 'dip_switch') {
    const bw = Math.max(pts[3].x - pts[0].x + 18, 74);
    const bh = 34;
    const bx = c.x - bw / 2;
    const by = c.y - bh - 14;
    const val =
      (comp.props.b0 ? 1 : 0) +
      (comp.props.b1 ? 2 : 0) +
      (comp.props.b2 ? 4 : 0) +
      (comp.props.b3 ? 8 : 0);

    return (
      <Group>
        {pts.map((p, i) => (
          <Line key={i} points={[p.x, p.y, p.x, by + bh]} stroke="#cbd5e1" strokeWidth={2.4} />
        ))}
        {/* CTS Glossy Red DIP Switch Package */}
        <Rect
          x={bx}
          y={by}
          width={bw}
          height={bh}
          cornerRadius={3}
          fill="#dc2626"
          stroke={selected ? '#38bdf8' : '#7f1d1d'}
          strokeWidth={selected ? 2 : 1.1}
          shadowBlur={6}
          shadowColor="rgba(0,0,0,0.4)"
          shadowOffsetY={2}
        />
        {/* Molded Bevel Rim */}
        <Line points={[bx + 2, by + 2, bx + bw - 2, by + 2]} stroke="rgba(255,255,255,0.35)" strokeWidth={1.2} />
        <Text x={bx + 4} y={by + 3.5} text="ON ↑" fontSize={6} fontStyle="bold" fill="#fef2f2" fontFamily="monospace" />
        <Text
          x={bx + 24}
          y={by + 3.5}
          width={bw - 28}
          align="right"
          text={`0x${val.toString(16).toUpperCase()}`}
          fontSize={6.5}
          fontStyle="bold"
          fill="#fef08a"
          fontFamily="monospace"
        />

        {[0, 1, 2, 3].map((i) => {
          const p = pts[i];
          const bitOn = Boolean(comp.props[`b${i}`]);
          return (
            <Group
              key={i}
              onClick={(e) => {
                if (eraseMode) return;
                e.cancelBubble = true;
                onToggleProp?.(`b${i}`, !bitOn);
              }}
            >
              {/* Recessed Switch Well */}
              <Rect x={p.x - 4.5} y={by + 11} width={9} height={15} cornerRadius={1} fill="#18181b" stroke="#7f1d1d" strokeWidth={0.7} />
              {/* Cream-White Tactile Actuator */}
              <Rect
                x={p.x - 3.5}
                y={bitOn ? by + 12 : by + 19}
                width={7}
                height={6}
                cornerRadius={1}
                fill={bitOn ? '#ffffff' : '#e2e8f0'}
                stroke="#475569"
                strokeWidth={0.5}
              />
              {/* Tiny Channel Indicator Dot */}
              <Circle x={p.x} y={by + 10} radius={1.3} fill={bitOn ? '#4ade80' : '#7f1d1d'} />
              <Text x={p.x - 4} y={by + 27} width={8} align="center" text={String(i + 1)} fontSize={5.5} fontStyle="bold" fill="#fef2f2" fontFamily="monospace" />
            </Group>
          );
        })}
        {renderVisiblePins(comp, selected)}
      </Group>
    );
  }

  if (comp.kind === 'logic_probe') {
    const p = pts[0];
    const stateVal = rawReading ?? -1; // 1 = HIGH, 0 = LOW, -1 = FLOAT/Z
    const isHigh = isSimulating && stateVal === 1;
    const isLow = isSimulating && stateVal === 0;
    const ledFill = !isSimulating ? '#334155' : isHigh ? '#22c55e' : isLow ? '#ef4444' : '#f59e0b';
    const stateChar = !isSimulating ? '−' : isHigh ? 'H' : isLow ? 'L' : 'Z';
    const cy = p.y - 23;

    return (
      <Group>
        <Line points={[p.x, p.y, p.x, cy + 10]} stroke="#cbd5e1" strokeWidth={2.4} />
        {isSimulating && (isHigh || isLow) && (
          <Circle x={p.x} y={cy} radius={16} fill={isHigh ? 'rgba(34,197,94,0.3)' : 'rgba(239,68,68,0.24)'} listening={false} />
        )}
        {/* Brushed Chrome Panel Bezel */}
        <Circle
          x={p.x}
          y={cy}
          radius={11}
          fill="#cbd5e1"
          stroke={selected ? '#38bdf8' : '#475569'}
          strokeWidth={selected ? 2 : 1}
          shadowBlur={5}
          shadowColor="rgba(0,0,0,0.4)"
        />
        <Circle x={p.x} y={cy} radius={8.5} fill="#0f172a" />
        {/* 3D Epoxy Dome */}
        <Circle x={p.x} y={cy} radius={7} fill={ledFill} shadowBlur={isHigh ? 10 : 0} shadowColor={ledFill} />
        <Arc x={p.x - 1.5} y={cy - 1.5} innerRadius={3} outerRadius={5} angle={85} rotation={200} fill="rgba(255,255,255,0.55)" />
        <Text x={p.x - 7} y={cy - 4.2} width={14} align="center" text={stateChar} fontSize={8} fontStyle="bold" fill="#ffffff" fontFamily="monospace" />
        <Text x={p.x - 20} y={cy - 20} width={40} align="center" text={label} fontSize={7.5} fontStyle="bold" fill={labelColor} />
        {renderVisiblePins(comp, selected)}
      </Group>
    );
  }

  if (comp.kind === 'logic_bar') {
    const bw = Math.max(pts[4].x - pts[0].x + 16, 90);
    const bh = 30;
    const bx = c.x - bw / 2;
    const by = c.y - bh - 14;
    const val = Math.max(0, Math.round(rawReading ?? 0));
    const vg = pinVoltages?.[`${comp.id}:gnd`] ?? 0;

    return (
      <Group>
        {pts.map((p, i) => (
          <Line key={i} points={[p.x, p.y, p.x, by + bh]} stroke="#cbd5e1" strokeWidth={2.2} />
        ))}
        {/* Molded Black Bargraph Array Housing */}
        <Rect
          x={bx}
          y={by}
          width={bw}
          height={bh}
          cornerRadius={3}
          fill="#18181b"
          stroke={selected ? '#38bdf8' : '#3f3f46'}
          strokeWidth={selected ? 2 : 1}
          shadowBlur={6}
          shadowColor="rgba(0,0,0,0.42)"
          shadowOffsetY={2}
        />
        <Rect x={bx + 3} y={by + 3} width={bw - 6} height={bh - 6} cornerRadius={2} fill="#090d16" />
        {[0, 1, 2, 3].map((i) => {
          const p = pts[i];
          const v = (pinVoltages?.[`${comp.id}:in${i}`] ?? 0) - vg;
          const lit = isSimulating && v >= 2.0;
          return (
            <Group key={i}>
              <Rect
                x={p.x - 5.5}
                y={by + 6}
                width={11}
                height={18}
                cornerRadius={1.5}
                fill={lit ? '#22c55e' : '#1e293b'}
                stroke={lit ? '#86efac' : '#334155'}
                strokeWidth={0.8}
                shadowBlur={lit ? 10 : 0}
                shadowColor="#22c55e"
              />
              {lit && <Rect x={p.x - 3} y={by + 8} width={6} height={3} cornerRadius={1} fill="rgba(255,255,255,0.65)" />}
              <Text
                x={p.x - 5.5}
                y={by + 14.5}
                width={11}
                align="center"
                text={lit ? '1' : '0'}
                fontSize={6.5}
                fontStyle="bold"
                fill={lit ? '#ffffff' : '#64748b'}
                fontFamily="monospace"
              />
            </Group>
          );
        })}
        {/* Recessed Hex Readout Window */}
        <Rect x={pts[4].x - 7} y={by + 6} width={14} height={18} cornerRadius={2} fill="#020617" stroke="#334155" strokeWidth={0.7} />
        <Text
          x={pts[4].x - 7}
          y={by + 10}
          width={14}
          align="center"
          text={isSimulating ? val.toString(16).toUpperCase() : '−'}
          fontSize={9}
          fontStyle="bold"
          fill={isSimulating ? '#ef4444' : '#475569'}
          fontFamily="monospace"
        />
        {renderVisiblePins(comp, selected)}
      </Group>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 12. 7-Segment Display (Real 0.56" 7-Segment LED with Illuminated Bars)
  // ─────────────────────────────────────────────────────────────────────────────
  if (comp.kind === 'seven_seg') {
    const b = bodyRect(pts, 20);
    const digit = Math.min(9, Math.max(0, Math.floor(Number(rawReading ?? reading ?? 0))));
    const segs = isSimulating ? (SEGMENT_MAP[digit] ?? [0, 0, 0, 0, 0, 0, 0]) : [0, 0, 0, 0, 0, 0, 0];
    const dw = 14;
    const dh = 24;
    const dx = c.x - dw / 2;
    const dispY = b.y - 20;
    const dy = dispY + 8;

    const litSeg = '#ef4444';
    const darkSeg = '#270808';

    return (
      <Group>
        {/* Silver Leads extending from display bottom to breadboard holes */}
        {pts.map((p, i) => (
          <Line key={i} points={[p.x, p.y, p.x, dispY + 42]} stroke="#cbd5e1" strokeWidth={2.4} lineCap="square" />
        ))}

        {/* Display Dark Bezel */}
        <Rect x={b.x} y={dispY} width={b.w} height={42} cornerRadius={3} fill="#090d16" stroke={sel} strokeWidth={selected ? 2.5 : 1} shadowBlur={6} shadowColor="rgba(0,0,0,0.4)" />

        {/* Segment a (top) */}
        <Line points={[dx + 2, dy, dx + dw - 2, dy]} stroke={segs[0] ? litSeg : darkSeg} strokeWidth={2.8} lineCap="round" />
        {/* Segment b (top-right) */}
        <Line points={[dx + dw, dy + 2, dx + dw, dy + dh / 2 - 1]} stroke={segs[1] ? litSeg : darkSeg} strokeWidth={2.8} lineCap="round" />
        {/* Segment c (bottom-right) */}
        <Line points={[dx + dw, dy + dh / 2 + 1, dx + dw, dy + dh - 2]} stroke={segs[2] ? litSeg : darkSeg} strokeWidth={2.8} lineCap="round" />
        {/* Segment d (bottom) */}
        <Line points={[dx + 2, dy + dh, dx + dw - 2, dy + dh]} stroke={segs[3] ? litSeg : darkSeg} strokeWidth={2.8} lineCap="round" />
        {/* Segment e (bottom-left) */}
        <Line points={[dx, dy + dh / 2 + 1, dx, dy + dh - 2]} stroke={segs[4] ? litSeg : darkSeg} strokeWidth={2.8} lineCap="round" />
        {/* Segment f (top-left) */}
        <Line points={[dx, dy + 2, dx, dy + dh / 2 - 1]} stroke={segs[5] ? litSeg : darkSeg} strokeWidth={2.8} lineCap="round" />
        {/* Segment g (middle) */}
        <Line points={[dx + 2, dy + dh / 2, dx + dw - 2, dy + dh / 2]} stroke={segs[6] ? litSeg : darkSeg} strokeWidth={2.8} lineCap="round" />
        {/* Decimal Point (DP) */}
        <Circle x={dx + dw + 3} y={dy + dh} radius={1.4} fill={darkSeg} />

        {/* High-Visibility Pin Contacts & Badges on Top */}
        {renderVisiblePins(comp, selected)}
      </Group>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 13. Arduino Uno (Real PCB with USB Connector, ATmega328P Chip & LEDs)
  // ─────────────────────────────────────────────────────────────────────────────
  if (comp.kind === 'arduino') {
    const b = bodyRect(pts, 24);
    const ardY = b.y - 18;
    return (
      <Group>
        {/* Silver / Gold Header Pins extending from PCB into breadboard holes */}
        {pts.map((p, i) => (
          <Group key={i}>
            <Line points={[p.x, p.y, p.x, ardY + 38]} stroke="#fbbf24" strokeWidth={2.4} lineCap="round" />
            <Circle x={p.x} y={ardY + 36} radius={2} fill="#1e293b" />
          </Group>
        ))}

        {/* Arduino Teal FR-4 PCB */}
        <Rect x={b.x} y={ardY} width={b.w} height={38} cornerRadius={5} fill="#008184" stroke={sel} strokeWidth={selected ? 2.5 : 1} shadowBlur={8} shadowColor="rgba(0,0,0,0.35)" />

        {/* Metallic USB-B Socket */}
        <Rect x={b.x + 3} y={ardY + 4} width={12} height={14} fill="#cbd5e1" stroke="#94a3b8" strokeWidth={0.8} cornerRadius={1} />
        {/* Black DC Barrel Jack */}
        <Rect x={b.x + 3} y={ardY + 22} width={10} height={10} fill="#090d16" cornerRadius={1} />

        {/* ATmega328P DIP-28 Chip */}
        <Rect x={b.x + 22} y={ardY + 8} width={26} height={12} fill="#18181b" stroke="#3f3f46" strokeWidth={0.8} cornerRadius={1} />
        <Text x={b.x + 23} y={ardY + 10} text="MEGA328P" fontSize={5} fill="#a1a1aa" fontFamily="monospace" />

        {/* 16 MHz Crystal Oscillator */}
        <Rect x={b.x + 18} y={ardY + 3} width={7} height={4} fill="#94a3b8" cornerRadius={1} />

        {/* Silk-screen Brand Typography */}
        <Text x={b.x + 22} y={ardY + 24} text="ARDUINO UNO" fontSize={6.5} fontStyle="bold" fill="#ffffff" />

        {/* ON LED & L (D13) LED */}
        <Circle x={b.x + b.w - 8} y={ardY + 7} radius={2.2} fill="#22c55e" shadowBlur={4} shadowColor="#22c55e" />
        <Circle x={b.x + b.w - 8} y={ardY + 15} radius={2.2} fill="#f59e0b" shadowBlur={3} shadowColor="#f59e0b" />

        {/* High-Visibility Pin Contacts & Badges on Top */}
        {renderVisiblePins(comp, selected)}
      </Group>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 14. IR Sensor (Realistic Proximity Module with Dual IR LEDs & Trimmer)
  // ─────────────────────────────────────────────────────────────────────────────
  if (comp.kind === 'ir_sensor') {
    const b = bodyRect(pts, 18);
    const det = Boolean(comp.props.detected);
    const irY = b.y - 16;
    return (
      <Group>
        {/* 3 Right-angle Silver Pins connecting PCB to breadboard holes */}
        {pts.map((p, i) => (
          <Line key={i} points={[p.x, p.y, p.x, irY + 32]} stroke="#cbd5e1" strokeWidth={2.2} lineCap="round" />
        ))}

        {/* Sensor Module Blue PCB */}
        <Rect x={b.x} y={irY} width={b.w} height={32} cornerRadius={4} fill="#1e40af" stroke={sel} strokeWidth={selected ? 2 : 1} shadowBlur={4} shadowColor="rgba(0,0,0,0.3)" />

        {/* Clear 5mm IR Emitter Tube */}
        <Circle x={b.x + 10} y={irY + 8} radius={5.5} fill="rgba(255,255,255,0.85)" stroke="#38bdf8" strokeWidth={1} />
        {/* Dark Purple Photodiode Receiver Tube */}
        <Circle x={b.x + 22} y={irY + 8} radius={5.5} fill="#090d16" stroke="#1e293b" strokeWidth={1} />

        {/* LM393 Comparator IC */}
        <Rect x={b.x + 32} y={irY + 5} width={12} height={8} fill="#18181b" />

        {/* Obstacle Detect Status LED */}
        <Circle x={b.x + b.w - 7} y={irY + 22} radius={2.5} fill={det ? '#ef4444' : '#1e293b'} stroke={det ? '#fca5a5' : '#475569'} strokeWidth={0.6} shadowBlur={det ? 6 : 0} shadowColor="#ef4444" />

        <Text x={b.x} y={irY + 24} width={b.w} align="center" text={det ? 'DETECTED' : label} fontSize={6.5} fontStyle="bold" fill={det ? '#fca5a5' : '#93c5fd'} />

        {/* High-Visibility Pin Contacts & Badges on Top */}
        {renderVisiblePins(comp, selected)}
      </Group>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 15. Clock Source & Ground
  // ─────────────────────────────────────────────────────────────────────────────
  if (comp.kind === 'clock') {
    const b = bodyRect(pts, 22);
    const clkY = b.y - 16;
    const clkW = Math.max(b.w, 52);
    const clkX = c.x - clkW / 2;
    const clkHigh = Boolean(on) && Boolean(isSimulating);

    return (
      <Group>
        {pts.map((p, i) => (
          <Line key={i} points={[p.x, p.y, p.x, clkY + 32]} stroke="#cbd5e1" strokeWidth={2.2} lineCap="round" />
        ))}
        {/* Indigo/Blue Clock Generator PCB */}
        <Rect
          x={clkX}
          y={clkY}
          width={clkW}
          height={32}
          cornerRadius={4}
          fill="#1e1b4b"
          stroke={selected ? '#38bdf8' : '#4338ca'}
          strokeWidth={selected ? 2 : 1}
          shadowBlur={6}
          shadowColor="rgba(0,0,0,0.38)"
          shadowOffsetY={2}
        />
        {/* NE555 8-Pin Timer IC */}
        <Rect x={clkX + 6} y={clkY + 6} width={16} height={11} cornerRadius={1.5} fill="#18181b" stroke="#3f3f46" strokeWidth={0.6} />
        <Text x={clkX + 6} y={clkY + 9} width={16} align="center" text="555" fontSize={5.5} fill="#a1a1aa" fontFamily="monospace" />
        {/* Silver HC-49 Crystal Oscillator */}
        <Rect x={clkX + 26} y={clkY + 5} width={12} height={6} cornerRadius={3} fill="#cbd5e1" stroke="#64748b" strokeWidth={0.6} />
        {/* Blinking Cyan CLK LED */}
        <Circle
          x={clkX + clkW - 7}
          y={clkY + 8}
          radius={2.8}
          fill={clkHigh ? '#38bdf8' : '#1e293b'}
          stroke="#64748b"
          strokeWidth={0.6}
          shadowBlur={clkHigh ? 8 : 0}
          shadowColor="#38bdf8"
        />
        {/* Square Wave Trace & Label */}
        <Line points={[clkX + 8, clkY + 25, clkX + 14, clkY + 25, clkX + 14, clkY + 20, clkX + 22, clkY + 20, clkX + 22, clkY + 25, clkX + 28, clkY + 25]} stroke="#38bdf8" strokeWidth={1.6} lineCap="round" lineJoin="round" />
        <Text x={clkX + 30} y={clkY + 20} width={22} text={`${comp.props.frequency ?? 1}Hz`} fontSize={6.5} fontStyle="bold" fill="#c7d2fe" fontFamily="monospace" />

        {renderVisiblePins(comp, selected)}
      </Group>
    );
  }

  if (comp.kind === 'ground') {
    return (
      <Group>
        <Line points={[c.x, c.y, c.x, c.y + 8, c.x - 8, c.y + 8, c.x + 8, c.y + 8]} stroke={sel} strokeWidth={2} lineCap="round" />
        <Line points={[c.x - 5, c.y + 11, c.x + 5, c.y + 11]} stroke={sel} strokeWidth={1.6} lineCap="round" />
        <Line points={[c.x - 2, c.y + 14, c.x + 2, c.y + 14]} stroke={sel} strokeWidth={1.2} lineCap="round" />

        {/* High-Visibility Pin Contacts & Badges on Top */}
        {renderVisiblePins(comp, selected)}
      </Group>
    );
  }

  return (
    <Group>
      <Rect x={c.x - 12} y={c.y - 16} width={24} height={14} fill="#e2e8f0" stroke={sel} />
      <Text x={c.x - 16} y={c.y + 2} width={32} align="center" text={label} fontSize={9} fill={labelColor} />
      {renderVisiblePins(comp, selected)}
    </Group>
  );
}
