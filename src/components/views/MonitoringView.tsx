import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Radio,
  ShieldAlert,
  Sliders,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useReceiving } from '../../context/ReceivingContext';
import { AlertRuleConfig } from '../../types/receiving';
import {
  ConfirmationCheckmark,
  KpiMetricCard,
  ModuleOnboardingCard,
  SystemStatusBadge,
} from '../ui/CommonPrimitives';
import { formatUtcTime } from '../ui/StatusText';

export const MonitoringView: React.FC = () => {
  const { canPerform } = useAuth();
  const {
    systemHealth,
    sensorDrift,
    overrides,
    alerts,
    acknowledgeAlert,
    clearAcknowledgedAlerts,
    alertRules,
    updateAlertRules,
    visitedModules,
    markModuleVisited,
    setActiveNav,
  } = useReceiving();

  const canConfigure = canPerform('configure_alert_rules');
  const [ruleDraft, setRuleDraft] = useState<AlertRuleConfig>(alertRules);
  const [savedRules, setSavedRules] = useState(false);
  const [alertFilter, setAlertFilter] = useState<
    'all' | 'unacknowledged' | 'critical' | 'warning'
  >('all');
  const [showOnboarding, setShowOnboarding] = useState(
    !visitedModules.includes('monitoring')
  );

  useEffect(() => {
    markModuleVisited('monitoring');
  }, [markModuleVisited]);

  useEffect(() => {
    setRuleDraft(alertRules);
  }, [alertRules]);

  const handleSaveRules = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canConfigure) return;
    updateAlertRules(ruleDraft);
    setSavedRules(true);
    window.setTimeout(() => setSavedRules(false), 2600);
  };

  const filteredAlerts = alerts.filter((a) => {
    if (alertFilter === 'unacknowledged') return !a.acknowledged;
    if (alertFilter === 'critical') return a.severity === 'Critical';
    if (alertFilter === 'warning') return a.severity !== 'Critical';
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-xl font-bold text-[#0F172A] tracking-tight">
              System Monitoring, Drift &amp; Overrides
            </h2>
            <SystemStatusBadge
              status={systemHealth.operationalStatus}
              detailLabel={systemHealth.statusLabel}
            />
          </div>
          <p className="text-xs text-[#475569] mt-1">
            Tracks operator override records, UHF RSSI signal drift, AI abstention drift, and configurable threshold alerts.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setActiveNav('settings')}
          className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-[#D6E3F3] bg-white text-xs font-medium text-[#0F172A] hover:bg-[#EFF5FC] cursor-pointer whitespace-nowrap self-start sm:self-auto"
        >
          ← Back to Settings
        </button>
      </div>

      {showOnboarding && (
        <ModuleOnboardingCard
          title="Operational Reliability & Override Monitoring"
          description="Monitor hardware telemetry health, signal drift, AI validation checks, and human-in-the-loop overrides in real time."
          onDismiss={() => setShowOnboarding(false)}
          steps={[
            'Event Notifications trigger automatically on API disconnect, reverse IR passage, RSSI drift, or AI abstentions.',
            'Signal Drift compares the latest RFID read window against the earlier baseline window.',
            'Operator Override Audit logs every manual approval/rejection with original recommendation, reason, timestamp, and final outcome.',
          ]}
        />
      )}

      {/* Monitoring Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiMetricCard
          surface="solid"
          accentTone="orange"
          icon={Activity}
          label="UHF Mean RSSI Drift"
          available={sensorDrift.hasDriftBaseline && sensorDrift.rssiDriftDbm !== null}
          value={
            sensorDrift.rssiDriftDbm !== null
              ? `${sensorDrift.rssiDriftDbm > 0 ? '+' : ''}${sensorDrift.rssiDriftDbm} dBm`
              : undefined
          }
          subtext={`Recent ${sensorDrift.recentMeanRssiDbm} dBm vs Baseline ${sensorDrift.baselineMeanRssiDbm} dBm (${sensorDrift.rssiDriftStatus})`}
          unavailableReason={
            sensorDrift.hasRfidData
              ? `Need at least 4 RFID events to compute baseline drift (${sensorDrift.sampleCount}/4 observed).`
              : 'Waiting for live RFID telemetry events.'
          }
          valueColorClass={
            sensorDrift.rssiDriftStatus === 'Critical Drift'
              ? 'text-[#B92D32]'
              : sensorDrift.rssiDriftStatus === 'Drift Warning'
              ? 'text-[#855800]'
              : 'text-[#0E834B]'
          }
        />
        <KpiMetricCard
          surface="solid"
          accentTone="blue"
          icon={Radio}
          label="Dominant Antenna Concentration"
          available={sensorDrift.dominantAntennaSharePct !== null}
          value={
            sensorDrift.dominantAntennaSharePct !== null
              ? `${sensorDrift.dominantAntennaSharePct}%`
              : undefined
          }
          subtext={`ANT1:${sensorDrift.antennaCounts[1]} · ANT2:${sensorDrift.antennaCounts[2]} · ANT3:${sensorDrift.antennaCounts[3]} · ANT4:${sensorDrift.antennaCounts[4]}`}
          unavailableReason="No UHF antenna read counts observed in the current session."
        />
        <KpiMetricCard
          surface="solid"
          accentTone="purple"
          icon={Sparkles}
          label="AI Mean Calibrated Confidence"
          available={sensorDrift.aiMeanConfidencePct !== null}
          value={
            sensorDrift.aiMeanConfidencePct !== null
              ? `${sensorDrift.aiMeanConfidencePct}%`
              : undefined
          }
          subtext={`Abstention Rate: ${sensorDrift.aiAbstentionRatePct ?? 0}% across ${sensorDrift.aiInspectionCount} image(s)`}
          unavailableReason="Run at least one AI visual inspection to track confidence and abstention drift."
        />
        <KpiMetricCard
          surface="solid"
          accentTone="green"
          icon={ClipboardCheck}
          label="Logged Operator Overrides"
          available={true}
          value={overrides.length}
          subtext={`${alerts.filter((a) => !a.acknowledged).length} unacknowledged alert(s) · ${sensorDrift.incompleteIrSequences} incomplete IR gate(s)`}
        />
      </div>

      {/* Active Event Notifications */}
      <section className="surface-solid rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#D6E3F3] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#0B398C]" aria-hidden="true" />
            <h3 className="text-sm font-bold text-[#0F172A]">
              Event Notifications ({filteredAlerts.length})
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 p-1 rounded-full bg-[#EFF5FC] border border-[#D6E3F3]">
              {(
                [
                  { id: 'all', label: `All (${alerts.length})` },
                  {
                    id: 'unacknowledged',
                    label: `Active (${alerts.filter((a) => !a.acknowledged).length})`,
                  },
                  {
                    id: 'critical',
                    label: `Critical (${alerts.filter((a) => a.severity === 'Critical').length})`,
                  },
                  {
                    id: 'warning',
                    label: `Warning (${alerts.filter((a) => a.severity !== 'Critical').length})`,
                  },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setAlertFilter(pill.id)}
                  className={`px-3 py-1 rounded-full text-[13px] font-semibold cursor-pointer transition-colors ${
                    alertFilter === pill.id
                      ? 'bg-[#0B398C] text-white'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
            {alerts.some((a) => a.acknowledged) && (
              <button
                type="button"
                onClick={clearAcknowledgedAlerts}
                className="min-h-[34px] px-3 py-1 rounded-full border border-[#D6E3F3] bg-white text-xs font-semibold text-[#475569] hover:text-[#0F172A] hover:bg-[#EFF5FC] cursor-pointer"
              >
                Reset Acknowledgments
              </button>
            )}
          </div>
        </div>
        <div className="p-4 space-y-2.5">
          {filteredAlerts.length === 0 ? (
            <div className="flex items-center gap-2 text-xs text-[#475569] py-3 px-2">
              <CheckCircle2 className="w-4 h-4 text-[#16B86A] shrink-0" aria-hidden="true" />
              <span>
                {alerts.length === 0
                  ? 'No threshold alerts currently triggered under active monitoring conditions.'
                  : 'No notifications match the selected filter.'}
              </span>
            </div>
          ) : (
            filteredAlerts.map((alert) => (
              <div
                key={alert.id}
                role="status"
                className={`rounded-xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs ${
                  alert.acknowledged
                    ? 'bg-[#EFF5FC] border-[#D6E3F3] text-[#475569]'
                    : alert.severity === 'Critical'
                    ? 'bg-[#FDECEC] border-[#F8C4C6] text-[#B92D32]'
                    : 'bg-[#FEF7E6] border-[#FBE2A8] text-[#855800]'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  {alert.acknowledged ? (
                    <CheckCircle2 className="w-4 h-4 text-[#16B86A] shrink-0 mt-0.5" aria-hidden="true" />
                  ) : alert.severity === 'Critical' ? (
                    <ShieldAlert className="w-4 h-4 text-[#E5484D] shrink-0 mt-0.5" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-[#F2A900] shrink-0 mt-0.5" aria-hidden="true" />
                  )}
                  <div className="min-w-0">
                    <div className="font-bold flex flex-wrap items-center gap-1.5">
                      <span>[{alert.severity}]</span>
                      <span>{alert.title}</span>
                      <span className="font-mono font-normal text-[13px] opacity-80">
                        · {alert.category}
                      </span>
                    </div>
                    <p className="mt-0.5 leading-relaxed">{alert.message}</p>
                    {(alert.metricValue || alert.thresholdValue) && (
                      <div className="mt-1 font-mono tabular-nums text-[13px] opacity-85">
                        Observed: {alert.metricValue} · Trigger: {alert.thresholdValue} ·{' '}
                        {formatUtcTime(alert.triggeredAt)}
                      </div>
                    )}
                  </div>
                </div>
                {!alert.acknowledged ? (
                  <button
                    type="button"
                    onClick={() => acknowledgeAlert(alert.id)}
                    className="min-h-[44px] sm:min-h-[36px] inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#D6E3F3] bg-white text-[#0F172A] font-semibold hover:bg-[#EFF5FC] cursor-pointer shrink-0"
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Acknowledge</span>
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#475569] shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#16B86A]" aria-hidden="true" />
                    <span>Acknowledged</span>
                  </span>
                )}
              </div>
            ))
          )}
        </div>
      </section>

      {/* Operator Overrides Audit Log */}
      <section className="surface-solid rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#D6E3F3] flex items-center gap-2">
          <ClipboardCheck className="w-4 h-4 text-[#1D56B8]" aria-hidden="true" />
          <h3 className="text-sm font-bold text-[#0F172A]">
            Operator Override Audit Log ({overrides.length})
          </h3>
        </div>
        {overrides.length === 0 ? (
          <div className="p-6 text-xs text-[#475569]">
            No operator overrides or disposition decisions have been logged yet. Overrides submitted from Operator Inspection or AI Visual Verification appear here with original recommendations and final outcomes.
          </div>
        ) : (
          <>
            {/* Mobile Stacked Cards */}
            <div className="md:hidden divide-y divide-[#D6E3F3]">
              {overrides.map((ovr) => (
                <div key={ovr.id} className="p-4 space-y-2 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono font-bold text-[#0F172A]">{ovr.targetRef}</div>
                      <div className="text-[13px] text-[#475569]">
                        {ovr.sourceType} · {formatUtcTime(ovr.timestamp)}
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[12px] font-semibold shrink-0 ${
                        ovr.operatorDecision === 'Approved'
                          ? 'bg-[#EAF9F1] border-[#BCEAD3] text-[#0E834B]'
                          : 'bg-[#FDECEC] border-[#F8C4C6] text-[#B92D32]'
                      }`}
                    >
                      {ovr.operatorDecision === 'Approved' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#16B86A] shrink-0" aria-hidden="true" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-[#E5484D] shrink-0" aria-hidden="true" />
                      )}
                      <span>{ovr.operatorDecision}</span>
                    </span>
                  </div>
                  <div className="text-[#475569]">
                    <span className="font-semibold text-[#0F172A]">Original:</span> {ovr.originalRecommendation}
                  </div>
                  <div className="text-[#475569]">
                    <span className="font-semibold text-[#0F172A]">Reason:</span> {ovr.overrideReason}
                  </div>
                  <div className="flex items-center justify-between text-[13px] pt-1 border-t border-[#D6E3F3]">
                    <span className="font-semibold text-[#0F172A]">{ovr.finalOutcome}</span>
                    <span className="text-[#475569]">By {ovr.operatorName}</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#EFF5FC] text-[#475569] border-b border-[#D6E3F3]">
                  <tr>
                    <th className="py-2.5 px-5 font-semibold">Timestamp</th>
                    <th className="py-2.5 px-4 font-semibold">Source</th>
                    <th className="py-2.5 px-4 font-semibold">Target</th>
                    <th className="py-2.5 px-4 font-semibold">Original Recommendation</th>
                    <th className="py-2.5 px-4 font-semibold">Operator Decision</th>
                    <th className="py-2.5 px-4 font-semibold">Override Reason</th>
                    <th className="py-2.5 px-5 font-semibold">Final Outcome</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D6E3F3]">
                  {overrides.map((ovr) => (
                    <tr key={ovr.id} className="align-top hover:bg-[#EFF5FC]/70">
                      <td className="py-2.5 px-5 font-mono tabular-nums text-[#475569] whitespace-nowrap">
                        {formatUtcTime(ovr.timestamp)}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap font-semibold text-[#0F172A]">
                        {ovr.sourceType}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[#0F172A] whitespace-nowrap">
                        {ovr.targetRef}
                      </td>
                      <td className="py-2.5 px-4 text-[#475569]">
                        {ovr.originalRecommendation}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[12px] font-semibold ${
                            ovr.operatorDecision === 'Approved'
                              ? 'bg-[#EAF9F1] border-[#BCEAD3] text-[#0E834B]'
                              : 'bg-[#FDECEC] border-[#F8C4C6] text-[#B92D32]'
                          }`}
                        >
                          {ovr.operatorDecision === 'Approved' ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#16B86A] shrink-0" aria-hidden="true" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5 text-[#E5484D] shrink-0" aria-hidden="true" />
                          )}
                          <span>{ovr.operatorDecision}</span>
                        </span>
                        <div className="text-[13px] text-[#475569] mt-1">
                          {ovr.operatorName}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-[#475569]">{ovr.overrideReason}</td>
                      <td className="py-2.5 px-5 font-semibold text-[#0F172A]">
                        {ovr.finalOutcome}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* Configurable Alert Trigger Conditions */}
      <section className="surface-solid rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2 border-b border-[#D6E3F3] pb-3">
          <div className="flex items-center gap-2.5">
            <Sliders className="w-4 h-4 text-[#0B398C] shrink-0" aria-hidden="true" />
            <div>
              <h3 className="text-sm font-bold text-[#0F172A]">
                Alert Triggering Conditions &amp; Drift Thresholds
              </h3>
              <p className="text-xs text-[#475569]">
                {canConfigure
                  ? 'Adjust when automated notifications fire across signal drift, AI abstention, and override rate.'
                  : 'Read-only view for Operators. Contact a Manager or Admin to modify alert rules.'}
              </p>
            </div>
          </div>
          {savedRules && <ConfirmationCheckmark label="Alert Rules Saved" />}
        </div>

        <form
          onSubmit={handleSaveRules}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs"
        >
          <div>
            <label
              htmlFor="rule-rssi-drift"
              className="block font-semibold text-[#0F172A] mb-1.5"
            >
              RSSI Drift Alert (dBm drop)
            </label>
            <input
              id="rule-rssi-drift"
              type="number"
              min={2}
              max={25}
              disabled={!canConfigure}
              value={ruleDraft.rssiDriftThresholdDbm}
              onChange={(e) =>
                setRuleDraft({
                  ...ruleDraft,
                  rssiDriftThresholdDbm: Number(e.target.value) || 8,
                })
              }
              className="w-full min-h-[44px] sm:min-h-[40px] rounded-xl border border-[#D6E3F3] bg-white px-3 py-2 font-mono tabular-nums text-[#0F172A] disabled:bg-[#EFF5FC] focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
            />
          </div>

          <div>
            <label
              htmlFor="rule-weak-rssi"
              className="block font-semibold text-[#0F172A] mb-1.5"
            >
              Weak Mean RSSI Floor (dBm)
            </label>
            <input
              id="rule-weak-rssi"
              type="number"
              min={-95}
              max={-40}
              disabled={!canConfigure}
              value={ruleDraft.weakRssiMeanThresholdDbm}
              onChange={(e) =>
                setRuleDraft({
                  ...ruleDraft,
                  weakRssiMeanThresholdDbm: Number(e.target.value) || -68,
                })
              }
              className="w-full min-h-[44px] sm:min-h-[40px] rounded-xl border border-[#D6E3F3] bg-white px-3 py-2 font-mono tabular-nums text-[#0F172A] disabled:bg-[#EFF5FC] focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
            />
          </div>

          <div>
            <label
              htmlFor="rule-low-conf"
              className="block font-semibold text-[#0F172A] mb-1.5"
            >
              AI Confidence Alert Floor (%)
            </label>
            <input
              id="rule-low-conf"
              type="number"
              min={30}
              max={95}
              disabled={!canConfigure}
              value={ruleDraft.lowConfidenceAlertPct}
              onChange={(e) =>
                setRuleDraft({
                  ...ruleDraft,
                  lowConfidenceAlertPct: Number(e.target.value) || 60,
                })
              }
              className="w-full min-h-[44px] sm:min-h-[40px] rounded-xl border border-[#D6E3F3] bg-white px-3 py-2 font-mono tabular-nums text-[#0F172A] disabled:bg-[#EFF5FC] focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
            />
          </div>

          <div>
            <label
              htmlFor="rule-ovr-rate"
              className="block font-semibold text-[#0F172A] mb-1.5"
            >
              Override Rate Alert (%)
            </label>
            <input
              id="rule-ovr-rate"
              type="number"
              min={5}
              max={90}
              disabled={!canConfigure}
              value={ruleDraft.overrideRateAlertPct}
              onChange={(e) =>
                setRuleDraft({
                  ...ruleDraft,
                  overrideRateAlertPct: Number(e.target.value) || 25,
                })
              }
              className="w-full min-h-[44px] sm:min-h-[40px] rounded-xl border border-[#D6E3F3] bg-white px-3 py-2 font-mono tabular-nums text-[#0F172A] disabled:bg-[#EFF5FC] focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-4 flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-4 pt-1">
            <label className="inline-flex items-center gap-2 text-[#0F172A] min-h-[36px]">
              <input
                type="checkbox"
                disabled={!canConfigure}
                checked={ruleDraft.aiAbstentionAlertEnabled}
                onChange={(e) =>
                  setRuleDraft({
                    ...ruleDraft,
                    aiAbstentionAlertEnabled: e.target.checked,
                  })
                }
                className="w-4 h-4 rounded border-[#D6E3F3] text-[#0B398C] focus:ring-[#1D56B8]"
              />
              <span>Notify on AI Abstention / Needs Check</span>
            </label>
            <label className="inline-flex items-center gap-2 text-[#0F172A] min-h-[36px]">
              <input
                type="checkbox"
                disabled={!canConfigure}
                checked={ruleDraft.apiDisconnectAlertEnabled}
                onChange={(e) =>
                  setRuleDraft({
                    ...ruleDraft,
                    apiDisconnectAlertEnabled: e.target.checked,
                  })
                }
                className="w-4 h-4 rounded border-[#D6E3F3] text-[#0B398C] focus:ring-[#1D56B8]"
              />
              <span>Notify on Live API Disconnect</span>
            </label>
            <label className="inline-flex items-center gap-2 text-[#0F172A] min-h-[36px]">
              <input
                type="checkbox"
                disabled={!canConfigure}
                checked={ruleDraft.reversePassageAlertEnabled}
                onChange={(e) =>
                  setRuleDraft({
                    ...ruleDraft,
                    reversePassageAlertEnabled: e.target.checked,
                  })
                }
                className="w-4 h-4 rounded border-[#D6E3F3] text-[#0B398C] focus:ring-[#1D56B8]"
              />
              <span>Notify on Reverse Optical Gate Passage</span>
            </label>

            {canConfigure && (
              <button
                type="submit"
                className="sm:ml-auto min-h-[44px] sm:min-h-[38px] px-5 py-2 rounded-full bg-[#0B398C] text-white font-semibold hover:bg-[#082C6E] cursor-pointer transition-colors"
              >
                Save Alert Rules
              </button>
            )}
          </div>
        </form>
      </section>
    </div>
  );
};
