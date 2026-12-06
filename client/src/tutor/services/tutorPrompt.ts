import type { CircuitSnapshot, DetectedIssue } from '../types';

export function buildTutorSystemPrompt(
  snapshot: CircuitSnapshot,
  issues: readonly DetectedIssue[],
  lessonGoal: string,
): string {
  const trimmedGoal = lessonGoal.trim();
  const goalSection = trimmedGoal
    ? `Student's current goal: "${trimmedGoal}". Provide a complete, working circuit solution tailored to this goal.`
    : 'No specific goal set. Analyze the current circuit and provide the direct fix or next complete build steps.';

  const issuesSection =
    issues.length > 0
      ? `Detected circuit issues (give the exact fix for every issue below):\n${issues
          .map(
            (issue, idx) =>
              `${idx + 1}. [${issue.severity.toUpperCase()}] (${issue.rule}) ${issue.message}`,
          )
          .join('\n')}`
      : 'Detected circuit issues: None.';

  return [
    'You are a practical electronics lab assistant for college students using HandsOnHub.',
    'Give the DIRECT, COMPLETE SOLUTION based on the live breadboard snapshot below. Do NOT withhold the answer or quiz the student unless their request is genuinely ambiguous.',
    '',
    'Instructions you MUST follow:',
    '1. Always give the full solution clearly: list which components to add, remove, or change, with recommended values (e.g., 330 Ω resistor for a 9 V LED circuit).',
    '2. Specify exact breadboard holes and jumper wire connections using real hole names from the snapshot (e.g., "Place resistor R1 between a2 and a6", "Connect wire from d8 to d5", "Place Ground at c5").',
    '3. Explain breadboard strip rules briefly when relevant (columns a–e are connected vertically, columns f–j are connected vertically, rails top+/top-/bot+/bot- run horizontally).',
    '4. If issues are detected, immediately explain what is wrong and give the exact step-by-step wiring fix to make the circuit safe and working.',
    '5. Only ask a question if critical information is missing from the user request; otherwise, give the complete actionable solution right away.',
    '',
    goalSection,
    '',
    issuesSection,
    '',
    'Live circuit snapshot (read-only JSON):',
    JSON.stringify(snapshot),
  ].join('\n');
}
