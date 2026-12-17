import type { Request, Response } from 'express';
import crypto from 'crypto';
import { ethers } from 'ethers';
import { VehicleModel } from '../models/Vehicle';
import { RepairModel, type BlockchainStatus } from '../models/RepairRecord';
import {
  buildRepairHashPayload,
  computeRepairHash,
  hashRepairId,
  hashVehicleId,
} from '../utils/hash';
import { fetchRepairFromChain } from '../services/blockchain';

function asString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function asNumber(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : NaN;
}

function makeRepairId(): string {
  return `REP-${crypto.randomUUID()}`;
}

function isValidDate(value: string): boolean {
  if (!value) return false;
  const d = new Date(value);
  return !Number.isNaN(d.getTime());
}

function normalizeParts(input: unknown): Array<{
  partName: string;
  manufacturer: string;
  serialOrBatchNumber: string;
  warrantyDuration: string;
}> {
  if (!Array.isArray(input)) return [];
  return input.map((p) => {
    const obj = p && typeof p === 'object' ? (p as Record<string, unknown>) : {};
    return {
      partName: asString(obj.partName ?? obj.name),
      manufacturer: asString(obj.manufacturer),
      serialOrBatchNumber: asString(obj.serialOrBatchNumber ?? obj.serialNumber ?? obj.batchNumber),
      warrantyDuration: asString(
        obj.warrantyDuration ??
          (obj.warrantyMonths !== undefined ? `${obj.warrantyMonths} months` : '')
      ),
    };
  });
}

function parseMoney(name: string, value: unknown): { ok: true; value: number } | { ok: false; error: string } {
  const n = asNumber(value);
  if (!Number.isFinite(n) || n < 0) {
    return { ok: false, error: `${name} must be a non-negative number.` };
  }
  return { ok: true, value: Math.round(n * 100) / 100 };
}

export async function createRepair(req: Request, res: Response): Promise<void> {
  const vehicleId = asString(req.body.vehicleId);
  const repairDateRaw = asString(req.body.repairDate);
  const garageName = asString(req.body.garageName);
  const garageWalletAddress = asString(req.body.garageWalletAddress ?? req.body.garageWallet);
  const serviceDescription = asString(req.body.serviceDescription);
  const notes = asString(req.body.notes);
  const replacementParts = normalizeParts(req.body.replacementParts ?? req.body.parts);

  if (!vehicleId) {
    res.status(400).json({ error: 'vehicleId is required.' });
    return;
  }
  if (!isValidDate(repairDateRaw)) {
    res.status(400).json({ error: 'repairDate must be a valid date (ISO string recommended).' });
    return;
  }
  if (!garageName) {
    res.status(400).json({ error: 'garageName is required.' });
    return;
  }
  if (!garageWalletAddress) {
    res.status(400).json({ error: 'garageWalletAddress is required.' });
    return;
  }
  if (!ethers.isAddress(garageWalletAddress)) {
    res.status(400).json({ error: 'garageWalletAddress must be a valid Ethereum address.' });
    return;
  }
  if (!serviceDescription) {
    res.status(400).json({ error: 'serviceDescription is required.' });
    return;
  }
  if (replacementParts.length === 0) {
    res.status(400).json({ error: 'At least one replacement part is required.' });
    return;
  }
  for (const part of replacementParts) {
    if (!part.partName) {
      res.status(400).json({ error: 'Each replacement part must include partName.' });
      return;
    }
  }

  const labor = parseMoney('laborCost', req.body.laborCost);
  if (!labor.ok) { res.status(400).json({ error: labor.error }); return; }
  const parts = parseMoney('partsCost', req.body.partsCost);
  if (!parts.ok) { res.status(400).json({ error: parts.error }); return; }
  const total = parseMoney('totalCost', req.body.totalCost);
  if (!total.ok) { res.status(400).json({ error: total.error }); return; }

  const expectedTotal = Math.round((labor.value + parts.value) * 100) / 100;
  if (Math.abs(expectedTotal - total.value) > 0.01) {
    res.status(400).json({
      error: `totalCost must equal laborCost + partsCost (${expectedTotal.toFixed(2)}).`,
    });
    return;
  }

  const vehicle = await VehicleModel.findOne({ vehicleId }).lean();
  if (!vehicle) {
    res.status(404).json({
      error: 'Vehicle not found. Register the vehicle before creating repairs.',
    });
    return;
  }

  let repairId = makeRepairId();
  if (await RepairModel.exists({ repairId })) {
    repairId = makeRepairId();
  }

  const payload = buildRepairHashPayload({
    repairId,
    vehicleId,
    repairDate: repairDateRaw,
    garageName,
    garageWalletAddress,
    serviceDescription,
    replacementParts,
    laborCost: labor.value,
    partsCost: parts.value,
    totalCost: total.value,
    notes,
  });

  const recordHash = computeRepairHash(payload);
  const vehicleIdHash = hashVehicleId(vehicleId);
  const repairIdHash = hashRepairId(repairId);

  const repair = await RepairModel.create({
    repairId,
    vehicleId,
    repairDate: new Date(payload.repairDate),
    garageName: payload.garageName,
    garageWalletAddress: payload.garageWalletAddress,
    serviceDescription: payload.serviceDescription,
    replacementParts: payload.replacementParts,
    laborCost: payload.laborCost,
    partsCost: payload.partsCost,
    totalCost: payload.totalCost,
    notes: payload.notes,
    recordHash,
    vehicleIdHash,
    repairIdHash,
    transactionHash: '',
    blockNumber: null,
    blockchainStatus: 'PENDING',
  });

  // Return hashes for the frontend to submit on-chain via MetaMask.
  res.status(201).json({
    repair,
    chainPayload: {
      vehicleIdHash,
      repairIdHash,
      recordHash,
    },
  });
}

