import type {
  ComponentKind,
  ComponentResult,
  HoleId,
  NodeVoltage,
  PlacedComponent,
  SimulationResult,
  Wire,
  WireCurrent,
} from '../../features/ec-simulator/types';

export type IssueSeverity = 'error' | 'warning' | 'info';

export interface SnapshotPin {
  pinId: string;
  hole: string;
  stripNet: string;
  voltage?: number;
}

export interface SnapshotComponent {
  id: string;
  kind: ComponentKind;
  label: string;
  value: string;
  props: Record<string, number | string | boolean>;
  pins: Record<string, SnapshotPin>;
  result?: ComponentResult;
}

export interface SnapshotWire {
  id: string;
  fromHole: string;
  toHole: string;
  fromNet: string;
  toNet: string;
  current?: number;
}

export interface SnapshotPowerState {
  hasVoltageSource: boolean;
  hasRunSimulation: boolean;
  isPowered: boolean;
}

export interface CircuitSnapshot {
  capturedAt: string;
  components: SnapshotComponent[];
  wires: SnapshotWire[];
  nodeVoltages: NodeVoltage[];
  wireCurrents: WireCurrent[];
  powerState: SnapshotPowerState;
  solverWarnings: string[];
  solverError?: string;
}

export interface DetectedIssue {
  id: string;
  rule: 'led-no-resistor' | 'missing-ground' | 'short-circuit';
  severity: IssueSeverity;
  message: string;
  componentIds: string[];
  holes: string[];
}

export type TutorRole = 'user' | 'assistant';

export interface TutorMessage {
  id: string;
  role: TutorRole;
  content: string;
  timestamp: string;
}

export interface TutorLogEvent {
  role: TutorRole;
  message: string;
  lessonGoal: string;
  detectedIssueIds: string[];
  timestamp: string;
}

export interface ChatCompletionMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ChatCompletionRequest {
  model: string;
  messages: ChatCompletionMessage[];
  temperature?: number;
  maxTokens?: number;
}

export interface LlmAdapter {
  complete: (request: ChatCompletionRequest) => Promise<string>;
}

export interface CircuitInput {
  components: readonly PlacedComponent[];
  wires: readonly Wire[];
  simResult: SimulationResult | null;
}

export type ReadonlyHole = Readonly<HoleId>;
