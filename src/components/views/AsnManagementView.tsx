import React, { useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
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
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAsn, setEditingAsn] = useState<AsnRecord | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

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

  const selectedAsn =
    filteredAsns.find((a) => a.asnNumber === activeAsnNumber) ||
    asns.find((a) => a.asnNumber === activeAsnNumber) ||
    filteredAsns[0];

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
          .split(/[\s,;]+/)
          .map((s) => s.trim().toUpperCase())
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
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const text = String(reader.result || '');
        if (file.name.endsWith('.json')) {
          const parsed = JSON.parse(text);
          const list = Array.isArray(parsed) ? parsed : [parsed];
          const normalized = list.map((item) => {
            const epcs: string[] = Array.isArray(item.expectedEpcs)
              ? item.expectedEpcs.map((x: string) => String(x).trim().toUpperCase())
              : String(item.expectedEpcs || '')
                  .split(/[|,;\s]+/)
                  .filter(Boolean);
            return {
              asnNumber: String(item.asnNumber || '').toUpperCase(),
              supplier: String(item.supplier || ''),
              shipmentReference: String(item.shipmentReference || ''),
              dockDoor: String(item.dockDoor || 'Dock Door 04'),
              expectedCartonCount: epcs.length,
              expectedEpcs: epcs,
              cartonDetails: epcs.map((epc, i) => ({
                epc,
                sku: `SKU-IMP-${i + 1}`,
                description: `Inbound Carton (${epc})`,
                packagingClass: 'Standard Corrugated' as PackagingClass,
                expectedQty: 1,
              })),
              arrivalStatus: 'Expected' as AsnArrivalStatus,
              scheduledArrival: new Date().toISOString(),
              notes: 'Imported via JSON upload',
            };
          });
          await importAsns(normalized);
        } else {
          const lines = text
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter(Boolean);
          if (lines.length < 2) {
            setUploadError('CSV file must include a header row and at least one ASN row.');
            return;
          }
          const records = lines.slice(1).map((line) => {
            const parts = line.split(',').map((p) => p.replace(/^"|"$/g, '').trim());
            const [num, sup, ref, door, status, epcsRaw] = parts;
            const epcs = (epcsRaw || '')
              .split(/[|;\s]+/)
              .map((s) => s.trim().toUpperCase())
              .filter(Boolean);
            return {
              asnNumber: (num || '').toUpperCase(),
              supplier: sup || '',
              shipmentReference: ref || '',
              dockDoor: door || 'Dock Door 04',
              expectedCartonCount: epcs.length,
              expectedEpcs: epcs,
              cartonDetails: epcs.map((epc, i) => ({
                epc,
                sku: `SKU-CSV-${i + 1}`,
                description: `Inbound Carton (${epc})`,
                packagingClass: 'Standard Corrugated' as PackagingClass,
                expectedQty: 1,
              })),
              arrivalStatus: (ARRIVAL_STATUSES.includes(status as AsnArrivalStatus)
                ? status
                : 'Expected') as AsnArrivalStatus,
              scheduledArrival: new Date().toISOString(),
              notes: 'Imported via CSV upload',
            };
          });
          await importAsns(records);
        }
      } catch {
        setUploadError('Unable to parse or upload file to the live API.');
      } finally {
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.readAsText(file);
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
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-[#FBE2A8] bg-[#FEF7E6] text-[#9A6B00] text-xs font-semibold whitespace-nowrap">
          <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>{status}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-[#DCD6FF] bg-[#F0EDFF] text-[#5141A8] text-xs font-semibold whitespace-nowrap">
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
          <h2 className="text-xl font-bold text-[#252525]">ASN Management</h2>
          <p className="text-xs text-[#777777] mt-0.5">
            {canManageAsn
              ? 'Create, edit, search, and import expected inbound shipment manifests and EPC lists.'
              : `Read-only manifest access (${user?.role}). Select an ASN and open Verification Matrix to reconcile cartons.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-medium bg-white border border-[#EBECEF] text-[#252525] hover:bg-[#F7F7F9] whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#777777]" aria-hidden="true" />
            <span>CSV Template</span>
          </button>

          {canManageAsn ? (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.json"
                onChange={handleFileUpload}
                className="hidden"
                id="asn-file-upload"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-medium bg-white border border-[#EBECEF] text-[#252525] hover:bg-[#F7F7F9] whitespace-nowrap cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-[#777777]" aria-hidden="true" />
                <span>Upload CSV / JSON</span>
              </button>

              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-full text-xs font-semibold bg-[#FF5A1F] text-white hover:bg-[#E54B12] whitespace-nowrap cursor-pointer shadow-xs transition-colors"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>New ASN</span>
              </button>
            </>
          ) : (
            <span className="inline-flex items-center px-3 py-1.5 rounded-full bg-[#F7F7F9] border border-[#EBECEF] text-xs font-medium text-[#777777]">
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
            'Create an ASN manually or upload a CSV/JSON manifest with expected EPC identifiers.',
            'Select any ASN to set it as the active dock-door shipment and inspect expected cartons.',
            'Select Verify to open the rule-based Verification Matrix against live UHF reads.',
          ]}
          actionLabel={asns.length === 0 && canManageAsn ? 'Create First ASN' : undefined}
          onAction={asns.length === 0 && canManageAsn ? openCreateModal : undefined}
          onDismiss={
            visitedModules.includes('asn') ? undefined : () => markModuleVisited('asn')
          }
        />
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
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 surface-solid rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-[#EBECEF] space-y-3">
            <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#F7F7F9] border border-[#EBECEF] rounded-full w-fit max-w-full overflow-x-auto">
              {(['ALL', ...ARRIVAL_STATUSES] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  aria-pressed={statusFilter === st}
                  className={`min-h-[34px] px-3 py-1 text-xs font-semibold rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                    statusFilter === st
                      ? 'bg-[#FF5A1F] text-white shadow-2xs'
                      : 'text-[#777777] hover:text-[#252525]'
                  }`}
                >
                  {st === 'ALL' ? `All ASNs (${asns.length})` : st}
                </button>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1">
                <Search
                  className="w-4 h-4 text-[#A0A0A0] absolute left-3.5 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search ASN number, supplier, BOL reference, or EPC..."
                  className="w-full min-h-[44px] sm:min-h-[38px] pl-10 pr-3 py-2 text-xs bg-[#F7F7F9] border border-[#EBECEF] rounded-xl text-[#252525] placeholder:text-[#A0A0A0] focus:outline-none focus:ring-2 focus:ring-[#5141A8] focus:bg-white"
                />
              </div>
              <span className="text-xs font-mono tabular-nums text-[#777777] whitespace-nowrap">
                {filteredAsns.length} of {asns.length} ASNs
              </span>
            </div>
          </div>

          {filteredAsns.length === 0 ? (
            <div className="p-12 text-center text-xs text-[#777777]">
              <div className="font-semibold text-[#252525] text-sm">
                No ASN records found
              </div>
              <p className="mt-1">
                Create a new ASN or upload a CSV/JSON manifest to start verifying inbound cartons.
              </p>
            </div>
          ) : (
            <>
              {/* Phone Stacked ASN Cards */}
              <div className="md:hidden divide-y divide-[#EBECEF]">
                {filteredAsns.map((asn) => {
                  const isActive = asn.asnNumber === selectedAsn?.asnNumber;
                  return (
                    <div
                      key={asn.id}
                      className={`p-4 space-y-3 ${isActive ? 'bg-[#FFF0E8]/55' : 'bg-white'}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setActiveAsnNumber(asn.asnNumber)}
                          aria-pressed={isActive}
                          className="text-left flex-1 min-h-[44px] cursor-pointer"
                        >
                          <div className="font-mono font-bold text-sm text-[#252525]">
                            {asn.asnNumber}
                            {asn.asnNumber === activeAsnNumber && (
                              <span className="ml-2 text-xs font-sans text-[#FF5A1F]">
                                · Active
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-[#777777] mt-0.5">
                            {asn.supplier} · {asn.shipmentReference}
                          </div>
                        </button>
                        {renderStatusPill(asn.arrivalStatus)}
                      </div>

                      <div className="text-xs text-[#777777] flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono tabular-nums font-semibold text-[#252525]">
                          {asn.expectedCartonCount} cartons · {asn.dockDoor}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveAsnNumber(asn.asnNumber);
                              setActiveNav('verification');
                            }}
                            className="min-h-[40px] px-4 rounded-full bg-[#FF5A1F] text-white font-semibold hover:bg-[#E54B12] cursor-pointer"
                          >
                            Verify
                          </button>
                          {canManageAsn && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(asn)}
                                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-[#EBECEF] bg-white text-[#777777] cursor-pointer"
                                aria-label={`Edit ${asn.asnNumber}`}
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void deleteAsn(asn.id)}
                                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-[#EBECEF] bg-white text-[#B92D32] cursor-pointer"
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
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F7F7F9] text-[#777777] border-b border-[#EBECEF]">
                    <tr>
                      <th className="py-3 px-5 font-semibold">ASN #</th>
                      <th className="py-3 px-4 font-semibold">Supplier</th>
                      <th className="py-3 px-4 font-semibold text-right">Cartons</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                      <th className="py-3 px-5 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EBECEF]">
                    {filteredAsns.map((asn) => {
                      const isActive = asn.asnNumber === selectedAsn?.asnNumber;
                      return (
                        <tr
                          key={asn.id}
                          className={`hover:bg-[#F7F7F9] ${
                            isActive ? 'bg-[#FFF0E8]/55' : ''
                          }`}
                        >
                          <td className="py-3.5 px-5 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setActiveAsnNumber(asn.asnNumber)}
                              aria-pressed={isActive}
                              className="text-left cursor-pointer group"
                            >
                              <div className="font-mono font-semibold text-[#252525] group-hover:text-[#FF5A1F]">
                                {asn.asnNumber}
                              </div>
                              <div className="text-[11px] font-mono text-[#777777]">
                                {asn.shipmentReference}
                                {asn.asnNumber === activeAsnNumber ? ' · Active' : ''}
                              </div>
                            </button>
                          </td>
                          <td className="py-3.5 px-4 text-[#252525] font-medium">
                            <div>{asn.supplier}</div>
                            <div className="text-[11px] text-[#777777]">
                              {asn.dockDoor}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums text-right font-semibold text-[#252525]">
                            {asn.expectedCartonCount}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {renderStatusPill(asn.arrivalStatus)}
                          </td>
                          <td className="py-3.5 px-5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveAsnNumber(asn.asnNumber);
                                  setActiveNav('verification');
                                }}
                                className="px-3 py-1 rounded-full bg-[#FF5A1F] text-white hover:bg-[#E54B12] text-[11px] font-semibold cursor-pointer transition-colors"
                              >
                                Verify
                              </button>
                              {canManageAsn && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(asn)}
                                    className="p-1.5 text-[#777777] hover:text-[#252525] rounded-lg hover:bg-[#F7F7F9] cursor-pointer"
                                    aria-label={`Edit ${asn.asnNumber}`}
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void deleteAsn(asn.id)}
                                    className="p-1.5 text-[#777777] hover:text-[#B92D32] rounded-lg hover:bg-[#FDECEC] cursor-pointer"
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
        <aside
          aria-label="Selected ASN Detail Inspector"
          className="xl:col-span-4 surface-solid rounded-2xl p-5 space-y-4 animate-panel-in"
        >
          {selectedAsn ? (
            <>
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#EBECEF]">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#5141A8]">
                    Manifest Inspector
                  </div>
                  <h3 className="text-base font-bold font-mono text-[#252525] mt-0.5">
                    {selectedAsn.asnNumber}
                  </h3>
                  <div className="text-xs text-[#777777]">{selectedAsn.supplier}</div>
                </div>
                {renderStatusPill(selectedAsn.arrivalStatus)}
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs bg-[#F7F7F9] border border-[#EBECEF] rounded-xl p-3">
                <div>
                  <div className="text-[#777777]">BOL Reference</div>
                  <div className="font-mono font-semibold text-[#252525] mt-0.5">
                    {selectedAsn.shipmentReference}
                  </div>
                </div>
                <div>
                  <div className="text-[#777777]">Dock Door</div>
                  <div className="font-semibold text-[#252525] mt-0.5">
                    {selectedAsn.dockDoor}
                  </div>
                </div>
                <div>
                  <div className="text-[#777777]">Expected Cartons</div>
                  <div className="font-mono tabular-nums font-bold text-[#252525] mt-0.5">
                    {selectedAsn.expectedCartonCount}
                  </div>
                </div>
                <div>
                  <div className="text-[#777777]">Scheduled Arrival</div>
                  <div className="font-mono text-[11px] text-[#252525] mt-0.5 truncate">
                    {formatUtcTime(selectedAsn.scheduledArrival)}
                  </div>
                </div>
              </div>

              <div className="space-y-2 text-xs">
                <div className="font-semibold text-[#252525] flex items-center gap-1.5">
                  <ClipboardList className="w-3.5 h-3.5 text-[#FF5A1F]" aria-hidden="true" />
                  <span>Expected EPC Manifest ({selectedAsn.expectedEpcs.length})</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {selectedAsn.expectedEpcs.map((epc) => (
                    <span
                      key={epc}
                      className="px-2 py-1 rounded-lg bg-[#F7F7F9] border border-[#EBECEF] font-mono text-[11px] font-medium text-[#252525]"
                    >
                      {epc}
                    </span>
                  ))}
                </div>
              </div>

              {selectedAsn.notes && (
                <div className="text-xs bg-[#F7F7F9] border border-[#EBECEF] rounded-xl p-3">
                  <div className="font-semibold text-[#252525]">Manifest Notes</div>
                  <p className="text-[#777777] mt-0.5">{selectedAsn.notes}</p>
                </div>
              )}

              <div className="pt-1 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveAsnNumber(selectedAsn.asnNumber);
                    setActiveNav('verification');
                  }}
                  className="flex-1 min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-xl bg-[#FF5A1F] text-white text-xs font-semibold hover:bg-[#E54B12] cursor-pointer transition-colors"
                >
                  Open Verification Matrix →
                </button>
                {canManageAsn && (
                  <button
                    type="button"
                    onClick={() => openEditModal(selectedAsn)}
                    className="min-h-[44px] sm:min-h-[38px] px-3.5 py-2 rounded-xl border border-[#EBECEF] bg-white text-xs font-semibold text-[#252525] hover:bg-[#F7F7F9] cursor-pointer"
                  >
                    Edit ASN
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="py-10 text-center text-xs text-[#777777]">
              Select an ASN record from the list to inspect expected cartons and EPC identifiers.
            </div>
          )}
        </aside>
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#252525]/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="asn-modal-title"
        >
          <div className="surface-solid rounded-2xl max-w-lg w-full p-5 sm:p-6 shadow-xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 id="asn-modal-title" className="text-base font-bold text-[#252525]">
                {editingAsn ? `Edit ${editingAsn.asnNumber}` : 'Create Inbound ASN'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-[#777777] hover:text-[#252525] hover:bg-[#F7F7F9] cursor-pointer"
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
                  <label className="block font-medium text-[#252525] mb-1">
                    ASN Number
                  </label>
                  <input
                    type="text"
                    value={asnNumber}
                    onChange={(e) => setAsnNumber(e.target.value)}
                    placeholder="ASN-1001"
                    className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 border border-[#EBECEF] rounded-xl font-mono focus:outline-none focus:ring-2 focus:ring-[#5141A8]"
                    required
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#252525] mb-1">
                    Shipment Reference (BOL)
                  </label>
                  <input
                    type="text"
                    value={shipmentReference}
                    onChange={(e) => setShipmentReference(e.target.value)}
                    placeholder="BOL-2026-001"
                    className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 border border-[#EBECEF] rounded-xl font-mono focus:outline-none focus:ring-2 focus:ring-[#5141A8]"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-[#252525] mb-1">
                  Supplier Name
                </label>
                <input
                  type="text"
                  value={supplier}
                  onChange={(e) => setSupplier(e.target.value)}
                  className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 border border-[#EBECEF] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#5141A8]"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-[#252525] mb-1">
                    Dock Door
                  </label>
                  <input
                    type="text"
                    value={dockDoor}
                    onChange={(e) => setDockDoor(e.target.value)}
                    className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 border border-[#EBECEF] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#5141A8]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#252525] mb-1">
                    Arrival Status
                  </label>
                  <select
                    value={arrivalStatus}
                    onChange={(e) =>
                      setArrivalStatus(e.target.value as AsnArrivalStatus)
                    }
                    className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 border border-[#EBECEF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#5141A8]"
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
                <label className="block font-medium text-[#252525] mb-1">
                  Expected EPC Identifiers (comma or space separated)
                </label>
                <textarea
                  rows={2}
                  value={epcsText}
                  onChange={(e) => setEpcsText(e.target.value)}
                  className="w-full px-3 py-2 border border-[#EBECEF] rounded-xl font-mono focus:outline-none focus:ring-2 focus:ring-[#5141A8]"
                  placeholder="EPC001, EPC002, EPC003"
                  required
                />
              </div>

              <div>
                <label className="block font-medium text-[#252525] mb-1">
                  Default Packaging Profile
                </label>
                <select
                  value={packagingClass}
                  onChange={(e) =>
                    setPackagingClass(e.target.value as PackagingClass)
                  }
                  className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 border border-[#EBECEF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#5141A8]"
                >
                  {PACKAGING_CLASSES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-[#252525] mb-1">
                  Notes
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 border border-[#EBECEF] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#5141A8]"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-xl border border-[#EBECEF] text-[#252525] hover:bg-[#F7F7F9] font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-xl bg-[#FF5A1F] text-white hover:bg-[#E54B12] font-semibold cursor-pointer disabled:opacity-60"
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
