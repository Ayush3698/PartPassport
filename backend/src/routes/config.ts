import { Router } from 'express';
import { getBlockchainConfig } from '../controllers/configController';
import { getStats } from '../controllers/statsController';
import { asyncHandler } from '../utils/asyncHandler';

export const configRouter = Router();

configRouter.get('/config/blockchain', asyncHandler(getBlockchainConfig));
configRouter.get('/stats', asyncHandler(getStats));
