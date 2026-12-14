import * as XLSX from 'xlsx';
import type {
  AsnArrivalStatus,
  AsnRecord,
  ExpectedCarton,
  PackagingClass,
} from '../types/receiving';

export interface ParsedAsnImportResult {
  records: Omit<AsnRecord, 'id'>[];
  warnings: string[];
  detectedFormat: 'xls' | 'xlsx' | 'csv' | 'json';
}

const HEADER_ALIASES: Record<string, string> = {
  asn: 'asnNumber',
  asnid: 'asnNumber',
  asnno: 'asnNumber',
  asnnum: 'asnNumber',
  asnnumber: 'asnNumber',
  shipmentid: 'asnNumber',
  supplier: 'supplier',
  suppliername: 'supplier',
  vendor: 'supplier',
  vendorname: 'supplier',
  shipper: 'supplier',
  shipmentreference: 'shipmentReference',
  bol: 'shipmentReference',
  bolreference: 'shipmentReference',
  bolnumber: 'shipmentReference',
  reference: 'shipmentReference',
  ref: 'shipmentReference',
  waybill: 'shipmentReference',
  dockdoor: 'dockDoor',
  dock: 'dockDoor',
  door: 'dockDoor',
  bay: 'dockDoor',
  arrivalstatus: 'arrivalStatus',
  status: 'arrivalStatus',
  state: 'arrivalStatus',
  receivingstatus: 'arrivalStatus',
  expectedepcs: 'expectedEpcs',
  expectedepc: 'expectedEpcs',
  epcs: 'expectedEpcs',
  epc: 'expectedEpcs',
  epcid: 'expectedEpcs',
  epcids: 'expectedEpcs',
  epccode: 'expectedEpcs',
  epccodes: 'expectedEpcs',
  tag: 'expectedEpcs',
  tags: 'expectedEpcs',
  tagid: 'expectedEpcs',
  tagids: 'expectedEpcs',
  rfid: 'expectedEpcs',
  rfids: 'expectedEpcs',
  rfidtag: 'expectedEpcs',
  rfidtags: 'expectedEpcs',
  uhfid: 'expectedEpcs',
  uhfepc: 'expectedEpcs',
  cartonepc: 'expectedEpcs',
  cartonid: 'expectedEpcs',
  cartonids: 'expectedEpcs',
  id: 'expectedEpcs',
  ids: 'expectedEpcs',
  serial: 'expectedEpcs',
  serialno: 'expectedEpcs',
  expectedcartoncount: 'expectedCartonCount',
  expectedcartons: 'expectedCartonCount',
  expectedqty: 'expectedCartonCount',
  expected: 'expectedCartonCount',
  cartons: 'expectedCartonCount',
  cartoncount: 'expectedCartonCount',
  qty: 'expectedCartonCount',
  quantity: 'expectedCartonCount',
  sku: 'sku',
  skucode: 'sku',
  item: 'sku',
  description: 'description',
  itemdescription: 'description',
  notes: 'notes',
  note: 'notes',
  remarks: 'notes',
  scheduledarrival: 'scheduledArrival',
  eta: 'scheduledArrival',
  arrivaldate: 'scheduledArrival',
};

function canonicalHeader(raw: string): string {
  const cleaned = raw.toLowerCase().replace(/[^a-z0-9]/g, '');
  return HEADER_ALIASES[cleaned] || cleaned;
}

export function normalizeAsnArrivalStatus(raw: unknown): AsnArrivalStatus {
  const value = String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, ' ');
  if (!value) return 'Expected';

  if (
    value === 'committed' ||
    value.includes('commit') ||
    value === 'posted' ||
    value === 'closed' ||
    value === 'wms committed'
  ) {
    return 'Committed';
  }
  if (
    value === 'verification required' ||
    value.includes('verify') ||
    value.includes('verification') ||
    value.includes('exception') ||
    value.includes('hold') ||
    value.includes('discrepancy') ||
    value.includes('attention')
  ) {
    return 'Verification Required';
  }
  if (
    value === 'verified' ||
    value === 'complete' ||
    value === 'completed' ||
    value === 'passed' ||
    value === 'received'
  ) {
    return 'Verified';
  }
  if (
    value === 'in receiving' ||
    value.includes('receiving') ||
    value.includes('arriving') ||
    value === 'arrived' ||
    value === 'in progress' ||
    value === 'partial'
  ) {
    return 'In Receiving';
  }
  return 'Expected';
}

function cleanEpcToken(token: string): string {
  const trimmed = token.trim().toUpperCase();
  if (!trimmed) return '';
  if (/^0X[0-9A-F]{4,}$/.test(trimmed)) {
    return trimmed.slice(2);
  }
  return trimmed;
}

function splitEpcList(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw
      .flatMap((entry) => splitEpcList(entry))
      .filter(Boolean);
  }
  return String(raw ?? '')
    .split(/[|,;\n\r\t\s]+/)
    .map(cleanEpcToken)
    .filter(Boolean);
}

