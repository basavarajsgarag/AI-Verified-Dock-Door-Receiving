import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Download,
  Edit3,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useReceiving } from '../../context/ReceivingContext';
import { parseAsnFileBuffer } from '../../engine/asnImportParser';
import {
  AsnArrivalStatus,
  AsnRecord,
  ExpectedCarton,
  PackagingClass,
} from '../../types/receiving';
import { ModuleOnboardingCard } from '../ui/CommonPrimitives';
import {
  ApiConnectionBanner,
  downloadTextFile,
  formatUtcTime,
} from '../ui/StatusText';

const PACKAGING_CLASSES: PackagingClass[] = [
  'Standard Corrugated',
  'Metal-Shielded Chassis',
  'Liquid-Bearing Container',
  'High-Density Electronics',
];

const ARRIVAL_STATUSES: AsnArrivalStatus[] = [
  'Expected',
  'In Receiving',
  'Verification Required',
  'Verified',
  'Committed',
];

export const AsnManagementView: React.FC = () => {
  const { user, canPerform } = useAuth();
  const canManageAsn = canPerform('manage_asn');
  const {
    asns,
    asnProgressByNumber,
    activeAsnNumber,
    setActiveAsnNumber,
    addAsn,
    updateAsn,
    deleteAsn,
    importAsns,
    setActiveNav,
    settings,
    connectionStatus,
    isLoading,
    refreshAll,
    visitedModules,
    markModuleVisited,
  } = useReceiving();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [epcStateFilter, setEpcStateFilter] = useState<'ALL' | 'Arrived' | 'Verify' | 'Expected'>('ALL');
  const [copiedEpc, setCopiedEpc] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAsn, setEditingAsn] = useState<AsnRecord | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleCopyEpc = async (epc: string) => {
    try {
      await navigator.clipboard.writeText(epc);
      setCopiedEpc(epc);
      window.setTimeout(() => setCopiedEpc((prev) => (prev === epc ? null : prev)), 1500);
    } catch {
      // Clipboard API unavailable
    }
  };

  const [asnNumber, setAsnNumber] = useState('');
  const [supplier, setSupplier] = useState('');
  const [shipmentReference, setShipmentReference] = useState('');
  const [dockDoor, setDockDoor] = useState('Dock Door 04');
  const [arrivalStatus, setArrivalStatus] = useState<AsnArrivalStatus>('Expected');
  const [epcsText, setEpcsText] = useState('');
  const [packagingClass, setPackagingClass] =
    useState<PackagingClass>('Standard Corrugated');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const statusCounts = useMemo(() => {
    const counts: Record<AsnArrivalStatus, number> = {
      Expected: 0,
      'In Receiving': 0,
      'Verification Required': 0,
      Verified: 0,
      Committed: 0,
    };
    for (const a of asns) {
      counts[a.arrivalStatus] = (counts[a.arrivalStatus] || 0) + 1;
    }
    return counts;
  }, [asns]);

  const filteredAsns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return asns.filter((a) => {
      if (statusFilter !== 'ALL' && a.arrivalStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        a.asnNumber.toLowerCase().includes(q) ||
        a.supplier.toLowerCase().includes(q) ||
        a.shipmentReference.toLowerCase().includes(q) ||
        a.expectedEpcs.some((e) => e.toLowerCase().includes(q))
      );
    });
  }, [asns, searchQuery, statusFilter]);

  const [inspectedAsnNumber, setInspectedAsnNumber] = useState<string | null>(null);

  const selectedAsn = inspectedAsnNumber
    ? filteredAsns.find((a) => a.asnNumber === inspectedAsnNumber)
    : undefined;
  const selectedProgress = selectedAsn
    ? asnProgressByNumber[selectedAsn.asnNumber]
    : undefined;

  const handleToggleInspectAsn = (targetAsnNumber: string) => {
    setInspectedAsnNumber((prev) => {
      if (prev === targetAsnNumber) {
        return null;
      }
      setActiveAsnNumber(targetAsnNumber);
      return targetAsnNumber;
    });
  };

  useEffect(() => {
    setEpcStateFilter('ALL');
  }, [selectedAsn?.asnNumber]);

  const openCreateModal = () => {
    setEditingAsn(null);
    setAsnNumber('');
    setSupplier('');
    setShipmentReference('');
    setDockDoor('Dock Door 04');
    setArrivalStatus('Expected');
    setEpcsText('');
    setPackagingClass('Standard Corrugated');
    setNotes('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (asn: AsnRecord) => {
    setEditingAsn(asn);
    setAsnNumber(asn.asnNumber);
    setSupplier(asn.supplier);
    setShipmentReference(asn.shipmentReference);
    setDockDoor(asn.dockDoor);
    setArrivalStatus(asn.arrivalStatus);
    setEpcsText(asn.expectedEpcs.join(', '));
    setPackagingClass(asn.cartonDetails[0]?.packagingClass || 'Standard Corrugated');
    setNotes(asn.notes || '');
    setFormError(null);
    setModalOpen(true);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNum = asnNumber.trim().toUpperCase();
    const cleanSupplier = supplier.trim();
    const cleanRef = shipmentReference.trim();
    const parsedEpcs = Array.from(
      new Set(
        epcsText
          .split(/[\s,;|]+/)
          .map((s) => {
            const clean = s.trim().toUpperCase();
            return /^0X[0-9A-F]{4,}$/.test(clean) ? clean.slice(2) : clean;
          })
          .filter(Boolean)
      )
    );

    if (!cleanNum || !cleanSupplier || !cleanRef) {
      setFormError('ASN number, supplier, and shipment reference are required.');
      return;
    }
    if (parsedEpcs.length === 0) {
      setFormError('Provide at least one expected EPC identifier.');
      return;
    }

    const cartonDetails: ExpectedCarton[] = parsedEpcs.map((epc, i) => {
      const existing = editingAsn?.cartonDetails.find((c) => c.epc === epc);
      return (
        existing || {
          epc,
          sku: `SKU-${cleanNum.replace('ASN-', '')}-${i + 1}`,
          description: `Inbound Carton (${epc})`,
          packagingClass,
          expectedQty: 1,
        }
      );
    });

    setSubmitting(true);
    setFormError(null);
    try {
      if (editingAsn) {
        await updateAsn({
          ...editingAsn,
          asnNumber: cleanNum,
          supplier: cleanSupplier,
          shipmentReference: cleanRef,
          dockDoor: dockDoor.trim() || 'Dock Door 04',
          arrivalStatus,
          expectedEpcs: parsedEpcs,
          expectedCartonCount: parsedEpcs.length,
          cartonDetails,
          notes: notes.trim(),
        });
      } else {
        await addAsn({
          asnNumber: cleanNum,
          supplier: cleanSupplier,
          shipmentReference: cleanRef,
          dockDoor: dockDoor.trim() || 'Dock Door 04',
          arrivalStatus,
          expectedEpcs: parsedEpcs,
          expectedCartonCount: parsedEpcs.length,
          cartonDetails,
          scheduledArrival: new Date().toISOString(),
          notes: notes.trim(),
        });
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to save ASN to live API.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadTemplate = () => {
    const csv = [
      'asnNumber,supplier,shipmentReference,dockDoor,arrivalStatus,expectedEpcs',
      'ASN-2001,Supplier Name,BOL-2026-0001,Dock Door 04,Expected,"EPC001|EPC002|EPC003"',
    ].join('\n');
    downloadTextFile('asn-import-template.csv', csv, 'text/csv;charset=utf-8');
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    setUploadNotice(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const buffer = reader.result as ArrayBuffer;
        if (!buffer) {
          setUploadError('Uploaded file is empty.');
          return;
        }
        const parsed = parseAsnFileBuffer(file.name, buffer);
        if (parsed.records.length === 0) {
          setUploadError(
            parsed.warnings[0] ||
              'No valid ASN rows with EPC identifiers or expected carton counts were found in the uploaded file.'
          );
          return;
        }
        await importAsns(parsed.records);
        setStatusFilter('ALL');
        const statusBreakdown = parsed.records.reduce<Record<string, number>>(
          (acc, rec) => {
            acc[rec.arrivalStatus] = (acc[rec.arrivalStatus] || 0) + 1;
            return acc;
          },
          {}
        );
        const breakdownText = Object.entries(statusBreakdown)
          .map(([k, v]) => `${k}: ${v}`)
          .join(' · ');
        setUploadNotice(
          `Imported ${parsed.records.length} ASN(s) from ${parsed.detectedFormat.toUpperCase()} (${breakdownText}).${
            parsed.warnings.length > 0 ? ` Note: ${parsed.warnings[0]}` : ''
          }`
        );
      } catch (err) {
        setUploadError(
          err instanceof Error
            ? err.message
            : 'Unable to parse or upload spreadsheet file.'
        );
      } finally {
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const renderStatusPill = (status: AsnArrivalStatus) => {
    if (status === 'Verified' || status === 'Committed') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-[#BCEAD3] bg-[#EAF9F1] text-[#0E834B] text-xs font-semibold whitespace-nowrap">
          <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>{status}</span>
        </span>
      );
    }
    if (status === 'Verification Required') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-[#FBE2A8] bg-[#FEF7E6] text-[#855800] text-xs font-semibold whitespace-nowrap">
          <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>{status}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-[#C5DAFA] bg-[#EBF3FF] text-[#1D56B8] text-xs font-semibold whitespace-nowrap">
        <Activity className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span>{status}</span>
      </span>
    );
  };

  return (
    <div className="space-y-5">
      <ApiConnectionBanner
        status={connectionStatus}
        operatingMode={settings.operatingMode}
        onOpenSettings={() => setActiveNav('settings')}
        onRetry={() => void refreshAll()}
        isLoading={isLoading}
      />

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#0F172A]">ASN Management</h2>
          <p className="text-xs text-[#475569] mt-0.5">
            {canManageAsn
              ? 'Create, edit, search, and import expected inbound shipment manifests and EPC lists.'
              : `Read-only manifest access (${user?.role}). Select an ASN and open Verification Matrix to reconcile cartons.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-medium bg-white border border-[#D6E3F3] text-[#0F172A] hover:bg-[#EFF5FC] whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#475569]" aria-hidden="true" />
            <span>CSV Template</span>
          </button>

          {canManageAsn ? (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xls,.xlsx,.csv,.json"
                onChange={handleFileUpload}
                className="hidden"
                id="asn-file-upload"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-medium bg-white border border-[#D6E3F3] text-[#0F172A] hover:bg-[#EFF5FC] whitespace-nowrap cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-[#475569]" aria-hidden="true" />
                <span>Upload XLS / CSV / JSON</span>
              </button>

              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-full text-xs font-semibold bg-[#0B398C] text-white hover:bg-[#082C6E] whitespace-nowrap cursor-pointer shadow-xs transition-colors"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>New ASN</span>
              </button>
            </>
          ) : (
            <span className="inline-flex items-center px-3 py-1.5 rounded-full bg-[#EFF5FC] border border-[#D6E3F3] text-xs font-medium text-[#475569]">
              Read-Only Manifests
            </span>
          )}
        </div>
      </div>

      {(!visitedModules.includes('asn') || asns.length === 0) && (
        <ModuleOnboardingCard
          title="ASN Manifest Management"
          description="Inbound Advance Shipping Notices define expected EPCs for deterministic dock-door reconciliation."
          isEmptyState={asns.length === 0}
          steps={[
            'Create an ASN manually or upload an Excel (.xls/.xlsx), CSV, or JSON manifest with expected EPC identifiers.',
            'Select any ASN to set it as the active dock-door shipment and track Expected vs. Arrived cartons in real time.',
            'Select Verify to open the rule-based Verification Matrix against live UHF reads.',
          ]}
          actionLabel={asns.length === 0 && canManageAsn ? 'Create First ASN' : undefined}
          onAction={asns.length === 0 && canManageAsn ? openCreateModal : undefined}
          onDismiss={
            visitedModules.includes('asn') ? undefined : () => markModuleVisited('asn')
          }
        />
      )}

      {uploadNotice && (
        <div
          role="status"
          className="px-4 py-3 rounded-xl bg-[#EAF9F1] border border-[#BCEAD3] text-xs text-[#0E834B] flex items-center justify-between gap-2"
        >
          <span>{uploadNotice}</span>
          <button
            type="button"
            onClick={() => setUploadNotice(null)}
            className="text-[#0E834B] hover:opacity-75 cursor-pointer"
            aria-label="Dismiss import notice"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {uploadError && (
        <div
          role="alert"
          className="px-4 py-3 rounded-xl bg-[#FDECEC] border border-[#F8C4C6] text-xs text-[#B92D32]"
        >
          {uploadError}
        </div>
      )}

      {/* Responsive List + Detail Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div
          className={`${
            selectedAsn ? 'lg:col-span-8' : 'lg:col-span-12'
          } surface-solid rounded-2xl overflow-hidden`}
        >
          <div className="p-4 border-b border-[#D6E3F3] space-y-3">
            <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#EFF5FC] border border-[#D6E3F3] rounded-full w-fit max-w-full overflow-x-auto">
              {(['ALL', ...ARRIVAL_STATUSES] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  aria-pressed={statusFilter === st}
                  className={`min-h-[34px] px-3 py-1 text-xs font-semibold rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                    statusFilter === st
                      ? 'bg-[#0B398C] text-white shadow-2xs'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {st === 'ALL'
                    ? `All ASNs (${asns.length})`
                    : `${st} (${statusCounts[st] || 0})`}
                </button>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1">
                <Search
                  className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search ASN number, supplier, BOL reference, or EPC..."
                  className="w-full min-h-[44px] sm:min-h-[38px] pl-10 pr-9 py-2 text-xs bg-[#EFF5FC] border border-[#D6E3F3] rounded-xl text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#1D56B8] focus:bg-white"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear ASN search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 inline-flex items-center justify-center rounded-md text-[#64748B] hover:text-[#0F172A] hover:bg-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
              <span className="text-xs font-mono tabular-nums text-[#475569] whitespace-nowrap">
                {filteredAsns.length} of {asns.length} ASNs
              </span>
            </div>
          </div>

          {filteredAsns.length === 0 ? (
            <div className="p-12 text-center text-xs text-[#475569]">
              <div className="font-semibold text-[#0F172A] text-sm">
                No ASN records found
              </div>
              <p className="mt-1">
                {statusFilter !== 'ALL'
                  ? `No ASNs currently have status "${statusFilter}". Select "All ASNs" to view all manifests.`
                  : 'Create a new ASN or upload an XLS/XLSX/CSV/JSON manifest to start verifying inbound cartons.'}
              </p>
            </div>
          ) : (
            <>
              {/* Phone Stacked ASN Cards */}
              <div className="md:hidden divide-y divide-[#D6E3F3]">
                {filteredAsns.map((asn) => {
                  const isInspected = asn.asnNumber === selectedAsn?.asnNumber;
                  const prog = asnProgressByNumber[asn.asnNumber];
                  const expectedQty = prog?.expectedCount ?? asn.expectedCartonCount;
                  const arrivedQty = prog?.detectedCount ?? 0;
                  return (
                    <div
                      key={asn.id}
                      className={`p-4 space-y-3 ${isInspected ? 'bg-[#DCEBFF]/55' : 'bg-white'}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleInspectAsn(asn.asnNumber)}
                          aria-pressed={isInspected}
                          className="text-left flex-1 min-h-[44px] cursor-pointer"
                        >
                          <div className="font-mono font-bold text-sm text-[#0F172A]">
                            {asn.asnNumber}
                            {asn.asnNumber === activeAsnNumber && (
                              <span className="ml-2 text-xs font-sans text-[#0B398C]">
                                · Active
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-[#475569] mt-0.5">
                            {asn.supplier} · {asn.shipmentReference}
                          </div>
                        </button>
                        {renderStatusPill(asn.arrivalStatus)}
                      </div>

                      <div className="text-xs text-[#475569] flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono tabular-nums font-semibold text-[#0F172A]">
                          Expected: {expectedQty} · Arrived: {arrivedQty} · {asn.dockDoor}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveAsnNumber(asn.asnNumber);
                              setActiveNav('verification');
                            }}
                            className="min-h-[40px] px-4 rounded-full bg-[#0B398C] text-white font-semibold hover:bg-[#082C6E] cursor-pointer"
                          >
                            Verify
                          </button>
                          {canManageAsn && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(asn)}
                                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-[#D6E3F3] bg-white text-[#475569] cursor-pointer"
                                aria-label={`Edit ${asn.asnNumber}`}
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void deleteAsn(asn.id)}
                                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-[#D6E3F3] bg-white text-[#B92D32] cursor-pointer"
                                aria-label={`Delete ${asn.asnNumber}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto max-h-[680px] overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#EFF5FC] text-[#475569] border-b border-[#D6E3F3] sticky top-0 z-10">
                    <tr>
                      <th className="py-3 px-5 font-semibold">ASN #</th>
                      <th className="py-3 px-4 font-semibold">Supplier</th>
                      <th className="py-3 px-3 font-semibold text-right">Expected</th>
                      <th className="py-3 px-3 font-semibold text-right">Arrived</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                      <th className="py-3 px-5 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D6E3F3]">
                    {filteredAsns.map((asn) => {
                      const isInspected = asn.asnNumber === selectedAsn?.asnNumber;
                      const prog = asnProgressByNumber[asn.asnNumber];
                      const expectedQty = prog?.expectedCount ?? asn.expectedCartonCount;
                      const arrivedQty = prog?.detectedCount ?? 0;
                      return (
                        <tr
                          key={asn.id}
                          onClick={() => handleToggleInspectAsn(asn.asnNumber)}
                          className={`cursor-pointer hover:bg-[#EFF5FC] transition-colors ${
                            isInspected ? 'bg-[#DCEBFF]/55' : ''
                          }`}
                        >
                          <td className="py-3.5 px-5 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleToggleInspectAsn(asn.asnNumber);
                              }}
                              aria-pressed={isInspected}
                              className="text-left cursor-pointer group"
                            >
                              <div className="font-mono font-semibold text-[#0F172A] group-hover:text-[#0B398C]">
                                {asn.asnNumber}
                              </div>
                              <div className="text-[13px] font-mono text-[#475569]">
                                {asn.shipmentReference}
                                {asn.asnNumber === activeAsnNumber ? ' · Active' : ''}
                              </div>
                            </button>
                          </td>
                          <td className="py-3.5 px-4 text-[#0F172A] font-medium">
                            <div>{asn.supplier}</div>
                            <div className="text-[13px] text-[#475569]">
                              {asn.dockDoor}
                            </div>
                          </td>
                          <td className="py-3.5 px-3 font-mono tabular-nums text-right font-semibold text-[#0F172A]">
                            {expectedQty}
                          </td>
                          <td className="py-3.5 px-3 font-mono tabular-nums text-right font-semibold">
                            <span
                              className={
                                arrivedQty >= expectedQty && expectedQty > 0
                                  ? 'text-[#0E834B]'
                                  : arrivedQty > 0
                                  ? 'text-[#0B398C]'
                                  : 'text-[#475569]'
                              }
                            >
                              {arrivedQty}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {renderStatusPill(asn.arrivalStatus)}
                          </td>
                          <td className="py-3.5 px-5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setActiveAsnNumber(asn.asnNumber);
                                  setActiveNav('verification');
                                }}
                                className="px-3 py-1 rounded-full bg-[#0B398C] text-white hover:bg-[#082C6E] text-[13px] font-semibold cursor-pointer transition-colors"
                              >
                                Verify
                              </button>
                              {canManageAsn && (
                                <>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openEditModal(asn);
                                    }}
                                    className="p-1.5 text-[#475569] hover:text-[#0F172A] rounded-lg hover:bg-[#EFF5FC] cursor-pointer"
                                    aria-label={`Edit ${asn.asnNumber}`}
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void deleteAsn(asn.id);
                                    }}
                                    className="p-1.5 text-[#475569] hover:text-[#B92D32] rounded-lg hover:bg-[#FDECEC] cursor-pointer"
                                    aria-label={`Delete ${asn.asnNumber}`}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        {/* Selected ASN Inspector Panel */}
        {selectedAsn && (
          <div
            className="fixed inset-0 z-50 bg-[#0F172A]/40 flex items-end sm:items-center justify-center sm:p-4 lg:block lg:static lg:inset-auto lg:z-auto lg:bg-transparent lg:p-0 lg:col-span-4 lg:sticky lg:top-20"
            onClick={(e) => {
              if (e.target === e.currentTarget) setInspectedAsnNumber(null);
            }}
          >
            <aside
              aria-label="Selected ASN Detail Inspector"
              className="w-full sm:max-w-xl lg:max-w-none max-h-[85vh] lg:max-h-none overflow-y-auto surface-solid rounded-t-2xl sm:rounded-2xl p-5 space-y-4 animate-panel-in shadow-xl lg:shadow-none"
            >
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#D6E3F3]">
              <div>
                <div className="text-[12px] font-semibold uppercase tracking-wider text-[#1D56B8]">
                  Manifest Inspector
                </div>
                <h3 className="text-base font-bold font-mono text-[#0F172A] mt-0.5">
                  {selectedAsn.asnNumber}
                </h3>
                <div className="text-xs text-[#475569]">{selectedAsn.supplier}</div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {renderStatusPill(selectedAsn.arrivalStatus)}
                <button
                  type="button"
                  onClick={() => setInspectedAsnNumber(null)}
                  aria-label="Close Manifest Inspector"
                  className="p-1 rounded-lg text-[#475569] hover:text-[#0F172A] hover:bg-[#EFF5FC] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

              <div className="grid grid-cols-2 gap-3 text-xs border-b border-[#D6E3F3] pb-4">
                <div>
                  <div className="text-[#475569]">BOL Reference</div>
                  <div className="font-mono font-semibold text-[#0F172A] mt-0.5">
                    {selectedAsn.shipmentReference}
                  </div>
                </div>
                <div>
                  <div className="text-[#475569]">Dock Door</div>
                  <div className="font-semibold text-[#0F172A] mt-0.5">
                    {selectedAsn.dockDoor}
                  </div>
                </div>
                <div>
                  <div className="text-[#475569]">Expected Cartons</div>
                  <div className="font-mono tabular-nums font-bold text-[#0F172A] mt-0.5">
                    {selectedProgress?.expectedCount ?? selectedAsn.expectedCartonCount}
                  </div>
                </div>
                <div>
                  <div className="text-[#475569]">Arrived / Detected</div>
                  <div className="font-mono tabular-nums font-bold text-[#0E834B] mt-0.5">
                    {selectedProgress?.arrivedCount ?? 0} verified ·{' '}
                    {selectedProgress?.detectedCount ?? 0} seen
                  </div>
                </div>
                <div>
                  <div className="text-[#475569]">Missing / Hold</div>
                  <div className="font-mono tabular-nums font-semibold text-[#855800] mt-0.5">
                    {selectedProgress
                      ? `${selectedProgress.missingCount} unread · ${selectedProgress.holdCount + selectedProgress.extraCount} hold`
                      : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[#475569]">Scheduled Arrival</div>
                  <div className="font-mono text-[13px] text-[#0F172A] mt-0.5 truncate">
                    {formatUtcTime(selectedAsn.scheduledArrival)}
                  </div>
                </div>
              </div>

              {(() => {
                const stateCounts = selectedAsn.expectedEpcs.reduce(
                  (acc, epc) => {
                    const st = selectedProgress?.epcStates[epc] || 'Expected';
                    acc[st] = (acc[st] || 0) + 1;
                    return acc;
                  },
                  { Arrived: 0, Verify: 0, Expected: 0 } as Record<'Arrived' | 'Verify' | 'Expected', number>
                );
                const visibleEpcs = selectedAsn.expectedEpcs.filter((epc) => {
                  if (epcStateFilter === 'ALL') return true;
                  return (selectedProgress?.epcStates[epc] || 'Expected') === epcStateFilter;
                });

                return (
                  <div className="space-y-2.5 text-xs">
                    <div className="font-semibold text-[#0F172A] flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5">
                        <ClipboardList className="w-3.5 h-3.5 text-[#0B398C]" aria-hidden="true" />
                        <span>Expected EPC Manifest ({selectedAsn.expectedEpcs.length})</span>
                      </span>
                      {selectedProgress &&
                        selectedProgress.arrivedCount < selectedProgress.expectedCount && (
                          <span className="text-[12px] font-normal text-[#475569] tabular-nums">
                            Min {settings.minReadCountThreshold} reads · &gt;{' '}
                            {settings.weakRssiThresholdDbm} dBm
                          </span>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { id: 'ALL', label: `All (${selectedAsn.expectedEpcs.length})` },
                          { id: 'Arrived', label: `Arrived (${stateCounts.Arrived})` },
                          { id: 'Verify', label: `Verify (${stateCounts.Verify})` },
                          { id: 'Expected', label: `Expected (${stateCounts.Expected})` },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setEpcStateFilter(tab.id)}
                          aria-pressed={epcStateFilter === tab.id}
                          className={`min-h-[30px] px-2.5 py-1 rounded-full text-[12px] font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                            epcStateFilter === tab.id
                              ? 'bg-[#0B398C] border-[#0B398C] text-white'
                              : 'bg-[#EFF5FC] border-[#D6E3F3] text-[#475569] hover:text-[#0F172A]'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap gap-1.5 max-h-56 overflow-y-auto pr-1">
                      {visibleEpcs.length === 0 ? (
                        <div className="py-3 text-xs text-[#475569]">
                          No EPC identifiers in the &ldquo;{epcStateFilter}&rdquo; state for this ASN.
                        </div>
                      ) : (
                        visibleEpcs.map((epc) => {
                          const epcState = selectedProgress?.epcStates[epc] || 'Expected';
                          const isCopied = copiedEpc === epc;
                          const chipStyle =
                            epcState === 'Arrived'
                              ? 'bg-[#EAF9F1] border-[#BCEAD3] text-[#0E834B] hover:border-[#16B86A]'
                              : epcState === 'Verify'
                              ? 'bg-[#FEF7E6] border-[#FBE2A8] text-[#855800] hover:border-[#F2A900]'
                              : 'bg-[#EFF5FC] border-[#D6E3F3] text-[#0F172A] hover:border-[#1D56B8]';
                          return (
                            <button
                              key={epc}
                              type="button"
                              onClick={() => void handleCopyEpc(epc)}
                              title="Click to copy EPC"
                              aria-label={`Copy EPC ${epc} (${epcState})`}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-mono text-[13px] font-medium transition-colors cursor-pointer ${chipStyle}`}
                            >
                              <span>{epc}</span>
                              <span className="text-[12px] font-sans font-semibold opacity-80">
                                · {epcState}
                              </span>
                              {isCopied ? (
                                <Check className="w-3 h-3 text-[#16B86A] shrink-0" aria-hidden="true" />
                              ) : (
                                <Copy className="w-3 h-3 opacity-55 shrink-0" aria-hidden="true" />
                              )}
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })()}

              {selectedAsn.notes && (
                <div className="text-xs border-t border-[#D6E3F3] pt-3">
                  <div className="font-semibold text-[#0F172A]">Manifest Notes</div>
                  <p className="text-[#475569] mt-0.5 leading-relaxed">{selectedAsn.notes}</p>
                </div>
              )}

              <div className="pt-1 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveAsnNumber(selectedAsn.asnNumber);
                    setActiveNav('verification');
                  }}
                  className="flex-1 min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-xl bg-[#0B398C] text-white text-xs font-semibold hover:bg-[#082C6E] cursor-pointer transition-colors"
                >
                  Open Verification Matrix →
                </button>
                {canManageAsn && (
                  <button
                    type="button"
                    onClick={() => openEditModal(selectedAsn)}
                    className="min-h-[44px] sm:min-h-[38px] px-3.5 py-2 rounded-xl border border-[#D6E3F3] bg-white text-xs font-semibold text-[#0F172A] hover:bg-[#EFF5FC] cursor-pointer"
                  >
                    Edit ASN
                  </button>
                )}
              </div>
            </aside>
          </div>
        )}
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="asn-modal-title"
        >
          <div className="surface-solid rounded-2xl max-w-lg w-full p-5 sm:p-6 shadow-xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 id="asn-modal-title" className="text-base font-bold text-[#0F172A]">
                {editingAsn ? `Edit ${editingAsn.asnNumber}` : 'Create Inbound ASN'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-[#475569] hover:text-[#0F172A] hover:bg-[#EFF5FC] cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div className="mb-3 px-3 py-2.5 bg-[#FDECEC] border border-[#F8C4C6] rounded-xl text-xs text-[#B92D32]">
                {formError}
              </div>
            )}

            <form onSubmit={(e) => void handleSaveForm(e)} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-[#0F172A] mb-1">
                    ASN Number
                  </label>
                  <input
                    type="text"
                    value={asnNumber}
                    onChange={(e) => setAsnNumber(e.target.value)}
                    placeholder="ASN-1001"
                    className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 border border-[#D6E3F3] rounded-xl font-mono focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
                    required
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#0F172A] mb-1">
                    Shipment Reference (BOL)
                  </label>
                  <input
                    type="text"
                    value={shipmentReference}
                    onChange={(e) => setShipmentReference(e.target.value)}
                    placeholder="BOL-2026-001"
                    className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 border border-[#D6E3F3] rounded-xl font-mono focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-[#0F172A] mb-1">
                  Supplier Name
                </label>
                <input
                  type="text"
                  value={supplier}
                  onChange={(e) => setSupplier(e.target.value)}
                  className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 border border-[#D6E3F3] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-[#0F172A] mb-1">
                    Dock Door
                  </label>
                  <input
                    type="text"
                    value={dockDoor}
                    onChange={(e) => setDockDoor(e.target.value)}
                    className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 border border-[#D6E3F3] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#0F172A] mb-1">
                    Arrival Status
                  </label>
                  <select
                    value={arrivalStatus}
                    onChange={(e) =>
                      setArrivalStatus(e.target.value as AsnArrivalStatus)
                    }
                    className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 border border-[#D6E3F3] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
                  >
                    {ARRIVAL_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-medium text-[#0F172A] mb-1">
                  Expected EPC Identifiers (comma or space separated)
                </label>
                <textarea
                  rows={2}
                  value={epcsText}
                  onChange={(e) => setEpcsText(e.target.value)}
                  className="w-full px-3 py-2 border border-[#D6E3F3] rounded-xl font-mono focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
                  placeholder="EPC001, EPC002, EPC003"
                  required
                />
              </div>

              <div>
                <label className="block font-medium text-[#0F172A] mb-1">
                  Default Packaging Profile
                </label>
                <select
                  value={packagingClass}
                  onChange={(e) =>
                    setPackagingClass(e.target.value as PackagingClass)
                  }
                  className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 border border-[#D6E3F3] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
                >
                  {PACKAGING_CLASSES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-[#0F172A] mb-1">
                  Notes
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 border border-[#D6E3F3] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-xl border border-[#D6E3F3] text-[#0F172A] hover:bg-[#EFF5FC] font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-xl bg-[#0B398C] text-white hover:bg-[#082C6E] font-semibold cursor-pointer disabled:opacity-60"
                >
                  {submitting
                    ? 'Saving...'
                    : editingAsn
                    ? 'Save Changes'
                    : 'Create ASN'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
