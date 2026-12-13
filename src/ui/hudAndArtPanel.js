import React, { useState } from 'react';
import { exportVisualConfigJSON } from '../config/visualConfig.js';

const h = React.createElement;

/**
 * Custom Inline SVG Retro Route 66 Title Shield Lockup
 * Positioned in the calm upper-sky negative space on the Title Screen so the hero car,
 * Route 66 Main Street, Radiator Cap Peak, and Cadillac Range stay 100% unobstructed.
 */
function Route66TitleEmblem() {
  return h(
    'svg',
    {
      viewBox: '0 0 680 130',
      className: 'w-[min(560px,92vw)] h-auto select-none',
      role: 'img',
      'aria-label': 'Ornament Valley Route 66',
    },
    h(
      'defs',
      null,
      h(
        'filter',
        { id: 'warmShadow', x: '-10%', y: '-10%', width: '120%', height: '130%' },
        h('feDropShadow', {
          dx: '0',
          dy: '4',
          stdDeviation: '4',
          floodColor: '#2A1109',
          floodOpacity: '0.68',
        }),
      ),
    ),
    // Vintage US Highway 66 Shield
    h(
      'g',
      { transform: 'translate(20, 14)', filter: 'url(#warmShadow)' },
      h('path', {
        d: 'M14,8 L48,0 L82,8 L77,26 C85,38 86,58 76,75 C67,89 54,96 48,100 C42,96 29,89 20,75 C10,58 11,38 19,26 Z',
        fill: '#FDF5E6',
        stroke: '#231612',
        strokeWidth: '4.5',
      }),
      h('path', { d: 'M21,28 L75,28', stroke: '#231612', strokeWidth: '3' }),
      h(
        'text',
        {
          x: '48',
          y: '22',
          textAnchor: 'middle',
          fill: '#231612',
          fontFamily: "'Arial Black', Impact, sans-serif",
          fontSize: '11',
          letterSpacing: '1.2',
        },
        'ROUTE',
      ),
      h(
        'text',
        {
          x: '48',
          y: '74',
          textAnchor: 'middle',
          fill: '#D91E18',
          fontFamily: "Impact, 'Arial Black', sans-serif",
          fontSize: '44',
          fontWeight: '900',
        },
        '66',
      ),
    ),
    // Stylized Vintage Enamel Title Typography (fits generously inside 680px viewBox)
    h(
      'g',
      { filter: 'url(#warmShadow)' },
      h(
        'text',
        {
          x: '126',
          y: '64',
          fill: '#FFF7E6',
          stroke: '#2B140C',
          strokeWidth: '7',
          paintOrder: 'stroke fill',
          fontFamily: "Impact, 'Arial Black', sans-serif",
          fontSize: '44',
          letterSpacing: '1.8',
        },
        'ORNAMENT VALLEY',
      ),
      h('rect', { x: '128', y: '75', width: '510', height: '4', rx: '2', fill: '#F5A642' }),
      h(
        'text',
        {
          x: '128',
          y: '102',
          fill: '#FFE4B5',
          stroke: '#2B140C',
          strokeWidth: '4',
          paintOrder: 'stroke fill',
          fontFamily: 'system-ui, -apple-system, sans-serif',
          fontSize: '15',
          fontWeight: '800',
          letterSpacing: '4.6',
        },
        'RADIATOR SPRINGS · GOLDEN HOUR',
      ),
    ),
  );
}

function formatRaceTime(ms) {
  const safe = Math.max(0, Math.round(ms || 0));
  const minutes = Math.floor(safe / 60000);
  const seconds = Math.floor((safe % 60000) / 1000);
  const centis = Math.floor((safe % 1000) / 10);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
}

/**
 * Compact Top-Center Time Trial Pill + Directional Next-Gate Compass + Finish Ribbon
 */
