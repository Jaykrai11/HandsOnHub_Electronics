import { useState } from 'react';
import { ChevronDown, ChevronUp, X, StepForward } from 'lucide-react';
import { useSimulatorStore } from '../../store/simulatorStore';
import { isDip14Ic } from '../../data/componentDefs';
import { ComponentIcon } from '../canvas/ComponentIcons';
import type { ComponentKind } from '../../types';

const QUICK_PARTS: { kind: ComponentKind; short: string; role: 'pwr' | 'in' | 'out' }[] = [
  { kind: 'power_5v', short: 'DC PSU', role: 'pwr' },
  { kind: 'logic_input', short: 'Switch', role: 'in' },
  { kind: 'dip_switch', short: '4-DIP', role: 'in' },
  { kind: 'clock', short: 'Clock', role: 'in' },
  { kind: 'logic_probe', short: 'Probe', role: 'out' },
  { kind: 'logic_bar', short: 'LED Bar', role: 'out' },
  { kind: 'seven_seg', short: '7-Seg', role: 'out' },
];

const IC_OUT_LABELS: Record<string, { id: string; label: string }[]> = {
  and_gate: [
    { id: '1y', label: '1Y' },
    { id: '2y', label: '2Y' },
    { id: '3y', label: '3Y' },
    { id: '4y', label: '4Y' },
  ],
  or_gate: [
    { id: '1y', label: '1Y' },
    { id: '2y', label: '2Y' },
    { id: '3y', label: '3Y' },
    { id: '4y', label: '4Y' },
  ],
  nand_gate: [
    { id: '1y', label: '1Y' },
    { id: '2y', label: '2Y' },
    { id: '3y', label: '3Y' },
    { id: '4y', label: '4Y' },
  ],
  nor_gate: [
    { id: '1y', label: '1Y' },
    { id: '2y', label: '2Y' },
    { id: '3y', label: '3Y' },
    { id: '4y', label: '4Y' },
  ],
  xor_gate: [
    { id: '1y', label: '1Y' },
    { id: '2y', label: '2Y' },
    { id: '3y', label: '3Y' },
    { id: '4y', label: '4Y' },
  ],
  not_gate: [
    { id: '1y', label: '1Y' },
    { id: '2y', label: '2Y' },
    { id: '3y', label: '3Y' },
    { id: '4y', label: '4Y' },
    { id: '5y', label: '5Y' },
    { id: '6y', label: '6Y' },
  ],
  mux: [
    { id: '1y', label: '1Y' },
    { id: '2y', label: '2Y' },
  ],
  decoder: [
    { id: 'y0', label: 'Y0' },
    { id: 'y1', label: 'Y1' },
    { id: 'y2', label: 'Y2' },
    { id: 'y3', label: 'Y3' },
  ],
  flip_flop: [
    { id: '1q', label: '1Q' },
    { id: '1qbar', label: '1Q̄' },
    { id: '2q', label: '2Q' },
    { id: '2qbar', label: '2Q̄' },
  ],
};