function normalizeRowKeys(rawRow: Record<string, unknown>): Record<string, unknown> {
  const mapped: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(rawRow)) {
    const key = canonicalHeader(k);
    if (key && !(key in mapped)) {
      mapped[key] = v;
    } else if (key && mapped[key] === '' && v !== '') {
      mapped[key] = v;
    }
  }
  return mapped;
}

export function parseAsnSpreadsheetRows(
  rawRows: Record<string, unknown>[],
  sourceLabel = 'Imported via spreadsheet'
): { records: Omit<AsnRecord, 'id'>[]; warnings: string[] } {
  const warnings: string[] = [];
  const grouped = new Map<
    string,
    {
      asnNumber: string;
      supplier: string;
      shipmentReference: string;
      dockDoor: string;
      arrivalStatus: AsnArrivalStatus;
      epcs: string[];
      explicitExpectedCount: number;
      skuByEpc: Map<string, string>;
      descByEpc: Map<string, string>;
      notes: string;
      scheduledArrival: string;
    }
  >();

  let lastAsnNumber = '';

  rawRows.forEach((rawRow, rowIdx) => {
    const row = normalizeRowKeys(rawRow);
    const rawAsn = String(row.asnNumber ?? '').trim().toUpperCase();
    const rowEpcs = splitEpcList(row.expectedEpcs);
    const rawSupplier = String(row.supplier ?? '').trim();
    const rawRef = String(row.shipmentReference ?? '').trim();

    if (!rawAsn && rowEpcs.length === 0 && !rawSupplier) {
      return;
    }

    const isContinuationRow =
      !rawAsn && !rawSupplier && !rawRef && rowEpcs.length > 0 && Boolean(lastAsnNumber);

    const asnNumber = isContinuationRow
      ? lastAsnNumber
      : rawAsn || `ASN-IMP-${rowIdx + 1}`;
    if (!rawAsn && !isContinuationRow) {
      warnings.push(`Row ${rowIdx + 2} was missing an ASN number; assigned ${asnNumber}.`);
    }
    lastAsnNumber = asnNumber;

    const existing = grouped.get(asnNumber);
    const parsedCount = Number(row.expectedCartonCount);
    const explicitCount =
      Number.isFinite(parsedCount) && parsedCount > 0 ? Math.round(parsedCount) : 0;

    const rawDock = String(row.dockDoor ?? '').trim();
    const dockDoor = rawDock
      ? /^\d+$/.test(rawDock)
        ? `Dock Door ${rawDock.padStart(2, '0')}`
        : rawDock
      : 'Dock Door 04';

    const status = normalizeAsnArrivalStatus(row.arrivalStatus);
    const rowSku = String(row.sku ?? '').trim();
    const rowDesc = String(row.description ?? '').trim();
    const rowNotes = String(row.notes ?? '').trim();
    const rawEta = String(row.scheduledArrival ?? '').trim();
    const parsedEta = rawEta && !Number.isNaN(new Date(rawEta).getTime())
      ? new Date(rawEta).toISOString()
      : new Date().toISOString();

    if (!existing) {
      const skuByEpc = new Map<string, string>();
      const descByEpc = new Map<string, string>();
      rowEpcs.forEach((epc) => {
        if (rowSku) skuByEpc.set(epc, rowSku);
        if (rowDesc) descByEpc.set(epc, rowDesc);
      });
      grouped.set(asnNumber, {
        asnNumber,
        supplier: rawSupplier || 'Imported Supplier',
        shipmentReference: rawRef || `BOL-${asnNumber}`,
        dockDoor,
        arrivalStatus: status,
        epcs: Array.from(new Set(rowEpcs)),
        explicitExpectedCount: explicitCount,
        skuByEpc,
        descByEpc,
        notes: rowNotes || sourceLabel,
        scheduledArrival: parsedEta,
      });
    } else {
      for (const epc of rowEpcs) {
        if (!existing.epcs.includes(epc)) {
          existing.epcs.push(epc);
        }
        if (rowSku && !existing.skuByEpc.has(epc)) existing.skuByEpc.set(epc, rowSku);
        if (rowDesc && !existing.descByEpc.has(epc)) existing.descByEpc.set(epc, rowDesc);
      }
      if (!existing.supplier || existing.supplier === 'Imported Supplier') {
        if (rawSupplier) existing.supplier = rawSupplier;
      }
      if (existing.shipmentReference.startsWith('BOL-ASN') && rawRef) {
        existing.shipmentReference = rawRef;
      }
      if (explicitCount > existing.explicitExpectedCount) {
        existing.explicitExpectedCount = explicitCount;
      }
      if (existing.arrivalStatus === 'Expected' && status !== 'Expected') {
        existing.arrivalStatus = status;
      }
    }
  });

  const records: Omit<AsnRecord, 'id'>[] = [];

  for (const item of grouped.values()) {
    let epcs = [...item.epcs];
    if (epcs.length === 0 && item.explicitExpectedCount > 0) {
      const prefix = item.asnNumber.replace(/[^A-Z0-9]/g, '').slice(-4) || 'IMP';
      epcs = Array.from({ length: item.explicitExpectedCount }, (_, i) =>
        `EPC-${prefix}-${String(i + 1).padStart(3, '0')}`
      );
      warnings.push(
        `${item.asnNumber} had Expected Count ${item.explicitExpectedCount} without EPC IDs; generated placeholder EPCs (${epcs[0]}..).`
      );
    }

    if (epcs.length === 0) {
      warnings.push(
        `${item.asnNumber} had no expected EPCs or carton count and was skipped.`
      );
      continue;
    }

    const expectedCartonCount = Math.max(epcs.length, item.explicitExpectedCount || 0);
    const cartonDetails: ExpectedCarton[] = epcs.map((epc, idx) => ({
      epc,
      sku: item.skuByEpc.get(epc) || `SKU-${item.asnNumber.replace(/^ASN-?/i, '')}-${idx + 1}`,
      description: item.descByEpc.get(epc) || `Inbound Carton (${epc})`,
      packagingClass: 'Standard Corrugated' as PackagingClass,
      expectedQty: 1,
    }));

    records.push({
      asnNumber: item.asnNumber,
      supplier: item.supplier,
      shipmentReference: item.shipmentReference,
      dockDoor: item.dockDoor,
      expectedCartonCount,
      expectedEpcs: epcs,
      cartonDetails,
      arrivalStatus: item.arrivalStatus,
      scheduledArrival: item.scheduledArrival,
      notes: item.notes,
    });
  }

  return { records, warnings };
}

