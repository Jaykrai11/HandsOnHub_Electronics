import { Circle, Group, Line } from 'react-konva';
import { holeToPixel } from '../../lib/breadboard';
import type { HoleId, Wire, WireCurrent } from '../../types';

function hashId(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) {
    h = (h * 31 + id.charCodeAt(i)) | 0;
  }
  return h;
}

/**
 * Computes a realistic 3D jumper-wire cubic Bezier curve sampled into polyline points,
 * plus a soft projected shadow curve below it on the breadboard.
 */
function realisticWireCurve(
  from: HoleId,
  to: HoleId,
  id = 'preview',
): { points: number[]; shadowPoints: number[]; highlightPoints: number[] } {
  const a = holeToPixel(from);
  const b = holeToPixel(to);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);

  const lane = ((Math.abs(hashId(id)) % 5) - 2) * 3.2;
  const isNearVertical = Math.abs(dx) < 12;

  let cp1x: number;
  let cp1y: number;
  let cp2x: number;
  let cp2y: number;

  if (isNearVertical) {
    // Bow smoothly sideways so vertical jumpers across the trough don't fold onto themselves
    const sideDir = (hashId(id) & 1) === 0 ? 1 : -1;
    const bow = Math.min(34, Math.max(14, dist * 0.34)) * sideDir + lane;
    cp1x = a.x + bow;
    cp1y = a.y + dy * 0.25;
    cp2x = b.x + bow;
    cp2y = a.y + dy * 0.75;
  } else {
    // Natural jumper-wire arch lifting gently upward off the breadboard
    const arch = Math.min(54, Math.max(14, dist * 0.24)) + Math.abs(lane) * 0.6;
    cp1x = a.x + dx * 0.22 + lane;
    cp1y = a.y - arch;
    cp2x = a.x + dx * 0.78 + lane;
    cp2y = b.y - arch;
  }

  const steps = Math.max(16, Math.min(32, Math.round(dist / 8)));
  const points: number[] = [];
  const shadowPoints: number[] = [];
  const highlightPoints: number[] = [];

  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const mt = 1 - t;
    const mt2 = mt * mt;
    const t2 = t * t;

    const x =
      mt2 * mt * a.x +
      3 * mt2 * t * cp1x +
      3 * mt * t2 * cp2x +
      t2 * t * b.x;
    const y =
      mt2 * mt * a.y +
      3 * mt2 * t * cp1y +
      3 * mt * t2 * cp2y +
      t2 * t * b.y;

    // Height factor peaks in the middle of the arch for realistic shadow offset
    const archFactor = Math.sin(Math.PI * t);
    points.push(x, y);
    shadowPoints.push(x + 1.2 * archFactor, y + 3.5 * archFactor + 0.8);
    highlightPoints.push(x - 0.3, y - 0.85);
  }

  return { points, shadowPoints, highlightPoints };
}

function WireEndpoint({ x, y, color, selected }: { x: number; y: number; color: string; selected: boolean }) {
  return (
    <Group listening={false}>
      {/* Socket shadow */}
      <Circle x={x} y={y} radius={4.5} fill="#020617" opacity={0.85} />
      {/* Molded DuPont / heat-shrink strain-relief collar */}
      <Circle
        x={x}
        y={y}
        radius={3.6}
        fill={color}
        stroke={selected ? '#38bdf8' : '#0f172a'}
        strokeWidth={selected ? 1.3 : 0.8}
      />
      {/* Tinned copper stripped pin entering socket */}
      <Circle x={x} y={y} radius={2.0} fill="#e2e8f0" stroke="#64748b" strokeWidth={0.5} />
      {/* Specular glint on pin tip */}
      <Circle x={x - 0.6} y={y - 0.6} radius={0.7} fill="#ffffff" />
    </Group>
  );
}

