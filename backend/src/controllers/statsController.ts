import type { Request, Response } from 'express';
import { VehicleModel } from '../models/Vehicle';
import { RepairRecordModel } from '../models/RepairRecord';
import { getReadContract } from '../services/blockchain';
import { buildRepairHashPayload, sha256Hex } from '../utils/hash';

export async function getStats(_req: Request, res: Response): Promise<void> {
  const [totalVehicles, totalRepairs, onChainRepairs, recentRepairs] = await Promise.all([
    VehicleModel.countDocuments(),
    RepairRecordModel.countDocuments(),
    RepairRecordModel.countDocuments({ onChain: true }),
    RepairRecordModel.find().sort({ createdAt: -1 }).limit(6).lean(),
  ]);

  // Verify integrity for recent on-chain repairs (best-effort, capped).
  // IMPORTANT: recompute hash from the actual DB data (not the stored hash field)
  // so tampering with record fields is detected.
  let tamperedCount = 0;
  let verifiedCount = 0;
  const contract = getReadContract();
  const toCheck = await RepairRecordModel.find({ onChain: true }).sort({ createdAt: -1 }).limit(25).lean();
  if (contract) {
    for (const r of toCheck) {
      try {
        const exists: boolean = await contract.repairExists(r.repairIdHash);
        if (!exists) { tamperedCount++; continue; }
        const rec = await contract.getRepair(r.repairIdHash);
        const payload = buildRepairHashPayload({
          repairId: r.repairId,
          vehicleVin: r.vehicleVin,
          garageName: r.garageName,
          garageAddress: r.garageAddress || '',
          serviceDescription: r.serviceDescription,
          serviceDate: r.serviceDate instanceof Date ? r.serviceDate.toISOString() : new Date(r.serviceDate as any).toISOString(),
          parts: (r.parts || []).map((p: any) => ({
            name: p.name,
            manufacturer: p.manufacturer || '',
            serialNumber: p.serialNumber || '',
            warrantyMonths: p.warrantyMonths || 0,
            cost: p.cost || 0,
          })),
          laborCost: r.laborCost,
          partsCost: r.partsCost,
          totalCost: r.totalCost,
        });
        const recalculated = sha256Hex(payload);
        if (String(rec.recordHash).toLowerCase() === recalculated.toLowerCase()) verifiedCount++;
        else tamperedCount++;
      } catch {
        // ignore per-record errors
      }
    }
  } else {
    // No contract configured: cannot verify on-chain, don't guess.
    verifiedCount = 0;
  }

  res.json({
    stats: {
      totalVehicles,
      totalRepairs,
      onChainRepairs,
      verifiedRepairs: verifiedCount,
      tamperedRepairs: tamperedCount,
      pendingRepairs: Math.max(totalRepairs - onChainRepairs, 0),
    },
    recentRepairs,
  });
}
