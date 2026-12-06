// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PlacedComponent } from '../../features/ec-simulator/types';
import { TutorChatPanel } from '../components/TutorChatPanel';
import type { LlmAdapter } from '../types';

afterEach(() => {
  window.localStorage.clear();
  cleanup();
});

const unsafeCircuit: PlacedComponent[] = [
  {
    id: 'bat_1',
    kind: 'battery',
    rotation: 0,
    flipH: false,
    leads: {
      '+': { kind: 'terminal', strip: 'upper', col: 2, row: 'a' },
      '-': { kind: 'terminal', strip: 'upper', col: 5, row: 'a' },
    },
    props: { voltage: 9, label: 'BAT1' },
  },
  {
    id: 'led_1',
    kind: 'led',
    rotation: 0,
    flipH: false,
    leads: {
      '+': { kind: 'terminal', strip: 'upper', col: 2, row: 'b' },
      '-': { kind: 'terminal', strip: 'upper', col: 5, row: 'b' },
    },
    props: { color: 'red', label: 'D1' },
  },
];

describe('TutorChatPanel', () => {
  it('renders disclaimer, lesson goal input, and live issue badge', () => {
    render(<TutorChatPanel components={unsafeCircuit} wires={[]} simResult={null} />);

    expect(screen.getByText(/AI can make mistakes/i)).toBeTruthy();
    expect(screen.getByLabelText(/Lesson Goal/i)).toBeTruthy();
    expect(screen.getByRole('status').textContent).toContain('led-no-resistor');
  });

  it('sends a message using mocked adapter, logs events, and resets chat', async () => {
    const mockAdapter: LlmAdapter = {
      complete: vi.fn(async () => 'Notice LED D1 has no series resistor. What might happen?'),
    };
    const onLogTutorEvent = vi.fn();

    render(
      <TutorChatPanel
        components={unsafeCircuit}
        wires={[]}
        simResult={null}
        adapter={mockAdapter}
        onLogTutorEvent={onLogTutorEvent}
      />,
    );

    fireEvent.change(screen.getByLabelText(/Lesson Goal/i), {
      target: { value: "Learn Ohm's Law" },
    });
    fireEvent.change(screen.getByLabelText(/Message to AI Tutor/i), {
      target: { value: 'Is my circuit safe?' },
    });
    fireEvent.click(screen.getByLabelText(/Send message/i));

    await waitFor(() => {
      expect(
        screen.getByText('Notice LED D1 has no series resistor. What might happen?'),
      ).toBeTruthy();
    });

    expect(onLogTutorEvent).toHaveBeenCalledTimes(2);
    expect(onLogTutorEvent.mock.calls[0][0].lessonGoal).toBe("Learn Ohm's Law");

    fireEvent.click(screen.getByLabelText(/Reset conversation/i));
    expect(
      screen.queryByText('Notice LED D1 has no series resistor. What might happen?'),
    ).toBeNull();
  });

  it('displays error state when adapter rejects', async () => {
    const failingAdapter: LlmAdapter = {
      complete: vi.fn(async () => {
        throw new Error('Network error');
      }),
    };

    render(
      <TutorChatPanel
        components={[]}
        wires={[]}
        simResult={null}
        adapter={failingAdapter}
      />,
    );

    fireEvent.change(screen.getByLabelText(/Message to AI Tutor/i), {
      target: { value: 'Hello' },
    });
    fireEvent.click(screen.getByLabelText(/Send message/i));

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('Network error');
    });
  });

  it('persists conversation history and lesson goal across remounts until reset', async () => {
    const mockAdapter: LlmAdapter = {
      complete: vi.fn(async () => 'First step: check your ground connection.'),
    };

    const { unmount } = render(
      <TutorChatPanel
        components={unsafeCircuit}
        wires={[]}
        simResult={null}
        adapter={mockAdapter}
      />,
    );

    fireEvent.change(screen.getByLabelText(/Lesson Goal/i), {
      target: { value: 'Learn KVL' },
    });
    fireEvent.change(screen.getByLabelText(/Message to AI Tutor/i), {
      target: { value: 'Where do I start?' },
    });
    fireEvent.click(screen.getByLabelText(/Send message/i));

    await waitFor(() => {
      expect(screen.getByText('First step: check your ground connection.')).toBeTruthy();
    });

    unmount();

    render(<TutorChatPanel components={unsafeCircuit} wires={[]} simResult={null} />);
    expect((screen.getByLabelText(/Lesson Goal/i) as HTMLInputElement).value).toBe('Learn KVL');
    expect(screen.getByText('Where do I start?')).toBeTruthy();
    expect(screen.getByText('First step: check your ground connection.')).toBeTruthy();
  });

  it('shows Done and Why this? quick-reply buttons after an assistant reply', async () => {
    const mockAdapter: LlmAdapter = {
      complete: vi
        .fn()
        .mockResolvedValueOnce('Step: Place a 330 Ohm resistor at a2 to a6. Have you done this?')
        .mockResolvedValueOnce('The resistor limits current so the LED does not burn out.'),
    };

    render(
      <TutorChatPanel
        components={unsafeCircuit}
        wires={[]}
        simResult={null}
        adapter={mockAdapter}
      />,
    );

    expect(screen.queryByText('Done, next step')).toBeNull();

    fireEvent.change(screen.getByLabelText(/Message to AI Tutor/i), {
      target: { value: 'Help me fix this' },
    });
    fireEvent.click(screen.getByLabelText(/Send message/i));

    await waitFor(() => {
      expect(screen.getByText('Why this?')).toBeTruthy();
      expect(screen.getByText('Done, next step')).toBeTruthy();
    });

    fireEvent.click(screen.getByText('Why this?'));

    await waitFor(() => {
      expect(
        screen.getByText('The resistor limits current so the LED does not burn out.'),
      ).toBeTruthy();
    });
  });
});
