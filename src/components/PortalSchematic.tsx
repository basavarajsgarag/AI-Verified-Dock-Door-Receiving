import React from 'react';
import { PassageInference } from '../engine/verificationEngine';
import {
  ApiConnectionStatus,
  IrSensorEvent,
  OperatingMode,
  RfidReadEvent,
} from '../types/receiving';

interface PortalIllustrationProps {
  compact?: boolean;
  passage?: PassageInference;
  irEvents?: IrSensorEvent[];
  recentReads?: RfidReadEvent[];
}

/**
 * Clean vector architectural illustration of the UHF RFID dock-door portal
 * with a wooden pallet and stacked cartons, styled to match the reference
 * enterprise receiving portal aesthetic.
 */
export const DockPortalIllustration: React.FC<PortalIllustrationProps> = ({
  compact = false,
  passage,
  irEvents = [],
  recentReads = [],
}) => {
  const latestIr1 = [...irEvents].reverse().find((e) => e.sensorId === 'IR-1');
  const latestIr2 = [...irEvents].reverse().find((e) => e.sensorId === 'IR-2');

  const antCounts: Record<1 | 2 | 3 | 4, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  for (const r of recentReads) {
    antCounts[r.antenna] = (antCounts[r.antenna] || 0) + r.readCount;
  }

  return (
    <svg
      viewBox="0 0 460 220"
      className={`w-full h-auto ${compact ? 'max-h-44' : 'max-h-60'}`}
      role="img"
      aria-label="RFID dock-door portal gantry with stacked pallet cartons and optical break-beam sensors"
    >
      <defs>
        <linearGradient id="portalMetal" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#E2E8F0" />
          <stop offset="50%" stopColor="#CBD5E1" />
          <stop offset="100%" stopColor="#94A3B8" />
        </linearGradient>
        <linearGradient id="floorGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#F8FAFC" stopOpacity="0" />
          <stop offset="100%" stopColor="#E2E8F0" stopOpacity="0.6" />
        </linearGradient>
        <linearGradient id="cartonFront" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#E5C097" />
          <stop offset="100%" stopColor="#D4A373" />
        </linearGradient>
        <linearGradient id="cartonSide" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#C89362" />
          <stop offset="100%" stopColor="#B57E4C" />
        </linearGradient>
      </defs>

      {/* Soft floor reflection */}
      <ellipse cx="230" cy="196" rx="185" ry="18" fill="url(#floorGrad)" />

      {/* Back Dock Door Bay */}
      <rect
        x="110"
        y="30"
        width="240"
        height="156"
        rx="4"
        fill="#F1F5F9"
        stroke="#CBD5E1"
        strokeWidth="1.5"
      />
      {/* Roll-up door slats */}
      {[48, 66, 84, 102, 120, 138, 156].map((y) => (
        <line
          key={y}
          x1="114"
          y1={y}
          x2="346"
          y2={y}
          stroke="#E2E8F0"
          strokeWidth="1"
        />
      ))}

      {/* RFID Gantry Arch Frame */}
      <rect
        x="96"
        y="18"
        width="268"
        height="18"
        rx="4"
        fill="url(#portalMetal)"
        stroke="#94A3B8"
        strokeWidth="1"
      />
      {/* Left Upright */}
      <rect
        x="96"
        y="24"
        width="22"
        height="168"
        rx="3"
        fill="url(#portalMetal)"
        stroke="#94A3B8"
        strokeWidth="1"
      />
      {/* Right Upright */}
      <rect
        x="342"
        y="24"
        width="22"
        height="168"
        rx="3"
        fill="url(#portalMetal)"
        stroke="#94A3B8"
        strokeWidth="1"
      />

      {/* Base Feet */}
      <rect x="88" y="186" width="38" height="8" rx="2" fill="#475569" />
      <rect x="334" y="186" width="38" height="8" rx="2" fill="#475569" />

      {/* UHF Antenna Panels (Primary Orange / Amber Industrial Accents) */}
      <rect
        x="100"
        y="52"
        width="14"
        height="48"
        rx="2"
        fill="#FF5A1F"
      />
      <rect
        x="346"
        y="52"
        width="14"
        height="48"
        rx="2"
        fill="#FF5A1F"
      />
      <rect
        x="196"
        y="21"
        width="68"
        height="12"
        rx="2"
        fill="#5141A8"
      />
      {/* Yellow safety bumper strips */}
      <rect x="98" y="138" width="18" height="38" rx="2" fill="#F2A900" />
      <rect x="344" y="138" width="18" height="38" rx="2" fill="#F2A900" />

      {/* RF Signal Waves */}
      <g fill="none" stroke="#FF5A1F" strokeLinecap="round">
        <path d="M 212 56 Q 230 44 248 56" strokeWidth="2.5" opacity="0.9" />
        <path d="M 204 64 Q 230 48 256 64" strokeWidth="2" opacity="0.65" />
        <path d="M 196 72 Q 230 52 264 72" strokeWidth="1.5" opacity="0.4" />
      </g>

      {/* IR Optical Break-Beams */}
      <line
        x1="122"
        y1="158"
        x2="338"
        y2="158"
        stroke={latestIr1?.state === 'Interrupted' ? '#E5484D' : '#5141A8'}
        strokeWidth="1.5"
        strokeDasharray={latestIr1?.state === 'Interrupted' ? 'none' : '4 3'}
        opacity="0.7"
      />

      {/* Wooden Pallet */}
      <g transform="translate(162, 166)">
        <rect x="0" y="10" width="136" height="8" rx="1" fill="#C69C6D" stroke="#9C7144" strokeWidth="1" />
        <rect x="8" y="18" width="16" height="8" fill="#A67B51" />
        <rect x="60" y="18" width="16" height="8" fill="#A67B51" />
        <rect x="112" y="18" width="16" height="8" fill="#A67B51" />
        <rect x="0" y="25" width="136" height="5" rx="1" fill="#B5895A" />
      </g>

      {/* Stacked Cartons on Pallet */}
      <g>
        {/* Bottom Row */}
        <rect x="168" y="132" width="40" height="44" rx="2" fill="url(#cartonFront)" stroke="#B57E4C" strokeWidth="1" />
        <rect x="210" y="132" width="40" height="44" rx="2" fill="url(#cartonFront)" stroke="#B57E4C" strokeWidth="1" />
        <rect x="252" y="132" width="40" height="44" rx="2" fill="url(#cartonSide)" stroke="#9C6A3B" strokeWidth="1" />

        {/* Top Row */}
        <rect x="174" y="92" width="44" height="40" rx="2" fill="url(#cartonFront)" stroke="#B57E4C" strokeWidth="1" />
        <rect x="220" y="92" width="46" height="40" rx="2" fill="url(#cartonFront)" stroke="#B57E4C" strokeWidth="1" />

        {/* Packing tape & RFID label marks */}
        <rect x="184" y="102" width="16" height="9" rx="1" fill="#FFFFFF" opacity="0.88" />
        <rect x="230" y="102" width="16" height="9" rx="1" fill="#FFFFFF" opacity="0.88" />
        <rect x="178" y="142" width="16" height="9" rx="1" fill="#FFFFFF" opacity="0.88" />
        <rect x="220" y="142" width="16" height="9" rx="1" fill="#FFFFFF" opacity="0.88" />
        <rect x="262" y="142" width="14" height="9" rx="1" fill="#FFFFFF" opacity="0.75" />
      </g>

      {/* Optional live telemetry callouts when not compact */}
      {!compact && passage && (
        <g>
          <rect x="14" y="54" width="68" height="24" rx="5" fill="#FFFFFF" stroke="#EBECEF" />
          <text x="48" y="69" fontSize="9.5" textAnchor="middle" fontWeight="600" fill="#5141A8">
            ANT-1 ({antCounts[1]})
          </text>

          <rect x="378" y="54" width="68" height="24" rx="5" fill="#FFFFFF" stroke="#EBECEF" />
          <text x="412" y="69" fontSize="9.5" textAnchor="middle" fontWeight="600" fill="#5141A8">
            ANT-2 ({antCounts[2]})
          </text>

          <rect x="14" y="144" width="68" height="24" rx="5" fill="#FFFFFF" stroke={latestIr1?.state === 'Interrupted' ? '#F8C4C6' : '#EBECEF'} />
          <text x="48" y="159" fontSize="9.5" textAnchor="middle" fontWeight="600" fill={latestIr1?.state === 'Interrupted' ? '#B92D32' : '#252525'}>
            IR-1 {latestIr1?.state === 'Interrupted' ? 'TRIG' : 'CLR'}
          </text>

          <rect x="378" y="144" width="68" height="24" rx="5" fill="#FFFFFF" stroke={latestIr2?.state === 'Interrupted' ? '#F8C4C6' : '#EBECEF'} />
          <text x="412" y="159" fontSize="9.5" textAnchor="middle" fontWeight="600" fill={latestIr2?.state === 'Interrupted' ? '#B92D32' : '#252525'}>
            IR-2 {latestIr2?.state === 'Interrupted' ? 'TRIG' : 'CLR'}
          </text>
        </g>
      )}
    </svg>
  );
};