function TimeTrialPill({ telemetry }) {
  if (!telemetry || telemetry.courseId === 'free_roam') return null;

  const cpDisplay = telemetry.raceFinished
    ? telemetry.totalCheckpoints
    : Math.min(telemetry.totalCheckpoints, (telemetry.checkpointIndex || 0) + 1);

  return h(
    'div',
    {
      className: 'flex flex-col items-center gap-1.5 select-none',
      'data-testid': 'time-trial-pill',
    },
    h(
      'div',
      {
        className: 'flex items-center gap-2.5 sm:gap-3 px-3.5 py-1.5 rounded-xl border-2 text-xs',
        style: {
          backgroundColor: 'rgba(26, 18, 15, 0.90)',
          borderColor: telemetry.raceFinished ? '#FFD466' : '#E8A84C',
          color: '#FDF4E3',
          boxShadow: '0 8px 22px rgba(14, 6, 3, 0.55)',
        },
      },
      // Course Name Badge
      h(
        'span',
        { className: 'font-black uppercase tracking-wider text-[#FFD48A] whitespace-nowrap' },
        telemetry.courseLabel,
      ),
      h('span', { className: 'text-[#614738]' }, '|'),
      // Lap & Checkpoint Counter
      h(
        'span',
        { className: 'font-extrabold uppercase tracking-wider text-[#F5E6D0] tabular-nums whitespace-nowrap' },
        `LAP ${telemetry.lap}/${telemetry.totalLaps}`,
      ),
      h(
        'span',
        { className: 'font-bold uppercase tracking-wider text-[#CBB59B] tabular-nums whitespace-nowrap' },
        `CP ${cpDisplay}/${telemetry.totalCheckpoints}`,
      ),
      h('span', { className: 'text-[#614738]' }, '|'),
      // Live Tabular Race Clock
      h(
        'span',
        {
          className: 'font-mono text-sm font-black text-[#FFF8E6] tabular-nums',
          'data-testid': 'race-timer',
        },
        formatRaceTime(telemetry.raceTimeMs),
      ),
      // Best Time (when available)
      typeof telemetry.bestTimeMs === 'number'
        ? h(
            'span',
            { className: 'hidden lg:inline font-mono text-[11px] font-bold text-[#9CE079] tabular-nums whitespace-nowrap' },
            `BEST ${formatRaceTime(telemetry.bestTimeMs)}`,
          )
        : null,
      // Directional Next-Gate Compass Arrow + Distance
      !telemetry.raceFinished
        ? h(
            'div',
            {
              className: 'flex items-center gap-1.5 pl-1 border-l border-[#5C4436]',
              title: 'Direction to next checkpoint',
            },
            h(
              'div',
              {
                className: 'w-5 h-5 rounded-full flex items-center justify-center border border-[#FFD48A]/70 bg-[#3B261C]',
              },
              h(
                'svg',
                {
                  viewBox: '0 0 16 16',
                  className: 'w-3.5 h-3.5',
                  style: { transform: `rotate(${telemetry.nextGateAngleDeg || 0}deg)` },
                  'aria-hidden': 'true',
                },
                h('polygon', { points: '8,2 13,13 8,10.5 3,13', fill: '#42F5E8' }),
              ),
            ),
            h(
              'span',
              { className: 'font-mono text-[11px] font-extrabold text-[#78FFF6] tabular-nums w-10 text-right' },
              `${telemetry.nextGateDistM || 0}m`,
            ),
          )
        : null,
    ),
    // Crisp Finish Banner with New Best Badge & Quick Controls
    telemetry.raceFinished
      ? h(
          'div',
          {
            className: 'flex items-center gap-2.5 px-4 py-1.5 rounded-lg border-2 text-xs font-extrabold uppercase tracking-wider',
            style: {
              backgroundColor: 'rgba(217, 30, 24, 0.94)',
              borderColor: '#FFE082',
              color: '#FFF9EC',
              boxShadow: '0 8px 20px rgba(24, 6, 3, 0.6)',
            },
            'data-testid': 'race-finish-banner',
          },
          h('span', null, `FINISH ${formatRaceTime(telemetry.raceTimeMs)}`),
          telemetry.isNewBest
            ? h(
                'span',
                { className: 'px-2 py-0.5 rounded bg-[#FFE082] text-[#2A140B] font-black text-[10px]' },
                'NEW BEST!',
              )
            : null,
          h('span', { className: 'text-[#FFE7B3] text-[11px] font-bold' }, 'Retry [R] · Next [T]'),
        )
      : null,
  );
}

/**
 * Compact Drift Score & Combo Callout rendered cleanly above the speedometer
 */
