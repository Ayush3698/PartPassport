import { Router } from 'express';
import { confirmRepairOnChain, createRepair, getRepair, listRepairs, verifyRepair } from '../controllers/repairController';
import { asyncHandler } from '../utils/asyncHandler';

export const repairsRouter = Router();

repairsRouter.get('/repairs', asyncHandler(listRepairs));
repairsRouter.post('/repairs', asyncHandler(createRepair));
repairsRouter.get('/repairs/:repairId', asyncHandler(getRepair));
repairsRouter.get('/repairs/:repairId/verify', asyncHandler(verifyRepair));
// Primary endpoint used by frontend after MetaMask confirmation
repairsRouter.post('/repairs/:repairId/confirm', asyncHandler(confirmRepairOnChain));
// Backward-compatible alias
repairsRouter.patch('/repairs/:repairId/chain-confirmation', asyncHandler(confirmRepairOnChain));
