import React, { useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Database,
  HardDrive,
  Radio,
  RotateCcw,
  Save,
} from 'lucide-react';
import { useReceiving } from '../../context/ReceivingContext';
import { VerificationSettings } from '../../types/receiving';

export const SettingsView: React.FC = () => {
  const { settings, updateSettings, resetDemoData, readerAdapter, wmsAdapter } =
    useReceiving();

  const [activeTab, setActiveTab] = useState<'general' | 'hardware' | 'demo'>('general');
  const [draft, setDraft] = useState<VerificationSettings>(settings);
  const [confirmReset, setConfirmReset] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings(draft);
  };

  const capabilities = readerAdapter.getCapabilities();

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Settings</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Configure rules-engine thresholds, inspect hardware adapter contracts, or reset local demo data.
        </p>
      </div>

      <div className="bg-white border border-slate-200/80 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden">
        {/* Horizontal Tab Bar matching Reference Bottom-Right */}
        <div className="px-6 pt-3 border-b border-slate-200 flex items-center gap-6 overflow-x-auto">
          {(
            [
              { id: 'general', label: 'General & Thresholds' },
              { id: 'hardware', label: 'Hardware Adapters' },
              { id: 'demo', label: 'Demo Data & Reset' },
            ] as const
          ).map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`pb-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'border-blue-600 text-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Panel Content */}
          <div className="lg:col-span-7">
            {activeTab === 'general' && (
              <form onSubmit={handleSave} className="space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1.5">
                      Dock Door Identifier
                    </label>
                    <input
                      type="text"
                      value={draft.dockDoorId}
                      onChange={(e) =>
                        setDraft({ ...draft, dockDoorId: e.target.value })
                      }
                      className="w-full px-3.5 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1.5">
                      Simulated Reader ID
                    </label>
                    <input
                      type="text"
                      value={draft.readerId}
                      onChange={(e) =>
                        setDraft({ ...draft, readerId: e.target.value })
                      }
                      className="w-full px-3.5 py-2 border border-slate-200 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1.5">
                      Deduplication Window (seconds)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={300}
                      value={draft.dedupWindowSeconds}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          dedupWindowSeconds: Number(e.target.value),
                        })
                      }
                      className="w-full px-3.5 py-2 border border-slate-200 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1.5">
                      Weak RSSI Threshold (dBm)
                    </label>
                    <input
                      type="number"
                      min={-95}
                      max={-40}
                      value={draft.weakRssiThresholdDbm}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          weakRssiThresholdDbm: Number(e.target.value),
                        })
                      }
                      className="w-full px-3.5 py-2 border border-slate-200 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1.5">
                      Minimum Read Count
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={draft.minReadCountThreshold}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          minReadCountThreshold: Number(e.target.value),
                        })
                      }
                      className="w-full px-3.5 py-2 border border-slate-200 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1.5">
                      Stationary Stray Persistence (s)
                    </label>
                    <input
                      type="number"
                      min={3}
                      max={120}
                      value={draft.stationaryPersistenceSeconds}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          stationaryPersistenceSeconds: Number(e.target.value),
                        })
                      }
                      className="w-full px-3.5 py-2 border border-slate-200 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Changes</span>
                  </button>
                </div>
              </form>
            )}

            {activeTab === 'hardware' && (
              <div className="space-y-3 text-xs">
                <div className="border border-slate-200 rounded-lg p-3.5 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <Radio className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
                    <div>
                      <div className="font-semibold text-slate-900">
                        UHF RFID Reader Adapter (`RfidReaderAdapter`)
                      </div>
                      <div className="text-slate-600 mt-0.5">
                        Active: <strong>{settings.hardwareMode.rfid}</strong> ({readerAdapter.readerId}) · Antennas: {capabilities.antennas.join(', ')}
                      </div>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-slate-500 whitespace-nowrap">
                    Future: LLRP
                  </span>
                </div>

                <div className="border border-slate-200 rounded-lg p-3.5 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <Cpu className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
                    <div>
                      <div className="font-semibold text-slate-900">
                        IR Optical Gate Adapter (`IrSensorAdapter`)
                      </div>
                      <div className="text-slate-600 mt-0.5">
                        Active: <strong>{settings.hardwareMode.sensors}</strong> · Dual Break-Beam (IR-1 / IR-2)
                      </div>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-slate-500 whitespace-nowrap">
                    Future: GPIO / Modbus
                  </span>
                </div>

                <div className="border border-slate-200 rounded-lg p-3.5 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <HardDrive className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
                    <div>
                      <div className="font-semibold text-slate-900">
                        Persistence Adapter (`PersistenceDatabaseAdapter`)
                      </div>
                      <div className="text-slate-600 mt-0.5">
                        Active: <strong>{settings.hardwareMode.database}</strong> (`aperture_dock_receiving_v1`)
                      </div>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-slate-500 whitespace-nowrap">
                    Future: REST / SQL
                  </span>
                </div>

                <div className="border border-slate-200 rounded-lg p-3.5 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <Database className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
                    <div>
                      <div className="font-semibold text-slate-900">
                        WMS Integration Adapter (`WmsIntegrationAdapter`)
                      </div>
                      <div className="text-slate-600 mt-0.5">
                        Active: <strong>{wmsAdapter.mode}</strong> · Isolated from production WMS
                      </div>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-slate-500 whitespace-nowrap">
                    Future: WMS API
                  </span>
                </div>
              </div>
            )}

            {activeTab === 'demo' && (
              <div className="space-y-4 text-xs">
                <p className="text-slate-600 leading-relaxed">
                  Resetting restores sample ASN-1001 (`EPC001`–`EPC005`), ASN-1002, and ASN-1003, clears operator inspection records, and resets simulated telemetry to the baseline Correct Shipment run.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    if (!confirmReset) {
                      setConfirmReset(true);
                      window.setTimeout(() => setConfirmReset(false), 4000);
                    } else {
                      resetDemoData();
                      setConfirmReset(false);
                    }
                  }}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border font-semibold cursor-pointer ${
                    confirmReset
                      ? 'bg-red-600 text-white border-red-600 hover:bg-red-700'
                      : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>
                    {confirmReset ? 'Click Again to Confirm Full Reset' : 'Reset Demo Data'}
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* Right Panel: System Ready (Simulated) Card matching Reference */}
          <div className="lg:col-span-5 bg-slate-100/70 border border-slate-200/80 rounded-xl p-6 flex flex-col items-center justify-center text-center min-h-[220px]">
            <div className="w-11 h-11 rounded-full bg-emerald-500 text-white flex items-center justify-center mb-3">
              <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
            </div>
            <h3 className="text-sm font-bold text-slate-900">
              Simulation Environment Ready
            </h3>
            <p className="text-xs text-slate-600 mt-1 max-w-xs leading-relaxed">
              Local persistence and rules-based verification are active. Simulated telemetry is isolated from production hardware and WMS APIs.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