const SEVEN_SEG_MAP: Record<number, number[]> = {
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

function MiniSevenSeg({ digit, active }: { digit: number; active: boolean }) {
  const segs = active ? (SEVEN_SEG_MAP[Math.min(9, Math.max(0, digit))] ?? [0, 0, 0, 0, 0, 0, 0]) : [0, 0, 0, 0, 0, 0, 0];
  const on = '#ef4444';
  const off = '#291014';
  return (
    <svg width="24" height="34" viewBox="0 0 24 34" className="ecs-dtk-7seg-svg">
      <rect x="0" y="0" width="24" height="34" rx="3" fill="#05070c" stroke="#334155" strokeWidth="1" />
      <line x1="6" y1="5" x2="18" y2="5" stroke={segs[0] ? on : off} strokeWidth="2.5" strokeLinecap="round" />
      <line x1="19" y1="6" x2="19" y2="16" stroke={segs[1] ? on : off} strokeWidth="2.5" strokeLinecap="round" />
      <line x1="19" y1="18" x2="19" y2="28" stroke={segs[2] ? on : off} strokeWidth="2.5" strokeLinecap="round" />
      <line x1="6" y1="29" x2="18" y2="29" stroke={segs[3] ? on : off} strokeWidth="2.5" strokeLinecap="round" />
      <line x1="5" y1="18" x2="5" y2="28" stroke={segs[4] ? on : off} strokeWidth="2.5" strokeLinecap="round" />
      <line x1="5" y1="6" x2="5" y2="16" stroke={segs[5] ? on : off} strokeWidth="2.5" strokeLinecap="round" />
      <line x1="6" y1="17" x2="18" y2="17" stroke={segs[6] ? on : off} strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

export default function DigitalToolkitPanel() {
  const {
    components,
    simResult,
    isSimulating,
    isToolkitOpen,
    setToolkitOpen,
    tool,
    pendingKind,
    setTool,
    updateProps,
    setSelected,
  } = useSimulatorStore();

  const [minimized, setMinimized] = useState(false);
  const [voltageDraft, setVoltageDraft] = useState<{ componentId: string; value: string } | null>(null);

  if (!isToolkitOpen) return null;

  const inputs = components.filter((c) =>
    ['power_5v', 'logic_input', 'dip_switch', 'clock'].includes(c.kind),
  );
  const outputs = components.filter((c) =>
    ['logic_probe', 'logic_bar', 'seven_seg'].includes(c.kind),
  );
  const ics = components.filter((c) => isDip14Ic(c.kind));

  return (
    <section
      className={`ecs-dtk-dock${minimized ? ' is-min' : ''}`}
      aria-label="Digital Logic Lab Trainer Kit"
    >
      {/* Brushed Anodized Instrument Faceplate Header */}
      <header className="ecs-dtk-head">
        <div className="ecs-dtk-title-group">
          <span className="ecs-dtk-screw" aria-hidden="true" />
          <span className={`ecs-dtk-mains-led${isSimulating ? ' on' : ''}`} />
          <span className="ecs-dtk-title">TTL DIGITAL TRAINER</span>
          <span className="ecs-dtk-pill">DC PSU · 0–220V</span>
        </div>

        {/* Hardware Quick-Pick Tool Strip */}
        <div className="ecs-dtk-quick">
          {QUICK_PARTS.map((p) => {
            const active = tool === 'place' && pendingKind === p.kind;
            return (
              <button
                key={p.kind}
                type="button"
                className={`ecs-dtk-part-btn role-${p.role}${active ? ' active' : ''}`}
                onClick={() => (active ? setTool('select') : setTool('place', p.kind))}
                title={`Place ${p.short} onto breadboard`}
              >
                <ComponentIcon kind={p.kind} size={14} color="currentColor" />
                <span>{p.short}</span>
              </button>
            );
          })}
        </div>

        <div className="ecs-dtk-actions">
          <button
            type="button"
            className="ecs-dtk-icon-btn"
            onClick={() => setMinimized((v) => !v)}
            title={minimized ? 'Expand Trainer Deck' : 'Minimize Trainer Deck'}
            aria-label="Toggle Digital Toolkit size"
          >
            {minimized ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
          <button
            type="button"
            className="ecs-dtk-icon-btn"
            onClick={() => setToolkitOpen(false)}
            title="Close Digital Trainer"
            aria-label="Close Digital Toolkit"
          >
            <X size={14} />
          </button>
          <span className="ecs-dtk-screw" aria-hidden="true" />
        </div>
      </header>

      {!minimized && (
        <div className="ecs-dtk-body">
          {/* BAY 1: PHYSICAL DATA INPUT SWITCHES & POWER */}
          <div className="ecs-dtk-bay">
            <div className="ecs-dtk-bay-label">DATA INPUTS &amp; POWER ({inputs.length})</div>
            <div className="ecs-dtk-bay-tray">
              {inputs.length === 0 ? (
                <div className="ecs-dtk-empty">
                  Pick <strong>DC PSU</strong>, <strong>Switch</strong>, <strong>4-DIP</strong>, or <strong>Clock</strong> above to populate switches.
                </div>
              ) : (
                inputs.map((c) => {
                  const lbl = String(c.props.label || c.id);

                  if (c.kind === 'power_5v') {
                    const enabled = c.props.enabled === undefined ? true : Boolean(c.props.enabled);
                    const voltage = Number(c.props.voltage ?? 5);
                    const voltageValue = voltageDraft?.componentId === c.id
                      ? voltageDraft.value
                      : String(c.props.voltage ?? 5);
                    return (
                      <div key={c.id} className="ecs-dtk-hw-unit" onClick={() => setSelected([c.id])}>
                        <span className={`ecs-dtk-jewel-led ${enabled && isSimulating ? 'green' : enabled ? 'amber' : 'off'}`} />
                        <button
                          type="button"
                          className={`ecs-dtk-rocker${enabled ? ' is-on' : ''}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            updateProps(c.id, { enabled: !enabled });
                          }}
                          title={`Toggle ${voltage}V DC supply`}
                        >
                          <span className="ecs-dtk-rocker-cap">{enabled ? 'ON' : 'OFF'}</span>
                        </button>
                        <label className="ecs-dtk-voltage-control" onClick={(e) => e.stopPropagation()}>
                          <input
                            className="ecs-dtk-voltage-input"
                            type="number"
                            min={0}
                            max={220}
                            step={0.1}
                            value={voltageValue}
                            aria-label={`${lbl} output voltage`}
                            title="Set output voltage from 0 to 220 V"
                            onFocus={() => {
                              setSelected([c.id]);
                              setVoltageDraft({ componentId: c.id, value: voltageValue });
                            }}
                            onChange={(e) => {
                              const raw = e.currentTarget.value;
                              const nextVoltage = Number(raw);
                              const valid = raw !== '' && Number.isFinite(nextVoltage) && nextVoltage >= 0 && nextVoltage <= 220;
                              e.currentTarget.setCustomValidity(
                                raw !== '' && !valid ? 'Enter a voltage between 0 and 220 V.' : '',
                              );
                              setVoltageDraft({ componentId: c.id, value: raw });
                              if (valid) updateProps(c.id, { voltage: nextVoltage }, false);
                            }}
                            onBlur={(e) => {
                              const raw = e.currentTarget.value;
                              const nextVoltage = Number(raw);
                              const valid = raw !== '' && Number.isFinite(nextVoltage) && nextVoltage >= 0 && nextVoltage <= 220;
                              if (!valid) {
                                e.currentTarget.setCustomValidity('Enter a voltage between 0 and 220 V.');
                                e.currentTarget.reportValidity();
                              } else {
                                e.currentTarget.setCustomValidity('');
                              }
                              setVoltageDraft(null);
                            }}
                          />
                          <span>V</span>
                        </label>
                        <span className="ecs-dtk-silk">{lbl}</span>
                      </div>
                    );
                  }

                  if (c.kind === 'logic_input') {
                    const high = Boolean(compHigh(c.props.high));
                    return (
                      <div key={c.id} className="ecs-dtk-hw-unit" onClick={() => setSelected([c.id])}>
                        <span className={`ecs-dtk-jewel-led ${high ? 'green' : 'red'}`} />
                        <button
                          type="button"
                          className={`ecs-dtk-toggle-well${high ? ' is-high' : ''}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            updateProps(c.id, { high: !high });
                          }}
                          title={`Toggle ${lbl} (${high ? '1 -> 0' : '0 -> 1'})`}
                        >
                          <span className="ecs-dtk-toggle-bat" />
                        </button>
                        <span className="ecs-dtk-silk">{lbl} · {high ? '1' : '0'}</span>
                      </div>
                    );
                  }

                  if (c.kind === 'dip_switch') {
                    const hex =
                      ((c.props.b0 ? 1 : 0) +
                        (c.props.b1 ? 2 : 0) +
                        (c.props.b2 ? 4 : 0) +
                        (c.props.b3 ? 8 : 0))
                        .toString(16)
                        .toUpperCase();
                    return (
                      <div key={c.id} className="ecs-dtk-hw-unit ecs-dtk-dip-pkg" onClick={() => setSelected([c.id])}>
                        <div className="ecs-dtk-dip-top">
                          <span>ON</span>
                          <span>0x{hex}</span>
                        </div>
                        <div className="ecs-dtk-dip-slots">
                          {[3, 2, 1, 0].map((b) => {
                            const bitOn = Boolean(c.props[`b${b}`]);
                            return (
                              <button
                                key={b}
                                type="button"
                                className={`ecs-dtk-dip-slot${bitOn ? ' is-on' : ''}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  updateProps(c.id, { [`b${b}`]: !bitOn });
                                }}
                                title={`Toggle D${b}`}
                              >
                                <span className="ecs-dtk-dip-slider" />
                              </button>
                            );
                          })}
                        </div>
                        <span className="ecs-dtk-silk">{lbl} (D3..D0)</span>
                      </div>
                    );
                  }

                  // Clock Pulse Generator
                  const isManual = c.props.mode === 'manual';
                  const clkCr = simResult?.componentResults.find((r) => r.componentId === c.id);
                  const clkHi = isSimulating && Boolean(clkCr?.on);
                  return (
                    <div key={c.id} className="ecs-dtk-hw-unit" onClick={() => setSelected([c.id])}>
                      <span className={`ecs-dtk-jewel-led ${clkHi ? 'cyan' : 'off'}`} />
                      <div className="ecs-dtk-clk-btns">
                        <button
                          type="button"
                          className="ecs-dtk-mini-rocker"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateProps(c.id, { mode: isManual ? 'auto' : 'manual' });
                          }}
                        >
                          {isManual ? 'MAN' : `${c.props.frequency ?? 1}Hz`}
                        </button>
                        {isManual && (
                          <button
                            type="button"
                            className={`ecs-dtk-pulse-btn${c.props.high ? ' active' : ''}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              updateProps(c.id, { high: !c.props.high });
                            }}
                            title="Step Clock Pulse"
                          >
                            <StepForward size={10} />
                          </button>
                        )}
                      </div>
                      <span className="ecs-dtk-silk">{lbl}</span>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* BAY 2: OUTPUT LOGIC LEDs & DISPLAYS */}
          <div className="ecs-dtk-bay">
            <div className="ecs-dtk-bay-label">OUTPUT LEDs &amp; DISPLAYS ({outputs.length})</div>
            <div className="ecs-dtk-bay-tray">
              {outputs.length === 0 ? (
                <div className="ecs-dtk-empty">
                  Add a <strong>Probe</strong>, <strong>LED Bar</strong>, or <strong>7-Seg</strong> to monitor IC outputs.
                </div>
              ) : (
                outputs.map((c) => {
                  const lbl = String(c.props.label || c.id);
                  const cr = simResult?.componentResults.find((r) => r.componentId === c.id);

                  if (c.kind === 'logic_probe') {
                    const cls = !isSimulating
                      ? 'off'
                      : cr?.reading === 1
                      ? 'green'
                      : cr?.reading === 0
                      ? 'red'
                      : 'amber';
                    const ch = !isSimulating ? '−' : cr?.reading === 1 ? '1' : cr?.reading === 0 ? '0' : 'Z';
                    return (
                      <div key={c.id} className="ecs-dtk-hw-unit" onClick={() => setSelected([c.id])}>
                        <div className={`ecs-dtk-bezel-led ${cls}`}>
                          <span>{ch}</span>
                        </div>
                        <span className="ecs-dtk-volt-tag">
                          {isSimulating ? `${(cr?.voltage ?? 0).toFixed(1)}V` : 'OFF'}
                        </span>
                        <span className="ecs-dtk-silk">{lbl}</span>
                      </div>
                    );
                  }

                  if (c.kind === 'logic_bar') {
                    const vg = simResult?.pinVoltages[`${c.id}:gnd`] ?? 0;
                    const val = Math.max(0, Math.round(cr?.reading ?? 0));
                    return (
                      <div key={c.id} className="ecs-dtk-hw-unit" onClick={() => setSelected([c.id])}>
                        <div className="ecs-dtk-bar-pkg">
                          {[3, 2, 1, 0].map((b) => {
                            const lit = isSimulating && ((simResult?.pinVoltages[`${c.id}:in${b}`] ?? 0) - vg) >= 2.0;
                            return <span key={b} className={`ecs-dtk-bar-seg${lit ? ' lit' : ''}`} title={`Q${b}`} />;
                          })}
                          <span className="ecs-dtk-bar-hex">{isSimulating ? val.toString(16).toUpperCase() : '−'}</span>
                        </div>
                        <span className="ecs-dtk-silk">{lbl} (Q3..Q0)</span>
                      </div>
                    );
                  }

                  // seven_seg
                  const digit = Math.max(0, Math.round(cr?.reading ?? 0));
                  return (
                    <div key={c.id} className="ecs-dtk-hw-unit" onClick={() => setSelected([c.id])}>
                      <MiniSevenSeg digit={digit} active={isSimulating && Boolean(cr?.on)} />
                      <span className="ecs-dtk-silk">{lbl}</span>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* BAY 3: 14-PIN DIP IC SOCKET MONITOR */}
          <div className="ecs-dtk-bay">
            <div className="ecs-dtk-bay-label">14-PIN DIP ICs ({ics.length})</div>
            <div className="ecs-dtk-bay-tray">
              {ics.length === 0 ? (
                <div className="ecs-dtk-empty">
                  Place up to 4 standard 14-pin ICs across the center trough (`e`/`f`).
                </div>
              ) : (
                ics.map((c) => {
                  const lbl = String(c.props.label || c.id);
                  const cr = simResult?.componentResults.find((r) => r.componentId === c.id);
                  const powered = isSimulating && Boolean(cr?.on);
                  const gndV = simResult?.pinVoltages[`${c.id}:gnd`] ?? 0;
                  const outPins = IC_OUT_LABELS[c.kind] ?? [];
                  return (
                    <div key={c.id} className="ecs-dtk-ic-chip" onClick={() => setSelected([c.id])}>
                      <div className="ecs-dtk-ic-head">
                        <span className="ecs-dtk-ic-notch" />
                        <span className="ecs-dtk-ic-part">{lbl}</span>
                        <span className={`ecs-dtk-jewel-led sm ${!isSimulating ? 'off' : powered ? 'green' : 'amber'}`} />
                      </div>
                      <div className="ecs-dtk-ic-outs">
                        {outPins.map((p) => {
                          const v = (simResult?.pinVoltages[`${c.id}:${p.id}`] ?? 0) - gndV;
                          const hi = powered && v >= 2.0;
                          return (
                            <span key={p.id} className={`ecs-dtk-ic-pin${hi ? ' hi' : ''}`}>
                              {p.label}:{powered ? (hi ? '1' : '0') : '−'}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function compHigh(v: unknown): boolean {
  return Boolean(v);
}