function DriftScoreCallout({ telemetry }) {
  const livePts = telemetry.liveDriftPoints || 0;
  const mult = telemetry.driftMultiplier || 1;
  const banked = telemetry.lastBankedPoints || 0;
  const total = telemetry.totalDriftScore || 0;
  const lost = Boolean(telemetry.driftLost);

  if (livePts <= 0 && banked <= 0 && !lost && total <= 0) return null;

  return h(
    'div',
    { className: 'flex flex-col items-end gap-1 select-none', 'data-testid': 'drift-callout' },
    livePts > 0
      ? h(
          'div',
          {
            className: 'px-3 py-1 rounded-lg border-2 flex flex-col items-end gap-1',
            style: {
              backgroundColor: 'rgba(217, 30, 24, 0.92)',
              borderColor: '#FFE082',
              color: '#FFF9EC',
              boxShadow: '0 6px 16px rgba(20, 6, 3, 0.5)',
            },
          },
          h(
            'div',
            { className: 'flex items-baseline gap-2 font-black tracking-wider uppercase' },
            h('span', { className: 'text-[11px] text-[#FFE8A3]' }, 'DRIFT'),
            h('span', { className: 'text-sm tabular-nums' }, `+${livePts.toLocaleString()}`),
            h(
              'span',
              { className: 'px-1.5 py-0.5 rounded bg-[#FFE082] text-[#2B130A] text-[11px] font-black tabular-nums' },
              `${mult}x`,
            ),
          ),
          h(
            'div',
            { className: 'w-28 h-1 rounded-full overflow-hidden bg-[#59140E]' },
            h('div', {
              className: 'h-full origin-left bg-[#FFE082]',
              style: { transform: `scaleX(${Math.max(0, Math.min(1, telemetry.comboGraceRatio || 0))})` },
            }),
          ),
        )
      : null,
    banked > 0 && livePts === 0
      ? h(
          'div',
          {
            className: 'px-3 py-1 rounded-lg border-2 text-xs font-black uppercase tracking-wider tabular-nums',
            style: {
              backgroundColor: 'rgba(20, 110, 64, 0.92)',
              borderColor: '#9CE079',
              color: '#F4FFF2',
            },
          },
          `+${banked.toLocaleString()} BANKED · +NITRO`,
        )
      : null,
    lost && livePts === 0
      ? h(
          'div',
          {
            className: 'px-2.5 py-1 rounded-lg border text-[11px] font-black uppercase tracking-widest',
            style: {
              backgroundColor: 'rgba(130, 28, 22, 0.90)',
              borderColor: '#FF8A75',
              color: '#FFE5DE',
            },
          },
          'DRIFT LOST',
        )
      : null,
    total > 0
      ? h(
          'div',
          {
            className: 'px-2.5 py-0.5 rounded border text-[11px] font-extrabold uppercase tracking-wider tabular-nums',
            style: {
              backgroundColor: 'rgba(28, 19, 15, 0.86)',
              borderColor: '#8B684C',
              color: '#FFD48A',
            },
          },
          `DRIFT SCORE ${total.toLocaleString()}`,
        )
      : null,
  );
}

/**
 * Retro Route 66 Semi-Circular Analog + Digital Speedometer Dial
 */
