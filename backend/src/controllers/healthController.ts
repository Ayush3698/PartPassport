import type { Request, Response } from 'express';
import { getDbState } from '../config/db';
import { getBlockchainStatus } from '../services/blockchain';

export async function healthCheck(_req: Request, res: Response): Promise<void> {
  const blockchain = await getBlockchainStatus();
  const dbState = getDbState();
  const ok = dbState === 'connected';

  res.status(ok ? 200 : 503).json({
    status: ok ? 'ok' : 'degraded',
    service: 'partpassport-backend',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    database: { state: dbState },
    blockchain,
  });
}
