import { ethers } from 'ethers';

export type CanonicalPrimitive = string | number | boolean | null;
export type CanonicalValue = CanonicalPrimitive | CanonicalValue[] | { [key: string]: CanonicalValue };

/**
 * Recursively normalizes a value into a deterministic shape:
 * - sorts object keys
 * - drops undefined
 * - preserves array order
 * - converts Date to ISO string
 */
export function normalizeForCanonical(value: unknown): CanonicalValue {
  if (value === null) return null;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map((v) => normalizeForCanonical(v));
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const out: { [key: string]: CanonicalValue } = {};
    for (const key of Object.keys(obj).sort()) {
      const v = obj[key];
      if (v === undefined) continue;
      out[key] = normalizeForCanonical(v);
    }
    return out;
  }
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  return String(value);
}

export function canonicalJson(value: unknown): string {
  return JSON.stringify(normalizeForCanonical(value));
}

export function keccak256Hash(value: unknown): string {
  return ethers.keccak256(ethers.toUtf8Bytes(canonicalJson(value)));
}

export function hashVehicleId(vehicleId: string): string {
  return ethers.keccak256(ethers.toUtf8Bytes(vehicleId.trim()));
}

export function hashRepairId(repairId: string): string {
  return ethers.keccak256(ethers.toUtf8Bytes(repairId.trim()));
}

export type ReplacementPartInput = {
  partName: string;
  manufacturer: string;
  serialOrBatchNumber: string;
  warrantyDuration: string;
};

export type RepairHashPayload = {
  repairId: string;
  vehicleId: string;
  repairDate: string;
  garageName: string;
  garageWalletAddress: string;
  serviceDescription: string;
  replacementParts: ReplacementPartInput[];
  laborCost: number;
  partsCost: number;
  totalCost: number;
  notes: string;
};

function toMoney(value: unknown): number {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

function cleanString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function buildRepairHashPayload(input: {
  repairId: string;
  vehicleId: string;
  repairDate: string | Date;
  garageName: string;
  garageWalletAddress: string;
  serviceDescription: string;
  replacementParts: Array<{
    partName?: unknown;
    manufacturer?: unknown;
    serialOrBatchNumber?: unknown;
    warrantyDuration?: unknown;
  }>;
  laborCost: unknown;
  partsCost: unknown;
  totalCost: unknown;
  notes?: unknown;
}): RepairHashPayload {
  const repairDateIso = input.repairDate instanceof Date
    ? input.repairDate.toISOString()
    : new Date(input.repairDate).toISOString();

  const replacementParts = (input.replacementParts || []).map((p) => ({
    partName: cleanString(p.partName),
    manufacturer: cleanString(p.manufacturer),
    serialOrBatchNumber: cleanString(p.serialOrBatchNumber),
    warrantyDuration: cleanString(p.warrantyDuration),
  }));

  return {
    repairId: cleanString(input.repairId),
    vehicleId: cleanString(input.vehicleId),
    repairDate: repairDateIso,
    garageName: cleanString(input.garageName),
    garageWalletAddress: cleanString(input.garageWalletAddress).toLowerCase(),
    serviceDescription: cleanString(input.serviceDescription),
    replacementParts,
    laborCost: toMoney(input.laborCost),
    partsCost: toMoney(input.partsCost),
    totalCost: toMoney(input.totalCost),
    notes: cleanString(input.notes),
  };
}

export function computeRepairHash(payload: RepairHashPayload): string {
  return keccak256Hash(payload);
}
