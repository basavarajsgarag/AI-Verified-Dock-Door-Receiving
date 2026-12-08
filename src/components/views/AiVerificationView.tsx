import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileJson,
  ImagePlus,
  Loader2,
  Maximize2,
  Printer,
  ScanSearch,
  ShieldAlert,
  Trash2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useReceiving } from '../../context/ReceivingContext';
import { AI_CONDITION_CLASSES } from '../../engine/aiCalibration';
import {
  AiConditionStatus,
  AiImageVerificationResult,
  ClassProbabilityMap,
  ConfidenceCategory,
  OperatorDecision,
} from '../../types/receiving';
import {
  ConfidenceBadge,
  KpiMetricCard,
  ModuleOnboardingCard,
} from '../ui/CommonPrimitives';
import { downloadTextFile, formatUtcTime } from '../ui/StatusText';

function buildReportMarkdown(result: AiImageVerificationResult): string {
  const lines = [
    `# AI Visual Receiving Inspection Report`,
    ``,
    `- **Generated At:** ${formatUtcTime(result.analyzedAt)}`,
    `- **Model:** ${result.model}`,
    `- **Dock Door:** ${result.dockDoor}`,
    `- **ASN Reference:** ${result.asnNumber || 'Unlinked'}`,
    `- **Image File:** ${result.fileName}`,
    `- **Condition Status:** ${result.conditionStatus}`,
    `- **Confidence Category:** ${result.confidenceCategory} (${result.calibratedConfidencePct}% calibrated / ${result.rawConfidencePct}% uncalibrated)`,
    `- **Calibration Source:** ${result.confidenceSource} (T = ${result.calibrationTemperature})`,
    `- **Abstention Triggered:** ${result.abstained ? `Yes — ${result.abstentionReason}` : 'No'}`,
    `- **Visible Cartons Estimated:** ${result.visibleCartonEstimate}`,
    `- **Pallet Wrap / Load Stability:** ${result.palletWrapStatus}`,
    ``,
    `## Executive Summary`,
    result.summary,
    ``,
    `## Decision Reasons & Supporting Evidence`,
    ...result.decisionReasons.map((r) => `- Reason: ${r}`),
    ...result.supportingEvidence.map((e) => `- Evidence: ${e}`),
    ``,
    `## Visible Labels & Identifiers`,
    ...(result.visibleIdentifiers.length > 0
      ? result.visibleIdentifiers.map((id) => `- \`${id}\``)
      : ['- None clearly legible in image']),
    ``,
    `## Inspection Findings`,
    ...(result.findings.length > 0
      ? result.findings.map(
          (f) =>
            `- **[${f.severity}] ${f.category}**: ${f.observation} _(Signal: ${f.supportingSignal})_`
        )
      : ['- No specific anomalies logged']),
    ``,
    `## Recommended Operator Actions`,
    ...(result.recommendedActions.length > 0
      ? result.recommendedActions.map((act, idx) => `${idx + 1}. ${act}`)
      : ['1. Proceed with standard dock-door verification workflow.']),
  ];
  return lines.join('\n');
}

function getConditionTone(status: AiConditionStatus): {
  text: string;
  bg: string;
  border: string;
} {
  if (status === 'Pass') {
    return {
      text: 'text-[#0E834B]',
      bg: 'bg-[#EAF9F1]',
      border: 'border-[#BCEAD3]',
    };
  }
  if (status === 'Damage / Exception Detected') {
    return {
      text: 'text-[#B92D32]',
      bg: 'bg-[#FDECEC]',
      border: 'border-[#F8C4C6]',
    };
  }
  if (status === 'Attention Required') {
    return {
      text: 'text-[#9A6B00]',
      bg: 'bg-[#FEF7E6]',
      border: 'border-[#FBE2A8]',
    };
  }
  return {
    text: 'text-[#252525]',
    bg: 'bg-[#F7F7F9]',
    border: 'border-[#EBECEF]',
  };
}