interface Props {
  wires: Wire[];
  currents: WireCurrent[];
  selectedIds: string[];
  preview: { from: HoleId; to: HoleId } | null;
  dashOffset: number;
  previewColor?: string;
  onSelect: (id: string) => void;
  onErase: (id: string) => void;
  eraseMode: boolean;
}

export default function WireLayer({
  wires,
  currents,
  selectedIds,
  preview,
  dashOffset,
  previewColor,
  onSelect,
  onErase,
  eraseMode,
}: Props) {
  const previewCurve = preview ? realisticWireCurve(preview.from, preview.to, 'preview') : null;

  return (
    <Group>
      {wires.map((w) => {
        const { points, shadowPoints, highlightPoints } = realisticWireCurve(w.from, w.to, w.id);
        const a = holeToPixel(w.from);
        const b = holeToPixel(w.to);
        const i = currents.find((c) => c.wireId === w.id)?.current ?? 0;
        const mag = Math.abs(i);
        const selected = selectedIds.includes(w.id);
        const flowing = mag > 5e-5;
        const wireColor = w.color || '#2563eb';

        return (
          <Group key={w.id}>
            {/* 1. Soft breadboard cast shadow underneath curved jumper */}
            <Line
              points={shadowPoints}
              stroke="rgba(2, 6, 23, 0.22)"
              strokeWidth={4.4}
              lineCap="round"
              lineJoin="round"
              listening={false}
            />

            {/* 2. Selection halo or outer jacket edge for high contrast */}
            <Line
              points={points}
              stroke={selected ? '#38bdf8' : 'rgba(15, 23, 42, 0.55)'}
              strokeWidth={selected ? 6.6 : 4.5}
              lineCap="round"
              lineJoin="round"
              listening={false}
            />

            {/* 3. Main colored PVC wire insulation body (clickable hit target) */}
            <Line
              points={points}
              stroke={wireColor}
              strokeWidth={3.3}
              lineCap="round"
              lineJoin="round"
              hitStrokeWidth={14}
              onClick={(e) => {
                e.cancelBubble = true;
                if (eraseMode) onErase(w.id);
                else onSelect(w.id);
              }}
            />

            {/* 4. Cylindrical PVC glossy highlight ridge */}
            <Line
              points={highlightPoints}
              stroke="rgba(255, 255, 255, 0.42)"
              strokeWidth={1.0}
              lineCap="round"
              lineJoin="round"
              listening={false}
            />

            {/* 5. Animated current flow pulse when energized */}
            {flowing && (
              <Line
                points={points}
                stroke="#fde047"
                strokeWidth={1.9}
                dash={[4, 12]}
                dashOffset={dashOffset * (i >= 0 ? -1 : 1)}
                lineCap="round"
                listening={false}
                opacity={Math.min(0.95, 0.4 + mag * 8)}
              />
            )}

            {/* 6. Stripped metallic pins & strain-relief boots at both endpoints */}
            <WireEndpoint x={a.x} y={a.y} color={wireColor} selected={selected} />
            <WireEndpoint x={b.x} y={b.y} color={wireColor} selected={selected} />
          </Group>
        );
      })}

      {preview && previewCurve && (
        <Group listening={false}>
          <Line
            points={previewCurve.shadowPoints}
            stroke="rgba(2, 6, 23, 0.16)"
            strokeWidth={4.5}
            lineCap="round"
            dash={[6, 4]}
          />
          <Line
            points={previewCurve.points}
            stroke={previewColor || '#3b82f6'}
            strokeWidth={3.2}
            lineCap="round"
            dash={[6, 4]}
          />
          <WireEndpoint
            x={holeToPixel(preview.from).x}
            y={holeToPixel(preview.from).y}
            color={previewColor || '#3b82f6'}
            selected={false}
          />
          <Circle
            {...holeToPixel(preview.to)}
            radius={5.5}
            stroke={previewColor || '#3b82f6'}
            strokeWidth={1.8}
          />
        </Group>
      )}
    </Group>
  );
}
