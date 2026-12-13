import { useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_VISUAL_CONFIG, cloneVisualConfig } from './config/visualConfig.js';
import { createDrivingEngine } from './game/engine.js';
import { HudAndArtPanel } from './ui/hudAndArtPanel.js';

type GameState = 'title' | 'playing' | 'paused';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ReturnType<typeof createDrivingEngine> | null>(null);

  const initialAutoStart =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  const [gameState, setGameState] = useState<GameState>(initialAutoStart ? 'playing' : 'title');
  const [artPanelOpen, setArtPanelOpen] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [cameraLabel, setCameraLabel] = useState('Chase');
  const [visualConfig, setVisualConfig] = useState(() => cloneVisualConfig(DEFAULT_VISUAL_CONFIG));
  const [telemetry, setTelemetry] = useState({
    fps: 60,
    drawCalls: 0,
    speedKmh: 0,
    surface: 'asphalt',
    surfaceLabel: 'Route 66 Asphalt',
    isDrifting: false,
    isBoosting: false,
    nitroCharge: 1.0,
    courseId: 'free_roam',
    courseLabel: 'Free Roam',
    lap: 0,
    totalLaps: 0,
    checkpointIndex: 0,
    totalCheckpoints: 0,
    raceTimeMs: 0,
    bestTimeMs: null as number | null,
    raceFinished: false,
    isNewBest: false,
    liveDriftPoints: 0,
    driftMultiplier: 1,
    comboGraceRatio: 0,
    totalDriftScore: 0,
    lastBankedPoints: 0,
    driftLost: false,
    nextGateAngleDeg: 0,
    nextGateDistM: 0,
  });

  const gameStateRef = useRef<GameState>(gameState);
  gameStateRef.current = gameState;

  // Mirror state machine to document.body.dataset.state & notify engine
  useEffect(() => {
    document.body.dataset.state = gameState;
    engineRef.current?.setMode(gameState);
  }, [gameState]);

  const startDriving = useCallback(() => {
    document.body.dataset.state = 'playing';
    setGameState('playing');
    engineRef.current?.setMode('playing');
  }, []);

  const resumeDriving = useCallback(() => {
    document.body.dataset.state = 'playing';
    setGameState('playing');
    engineRef.current?.setMode('playing');
  }, []);

  const togglePause = useCallback(() => {
    setGameState((prev) => {
      if (prev === 'playing') return 'paused';
      if (prev === 'paused') return 'playing';
      return prev;
    });
  }, []);

  const toggleArtPanel = useCallback(() => {
    setArtPanelOpen((prev) => !prev);
  }, []);

  const handleCycleCamera = useCallback(() => {
    engineRef.current?.cycleCamera();
  }, []);

  const handleToggleMute = useCallback(() => {
    engineRef.current?.toggleMute();
  }, []);

  const handleResetCar = useCallback(() => {
    engineRef.current?.resetCar();
  }, []);

  const handleCycleCourse = useCallback(() => {
    engineRef.current?.cycleCourse();
  }, []);

  const handleUpdateConfig = useCallback((section: string, key: string, value: number) => {
    setVisualConfig((prev: typeof DEFAULT_VISUAL_CONFIG) => {
      const next = {
        ...prev,
        [section]: {
          ...(prev as Record<string, Record<string, unknown>>)[section],
          [key]: value,
        },
      };
      engineRef.current?.applyVisualConfig(next);
      return next;
    });
  }, []);

  const handleResetConfig = useCallback(() => {
    const fresh = cloneVisualConfig(DEFAULT_VISUAL_CONFIG);
    setVisualConfig(fresh);
    engineRef.current?.applyVisualConfig(fresh);
  }, []);

  // Mount Three.js engine once inside isolated sibling container
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = createDrivingEngine(container, cloneVisualConfig(DEFAULT_VISUAL_CONFIG), {
      onTelemetry: (next: typeof telemetry) => setTelemetry(next),
      onCameraChange: (label: string) => setCameraLabel(label),
      onMuteChange: (muted: boolean) => setIsMuted(muted),
      onAutoDriveStart: () => {
        if (gameStateRef.current === 'title') {
          document.body.dataset.state = 'playing';
          setGameState('playing');
          engine.setMode('playing');
        }
      },
    });

    engineRef.current = engine;
    engine.setMode(gameStateRef.current);

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Global Game Shell shortcuts: Enter/Space to start on title, F2 Art Panel, Escape/P Pause
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'F2') {
        e.preventDefault();
        setArtPanelOpen((prev) => !prev);
        return;
      }

      if (gameStateRef.current === 'title') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          startDriving();
        }
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        togglePause();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [startDriving, togglePause]);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#2B160E]">
      {/* Isolated WebGL canvas mount — React HUD updates never tear down the 3D scene */}
      <div ref={mountRef} className="fixed inset-0 w-full h-full" />

      <HudAndArtPanel
        gameState={gameState}
        telemetry={telemetry}
        visualConfig={visualConfig}
        artPanelOpen={artPanelOpen}
        isMuted={isMuted}
        cameraLabel={cameraLabel}
        onStart={startDriving}
        onResume={resumeDriving}
        onResetCar={handleResetCar}
        onCycleCourse={handleCycleCourse}
        onToggleArtPanel={toggleArtPanel}
        onCycleCamera={handleCycleCamera}
        onToggleMute={handleToggleMute}
        onTogglePause={togglePause}
        onUpdateConfig={handleUpdateConfig}
        onResetConfig={handleResetConfig}
      />
    </main>
  );
}
