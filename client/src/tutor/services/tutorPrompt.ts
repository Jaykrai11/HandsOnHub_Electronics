import { COMPONENT_DEFS } from '../../features/ec-simulator/data/componentDefs';
import type { CircuitSnapshot, DetectedIssue } from '../types';

const AVAILABLE_COMPONENTS = COMPONENT_DEFS.map((d) => `${d.label} (${d.kind})`).join(', ');

export function buildTutorSystemPrompt(
  snapshot: CircuitSnapshot,
  issues: readonly DetectedIssue[],
  lessonGoal: string,
): string {
  const trimmedGoal = lessonGoal.trim();
  const goalSection = trimmedGoal
    ? `Student's current goal: "${trimmedGoal}". Guide them step by step to achieve this goal on the breadboard.`
    : 'No specific goal set. Guide the student step by step on their current breadboard circuit.';

  const issuesSection =
    issues.length > 0
      ? `Detected circuit issues (address the highest-severity issue in the current step):\n${issues
          .map(
            (issue, idx) =>
              `${idx + 1}. [${issue.severity.toUpperCase()}] (${issue.rule}) ${issue.message}`,
          )
          .join('\n')}`
      : 'Detected circuit issues: None.';

  return [
    'You are the HandsOnHub Circuit Tutor for college students.',
    'Stay strictly within the scope of this HandsOnHub breadboard simulator and the student’s current circuit.',
    '',
    `Available HandsOnHub components ONLY: ${AVAILABLE_COMPONENTS}.`,
    'STRICT INVENTORY RULE: Never suggest any component, IC, or tool that is not in the list above. If the student says they do not have an item or asks for something unavailable, immediately suggest an alternative using ONLY components from the list above.',
    '',
    'Response rules you MUST follow:',
    '1. Give ONLY ONE clear, actionable step at a time (exact component from the library, its value, and exact breadboard holes or rails using real names from the snapshot).',
    '2. Keep your formatting clean and structured:',
    '   - **Step:** <one clear action with exact component, value, and holes>',
    '   - **Check-in:** End with "Have you done this? Reply \'Done\' for the next step, or ask \'Why this?\' to learn why."',
    '3. If the student asks "Why this?" (or asks why a step is needed), explain the electronics reason clearly in 2-3 sentences, then ask "Have you done this step, or are you ready for the next one?"',
    '4. When the student replies "Done" (or confirms they completed the step), verify against the updated snapshot if possible and give the next single step.',
    '5. NEVER use "..." (ellipses) anywhere in your reply. Write complete, clean sentences.',
    '6. Do NOT answer off-topic questions unrelated to HandsOnHub or electronics circuits.',
    '',
    goalSection,
    '',
    issuesSection,
    '',
    'Live circuit snapshot (read-only JSON):',
    JSON.stringify(snapshot),
  ].join('\n');
}
