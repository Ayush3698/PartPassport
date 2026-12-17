import { Router } from 'express';
import { createVehicle, getVehicle, getVehiclePassport, listVehicles } from '../controllers/vehicleController';
import { asyncHandler } from '../utils/asyncHandler';

export const vehiclesRouter = Router();

vehiclesRouter.post('/vehicles', asyncHandler(createVehicle));
vehiclesRouter.get('/vehicles', asyncHandler(listVehicles));
// Public passport view (by VIN) - used by QR code
vehiclesRouter.get('/passport/:vin', asyncHandler(getVehiclePassport));
// Vehicle detail + repairs by VIN
vehiclesRouter.get('/vehicles/:vin', asyncHandler(getVehicle));
vehiclesRouter.get('/vehicles/:vin/repairs', asyncHandler(getVehicle));
