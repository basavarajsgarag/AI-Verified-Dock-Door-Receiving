import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  Edit3,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useReceiving } from '../../context/ReceivingContext';
import {
  AsnArrivalStatus,
  AsnRecord,
  ExpectedCarton,
  PackagingClass,
} from '../../types/receiving';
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
  const {
    asns,
    activeAsnNumber,
    setActiveAsnNumber,
    addAsn,
    updateAsn,
    deleteAsn,
    importAsns,
    setActiveNav,
    connectionStatus,
    isLoading,
    refreshAll,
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
  const [packagingClass, setPackagingClass] = useState<PackagingClass>('Standard Corrugated');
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

  return (
    <div className="space-y-5">
      <ApiConnectionBanner
        status={connectionStatus}
        onOpenSettings={() => setActiveNav('settings')}
        onRetry={() => void refreshAll()}
        isLoading={isLoading}
      />

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">ASN Management</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Create, edit, search, and upload inbound shipment records via the live API host.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>CSV Template</span>
          </button>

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
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Upload CSV / JSON</span>
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 whitespace-nowrap cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>New ASN</span>
          </button>
        </div>
      </div>

      {uploadError && (
        <div className="px-4 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
          {uploadError}
        </div>
      )}

      <div className="bg-white border border-slate-200/80 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search ASN number, supplier, BOL reference, or EPC..."
              className="w-full pl-10 pr-3 py-2 text-xs bg-slate-50/70 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="border border-slate-200 rounded-lg px-3.5 py-2 text-xs bg-white text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="ALL">All Status</option>
            {ARRIVAL_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        {filteredAsns.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-500">
            <div className="font-semibold text-slate-800 text-sm">
              {connectionStatus.state === 'connected'
                ? 'No ASN records found'
                : 'Live API host not connected'}
            </div>
            <p className="mt-1">
              {connectionStatus.state === 'connected'
                ? 'Create a new ASN or upload a CSV/JSON manifest.'
                : 'Configure your live API host in Settings to load and manage ASNs.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/70 text-slate-500 border-b border-slate-100">
                <tr>
                  <th className="py-3.5 px-5 font-semibold">ASN #</th>
                  <th className="py-3.5 px-4 font-semibold">Supplier</th>
                  <th className="py-3.5 px-4 font-semibold">Shipment Ref</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Expected Cartons</th>
                  <th className="py-3.5 px-4 font-semibold">Expected EPCs</th>
                  <th className="py-3.5 px-4 font-semibold">Status</th>
                  <th className="py-3.5 px-5 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAsns.map((asn) => {
                  const isActive = asn.asnNumber === activeAsnNumber;
                  return (
                    <tr
                      key={asn.id}
                      onClick={() => setActiveAsnNumber(asn.asnNumber)}
                      className={`hover:bg-slate-50/80 cursor-pointer ${
                        isActive ? 'bg-blue-50/40' : ''
                      }`}
                    >
                      <td className="py-3.5 px-5 whitespace-nowrap">
                        <div className="font-mono font-semibold text-slate-900">
                          {asn.asnNumber}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {isActive ? 'Active Target · ' : ''}
                          {asn.dockDoor}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-800 font-medium">
                        <div>{asn.supplier}</div>
                        <div className="text-[11px] text-slate-400">
                          {formatUtcTime(asn.scheduledArrival)}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-slate-600 whitespace-nowrap">
                        {asn.shipmentReference}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-right font-semibold text-slate-900">
                        {asn.expectedCartonCount}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-slate-700 max-w-xs">
                        {asn.expectedEpcs.join(', ')}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap font-semibold text-slate-800">
                        {asn.arrivalStatus}
                      </td>
                      <td
                        className="py-3.5 px-5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveAsnNumber(asn.asnNumber);
                              setActiveNav('verification');
                            }}
                            className="text-blue-600 hover:text-blue-700 font-semibold cursor-pointer"
                          >
                            Verify
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(asn)}
                            className="p-1.5 text-slate-400 hover:text-slate-800 rounded-md hover:bg-slate-100 cursor-pointer"
                            aria-label={`Edit ${asn.asnNumber}`}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteAsn(asn.id)}
                            className="p-1.5 text-slate-400 hover:text-red-700 rounded-md hover:bg-red-50 cursor-pointer"
                            aria-label={`Delete ${asn.asnNumber}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="asn-modal-title"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 id="asn-modal-title" className="text-base font-semibold text-slate-900">
                {editingAsn ? `Edit ${editingAsn.asnNumber}` : 'Create Inbound ASN'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div className="mb-3 px-3 py-2 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
                {formError}
              </div>
            )}

            <form onSubmit={(e) => void handleSaveForm(e)} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    ASN Number
                  </label>
                  <input
                    type="text"
                    value={asnNumber}
                    onChange={(e) => setAsnNumber(e.target.value)}
                    placeholder="ASN-1001"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
                    required
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Shipment Reference (BOL)
                  </label>
                  <input
                    type="text"
                    value={shipmentReference}
                    onChange={(e) => setShipmentReference(e.target.value)}
                    placeholder="BOL-2026-001"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Supplier Name
                </label>
                <input
                  type="text"
                  value={supplier}
                  onChange={(e) => setSupplier(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Dock Door
                  </label>
                  <input
                    type="text"
                    value={dockDoor}
                    onChange={(e) => setDockDoor(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Arrival Status
                  </label>
                  <select
                    value={arrivalStatus}
                    onChange={(e) =>
                      setArrivalStatus(e.target.value as AsnArrivalStatus)
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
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
                <label className="block font-medium text-slate-700 mb-1">
                  Expected EPC Identifiers (comma or space separated)
                </label>
                <textarea
                  rows={2}
                  value={epcsText}
                  onChange={(e) => setEpcsText(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
                  placeholder="EPC001, EPC002, EPC003"
                  required
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Default Packaging Profile
                </label>
                <select
                  value={packagingClass}
                  onChange={(e) =>
                    setPackagingClass(e.target.value as PackagingClass)
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  {PACKAGING_CLASSES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Notes
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700 font-semibold cursor-pointer disabled:opacity-60"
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
