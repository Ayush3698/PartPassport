import type { Request, Response } from 'express';
import { env } from '../config/env';
import { getBlockchainStatus, loadAbiForFrontend } from '../services/blockchain';

export async function getBlockchainConfig(_req: Request, res: Response): Promise<void> {
  const abi = loadAbiForFrontend();
  const status = await getBlockchainStatus();

  res.json({
    contractAddress: env.contractAddress || null,
    chainId: status.chainId ?? 31337,
    rpcUrl: env.blockchainRpcUrl,
    abi,
    configured: Boolean(env.contractAddress),
    connected: status.connected,
  });
}