interface PortalSchematicProps {
  passage: PassageInference;
  irEvents: IrSensorEvent[];
  recentReads: RfidReadEvent[];
  stackLight: 'Green' | 'Amber' | 'Red';
  connectionStatus?: ApiConnectionStatus;
  operatingMode?: OperatingMode;
  systemHealthLabel?: string;
}

export const PortalSchematic: React.FC<PortalSchematicProps> = ({
  passage,
  irEvents,
  recentReads,
  stackLight,
  connectionStatus,
  operatingMode = 'live',
  systemHealthLabel,
}) => {
  const stackColor =
    stackLight === 'Green'
      ? '#16B86A'
      : stackLight === 'Red'
      ? '#E5484D'
      : '#F2A900';

  const isApiFault =
    operatingMode !== 'demo' && connectionStatus?.state === 'error';

  const statusText =
    systemHealthLabel ||
    (isApiFault
      ? 'API Disconnected / Fault'
      : operatingMode === 'demo'
      ? 'Demo / Local Mode'
      : stackLight === 'Green'
      ? 'Online'
      : 'Attention');

  return (
    <div className="bg-white border border-[#EBECEF] rounded-2xl p-5 shadow-[0_1px_2px_rgba(16,24,40,0.03)]">
      <div className="flex items-center justify-between gap-4 mb-3">
        <div>
          <h3 className="text-sm font-semibold text-[#252525]">
            Dock Door 04 Portal Geometry & Gate Schematic
          </h3>
          <p className="text-xs text-[#777777]">
            4-antenna UHF arch · Inferred Direction:{' '}
            <span className="font-semibold text-[#252525]">{passage.direction}</span>
            {isApiFault && (
              <span className="text-[#B92D32] font-semibold">
                {' '}
                · Live API Disconnected
              </span>
            )}
          </p>
        </div>
        <div
          className={`flex items-center gap-2 text-xs font-medium whitespace-nowrap shrink-0 ${
            stackLight === 'Red'
              ? 'text-[#B92D32]'
              : stackLight === 'Amber'
              ? 'text-[#A86A00]'
              : 'text-[#0E834B]'
          }`}
        >
          <span
            className="inline-block w-2.5 h-2.5 rounded-sm"
            style={{ backgroundColor: stackColor }}
            aria-hidden="true"
          />
          <span>
            Stack Light: {stackLight} ({statusText})
          </span>
        </div>
      </div>

      <div className="w-full rounded-xl bg-[#F7F7F9] border border-[#EBECEF] p-2">
        <DockPortalIllustration
          passage={passage}
          irEvents={irEvents}
          recentReads={recentReads}
        />
      </div>
    </div>
  );
};