function RetroSpeedometer({ speedKmh, surface, surfaceLabel, isDrifting, isBoosting, nitroCharge }) {
  const maxGauge = 220;
  const ratio = Math.min(1, Math.max(0, speedKmh / maxGauge));
  const needleAngle = -125 + ratio * 250;
  const isDirt = surface !== 'asphalt';

  const ticks = [0, 0.2, 0.4, 0.6, 0.8, 1.0].map((t, i) => {
    const a = ((-215 + t * 250) * Math.PI) / 180;
    return h('line', {
      key: i,
      x1: 90 + Math.cos(a) * 56,
      y1: 84 + Math.sin(a) * 56,
      x2: 90 + Math.cos(a) * 65,
      y2: 84 + Math.sin(a) * 65,
      stroke: '#F6E6CC',
      strokeWidth: '2.2',
    });
  });

  return h(
    'div',
    { className: 'flex flex-col items-end gap-2 select-none' },
    // Surface & Drift Status Shield
    h(
      'div',
      { className: 'flex items-center gap-2' },
      isDrifting
        ? h(
            'span',
            {
              className: 'px-2.5 py-1 text-xs font-black tracking-widest uppercase rounded border-2',
              style: {
                backgroundColor: 'rgba(217, 30, 24, 0.92)',
                borderColor: '#FFE082',
                color: '#FFF8E1',
              },
            },
            'DRIFT',
          )
        : null,
      h(
        'div',
        {
          className:
            'flex items-center gap-2 px-3 py-1 rounded border-2 text-xs font-extrabold uppercase tracking-wider',
          style: {
            backgroundColor: 'rgba(30, 21, 17, 0.88)',
            borderColor: isDirt ? '#E58A4E' : '#F2C14E',
            color: '#FDF4E3',
          },
        },
        h(
          'svg',
          { viewBox: '0 0 24 24', className: 'w-3.5 h-3.5 shrink-0', 'aria-hidden': 'true' },
          isDirt
            ? h('path', {
                d: 'M3 18 L8 10 L13 15 L17 9 L21 18 Z',
                fill: '#E58A4E',
                stroke: '#1E1511',
                strokeWidth: '1.5',
              })
            : h(
                'g',
                null,
                h('path', {
                  d: 'M6 20 L10 4 L14 4 L18 20 Z',
                  fill: '#524A46',
                  stroke: '#FDF4E3',
                  strokeWidth: '1.2',
                }),
                h('line', {
                  x1: '12',
                  y1: '6',
                  x2: '12',
                  y2: '18',
                  stroke: '#F2C14E',
                  strokeWidth: '2',
                  strokeDasharray: '3 2',
                }),
              ),
        ),
        h('span', { 'data-testid': 'surface-indicator' }, surfaceLabel),
      ),
    ),
    // Vintage Chrome & Cream Route 66 Speedometer Dial
    h(
      'div',
      {
        className: 'relative w-44 h-36 rounded-2xl border-2 px-3 pt-2 pb-2.5 flex flex-col items-center justify-between',
        style: {
          backgroundColor: 'rgba(28, 19, 15, 0.90)',
          borderColor: isBoosting ? '#FFB300' : '#D4B58D',
          boxShadow: '0 8px 24px rgba(18, 8, 4, 0.55)',
        },
      },
      h(
        'svg',
        { viewBox: '0 0 180 112', className: 'w-full h-24 overflow-visible', 'aria-hidden': 'true' },
        h('path', {
          d: 'M 22 96 A 70 70 0 1 1 158 96',
          fill: 'none',
          stroke: '#45332A',
          strokeWidth: '12',
          strokeLinecap: 'round',
        }),
        h('path', {
          d: 'M 22 96 A 70 70 0 1 1 158 96',
          fill: 'none',
          stroke: isBoosting ? '#FFB300' : '#D91E18',
          strokeWidth: '8',
          strokeLinecap: 'round',
          strokeDasharray: '306',
          strokeDashoffset: 306 - ratio * 306,
        }),
        ...ticks,
        h(
          'g',
          { transform: `translate(90, 84) rotate(${needleAngle})` },
          h('polygon', { points: '-2.5,-24 0,-60 2.5,-24', fill: '#FF3B2F', stroke: '#1E1410', strokeWidth: '1' }),
        ),
        h(
          'text',
          {
            x: '90',
            y: '84',
            textAnchor: 'middle',
            fill: '#FFF7E6',
            fontFamily: "Impact, 'Arial Black', sans-serif",
            fontSize: '32',
            style: { fontVariantNumeric: 'tabular-nums' },
            'data-testid': 'speed-readout',
          },
          String(Math.round(speedKmh)),
        ),
        h(
          'text',
          {
            x: '90',
            y: '102',
            textAnchor: 'middle',
            fill: '#D4B58D',
            fontFamily: 'system-ui, sans-serif',
            fontSize: '10',
            fontWeight: '800',
            letterSpacing: '2',
          },
          'KM/H',
        ),
      ),
      // Compact Nitro Charge Bar
      h(
        'div',
        { className: 'w-full flex items-center gap-2' },
        h('span', { className: 'text-[10px] font-extrabold tracking-widest uppercase text-[#F5C16C]' }, 'NITRO'),
        h(
          'div',
          { className: 'flex-1 h-2 rounded-full overflow-hidden bg-[#3B2A22] border border-[#6E5241]' },
          h('div', {
            className: 'h-full transition-transform duration-75 origin-left',
            style: {
              transform: `scaleX(${Math.max(0, Math.min(1, nitroCharge))})`,
              backgroundColor: isBoosting ? '#FFD54F' : '#F2742B',
            },
          }),
        ),
      ),
    ),
  );
}

/**
 * Collapsible Art Director Look-Dev Panel (toggled via F2 or HUD button)
 */
