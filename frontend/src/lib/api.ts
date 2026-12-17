import { config } from './config';

export class ApiError extends Error {
  status: number;
  body: unknown;
  constructor(message: string, status: number, body: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${config.apiUrl}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    ...init,
  });
  const text = await res.text();
  let data: unknown = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    const msg = (data && typeof data === 'object' && 'error' in (data as any) && (data as any).error)
      ? String((data as any).error)
      : `Request failed (${res.status})`;
    throw new ApiError(msg, res.status, data);
  }
  return data as T;
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'POST', body: JSON.stringify(body ?? {}) }),
};

export type Vehicle = {
  _id: string;
  vin: string;
  make: string;
  model: string;
  year: number;
  plateNumber?: string;
  ownerName?: string;
  color?: string;
  vehicleIdHash: string;
  createdAt: string;
  updatedAt: string;
  repairCount?: number;
};

export type RepairPart = {
  name: string;
  manufacturer?: string;
  serialNumber?: string;
  warrantyMonths?: number;
  cost: number;
};

export type RepairRecord = {
  _id: string;
  repairId: string;
  vehicle: string;
  vehicleVin: string;
  vehicleIdHash: string;
  repairIdHash: string;
  recordHash: string;
  garageName: string;
  garageAddress?: string;
  garageWallet?: string;
  serviceDescription: string;
  parts: RepairPart[];
  laborCost: number;
  partsCost: number;
  totalCost: number;
  serviceDate: string;
  txHash?: string;
  blockNumber?: number | null;
  chainTimestamp?: number | null;
  onChain: boolean;
  createdAt: string;
  updatedAt: string;
};

export type StatsResponse = {
  stats: {
    totalVehicles: number;
    totalRepairs: number;
    onChainRepairs: number;
    verifiedRepairs: number;
    tamperedRepairs: number;
    pendingRepairs: number;
  };
  recentRepairs: RepairRecord[];
};

export type BlockchainConfig = {
  contractAddress: string | null;
  chainId: number;
  rpcUrl: string;
  abi: unknown[];
  configured: boolean;
};

export type VerifyResponse = {
  repairId: string;
  status: 'verified' | 'tampered' | 'not_on_chain' | 'unconfigured';
  storedHash: string;
  recalculatedHash: string;
  hashesMatchLocal: boolean;
  onChain: {
    found: boolean;
    vehicleIdHash?: string;
    repairIdHash?: string;
    recordHash?: string;
    garage?: string;
    timestamp?: number;
    matches?: boolean;
    error?: string;
  };
  repair: RepairRecord;
};
