import {
  AsnRecord,
  IrSensorEvent,
  RfidReadEvent,
  WmsSandboxReceipt,
} from '../types/receiving';

/**
 * Hardware & External System Adapter Contracts
 * ---------------------------------------------------------------------------
 * These interfaces isolate simulated local data sources from future live
 * warehouse integrations (GAO UHF LLRP Readers, IR Photoelectric Gates,
 * PostgreSQL/REST Backend, and Production WMS APIs).
 */

export interface RfidReaderAdapter {
  readonly adapterType: 'Simulated' | 'Live LLRP';
  readonly readerId: string;
  connect(): Promise<{ connected: boolean; message: string }>;
  disconnect(): Promise<void>;
  getCapabilities(): {
    supportsRssi: boolean;
    supportsPhase: boolean;
    supportsDoppler: boolean;
    antennas: number[];
  };
  onRead?(handler: (event: RfidReadEvent) => void): () => void;
}

export interface IrSensorAdapter {
  readonly adapterType: 'Simulated' | 'Live GPIO/Modbus';
  connect(): Promise<{ connected: boolean; message: string }>;
  getGateStatus(): { ir1Blocked: boolean; ir2Blocked: boolean };
  onGateEvent?(handler: (event: IrSensorEvent) => void): () => void;
}

export interface PersistenceDatabaseAdapter<TState> {
  readonly storageType: 'Browser LocalStorage' | 'Remote REST / SQL';
  loadState(): TState | null;
  saveState(state: TState): void;
  clearState(): void;
}

export interface WmsIntegrationAdapter {
  readonly mode: 'Sandbox (Simulated)' | 'Live Production WMS';
  fetchAsns(): Promise<AsnRecord[]>;
  commitReceipt(receipt: WmsSandboxReceipt): Promise<{
    accepted: boolean;
    transactionId: string;
    isSimulated: boolean;
  }>;
}

export class SimulatedRfidReaderAdapter implements RfidReaderAdapter {
  readonly adapterType = 'Simulated' as const;
  readonly readerId: string;

  constructor(readerId = 'SIM-UHF-PORTAL-04') {
    this.readerId = readerId;
  }

  async connect() {
    return {
      connected: true,
      message: `Connected to simulated 4-port UHF portal reader (${this.readerId}). No live RF hardware attached.`,
    };
  }

  async disconnect() {
    return;
  }

  getCapabilities() {
    return {
      supportsRssi: true,
      supportsPhase: false,
      supportsDoppler: false,
      antennas: [1, 2, 3, 4],
    };
  }
}

export class SimulatedIrSensorAdapter implements IrSensorAdapter {
  readonly adapterType = 'Simulated' as const;

  async connect() {
    return {
      connected: true,
      message: 'Connected to simulated dual photoelectric break-beam gate (IR-1 Outer, IR-2 Inner).',
    };
  }

  getGateStatus() {
    return { ir1Blocked: false, ir2Blocked: false };
  }
}

export class LocalStorageDatabaseAdapter<TState>
  implements PersistenceDatabaseAdapter<TState>
{
  readonly storageType = 'Browser LocalStorage' as const;
  private readonly storageKey: string;

  constructor(storageKey = 'aperture_dock_receiving_v1') {
    this.storageKey = storageKey;
  }

  loadState(): TState | null {
    try {
      const raw = window.localStorage.getItem(this.storageKey);
      if (!raw) return null;
      return JSON.parse(raw) as TState;
    } catch {
      return null;
    }
  }

  saveState(state: TState): void {
    try {
      window.localStorage.setItem(this.storageKey, JSON.stringify(state));
    } catch {
      // Ignore quota errors in constrained environments
    }
  }

  clearState(): void {
    try {
      window.localStorage.removeItem(this.storageKey);
    } catch {
      // Ignore storage errors
    }
  }
}

export class SandboxWmsAdapter implements WmsIntegrationAdapter {
  readonly mode = 'Sandbox (Simulated)' as const;

  async fetchAsns(): Promise<AsnRecord[]> {
    return [];
  }

  async commitReceipt(receipt: WmsSandboxReceipt) {
    return {
      accepted: true,
      transactionId: `SANDBOX-TX-${receipt.receiptNumber}`,
      isSimulated: true,
    };
  }
}