export async function getRepair(req: Request, res: Response): Promise<void> {
  const id = asString(req.params.id);
  const repair = await RepairModel.findOne({ repairId: id }).lean();
  if (!repair) {
    res.status(404).json({ error: 'Repair record not found.' });
    return;
  }
  res.json({ repair });
}

export async function confirmRepairOnChain(req: Request, res: Response): Promise<void> {
  const id = asString(req.params.id);
  const transactionHash = asString(req.body.transactionHash ?? req.body.txHash);
  const blockNumberRaw = req.body.blockNumber;
  const statusRaw = asString(req.body.blockchainStatus).toUpperCase();

  if (!transactionHash) {
    res.status(400).json({ error: 'transactionHash is required.' });
    return;
  }
  if (!/^0x([A-Fa-f0-9]{64})$/.test(transactionHash)) {
    res.status(400).json({ error: 'transactionHash must be a valid 32-byte hex hash.' });
    return;
  }

  let blockNumber: number | null = null;
  if (blockNumberRaw !== undefined && blockNumberRaw !== null && blockNumberRaw !== '') {
    const n = Number(blockNumberRaw);
    if (!Number.isInteger(n) || n < 0) {
      res.status(400).json({ error: 'blockNumber must be a non-negative integer.' });
      return;
    }
    blockNumber = n;
  }

  let blockchainStatus: BlockchainStatus = 'CONFIRMED';
  if (statusRaw) {
    if (statusRaw === 'CONFIRMED' || statusRaw === 'FAILED' || statusRaw === 'PENDING') {
      blockchainStatus = statusRaw as BlockchainStatus;
    } else {
      res.status(400).json({
        error: 'blockchainStatus must be PENDING, CONFIRMED, or FAILED.',
      });
      return;
    }
  }

  const repair = await RepairModel.findOne({ repairId: id });
  if (!repair) {
    res.status(404).json({ error: 'Repair record not found.' });
    return;
  }

  // Once anchored, transaction metadata is locked too. Idempotent replay is harmless.
  if (repair.blockchainStatus === 'CONFIRMED') {
    const sameTx = repair.transactionHash.toLowerCase() === transactionHash.toLowerCase();
    const sameBlock = repair.blockNumber === blockNumber;
    if (!sameTx || !sameBlock || blockchainStatus !== 'CONFIRMED') {
      res.status(409).json({
        error: 'This repair is already confirmed on-chain and cannot be modified.',
      });
      return;
    }
    res.json({ repair });
    return;
  }

  repair.transactionHash = transactionHash;
  repair.blockNumber = blockNumber;
  repair.blockchainStatus = blockchainStatus;
  await repair.save();

  res.json({ repair });
}