function ArtDirectorPanel({ config, onUpdateConfig, onResetConfig, onClose }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    const json = exportVisualConfigJSON(config);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(json).catch(() => {});
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const sliders = [
    {
      id: 'sunElevation',
      label: 'Sun Elevation',
      value: config.lighting.sunElevation,
      min: 2,
      max: 65,
      step: 0.5,
      display: `${config.lighting.sunElevation.toFixed(1)}°`,
      onChange: (val) => onUpdateConfig('lighting', 'sunElevation', val),
    },
    {
      id: 'sunAzimuth',
      label: 'Sun Azimuth',
      value: config.lighting.sunAzimuth,
      min: 0,
      max: 360,
      step: 1,
      display: `${Math.round(config.lighting.sunAzimuth)}°`,
      onChange: (val) => onUpdateConfig('lighting', 'sunAzimuth', val),
    },
    {
      id: 'exposure',
      label: 'Exposure',
      value: config.lighting.exposure,
      min: 0.5,
      max: 2.0,
      step: 0.02,
      display: config.lighting.exposure.toFixed(2),
      onChange: (val) => onUpdateConfig('lighting', 'exposure', val),
    },
    {
      id: 'fogDensity',
      label: 'Fog Density',
      value: config.fog.density,
      min: 0.0,
      max: 0.004,
      step: 0.00005,
      display: config.fog.density.toFixed(5),
      onChange: (val) => onUpdateConfig('fog', 'density', val),
    },
    {
      id: 'clearcoatRoughness',
      label: 'Car Clearcoat Roughness',
      value: config.carPaint.clearcoatRoughness,
      min: 0.0,
      max: 0.5,
      step: 0.01,
      display: config.carPaint.clearcoatRoughness.toFixed(2),
      onChange: (val) => onUpdateConfig('carPaint', 'clearcoatRoughness', val),
    },
    {
      id: 'paintMetalness',
      label: 'Paint Metalness',
      value: config.carPaint.metalness,
      min: 0.0,
      max: 1.0,
      step: 0.01,
      display: config.carPaint.metalness.toFixed(2),
      onChange: (val) => onUpdateConfig('carPaint', 'metalness', val),
    },
  ];

  return h(
    'aside',
    {
      'aria-label': 'Art Director Panel',
      className: 'pointer-events-auto w-[min(340px,92vw)] rounded-xl border-2 p-4 text-[#FDF4E3]',
      style: {
        backgroundColor: 'rgba(26, 18, 15, 0.94)',
        borderColor: '#D8A464',
        boxShadow: '0 12px 32px rgba(15, 6, 3, 0.65)',
      },
    },
    h(
      'div',
      { className: 'flex items-center justify-between border-b border-[#4D372C] pb-2.5 mb-3' },
      h(
        'div',
        null,
        h('h2', { className: 'text-sm font-black uppercase tracking-widest text-[#FFD48A]' }, 'Art Director Panel'),
        h('p', { className: 'text-[11px] text-[#CBB59B]' }, 'Pixar Golden-Hour Look-Dev [F2]'),
      ),
      h(
        'button',
        {
          type: 'button',
          onClick: (e) => {
            e.currentTarget.blur();
            onClose();
          },
          'aria-label': 'Close Art Director Panel',
          className:
            'px-2 py-1 text-xs font-bold rounded border border-[#6E5241] bg-[#36251E] hover:bg-[#4B3429] text-[#FDF4E3] cursor-pointer',
        },
        'Hide',
      ),
    ),
    h(
      'div',
      { className: 'space-y-3' },
      ...sliders.map((s) =>
        h(
          'div',
          { key: s.id, className: 'flex flex-col gap-1' },
          h(
            'div',
            { className: 'flex items-center justify-between text-xs' },
            h('label', { htmlFor: `art-${s.id}`, className: 'font-semibold text-[#F5E6D0]' }, s.label),
            h('span', { className: 'font-mono text-[11px] text-[#FFCA7A] tabular-nums' }, s.display),
          ),
          h('input', {
            id: `art-${s.id}`,
            type: 'range',
            min: s.min,
            max: s.max,
            step: s.step,
            value: s.value,
            onChange: (e) => s.onChange(parseFloat(e.target.value)),
            className: 'w-full accent-[#E85D2A] cursor-pointer h-1.5 bg-[#463127] rounded-lg',
          }),
        ),
      ),
    ),
    h(
      'div',
      { className: 'mt-4 pt-3 border-t border-[#4D372C] flex items-center gap-2' },
      h(
        'button',
        {
          type: 'button',
          onClick: (e) => {
            e.currentTarget.blur();
            handleCopy();
          },
          className: 'flex-1 py-2 px-3 rounded-lg font-extrabold text-xs uppercase tracking-wider cursor-pointer transition-colors',
          style: {
            backgroundColor: copied ? '#2E7D32' : '#D91E18',
            color: '#FFF8EB',
          },
        },
        copied ? 'Copied JSON!' : 'Copy Settings as JSON',
      ),
      h(
        'button',
        {
          type: 'button',
          onClick: (e) => {
            e.currentTarget.blur();
            onResetConfig();
          },
          className:
            'py-2 px-3 rounded-lg font-bold text-xs uppercase tracking-wider border border-[#6E5241] bg-[#36251E] hover:bg-[#4A3329] text-[#F5E6D0] cursor-pointer',
        },
        'Reset',
      ),
    ),
  );
}

