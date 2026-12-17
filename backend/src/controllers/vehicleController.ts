import type { Request, Response } from 'express';
import crypto from 'crypto';
import { VehicleModel } from '../models/Vehicle';
import { RepairModel } from '../models/RepairRecord';

function asString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function makeVehicleId(): string {
  // UUID is unique and non-guessable; prefix aids readability.
  return `VEH-${crypto.randomUUID()}`;
}

export async function createVehicle(req: Request, res: Response): Promise<void> {
  const vehicleMake = asString(req.body.vehicleMake);
  const vehicleModel = asString(req.body.vehicleModel);
  const manufacturingYear = Number(req.body.manufacturingYear);

  if (!vehicleMake) {
    res.status(400).json({ error: 'vehicleMake is required.' });
    return;
  }
  if (!vehicleModel) {
    res.status(400).json({ error: 'vehicleModel is required.' });
    return;
  }
  if (!Number.isInteger(manufacturingYear) || manufacturingYear < 1900 || manufacturingYear > 2100) {
    res.status(400).json({ error: 'manufacturingYear must be a valid year between 1900 and 2100.' });
    return;
  }

  let vehicleId = makeVehicleId();
  if (await VehicleModel.exists({ vehicleId })) {
    vehicleId = makeVehicleId();
  }

  const vehicle = await VehicleModel.create({
    vehicleId,
    vehicleMake,
    vehicleModel,
    manufacturingYear,
  });

  res.status(201).json({ vehicle });
}

export async function listVehicles(_req: Request, res: Response): Promise<void> {
  const vehicles = await VehicleModel.find().sort({ createdAt: -1 }).lean();
  res.json({ vehicles });
}

export async function getVehicle(req: Request, res: Response): Promise<void> {
  const id = asString(req.params.id);
  const vehicle = await VehicleModel.findOne({ vehicleId: id }).lean();
  if (!vehicle) {
    res.status(404).json({ error: 'Vehicle not found.' });
    return;
  }
  res.json({ vehicle });
}

export async function getVehicleRepairs(req: Request, res: Response): Promise<void> {
  const id = asString(req.params.id);
  const vehicle = await VehicleModel.findOne({ vehicleId: id }).lean();
  if (!vehicle) {
    res.status(404).json({ error: 'Vehicle not found.' });
    return;
  }
  const repairs = await RepairModel.find({ vehicleId: id })
    .sort({ repairDate: -1, createdAt: -1 })
    .lean();
  res.json({ vehicle, repairs });
}