export function parseAsnJsonText(text: string): ParsedAsnImportResult {
  const parsed = JSON.parse(text) as unknown;
  const rawList = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as { records?: unknown[] }).records)
    ? (parsed as { records: unknown[] }).records
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as { asns?: unknown[] }).asns)
    ? (parsed as { asns: unknown[] }).asns
    : [parsed];

  const rows = rawList.filter(
    (entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object')
  );
  const { records, warnings } = parseAsnSpreadsheetRows(rows, 'Imported via JSON upload');
  return { records, warnings, detectedFormat: 'json' };
}

function extractSheetRowsPreservingIds(
  sheet: XLSX.WorkSheet
): Record<string, unknown>[] {
  const ref = sheet['!ref'];
  if (!ref) return [];
  const range = XLSX.utils.decode_range(ref);
  const headers: string[] = [];

  const readCellText = (r: number, c: number): string => {
    const addr = XLSX.utils.encode_cell({ r, c });
    const cell = sheet[addr] as XLSX.CellObject | undefined;
    if (!cell || cell.v === undefined || cell.v === null) return '';

    if (cell.t === 'n' && typeof cell.v === 'number') {
      const w = typeof cell.w === 'string' ? cell.w.trim() : '';
      // Keep zero-padded formatted strings (e.g. '000000000000000000110600'),
      // but avoid Excel scientific notation ('2.02202E+11') or comma formatting ('123,456').
      if (w && !/[eE][+-]?\d+/.test(w) && /^[0-9]+$/.test(w)) {
        return w;
      }
      if (Number.isInteger(cell.v) && Math.abs(cell.v) < Number.MAX_SAFE_INTEGER) {
        return String(cell.v);
      }
      return String(cell.v);
    }

    if (typeof cell.w === 'string' && cell.t === 'd') {
      return cell.w.trim();
    }

    return String(cell.v).trim();
  };

  for (let c = range.s.c; c <= range.e.c; c++) {
    const headerText = readCellText(range.s.r, c);
    headers.push(headerText || `col_${c}`);
  }

  const rows: Record<string, unknown>[] = [];
  for (let r = range.s.r + 1; r <= range.e.r; r++) {
    const obj: Record<string, unknown> = {};
    let hasValue = false;
    for (let c = range.s.c; c <= range.e.c; c++) {
      const key = headers[c - range.s.c];
      const val = readCellText(r, c);
      obj[key] = val;
      if (val !== '') hasValue = true;
    }
    if (hasValue) rows.push(obj);
  }
  return rows;
}

export function parseAsnFileBuffer(
  fileName: string,
  buffer: ArrayBuffer
): ParsedAsnImportResult {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.json')) {
    const text = new TextDecoder('utf-8').decode(buffer);
    return parseAsnJsonText(text);
  }

  const workbook = XLSX.read(buffer, { type: 'array' });
  if (workbook.SheetNames.length === 0) {
    throw new Error('Uploaded file contains no worksheets.');
  }

  let rows: Record<string, unknown>[] = [];
  for (const sheetName of workbook.SheetNames) {
    const candidateRows = extractSheetRowsPreservingIds(workbook.Sheets[sheetName]);
    if (candidateRows.length > 0) {
      rows = candidateRows;
      break;
    }
  }

  if (rows.length === 0) {
    throw new Error('Uploaded worksheet has no data rows beneath the header.');
  }

  const format: ParsedAsnImportResult['detectedFormat'] = lower.endsWith('.xlsx')
    ? 'xlsx'
    : lower.endsWith('.xls')
    ? 'xls'
    : 'csv';

  const { records, warnings } = parseAsnSpreadsheetRows(
    rows,
    `Imported via ${format.toUpperCase()} upload (${fileName})`
  );

  return { records, warnings, detectedFormat: format };
}