/**
 * Full Game Shell HUD, Title Screen Lockup, Pause Modal & Collapsible Art Director Panel.
 */
export function HudAndArtPanel({
  gameState,
  telemetry,
  visualConfig,
  artPanelOpen,
  isMuted,
  cameraLabel,
  onStart,
  onResume,
  onResetCar,
  onCycleCourse,
  onToggleArtPanel,
  onCycleCamera,
  onToggleMute,
  onTogglePause,
  onUpdateConfig,
  onResetConfig,
}) {
  return h(
    'div',
    { className: 'fixed inset-0 pointer-events-none z-10 flex flex-col justify-between p-4 sm:p-5' },
    // Top Perimeter Row: FPS / Draw Calls Badge (Left) + Utility Buttons (Right)
    h(
      'div',
      { className: 'flex items-start justify-between gap-3' },
      h(
        'div',
        {
          className: 'flex items-center gap-3 px-3 py-1.5 rounded-lg border text-xs font-bold select-none',
          style: {
            backgroundColor: 'rgba(26, 18, 15, 0.86)',
            borderColor: '#8B684C',
            color: '#FDF4E3',
          },
          'data-testid': 'perf-badge',
        },
        h(
          'span',
          { className: 'tabular-nums' },
          h('span', { className: 'text-[#CBB59B] mr-1' }, 'FPS'),
          h('span', { className: 'text-[#FFD48A] font-black', 'data-testid': 'fps-value' }, String(telemetry.fps)),
        ),
        h('span', { className: 'text-[#5C4436]' }, '|'),
        h(
          'span',
          { className: 'tabular-nums' },
          h('span', { className: 'text-[#CBB59B] mr-1' }, 'DRAW CALLS'),
          h(
            'span',
            {
              className: 'font-black',
              'data-testid': 'drawcalls-value',
              style: { color: telemetry.drawCalls < 100 ? '#9CE079' : '#FF7B54' },
            },
            String(telemetry.drawCalls),
          ),
        ),
        gameState === 'playing'
          ? h(
              React.Fragment,
              null,
              h('span', { className: 'text-[#5C4436] hidden sm:inline' }, '|'),
              h(
                'span',
                {
                  className: 'hidden sm:inline text-[#E8C9A0] uppercase tracking-wider text-[11px]',
                  'data-testid': 'camera-label',
                },
                `CAM: ${cameraLabel}`,
              ),
            )
          : null,
      ),
      // Top-Center Compact Time Trial Pill (visible only while racing a course)
      gameState === 'playing' && telemetry.courseId !== 'free_roam'
        ? h('div', { className: 'hidden md:flex flex-1 justify-center' }, h(TimeTrialPill, { telemetry }))
        : null,
      h(
        'div',
        { className: 'flex items-center gap-1.5 pointer-events-auto' },
        gameState === 'playing'
          ? h(
              'button',
              {
                type: 'button',
                tabIndex: -1,
                onClick: (e) => {
                  e.currentTarget.blur();
                  onCycleCourse?.();
                },
                'aria-label': 'Cycle Time Trial Course',
                'data-testid': 'race-toggle-btn',
                className:
                  'px-2.5 py-1.5 rounded-lg border text-xs font-extrabold uppercase tracking-wider cursor-pointer transition-colors',
                style: {
                  backgroundColor: telemetry.courseId !== 'free_roam' ? '#D91E18' : 'rgba(26, 18, 15, 0.86)',
                  borderColor: telemetry.courseId !== 'free_roam' ? '#FFE082' : '#E8A84C',
                  color: '#FDF4E3',
                },
              },
              'Race [T]',
            )
          : null,
        h(
          'button',
          {
            type: 'button',
            tabIndex: -1,
            onClick: (e) => {
              e.currentTarget.blur();
              onToggleArtPanel();
            },
            'aria-label': 'Toggle Art Director Panel',
            'aria-expanded': artPanelOpen,
            className:
              'px-2.5 py-1.5 rounded-lg border text-xs font-extrabold uppercase tracking-wider cursor-pointer transition-colors',
            style: {
              backgroundColor: artPanelOpen ? '#D91E18' : 'rgba(26, 18, 15, 0.86)',
              borderColor: artPanelOpen ? '#FFD48A' : '#8B684C',
              color: '#FDF4E3',
            },
          },
          'Art [F2]',
        ),
        gameState === 'playing'
          ? h(
              React.Fragment,
              null,
              h(
                'button',
                {
                  type: 'button',
                  tabIndex: -1,
                  onClick: (e) => {
                    e.currentTarget.blur();
                    onCycleCamera();
                  },
                  'aria-label': 'Cycle Camera View',
                  className: 'px-2.5 py-1.5 rounded-lg border text-xs font-bold uppercase tracking-wider cursor-pointer',
                  style: {
                    backgroundColor: 'rgba(26, 18, 15, 0.86)',
                    borderColor: '#8B684C',
                    color: '#FDF4E3',
                  },
                },
                'Cam [C]',
              ),
              h(
                'button',
                {
                  type: 'button',
                  tabIndex: -1,
                  onClick: (e) => {
                    e.currentTarget.blur();
                    onToggleMute();
                  },
                  'aria-label': isMuted ? 'Unmute Audio' : 'Mute Audio',
                  className: 'px-2.5 py-1.5 rounded-lg border text-xs font-bold uppercase tracking-wider cursor-pointer',
                  style: {
                    backgroundColor: 'rgba(26, 18, 15, 0.86)',
                    borderColor: '#8B684C',
                    color: isMuted ? '#B89E89' : '#FDF4E3',
                  },
                },
                isMuted ? 'Muted [M]' : 'Audio [M]',
              ),
              h(
                'button',
                {
                  type: 'button',
                  tabIndex: -1,
                  onClick: (e) => {
                    e.currentTarget.blur();
                    onTogglePause();
                  },
                  'aria-label': 'Pause Game',
                  className: 'px-2.5 py-1.5 rounded-lg border text-xs font-bold uppercase tracking-wider cursor-pointer',
                  style: {
                    backgroundColor: 'rgba(26, 18, 15, 0.86)',
                    borderColor: '#8B684C',
                    color: '#FDF4E3',
                  },
                },
                'Pause [P]',
              ),
            )
          : null,
      ),
    ),

    // Diegetic Upper-Sky Title Emblem & CTA (leaves hero car, road, Radiator Cap Peak & Cadillac Range 100% unobstructed)
    gameState === 'title'
      ? h(
          'div',
          { className: 'flex-1 flex flex-col items-center justify-between py-1 sm:py-2' },
          h(
            'div',
            { className: 'flex flex-col items-center gap-2.5' },
            h(Route66TitleEmblem),
            h(
              'button',
              {
                type: 'button',
                'data-start': 'true',
                onClick: (e) => {
                  e.currentTarget.blur();
                  onStart();
                },
                className:
                  'pointer-events-auto px-7 py-2.5 rounded-xl border-2 text-sm font-black uppercase tracking-widest cursor-pointer transition-transform active:scale-95',
                style: {
                  backgroundColor: '#D91E18',
                  borderColor: '#FFE082',
                  color: '#FFF9EC',
                  boxShadow: '0 8px 24px rgba(32, 8, 4, 0.55)',
                },
              },
              'Drive Route 66',
            ),
          ),
          h(
            'p',
            {
              className: 'text-xs sm:text-sm font-bold tracking-wide text-center px-3 mb-1',
              style: {
                color: '#FFF4DF',
                textShadow: '0 2px 6px rgba(24, 9, 4, 0.92)',
              },
            },
            'WASD / Arrows Drive · Space Drift · Shift Nitro · C Camera · R Reset · F2 Art Panel',
          ),
        )
      : null,

    // Active Playing Bottom Perimeter
    gameState === 'playing'
      ? h(
          'div',
          { className: 'flex items-end justify-between gap-4' },
          h(
            'div',
            { className: 'flex flex-col items-start gap-3' },
            artPanelOpen
              ? h(ArtDirectorPanel, {
                  config: visualConfig,
                  onUpdateConfig,
                  onResetConfig,
                  onClose: onToggleArtPanel,
                })
              : null,
            h(
              'p',
              {
                className: 'hidden md:block text-xs font-bold tracking-wide select-none',
                style: {
                  color: '#FFF2DC',
                  textShadow: '0 2px 5px rgba(24, 10, 4, 0.95)',
                },
              },
              'WASD / Arrows Drive · Space Drift · Shift Nitro · T Race · R Reset',
            ),
          ),
          h(
            'div',
            { className: 'flex flex-col items-end gap-2' },
            h(DriftScoreCallout, { telemetry }),
            h(RetroSpeedometer, {
              speedKmh: telemetry.speedKmh,
              surface: telemetry.surface,
              surfaceLabel: telemetry.surfaceLabel,
              isDrifting: telemetry.isDrifting,
              isBoosting: telemetry.isBoosting,
              nitroCharge: telemetry.nitroCharge,
            }),
          ),
        )
      : null,

    // Art Panel when toggled on Title Screen
    gameState === 'title' && artPanelOpen
      ? h(
          'div',
          { className: 'fixed left-4 bottom-4 z-20' },
          h(ArtDirectorPanel, {
            config: visualConfig,
            onUpdateConfig,
            onResetConfig,
            onClose: onToggleArtPanel,
          }),
        )
      : null,

    // Focused World-Matched Pause Modal
    gameState === 'paused'
      ? h(
          'div',
          { className: 'fixed inset-0 pointer-events-auto flex items-center justify-center bg-[#1A0E0A]/65 z-30' },
          h(
            'div',
            {
              role: 'dialog',
              'aria-modal': 'true',
              'aria-label': 'Game Paused',
              className: 'w-[min(360px,90vw)] rounded-2xl border-2 p-6 text-center',
              style: {
                backgroundColor: '#231713',
                borderColor: '#E8B872',
                boxShadow: '0 18px 42px rgba(10, 4, 2, 0.72)',
              },
            },
            h('h2', { className: 'text-2xl font-black uppercase tracking-widest text-[#FFF4DE]' }, 'Pit Stop'),
            h(
              'p',
              { className: 'text-xs font-semibold uppercase tracking-widest text-[#D6AE7B] mt-1 mb-5' },
              'Ornament Valley · Route 66',
            ),
            h(
              'div',
              { className: 'grid grid-cols-2 gap-2.5 mb-5 text-left' },
              h(
                'div',
                { className: 'rounded-lg p-2.5 bg-[#31211B] border border-[#5C4134]' },
                h('div', { className: 'text-[10px] uppercase tracking-wider text-[#C7A98B] font-bold' }, 'Current Surface'),
                h('div', { className: 'text-sm font-black text-[#FFF4DE] mt-0.5' }, telemetry.surfaceLabel),
              ),
              h(
                'div',
                { className: 'rounded-lg p-2.5 bg-[#31211B] border border-[#5C4134]' },
                h('div', { className: 'text-[10px] uppercase tracking-wider text-[#C7A98B] font-bold' }, 'Camera View'),
                h('div', { className: 'text-sm font-black text-[#FFD48A] mt-0.5' }, cameraLabel),
              ),
            ),
            h(
              'div',
              { className: 'flex flex-col gap-2.5' },
              h(
                'button',
                {
                  type: 'button',
                  onClick: (e) => {
                    e.currentTarget.blur();
                    onResume();
                  },
                  className: 'w-full py-2.5 rounded-xl font-black uppercase tracking-widest text-sm cursor-pointer',
                  style: { backgroundColor: '#D91E18', color: '#FFF8EB' },
                },
                'Resume Driving',
              ),
              h(
                'button',
                {
                  type: 'button',
                  onClick: (e) => {
                    e.currentTarget.blur();
                    onResetCar();
                    onResume();
                  },
                  className:
                    'w-full py-2.5 rounded-xl font-bold uppercase tracking-wider text-xs border border-[#7A5B47] bg-[#36251E] hover:bg-[#493329] text-[#FDF4E3] cursor-pointer',
                },
                'Reset to Route 66 [R]',
              ),
              h(
                'button',
                {
                  type: 'button',
                  onClick: (e) => {
                    e.currentTarget.blur();
                    onResume();
                    if (!artPanelOpen) onToggleArtPanel();
                  },
                  className:
                    'w-full py-2.5 rounded-xl font-bold uppercase tracking-wider text-xs border border-[#7A5B47] bg-[#2D1F19] hover:bg-[#3F2C24] text-[#FFD48A] cursor-pointer',
                },
                'Open Art Director Panel [F2]',
              ),
            ),
          ),
        )
      : null,
  );
}
