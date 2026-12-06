import React, { useEffect, useState, useRef, useCallback } from 'react';
import { Layers, Sliders, ChevronLeft, ChevronRight, GripVertical } from 'lucide-react';
import { redoSim, undoSim, useSimulatorStore } from './store/simulatorStore';
import SimulatorToolbar from './components/toolbar/SimulatorToolbar';
import ComponentLibraryPanel from './components/panels/ComponentLibraryPanel';
import SimulatorCanvas from './components/canvas/SimulatorCanvas';
import PropertiesPanel from './components/panels/PropertiesPanel';
import LabLogPanel from './components/panels/LabLogPanel';
import DigitalToolkitPanel from './components/panels/DigitalToolkitPanel';
import { TutorChatPanel } from '../../tutor/components/TutorChatPanel';
import type { TutorLogEvent } from '../../tutor/types';
import './simulator.css';

const ECSimulator: React.FC = () => {
  const { theme, tool, hint, components, wires, simResult } = useSimulatorStore();
  const [mobilePanel, setMobilePanel] = useState<'library' | 'properties' | null>(null);
  const [rightTab, setRightTab] = useState<'inspector' | 'tutor'>('inspector');

  const handleLogTutorEvent = useCallback((event: TutorLogEvent) => {
    const issuesSuffix =
      event.detectedIssueIds.length > 0 ? ` | Issues: ${event.detectedIssueIds.join(', ')}` : '';
    const goalPrefix = event.lessonGoal ? `[Goal: ${event.lessonGoal}] ` : '';
    useSimulatorStore.getState().addLog({
      type: event.detectedIssueIds.length > 0 ? 'warning' : 'step',
      title: event.role === 'user' ? 'Tutor Question' : 'AI Tutor Reply',
      details: `${goalPrefix}${event.message}${issuesSuffix}`,
    });
  }, []);

  // Responsive panel widths with optional drag-resize override
  const [leftWidth, setLeftWidth] = useState<number | null>(null);
  const [rightWidth, setRightWidth] = useState<number | null>(null);
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);

  const workspaceRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  // Global keyboard shortcuts matching canvas hint (Del/Backspace, R rotate, Ctrl+Z/Y, Esc)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }

      const st = useSimulatorStore.getState();
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (st.selectedIds.length > 0) {
          e.preventDefault();
          st.deleteSelected();
        }
      } else if (e.key === 'r' || e.key === 'R') {
        if (!e.ctrlKey && !e.metaKey && st.selectedIds.length > 0) {
          e.preventDefault();
          st.rotateSelected();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redoSim();
        else undoSim();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redoSim();
      } else if (e.key === 'Escape') {
        if (st.wireStart) st.setWireStart(null);
        else if (st.tool !== 'select') st.setTool('select');
        else if (st.selectedIds.length > 0) st.setSelected([]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // When selecting a component to place, close the mobile drawer so user can tap breadboard holes
  useEffect(() => {
    if (tool === 'place') {
      setMobilePanel(null);
    }
  }, [tool]);

  // Reset custom pixel widths on window resize so panels resume fluid device-width scaling
  useEffect(() => {
    const handleResize = () => {
      // If user had manually dragged, we keep it bounded to screen ratio
      setLeftWidth((w) => (w ? Math.min(w, Math.round(window.innerWidth * 0.35)) : null));
      setRightWidth((w) => (w ? Math.min(w, Math.round(window.innerWidth * 0.45)) : null));
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Left panel resize drag handler
  const handleLeftResizeStart = useCallback((e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    const startX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const currentW = leftWidth ?? (workspaceRef.current?.querySelector('.library-wrapper')?.clientWidth || 220);

    const onMove = (moveEvt: MouseEvent | TouchEvent) => {
      const clientX = 'touches' in moveEvt ? moveEvt.touches[0].clientX : moveEvt.clientX;
      const dx = clientX - startX;
      const maxW = Math.round(window.innerWidth * 0.4);
      const newW = Math.max(150, Math.min(maxW, currentW + dx));
      setLeftWidth(newW);
      if (leftCollapsed) setLeftCollapsed(false);
    };

    const onEnd = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onEnd);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
      document.body.classList.remove('ecs-resizing');
    };

    document.body.classList.add('ecs-resizing');
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onEnd);
    window.addEventListener('touchmove', onMove);
    window.addEventListener('touchend', onEnd);
  }, [leftWidth, leftCollapsed]);

  // Right panel resize drag handler
  const handleRightResizeStart = useCallback((e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    const startX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const currentW = rightWidth ?? (workspaceRef.current?.querySelector('.right-wrapper')?.clientWidth || 320);

    const onMove = (moveEvt: MouseEvent | TouchEvent) => {
      const clientX = 'touches' in moveEvt ? moveEvt.touches[0].clientX : moveEvt.clientX;
      const dx = startX - clientX;
      const maxW = Math.round(window.innerWidth * 0.48);
      const newW = Math.max(220, Math.min(maxW, currentW + dx));
      setRightWidth(newW);
      if (rightCollapsed) setRightCollapsed(false);
    };

    const onEnd = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onEnd);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
      document.body.classList.remove('ecs-resizing');
    };

    document.body.classList.add('ecs-resizing');
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onEnd);
    window.addEventListener('touchmove', onMove);
    window.addEventListener('touchend', onEnd);
  }, [rightWidth, rightCollapsed]);

  return (
    <div className={`ecs-root${theme === 'dark' ? ' dark' : ''}`} data-theme={theme}>
      <SimulatorToolbar
        onOpenLibrary={() => setMobilePanel((p) => (p === 'library' ? null : 'library'))}
        onOpenProperties={() => setMobilePanel((p) => (p === 'properties' ? null : 'properties'))}
      />

      {/* Mobile Drawer Backdrop */}
      {mobilePanel && (
        <div
          className="ecs-mobile-backdrop"
          onClick={() => setMobilePanel(null)}
          aria-hidden="true"
        />
      )}

      <div className="ecs-workspace" ref={workspaceRef}>
        {/* Left Aside: Component Library Panel */}
        <aside
          className={`ecs-panel-wrapper library-wrapper${mobilePanel === 'library' ? ' mobile-open' : ''}${
            leftCollapsed ? ' collapsed' : ''
          }`}
          style={!leftCollapsed && leftWidth ? { width: `${leftWidth}px`, flex: `0 0 ${leftWidth}px` } : undefined}
          aria-label="Component library"
        >
          <ComponentLibraryPanel onClose={() => setMobilePanel(null)} />
        </aside>

        {/* Left Resizer Splitter Bar */}
        <div
          className={`ecs-splitter left-splitter${leftCollapsed ? ' is-collapsed' : ''}`}
          onMouseDown={handleLeftResizeStart}
          onTouchStart={handleLeftResizeStart}
          onDoubleClick={() => {
            setLeftWidth(null);
            setLeftCollapsed(false);
          }}
          title="Drag to resize component library · Double-click to reset"
          role="separator"
          aria-orientation="vertical"
        >
          <button
            type="button"
            className="ecs-splitter-toggle"
            onClick={(e) => {
              e.stopPropagation();
              setLeftCollapsed((v) => !v);
            }}
            title={leftCollapsed ? 'Expand Components' : 'Collapse Components'}
            aria-label="Toggle Left Panel"
          >
            {leftCollapsed ? <ChevronRight size={12} /> : <ChevronLeft size={12} />}
          </button>
          <div className="ecs-splitter-grip">
            <GripVertical size={10} />
          </div>
        </div>

        {/* Center Main Canvas & Breadboard Workspace */}
        <main className="ecs-canvas-area">
          <SimulatorCanvas />
          <DigitalToolkitPanel />
          <LabLogPanel />

          <div className="ecs-canvas-hint">
            <span className="ecs-hint-desktop">
              {hint || 'Double-click wire endpoint to finish · Scroll to zoom · Middle-click to pan · R rotate · Del delete'}
            </span>
            <span className="ecs-hint-mobile">
              {hint || 'Tap hole to wire/place · Pinch to zoom · Drag to pan'}
            </span>
          </div>

          {/* Mobile Bottom Quick Navigation Dock */}
          <nav className="ecs-mobile-dock" aria-label="Mobile Navigation">
            <button
              type="button"
              className={`ecs-dock-btn${mobilePanel === 'library' ? ' active' : ''}`}
              onClick={() => setMobilePanel((p) => (p === 'library' ? null : 'library'))}
              aria-label="Toggle Component Library"
            >
              <Layers size={18} />
              <span>Components</span>
            </button>
            <button
              type="button"
              className={`ecs-dock-btn${mobilePanel === 'properties' ? ' active' : ''}`}
              onClick={() => setMobilePanel((p) => (p === 'properties' ? null : 'properties'))}
              aria-label="Toggle Inspector and Simulation"
            >
              <Sliders size={18} />
              <span>Inspector</span>
            </button>
          </nav>
        </main>

        {/* Right Resizer Splitter Bar */}
        <div
          className={`ecs-splitter right-splitter${rightCollapsed ? ' is-collapsed' : ''}`}
          onMouseDown={handleRightResizeStart}
          onTouchStart={handleRightResizeStart}
          onDoubleClick={() => {
            setRightWidth(null);
            setRightCollapsed(false);
          }}
          title="Drag to resize inspector dossier · Double-click to reset"
          role="separator"
          aria-orientation="vertical"
        >
          <button
            type="button"
            className="ecs-splitter-toggle"
            onClick={(e) => {
              e.stopPropagation();
              setRightCollapsed((v) => !v);
            }}
            title={rightCollapsed ? 'Expand Inspector' : 'Collapse Inspector'}
            aria-label="Toggle Right Panel"
          >
            {rightCollapsed ? <ChevronLeft size={12} /> : <ChevronRight size={12} />}
          </button>
          <div className="ecs-splitter-grip">
            <GripVertical size={10} />
          </div>
        </div>

        {/* Right Aside: Component Inspector & AI Tutor */}
        <aside
          className={`ecs-panel-wrapper right-wrapper${mobilePanel === 'properties' ? ' mobile-open' : ''}${
            rightCollapsed ? ' collapsed' : ''
          }`}
          style={!rightCollapsed && rightWidth ? { width: `${rightWidth}px`, flex: `0 0 ${rightWidth}px` } : undefined}
          aria-label="Inspector and Properties"
        >
          <div className="flex h-full flex-col">
            <div className="flex border-b border-[var(--ecs-border)] bg-[var(--ecs-surface-1)] px-2 pt-1.5 gap-1">
              <button
                type="button"
                onClick={() => setRightTab('inspector')}
                className={`flex-1 rounded-t-md py-2 text-xs font-semibold transition-all duration-150 ${
                  rightTab === 'inspector'
                    ? 'border-b-2 border-[var(--ecs-accent)] bg-[var(--ecs-accent-light)] text-[var(--ecs-accent)]'
                    : 'text-[var(--ecs-text-2)] hover:bg-[var(--ecs-surface-2)] hover:text-[var(--ecs-text)]'
                }`}
              >
                Inspector
              </button>
              <button
                type="button"
                onClick={() => setRightTab('tutor')}
                className={`flex-1 rounded-t-md py-2 text-xs font-semibold transition-all duration-150 ${
                  rightTab === 'tutor'
                    ? 'border-b-2 border-[var(--ecs-accent)] bg-[var(--ecs-accent-light)] text-[var(--ecs-accent)]'
                    : 'text-[var(--ecs-text-2)] hover:bg-[var(--ecs-surface-2)] hover:text-[var(--ecs-text)]'
                }`}
              >
                AI Tutor
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-hidden">
              {rightTab === 'inspector' ? (
                <PropertiesPanel onClose={() => setMobilePanel(null)} />
              ) : (
                <TutorChatPanel
                  components={components}
                  wires={wires}
                  simResult={simResult}
                  onLogTutorEvent={handleLogTutorEvent}
                />
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default ECSimulator;