export const AiVerificationView: React.FC = () => {
  const { token, canPerform } = useAuth();
  const {
    activeAsn,
    settings,
    aiAnalyses,
    addAiAnalysis,
    clearAiAnalyses,
    recordAiOverride,
    visitedModules,
    markModuleVisited,
    setActiveNav,
  } = useReceiving();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string>('');
  const [imageFileName, setImageFileName] = useState<string>('');
  const [imageMimeType, setImageMimeType] = useState<string>('image/jpeg');
  const [imageSizeLabel, setImageSizeLabel] = useState<string>('');
  const [inspectionFocus, setInspectionFocus] = useState<string>('');
  const [zoomLevel, setZoomLevel] = useState<1 | 1.5 | 2>(1);
  const [zoomModalOpen, setZoomModalOpen] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeResultId, setActiveResultId] = useState<string | null>(
    aiAnalyses[0]?.id || null
  );

  const [overrideDecision, setOverrideDecision] =
    useState<OperatorDecision>('Approved');
  const [overrideReason, setOverrideReason] = useState<string>('');
  const [overrideOutcome, setOverrideOutcome] = useState<string>(
    'Physically inspected and cleared for WMS intake'
  );
  const [showOnboarding, setShowOnboarding] = useState<boolean>(
    !visitedModules.includes('ai-verification')
  );

  useEffect(() => {
    markModuleVisited('ai-verification');
  }, [markModuleVisited]);

  const activeResult: AiImageVerificationResult | undefined =
    aiAnalyses.find((r) => r.id === activeResultId) || aiAnalyses[0];

  const handleFileSelected = (file: File | undefined) => {
    if (!file) return;
    setErrorMessage(null);
    const allowed = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (!allowed.includes(file.type.toLowerCase())) {
      setErrorMessage('Unsupported file type. Please select a PNG, JPEG, or WebP image.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setErrorMessage('Image exceeds 10 MB size limit. Choose a smaller image.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      setImagePreviewUrl(dataUrl);
      setImageFileName(file.name);
      setImageMimeType(file.type || 'image/jpeg');
      setImageSizeLabel(`${Math.round(file.size / 1024)} KB`);
      setZoomLevel(1);
    };
    reader.readAsDataURL(file);
  };

  const handleRunAnalysis = async () => {
    if (!imagePreviewUrl) {
      setErrorMessage('Select or drop a pallet, carton, or shipping-label image first.');
      return;
    }
    if (!token) {
      setErrorMessage('Authentication session missing. Sign in again to run AI inspection.');
      return;
    }

    setAnalyzing(true);
    setErrorMessage(null);
    try {
      const response = await fetch('/api/ai-verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          imageBase64: imagePreviewUrl,
          mimeType: imageMimeType,
          fileName: imageFileName,
          asnNumber: activeAsn?.asnNumber || '',
          expectedCartonCount: activeAsn?.expectedCartonCount,
          dockDoor: settings.dockDoorId,
          inspectionFocus,
        }),
      });

      const payload = (await response.json()) as Record<string, unknown>;
      if (!response.ok) {
        throw new Error(
          typeof payload.error === 'string'
            ? payload.error
            : `Vision API returned HTTP ${response.status}`
        );
      }

      const conditionRaw = String(payload.conditionStatus || 'Attention Required');
      const conditionStatus: AiConditionStatus =
        conditionRaw === 'Pass' ||
        conditionRaw === 'Attention Required' ||
        conditionRaw === 'Damage / Exception Detected' ||
        conditionRaw === 'Unclear Image'
          ? conditionRaw
          : 'Attention Required';

      const catRaw = String(payload.confidenceCategory || 'Needs Check');
      const confidenceCategory: ConfidenceCategory =
        catRaw === 'High' || catRaw === 'Medium' || catRaw === 'Needs Check'
          ? catRaw
          : 'Needs Check';

      const rawProbs = (payload.classProbabilities || {}) as Partial<ClassProbabilityMap>;
      const classProbabilities: ClassProbabilityMap = {
        Pass: Number(rawProbs.Pass ?? 0),
        'Attention Required': Number(rawProbs['Attention Required'] ?? 0),
        'Damage / Exception Detected': Number(rawProbs['Damage / Exception Detected'] ?? 0),
        'Unclear Image': Number(rawProbs['Unclear Image'] ?? 0),
      };

      const findingsRaw = Array.isArray(payload.findings) ? payload.findings : [];
      const findings = findingsRaw
        .filter((f): f is Record<string, unknown> => Boolean(f && typeof f === 'object'))
        .map((f) => ({
          category: String(f.category || 'Observation'),
          observation: String(f.observation || ''),
          severity: (f.severity === 'Critical' || f.severity === 'Warning'
            ? f.severity
            : 'Info') as 'Info' | 'Warning' | 'Critical',
          supportingSignal: String(f.supportingSignal || 'Direct visual observation'),
        }));

      const rawPct = Math.max(
        0,
        Math.min(100, Number(payload.rawConfidencePct ?? 0))
      );
      const calPct = Math.max(
        0,
        Math.min(100, Number(payload.calibratedConfidencePct ?? payload.overallConfidencePct ?? 0))
      );

      const newResult: AiImageVerificationResult = {
        id: `ai-${Date.now()}`,
        fileName: imageFileName || 'uploaded-image',
        imagePreviewUrl,
        asnNumber: activeAsn?.asnNumber || '',
        dockDoor: settings.dockDoorId,
        model: String(payload.model || 'gemini-4-hydrogen'),
        analyzedAt: String(payload.analyzedAt || new Date().toISOString()),
        summary: String(payload.summary || 'Visual inspection completed.'),
        conditionStatus,
        rawConfidencePct: rawPct,
        calibratedConfidencePct: calPct,
        overallConfidencePct: calPct,
        confidenceCategory,
        confidenceSource:
          payload.confidenceSource === 'Token Logprobs (Temperature-Calibrated)'
            ? 'Token Logprobs (Temperature-Calibrated)'
            : 'Structured Logit Calibration',
        calibrationTemperature: Number(payload.calibrationTemperature ?? 1.0),
        classProbabilities,
        abstained: Boolean(payload.abstained),
        abstentionReason:
          typeof payload.abstentionReason === 'string'
            ? payload.abstentionReason
            : undefined,
        visibleCartonEstimate: Math.max(0, Number(payload.visibleCartonEstimate ?? 0)),
        palletWrapStatus: String(payload.palletWrapStatus || 'Not specified'),
        visibleIdentifiers: Array.isArray(payload.visibleIdentifiers)
          ? payload.visibleIdentifiers.map((x) => String(x))
          : [],
        supportingEvidence: Array.isArray(payload.supportingEvidence)
          ? payload.supportingEvidence.map((x) => String(x))
          : [],
        decisionReasons: Array.isArray(payload.decisionReasons)
          ? payload.decisionReasons.map((x) => String(x))
          : [],
        findings,
        recommendedActions: Array.isArray(payload.recommendedActions)
          ? payload.recommendedActions.map((x) => String(x))
          : [],
        telemetryMetrics:
          payload.telemetryMetrics && typeof payload.telemetryMetrics === 'object'
            ? (payload.telemetryMetrics as AiImageVerificationResult['telemetryMetrics'])
            : undefined,
      };

      addAiAnalysis(newResult);
      setActiveResultId(newResult.id);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to complete AI visual inspection.'
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleLogOverride = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeResult || !overrideReason.trim()) return;
    recordAiOverride(activeResult.id, {
      decision: overrideDecision,
      reason: overrideReason.trim(),
      finalOutcome: overrideOutcome.trim() || 'Operator disposition logged',
    });
    setOverrideReason('');
  };

  const clearSelectedImage = () => {
    setImagePreviewUrl('');
    setImageFileName('');
    setImageSizeLabel('');
    setZoomLevel(1);
    setErrorMessage(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const displayedPreviewUrl = imagePreviewUrl || activeResult?.imagePreviewUrl || '';
  const displayedFileName = imageFileName || activeResult?.fileName || 'Inspection image';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#252525]">
            AI Visual Inspection
          </h2>
          <p className="text-xs text-[#777777] mt-0.5">
            Multimodal vision inspection with temperature-scaled confidence calibration, abstention gating, and supporting evidence. Separate from deterministic RFID/ASN rules.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canPerform('view_model_performance') && (
            <button
              type="button"
              onClick={() => setActiveNav('model-performance')}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-full border border-[#DCD6FF] bg-[#F0EDFF] text-xs font-semibold text-[#5141A8] hover:bg-[#E4DFFF] cursor-pointer whitespace-nowrap transition-colors"
            >
              <span>Model Performance →</span>
            </button>
          )}
          {activeResult && (
            <>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    `ai-visual-inspection-${activeResult.asnNumber || activeResult.id}.md`,
                    buildReportMarkdown(activeResult),
                    'text/markdown;charset=utf-8'
                  )
                }
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-full border border-[#EBECEF] bg-white text-xs font-semibold text-[#252525] hover:bg-[#F7F7F9] cursor-pointer whitespace-nowrap transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-[#777777]" aria-hidden="true" />
                <span>Export .md</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const { imagePreviewUrl: _omit, ...exportPayload } = activeResult;
                  downloadTextFile(
                    `ai-visual-inspection-${activeResult.asnNumber || activeResult.id}.json`,
                    JSON.stringify(exportPayload, null, 2),
                    'application/json'
                  );
                }}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-full border border-[#EBECEF] bg-white text-xs font-semibold text-[#252525] hover:bg-[#F7F7F9] cursor-pointer whitespace-nowrap transition-colors"
              >
                <FileJson className="w-3.5 h-3.5 text-[#777777]" aria-hidden="true" />
                <span>Export JSON</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-full border border-[#EBECEF] bg-white text-xs font-semibold text-[#252525] hover:bg-[#F7F7F9] cursor-pointer whitespace-nowrap transition-colors"
              >
                <Printer className="w-3.5 h-3.5 text-[#777777]" aria-hidden="true" />
                <span>Print</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Priority 1: Image Preview with Zoom & Findings / Confidence / Abstention */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Image Preview & Upload */}
        <section className="xl:col-span-5 surface-solid rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#EBECEF] pb-3 gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#252525]">
                Inspection Image &amp; Zoom
              </h3>
              <p className="text-xs text-[#777777] mt-0.5">
                Upload pallet, carton, or label photo (PNG, JPEG, WebP)
              </p>
            </div>
            {imagePreviewUrl && (
              <button
                type="button"
                onClick={clearSelectedImage}
                className="min-h-[36px] px-2.5 text-xs font-medium text-[#777777] hover:text-[#252525] inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => handleFileSelected(e.target.files?.[0])}
            className="hidden"
          />

          {!displayedPreviewUrl ? (
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleFileSelected(e.dataTransfer.files?.[0]);
              }}
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-[#EBECEF] hover:border-[#FF5A1F] bg-[#F7F7F9] rounded-2xl p-8 text-center cursor-pointer transition-colors space-y-3"
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  fileInputRef.current?.click();
                }
              }}
            >
              <div className="w-11 h-11 rounded-xl bg-[#F0EDFF] text-[#5141A8] flex items-center justify-center mx-auto">
                <ImagePlus className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <div className="text-xs font-semibold text-[#252525]">
                  Click to upload or drag &amp; drop an inspection photo
                </div>
                <p className="text-[11px] text-[#777777] mt-1">
                  Supports PNG, JPEG, WebP up to 10 MB
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="relative rounded-2xl overflow-auto border border-[#EBECEF] bg-[#F7F7F9] max-h-80">
                <img
                  src={displayedPreviewUrl}
                  alt={`Preview of ${displayedFileName}`}
                  style={{
                    transform: `scale(${zoomLevel})`,
                    transformOrigin: 'top left',
                  }}
                  className="w-full max-h-72 object-contain mx-auto transition-transform duration-150"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="inline-flex items-center gap-1 p-1 bg-[#F7F7F9] border border-[#EBECEF] rounded-full">
                  {([1, 1.5, 2] as const).map((z) => (
                    <button
                      key={z}
                      type="button"
                      onClick={() => setZoomLevel(z)}
                      aria-pressed={zoomLevel === z}
                      className={`min-h-[34px] px-2.5 rounded-full text-[11px] font-mono font-semibold cursor-pointer ${
                        zoomLevel === z
                          ? 'bg-[#FF5A1F] text-white shadow-2xs'
                          : 'text-[#777777] hover:text-[#252525]'
                      }`}
                    >
                      {z}x
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setZoomModalOpen(true)}
                    className="min-h-[34px] px-2.5 rounded-full text-[11px] font-semibold text-[#252525] hover:bg-white inline-flex items-center gap-1 cursor-pointer"
                    aria-label="Open enlarged image preview"
                  >
                    <Maximize2 className="w-3 h-3" aria-hidden="true" />
                    <span>Expand</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  {imageSizeLabel && (
                    <span className="font-mono text-[#777777]">{imageSizeLabel}</span>
                  )}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[36px] px-2.5 text-[#FF5A1F] hover:text-[#E54B12] font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Upload Photo</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="space-y-3 pt-2 border-t border-[#EBECEF] text-xs">
            <div className="grid grid-cols-2 gap-3 bg-[#F7F7F9] border border-[#EBECEF] rounded-xl p-3">
              <div>
                <div className="text-[#777777]">Linked ASN</div>
                <div className="font-mono font-semibold text-[#252525] mt-0.5">
                  {activeAsn?.asnNumber || 'None selected'}
                </div>
              </div>
              <div>
                <div className="text-[#777777]">Dock Door</div>
                <div className="font-semibold text-[#252525] mt-0.5">
                  {settings.dockDoorId}
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="ai-inspection-focus"
                className="block font-semibold text-[#252525] mb-1.5"
              >
                Inspection Focus (Optional)
              </label>
              <input
                id="ai-inspection-focus"
                type="text"
                value={inspectionFocus}
                onChange={(e) => setInspectionFocus(e.target.value)}
                placeholder="e.g., Check corner crush damage, pallet wrap, or shipping label"
                className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 border border-[#EBECEF] rounded-xl text-[#252525] focus:outline-none focus:ring-2 focus:ring-[#5141A8]"
              />
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="px-3.5 py-2.5 rounded-xl bg-[#FDECEC] border border-[#F8C4C6] text-[#B92D32] flex items-start gap-2"
              >
                <AlertTriangle className="w-4 h-4 text-[#E5484D] shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            <button
              type="button"
              disabled={!imagePreviewUrl || analyzing}
              onClick={() => void handleRunAnalysis()}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-[#FF5A1F] text-white font-semibold hover:bg-[#E54B12] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {analyzing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Analyzing &amp; Calibrating...</span>
                </>
              ) : (
                <>
                  <ScanSearch className="w-4 h-4" />
                  <span>Run AI Visual Inspection</span>
                </>
              )}
            </button>
          </div>
        </section>

        {/* Findings / Calibrated Confidence / Abstention */}
        <section className="xl:col-span-7 surface-solid rounded-2xl p-5 space-y-5">
          {!activeResult ? (
            <div className="py-16 text-center space-y-3 max-w-md mx-auto">
              <div className="w-11 h-11 rounded-xl bg-[#F0EDFF] text-[#5141A8] flex items-center justify-center mx-auto">
                <ScanSearch className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="text-sm font-semibold text-[#252525]">
                No AI Visual Inspection Run Yet
              </div>
              <p className="text-xs text-[#777777] leading-relaxed">
                Upload a photo of a pallet, shipping label, or carton and click{' '}
                <strong className="text-[#252525]">Run AI Visual Inspection</strong>{' '}
                to generate calibrated probabilities, abstention checks, supporting evidence, and an exportable report.
              </p>
            </div>
          ) : (
            <>
              {(() => {
                const tone = getConditionTone(activeResult.conditionStatus);
                return (
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-[#EBECEF]">
                    <div>
                      <div className="text-xs text-[#777777]">
                        Model: <span className="font-mono">{activeResult.model}</span> ·{' '}
                        {formatUtcTime(activeResult.analyzedAt)}
                      </div>
                      <h3 className="text-base font-bold text-[#252525] mt-0.5">
                        Inspection Report — {activeResult.fileName}
                      </h3>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <ConfidenceBadge
                        category={activeResult.confidenceCategory}
                        calibratedPct={activeResult.calibratedConfidencePct}
                        abstained={activeResult.abstained}
                      />
                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-semibold ${tone.bg} ${tone.border} ${tone.text}`}
                      >
                        {activeResult.conditionStatus === 'Pass' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#16B86A]" aria-hidden="true" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>{activeResult.conditionStatus}</span>
                      </span>
                    </div>
                  </div>
                );
              })()}

              {activeResult.abstained && (
                <div
                  role="alert"
                  className="rounded-xl border border-[#FBE2A8] bg-[#FEF7E6] px-4 py-3 text-xs text-[#9A6B00] flex items-start gap-2.5"
                >
                  <ShieldAlert className="w-4 h-4 text-[#F2A900] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <div className="font-bold">
                      Automated Abstention Triggered — Needs Operator Check
                    </div>
                    <p className="mt-0.5 text-[#9A6B00]">
                      {activeResult.abstentionReason ||
                        'Model confidence or top-two class margin did not meet the automated pass gate.'}
                    </p>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <KpiMetricCard
                  label="Calibrated Confidence"
                  accentTone="purple"
                  available={Number.isFinite(activeResult.calibratedConfidencePct)}
                  value={`${activeResult.calibratedConfidencePct}%`}
                  subtext={`Raw ${activeResult.rawConfidencePct}% · T=${activeResult.calibrationTemperature} · ${activeResult.confidenceSource}`}
                />
                <KpiMetricCard
                  label="Visible Cartons"
                  accentTone="orange"
                  available={Number.isFinite(activeResult.visibleCartonEstimate)}
                  value={activeResult.visibleCartonEstimate}
                  subtext={
                    activeAsn
                      ? `vs ${activeAsn.expectedCartonCount} expected on ${activeAsn.asnNumber}`
                      : 'No active ASN linked'
                  }
                />
                <KpiMetricCard
                  label="Pallet Wrap"
                  accentTone="green"
                  available={Boolean(activeResult.palletWrapStatus)}
                  value={activeResult.palletWrapStatus}
                  subtext="Direct visual wrap check"
                />
              </div>

              {activeResult.classProbabilities && (
                <div className="bg-[#F7F7F9] border border-[#EBECEF] rounded-xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#252525]">
                      Calibrated Class Probability Distribution
                    </span>
                    <span className="font-mono text-[11px] text-[#777777] tabular-nums">
                      {activeResult.telemetryMetrics?.entropy !== undefined
                        ? `Entropy ${activeResult.telemetryMetrics.entropy} bits`
                        : ''}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {AI_CONDITION_CLASSES.map((cls) => {
                      const pct = Math.round(
                        (activeResult.classProbabilities[cls] || 0) * 100
                      );
                      return (
                        <div key={cls} className="space-y-1 text-xs">
                          <div className="flex justify-between">
                            <span className="font-medium text-[#252525]">{cls}</span>
                            <span className="font-mono tabular-nums font-semibold text-[#252525]">
                              {pct}%
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-[#EBECEF] overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                cls === 'Pass'
                                  ? 'bg-[#16B86A]'
                                  : cls === 'Damage / Exception Detected'
                                  ? 'bg-[#E5484D]'
                                  : cls === 'Attention Required'
                                  ? 'bg-[#F2A900]'
                                  : 'bg-[#777777]'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-2 text-xs">
                <h4 className="font-semibold text-[#252525]">Visual Summary</h4>
                <p className="text-[#777777] leading-relaxed">{activeResult.summary}</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="bg-[#F7F7F9] border border-[#EBECEF] rounded-xl p-3.5 space-y-1.5">
                  <h4 className="font-semibold text-[#252525]">Decision Reasons</h4>
                  {activeResult.decisionReasons.length > 0 ? (
                    <ul className="list-disc pl-4 space-y-1 text-[#777777]">
                      {activeResult.decisionReasons.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-[#777777]">Derived from itemized findings below.</p>
                  )}
                </div>

                <div className="bg-[#F7F7F9] border border-[#EBECEF] rounded-xl p-3.5 space-y-1.5">
                  <h4 className="font-semibold text-[#252525]">Supporting Evidence</h4>
                  <ul className="list-disc pl-4 space-y-1 text-[#777777]">
                    {activeResult.supportingEvidence.map((ev, i) => (
                      <li key={i}>{ev}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-[#252525]">
                  Itemized Vision Findings ({activeResult.findings.length})
                </h4>
                {/* Mobile Findings Cards */}
                <div className="md:hidden space-y-2">
                  {activeResult.findings.map((finding, idx) => (
                    <div
                      key={idx}
                      className="border border-[#EBECEF] rounded-xl p-3 text-xs space-y-1 bg-[#F7F7F9]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#252525]">
                          {finding.category}
                        </span>
                        <span
                          className={`font-semibold ${
                            finding.severity === 'Critical'
                              ? 'text-[#B92D32]'
                              : finding.severity === 'Warning'
                              ? 'text-[#9A6B00]'
                              : 'text-[#777777]'
                          }`}
                        >
                          {finding.severity}
                        </span>
                      </div>
                      <p className="text-[#252525]">{finding.observation}</p>
                      <p className="text-[#777777] text-[11px]">{finding.supportingSignal}</p>
                    </div>
                  ))}
                </div>

                {/* Desktop Findings Table */}
                <div className="hidden md:block border border-[#EBECEF] rounded-xl overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F7F7F9] text-[#777777] border-b border-[#EBECEF]">
                      <tr>
                        <th className="py-2.5 px-3.5 font-semibold">Category</th>
                        <th className="py-2.5 px-3.5 font-semibold">Observation</th>
                        <th className="py-2.5 px-3.5 font-semibold">Signal</th>
                        <th className="py-2.5 px-3.5 font-semibold">Severity</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EBECEF]">
                      {activeResult.findings.map((finding, idx) => (
                        <tr key={idx} className="align-top">
                          <td className="py-2.5 px-3.5 font-semibold text-[#252525] whitespace-nowrap">
                            {finding.category}
                          </td>
                          <td className="py-2.5 px-3.5 text-[#777777] leading-relaxed">
                            {finding.observation}
                          </td>
                          <td className="py-2.5 px-3.5 text-[#777777]">
                            {finding.supportingSignal}
                          </td>
                          <td
                            className={`py-2.5 px-3.5 font-semibold whitespace-nowrap ${
                              finding.severity === 'Critical'
                                ? 'text-[#B92D32]'
                                : finding.severity === 'Warning'
                                ? 'text-[#9A6B00]'
                                : 'text-[#777777]'
                            }`}
                          >
                            {finding.severity}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {activeResult.recommendedActions.length > 0 && (
                <div className="bg-[#F7F7F9] border border-[#EBECEF] rounded-xl p-3.5 text-xs space-y-1.5">
                  <div className="font-semibold text-[#252525]">
                    Recommended Operator Actions
                  </div>
                  <ul className="list-disc pl-4 space-y-1 text-[#777777]">
                    {activeResult.recommendedActions.map((act, idx) => (
                      <li key={idx}>{act}</li>
                    ))}
                  </ul>
                </div>
              )}

              {canPerform('override_ai_decision') && (
                <div className="border-t border-[#EBECEF] pt-4 space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-[#252525]">
                      Operator Disposition / Override Audit
                    </h4>
                    {activeResult.operatorOverride && (
                      <span className="px-2.5 py-0.5 rounded-full bg-[#F0EDFF] border border-[#DCD6FF] text-[#5141A8] font-semibold">
                        Logged: {activeResult.operatorOverride.decision}
                      </span>
                    )}
                  </div>
                  {activeResult.operatorOverride ? (
                    <div className="bg-[#F0EDFF] border border-[#DCD6FF] rounded-xl p-3 space-y-1 text-[#252525]">
                      <div>
                        <strong>Decision:</strong> {activeResult.operatorOverride.decision} by{' '}
                        {activeResult.operatorOverride.operatorName}
                      </div>
                      <div>
                        <strong>Reason:</strong> {activeResult.operatorOverride.reason}
                      </div>
                      <div>
                        <strong>Final Outcome:</strong> {activeResult.operatorOverride.finalOutcome}
                      </div>
                    </div>
                  ) : (
                    <form
                      onSubmit={handleLogOverride}
                      className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#F7F7F9] border border-[#EBECEF] rounded-xl p-3.5"
                    >
                      <div>
                        <label
                          htmlFor="ai-override-decision"
                          className="block font-semibold text-[#252525] mb-1"
                        >
                          Operator Decision
                        </label>
                        <select
                          id="ai-override-decision"
                          value={overrideDecision}
                          onChange={(e) =>
                            setOverrideDecision(e.target.value as OperatorDecision)
                          }
                          className="w-full min-h-[44px] sm:min-h-[38px] rounded-xl border border-[#EBECEF] bg-white px-2.5 py-1.5 text-xs text-[#252525] focus:outline-none focus:ring-2 focus:ring-[#5141A8]"
                        >
                          <option value="Approved">Approve / Release Pallet</option>
                          <option value="Rejected">Reject / Hold for Claim</option>
                        </select>
                      </div>
                      <div>
                        <label
                          htmlFor="ai-override-reason"
                          className="block font-semibold text-[#252525] mb-1"
                        >
                          Override / Verification Reason
                        </label>
                        <input
                          id="ai-override-reason"
                          type="text"
                          required
                          value={overrideReason}
                          onChange={(e) => setOverrideReason(e.target.value)}
                          placeholder="e.g., Wrap intact on reverse side"
                          className="w-full min-h-[44px] sm:min-h-[38px] rounded-xl border border-[#EBECEF] bg-white px-2.5 py-1.5 text-xs text-[#252525] focus:outline-none focus:ring-2 focus:ring-[#5141A8]"
                        />
                      </div>
                      <div className="flex flex-col justify-between gap-2">
                        <div>
                          <label
                            htmlFor="ai-override-outcome"
                            className="block font-semibold text-[#252525] mb-1"
                          >
                            Final Outcome
                          </label>
                          <input
                            id="ai-override-outcome"
                            type="text"
                            value={overrideOutcome}
                            onChange={(e) => setOverrideOutcome(e.target.value)}
                            className="w-full min-h-[44px] sm:min-h-[38px] rounded-xl border border-[#EBECEF] bg-white px-2.5 py-1.5 text-xs text-[#252525] focus:outline-none focus:ring-2 focus:ring-[#5141A8]"
                          />
                        </div>
                        <button
                          type="submit"
                          className="min-h-[44px] sm:min-h-[38px] px-3 py-1.5 rounded-full bg-[#252525] text-white font-semibold hover:bg-black cursor-pointer"
                        >
                          Record Decision in Audit
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {(showOnboarding || aiAnalyses.length === 0) && (
        <ModuleOnboardingCard
          title="How Calibrated AI Visual Inspection Works"
          description="Use this module strictly for physical cargo condition, wrap stability, and label visibility photos — deterministic RFID/ASN EPC reconciliation happens separately in Verification Matrix."
          isEmptyState={aiAnalyses.length === 0}
          onDismiss={
            aiAnalyses.length > 0 ? () => setShowOnboarding(false) : undefined
          }
          steps={[
            'Upload a pallet, carton, or shipping label photo from the dock door.',
            'Inspect physical damage & visible counts; confidence is calibrated dynamically from model token logprobs & temperature scaling.',
            'Results categorized as Needs Check or Abstained route cleanly to operator verification and audit logging.',
          ]}
        />
      )}

      {/* Priority 2 (Last): Inspection History */}
      {aiAnalyses.length > 0 && (
        <section className="surface-solid rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#EBECEF] flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#252525]">
              AI Visual Inspection History ({aiAnalyses.length})
            </h3>
            <button
              type="button"
              onClick={clearAiAnalyses}
              className="inline-flex items-center gap-1.5 min-h-[36px] text-xs font-medium text-[#777777] hover:text-[#B92D32] cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Clear History</span>
            </button>
          </div>

          {/* Mobile History Cards */}
          <div className="md:hidden divide-y divide-[#EBECEF]">
            {aiAnalyses.map((item) => {
              const isSelected = activeResult?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveResultId(item.id)}
                  aria-pressed={isSelected}
                  className={`w-full text-left p-4 space-y-2 text-xs cursor-pointer ${
                    isSelected ? 'bg-[#FFF0E8]/60' : 'bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-[#252525] truncate">
                      {item.fileName}
                    </span>
                    <ConfidenceBadge
                      category={item.confidenceCategory || 'Needs Check'}
                      calibratedPct={
                        item.calibratedConfidencePct ?? item.overallConfidencePct
                      }
                      abstained={item.abstained}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[#777777]">
                    <span>{item.conditionStatus}</span>
                    <span className="font-mono">{item.asnNumber || '—'}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Desktop History Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F7F7F9] text-[#777777] border-b border-[#EBECEF]">
                <tr>
                  <th className="py-2.5 px-5 font-semibold">Analyzed At</th>
                  <th className="py-2.5 px-4 font-semibold">Image</th>
                  <th className="py-2.5 px-4 font-semibold">ASN</th>
                  <th className="py-2.5 px-4 font-semibold">Condition</th>
                  <th className="py-2.5 px-4 font-semibold">Confidence</th>
                  <th className="py-2.5 px-5 font-semibold text-right">
                    Calibrated %
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EBECEF]">
                {aiAnalyses.map((item) => {
                  const isSelected = activeResult?.id === item.id;
                  return (
                    <tr
                      key={item.id}
                      className={`hover:bg-[#F7F7F9]/70 ${
                        isSelected ? 'bg-[#FFF0E8]/60' : ''
                      }`}
                    >
                      <td className="py-2.5 px-5 font-mono tabular-nums text-[#777777] whitespace-nowrap">
                        {formatUtcTime(item.analyzedAt)}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setActiveResultId(item.id)}
                          aria-pressed={isSelected}
                          className="font-mono font-semibold text-[#252525] hover:text-[#FF5A1F] truncate max-w-[200px] cursor-pointer text-left"
                        >
                          {item.fileName}
                        </button>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[#777777] whitespace-nowrap">
                        {item.asnNumber || '—'}
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-[#252525] whitespace-nowrap">
                        {item.conditionStatus}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <ConfidenceBadge
                          category={item.confidenceCategory || 'Needs Check'}
                          calibratedPct={
                            item.calibratedConfidencePct ?? item.overallConfidencePct
                          }
                          abstained={item.abstained}
                        />
                      </td>
                      <td className="py-2.5 px-5 font-mono tabular-nums text-right font-semibold text-[#252525]">
                        {item.calibratedConfidencePct ?? item.overallConfidencePct}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Fullscreen Image Zoom Modal */}
      {zoomModalOpen && displayedPreviewUrl && (
        <div
          className="fixed inset-0 z-50 bg-[#252525]/75 flex flex-col items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Zoomed Inspection Photo"
        >
          <div className="surface-solid rounded-2xl max-w-4xl w-full p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs font-semibold text-[#252525] truncate">
                {displayedFileName}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setZoomLevel((z) => (z === 2 ? 1.5 : z === 1.5 ? 1 : 1))
                  }
                  className="min-h-[38px] px-3 rounded-full border border-[#EBECEF] text-xs font-medium text-[#252525] inline-flex items-center gap-1 cursor-pointer hover:bg-[#F7F7F9]"
                >
                  <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Out</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setZoomLevel((z) => (z === 1 ? 1.5 : z === 1.5 ? 2 : 2))
                  }
                  className="min-h-[38px] px-3 rounded-full border border-[#EBECEF] text-xs font-medium text-[#252525] inline-flex items-center gap-1 cursor-pointer hover:bg-[#F7F7F9]"
                >
                  <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>In ({zoomLevel}x)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setZoomModalOpen(false)}
                  className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-full bg-[#252525] text-white cursor-pointer"
                  aria-label="Close zoom preview"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="overflow-auto max-h-[75vh] rounded-xl bg-[#F7F7F9] border border-[#EBECEF] p-2">
              <img
                src={displayedPreviewUrl}
                alt={`Zoomed preview of ${displayedFileName}`}
                style={{
                  transform: `scale(${zoomLevel})`,
                  transformOrigin: 'top left',
                }}
                className="mx-auto max-h-[68vh] object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