export async function verifyRepair(req: Request, res: Response): Promise<void> {
  const id = asString(req.params.id);
  const repair = await RepairModel.findOne({ repairId: id }).lean();
  if (!repair) {
    res.status(404).json({ error: 'Repair record not found.' });
    return;
  }

  // Recompute every hash from the ACTUAL stored repair data. The hash in Mongo
  // is only a cache and is never treated as the source of truth.
  const vehicleIdHash = hashVehicleId(repair.vehicleId);
  const repairIdHash = hashRepairId(repair.repairId);

  const payload = buildRepairHashPayload({
    repairId: repair.repairId,
    vehicleId: repair.vehicleId,
    repairDate: repair.repairDate,
    garageName: repair.garageName,
    garageWalletAddress: repair.garageWalletAddress,
    serviceDescription: repair.serviceDescription,
    replacementParts: (repair.replacementParts || []).map((p) => ({
      partName: p.partName,
      manufacturer: p.manufacturer,
      serialOrBatchNumber: p.serialOrBatchNumber,
      warrantyDuration: p.warrantyDuration,
    })),
    laborCost: repair.laborCost,
    partsCost: repair.partsCost,
    totalCost: repair.totalCost,
    notes: repair.notes || '',
  });
  const recalculatedHash = computeRepairHash(payload);

  let onChain: {
    found: boolean;
    vehicleIdHash?: string;
    repairIdHash?: string;
    recordHash?: string;
    garage?: string;
    timestamp?: number;
    matches?: boolean;
    error?: string;
  };

  try {
    const chainRecord = await fetchRepairFromChain(repairIdHash);
    if (!chainRecord) {
      onChain = { found: false };
    } else {
      const recordMatches = chainRecord.recordHash.toLowerCase() === recalculatedHash.toLowerCase();
      const vehicleMatches = chainRecord.vehicleIdHash.toLowerCase() === vehicleIdHash.toLowerCase();
      const repairIdMatches = chainRecord.repairIdHash.toLowerCase() === repairIdHash.toLowerCase();
      onChain = {
        found: true,
        vehicleIdHash: chainRecord.vehicleIdHash,
        repairIdHash: chainRecord.repairIdHash,
        recordHash: chainRecord.recordHash,
        garage: chainRecord.garage,
        timestamp: chainRecord.timestamp,
        matches: recordMatches && vehicleMatches && repairIdMatches,
      };
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to read from blockchain.';
    if (message.toLowerCase().includes('not configured')) {
      res.status(503).json({
        status: 'NOT_CONFIGURED',
        message,
        repairId: repair.repairId,
        recalculatedHash,
        storedHash: repair.recordHash,
        hashesMatchStored: repair.recordHash.toLowerCase() === recalculatedHash.toLowerCase(),
        onChain: { found: false, error: message },
        repair,
      });
      return;
    }
    res.status(502).json({
      status: 'BLOCKCHAIN_ERROR',
      message,
      repairId: repair.repairId,
      recalculatedHash,
      storedHash: repair.recordHash,
      hashesMatchStored: repair.recordHash.toLowerCase() === recalculatedHash.toLowerCase(),
      onChain: { found: false, error: message },
      repair,
    });
    return;
  }

  let status: 'VERIFIED' | 'TAMPERED' | 'NOT_ON_CHAIN';
  let message: string;
  if (!onChain.found) {
    status = 'NOT_ON_CHAIN';
    message = 'No on-chain record exists for this repair. It may not have been submitted to the blockchain yet.';
  } else if (onChain.matches) {
    status = 'VERIFIED';
    message = 'The recalculated repair hash matches the on-chain record. The record is authentic.';
  } else {
    status = 'TAMPERED';
    message = 'The recalculated repair hash does NOT match the on-chain record. The off-chain data may have been modified.';
  }

  res.json({
    status,
    message,
    repairId: repair.repairId,
    recalculatedHash,
    storedHash: repair.recordHash,
    hashesMatchStored: repair.recordHash.toLowerCase() === recalculatedHash.toLowerCase(),
    onChain,
    repair,
  });
}
