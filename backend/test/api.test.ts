import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { ethers } from 'ethers';
import { MongoMemoryServer } from 'mongodb-memory-server';

const ROOT = path.resolve(__dirname, '../..');
const BLOCKCHAIN_DIR = path.join(ROOT, 'blockchain');
const RPC_URL = process.env.TEST_RPC_URL ?? 'http://127.0.0.1:8545';
// Hardhat's first default account (local development only, never used in production).
const LOCAL_PRIVATE_KEY = '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';

let mongo: MongoMemoryServer;
let hardhatNode: ChildProcess;
let server: ReturnType<ReturnType<typeof import('../src/app').createApp>['listen']>;
let apiBase: string;
let contract: ethers.Contract;
let RepairModel: typeof import('../src/models/RepairRecord').RepairModel;

let vehicleId: string;
let repairId: string;
let repairIdHash: string;
let vehicleIdHash: string;
let recordHash: string;

async function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForRpc(provider: ethers.JsonRpcProvider, attempts = 180): Promise<void> {
  for (let i = 0; i < attempts; i++) {
    try {
      await provider.getNetwork();
      return;
    } catch {
      await delay(500);
    }
  }
  throw new Error('Hardhat RPC did not become ready in time.');
}

type ApiResponse<T = Record<string, unknown>> = {
  status: number;
  body: T;
};

async function request<T = Record<string, unknown>>(
  method: string,
  route: string,
  body?: unknown
): Promise<ApiResponse<T>> {
  const res = await fetch(`${apiBase}${route}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return {
    status: res.status,
    body: (text ? JSON.parse(text) : {}) as T,
  };
}

before(async () => {
  mongo = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongo.getUri();
  process.env.BLOCKCHAIN_RPC_URL = RPC_URL;
  process.env.CLIENT_ORIGIN = 'http://localhost:5173';
  process.env.NODE_ENV = 'test';

  // Reuse an already-running node via TEST_RPC_URL, or start one for this test run.
  if (!process.env.TEST_RPC_URL) {
    const hardhatCli = path.join(
      BLOCKCHAIN_DIR,
      'node_modules/hardhat/internal/cli/cli.js'
    );
    hardhatNode = spawn(process.execPath, [hardhatCli, 'node'], {
      cwd: BLOCKCHAIN_DIR,
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: true,
    });
    hardhatNode.stdout?.on('data', () => {});
    hardhatNode.stderr?.on('data', (chunk) => process.stderr.write(chunk));
  }

  const provider = new ethers.JsonRpcProvider(RPC_URL);
  await waitForRpc(provider);

  const artifactPath = path.join(
    BLOCKCHAIN_DIR,
    'artifacts/contracts/PartPassport.sol/PartPassport.json'
  );
  if (!fs.existsSync(artifactPath)) {
    throw new Error('Compile the contract first: cd blockchain && npm run build');
  }
  const artifact = JSON.parse(fs.readFileSync(artifactPath, 'utf-8')) as {
    abi: ethers.InterfaceAbi;
    bytecode: string;
  };

  const wallet = new ethers.Wallet(LOCAL_PRIVATE_KEY, provider);
  const factory = new ethers.ContractFactory(artifact.abi, artifact.bytecode, wallet);
  const deployed = await factory.deploy();
  await deployed.waitForDeployment();
  const address = await deployed.getAddress();
  process.env.CONTRACT_ADDRESS = address;

  contract = new ethers.Contract(address, artifact.abi, wallet);

  // Import app modules only after env vars are set (env.ts reads process.env on load).
  const { createApp } = await import('../src/app');
  const { connectDb } = await import('../src/config/db');
  const repairModule = await import('../src/models/RepairRecord');
  RepairModel = repairModule.RepairModel;

  await connectDb();
  server = createApp().listen(0);
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  apiBase = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}, { timeout: 180_000 });

after(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  const mongoose = (await import('mongoose')).default;
  await mongoose.disconnect();
  if (hardhatNode?.pid) {
    try {
      process.kill(-hardhatNode.pid, 'SIGTERM');
    } catch {
      hardhatNode.kill('SIGTERM');
    }
  }
  if (mongo) await mongo.stop();
}, { timeout: 120_000 });

describe('PartPassport backend APIs', () => {
  it('reports healthy service with MongoDB + blockchain connected', async () => {
    const res = await request<{ status: string; database: { state: string }; blockchain: { connected: boolean } }>(
      'GET',
      '/api/health'
    );
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'ok');
    assert.equal(res.body.database.state, 'connected');
    assert.equal(res.body.blockchain.connected, true);
  });

  it('exposes blockchain config (address, chainId, ABI) to the frontend', async () => {
    const res = await request<{
      contractAddress: string;
      chainId: number;
      abi: unknown[];
      configured: boolean;
    }>('GET', '/api/config/blockchain');

    assert.equal(res.status, 200);
    assert.equal(res.body.configured, true);
    assert.match(res.body.contractAddress, /^0x[a-fA-F0-9]{40}$/);
    assert.equal(res.body.chainId, 31337);
    assert.ok(Array.isArray(res.body.abi) && res.body.abi.length > 0);
  });

  it('creates, lists and fetches vehicles by vehicleId', async () => {
    const created = await request<{ vehicle: { vehicleId: string; vehicleMake: string; createdAt: string } }>(
      'POST',
      '/api/vehicles',
      { vehicleMake: 'Toyota', vehicleModel: 'Corolla', manufacturingYear: 2020 }
    );
    assert.equal(created.status, 201);
    assert.match(created.body.vehicle.vehicleId, /^VEH-[0-9a-f-]{36}$/);
    assert.ok(created.body.vehicle.createdAt);
    vehicleId = created.body.vehicle.vehicleId;

    const listed = await request<{ vehicles: Array<{ vehicleId: string }> }>('GET', '/api/vehicles');
    assert.equal(listed.status, 200);
    assert.ok(listed.body.vehicles.some((v) => v.vehicleId === vehicleId));

    const fetched = await request<{ vehicle: { vehicleId: string } }>('GET', `/api/vehicles/${vehicleId}`);
    assert.equal(fetched.status, 200);
    assert.equal(fetched.body.vehicle.vehicleId, vehicleId);

    const missing = await request('GET', '/api/vehicles/VEH-does-not-exist');
    assert.equal(missing.status, 404);

    const invalid = await request('POST', '/api/vehicles', {
      vehicleMake: '',
      vehicleModel: 'Corolla',
      manufacturingYear: 2020,
    });
    assert.equal(invalid.status, 400);
  });

  it('creates a repair with canonical Keccak-256 hashes', async () => {
    const body = {
      vehicleId,
      repairDate: '2026-05-10T09:30:00.000Z',
      garageName: 'Ayush Auto Works',
      garageWalletAddress: '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266',
      serviceDescription: 'Replaced front brake pads and rotors',
      replacementParts: [
        {
          partName: 'Brake Pad',
          manufacturer: 'Bosch',
          serialOrBatchNumber: 'BP-001',
          warrantyDuration: '12 months',
        },
      ],
      laborCost: 150,
      partsCost: 85.5,
      totalCost: 235.5,
      notes: 'Test record',
    };

    const res = await request<{
      repair: {
        repairId: string;
        recordHash: string;
        blockchainStatus: string;
      };
      chainPayload: { vehicleIdHash: string; repairIdHash: string; recordHash: string };
    }>('POST', '/api/repairs', body);

    assert.equal(res.status, 201);
    assert.match(res.body.repair.repairId, /^REP-[0-9a-f-]{36}$/);
    assert.equal(res.body.repair.blockchainStatus, 'PENDING');
    assert.match(res.body.repair.recordHash, /^0x[a-fA-F0-9]{64}$/);
    assert.deepEqual(res.body.chainPayload, {
      vehicleIdHash: res.body.chainPayload.vehicleIdHash,
      repairIdHash: res.body.chainPayload.repairIdHash,
      recordHash: res.body.repair.recordHash,
    });

    repairId = res.body.repair.repairId;
    recordHash = res.body.repair.recordHash;
    vehicleIdHash = res.body.chainPayload.vehicleIdHash;
    repairIdHash = res.body.chainPayload.repairIdHash;

    assert.equal(vehicleIdHash, ethers.keccak256(ethers.toUtf8Bytes(vehicleId)));
    assert.equal(repairIdHash, ethers.keccak256(ethers.toUtf8Bytes(repairId)));
  });

  it('fetches a repair and its vehicle history', async () => {
    const repair = await request<{ repair: { repairId: string } }>('GET', `/api/repairs/${repairId}`);
    assert.equal(repair.status, 200);
    assert.equal(repair.body.repair.repairId, repairId);

    const history = await request<{ repairs: Array<{ repairId: string }> }>(
      'GET',
      `/api/vehicles/${vehicleId}/repairs`
    );
    assert.equal(history.status, 200);
    assert.ok(history.body.repairs.some((r) => r.repairId === repairId));

    const invalid = await request('POST', '/api/repairs', {
      vehicleId,
      repairDate: '2026-05-10',
      garageName: 'Ayush Auto Works',
      garageWalletAddress: 'not-an-address',
      serviceDescription: 'Invalid wallet should fail',
      replacementParts: [],
      laborCost: 1,
      partsCost: 0,
      totalCost: 1,
    });
    assert.equal(invalid.status, 400);
  });

  it('returns NOT_ON_CHAIN before the hashes are submitted to the contract', async () => {
    const res = await request<{
      status: string;
      recalculatedHash: string;
      onChain: { found: boolean };
    }>('GET', `/api/repairs/${repairId}/verify`);

    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'NOT_ON_CHAIN');
    assert.equal(res.body.recalculatedHash, recordHash);
    assert.equal(res.body.onChain.found, false);
  });

  it('saves transaction metadata after on-chain confirmation', async () => {
    const tx = await contract.recordRepair(vehicleIdHash, repairIdHash, recordHash);
    const receipt = await tx.wait();

    const res = await request<{
      repair: {
        transactionHash: string;
        blockNumber: number;
        blockchainStatus: string;
      };
    }>('PATCH', `/api/repairs/${repairId}/chain-confirmation`, {
      transactionHash: receipt.hash,
      blockNumber: receipt.blockNumber,
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.repair.transactionHash, receipt.hash);
    assert.equal(res.body.repair.blockNumber, receipt.blockNumber);
    assert.equal(res.body.repair.blockchainStatus, 'CONFIRMED');
  });

  it('returns VERIFIED when recalculated hash matches the on-chain source of truth', async () => {
    const res = await request<{
      status: string;
      recalculatedHash: string;
      onChain: { found: boolean; matches: boolean };
    }>('GET', `/api/repairs/${repairId}/verify`);

    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'VERIFIED');
    assert.equal(res.body.recalculatedHash, recordHash);
    assert.equal(res.body.onChain.found, true);
    assert.equal(res.body.onChain.matches, true);
  });

  it('returns TAMPERED when off-chain repair data is modified after anchoring', async () => {
    await RepairModel.updateOne(
      { repairId },
      { $set: { serviceDescription: 'Tampered service description' } }
    );

    const res = await request<{
      status: string;
      storedHash: string;
      recalculatedHash: string;
      hashesMatchStored: boolean;
      onChain: { found: boolean; matches: boolean };
    }>('GET', `/api/repairs/${repairId}/verify`);

    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'TAMPERED');
    assert.equal(res.body.storedHash, recordHash);
    assert.notEqual(res.body.recalculatedHash, recordHash);
    assert.equal(res.body.hashesMatchStored, false);
    assert.equal(res.body.onChain.found, true);
    assert.equal(res.body.onChain.matches, false);
  });

  it('does not expose an endpoint to mutate immutable repair details', async () => {
    const res = await request('PATCH', `/api/repairs/${repairId}`, {
      serviceDescription: 'Trying to rewrite history',
    });
    assert.equal(res.status, 404);

    const locked = await request('PATCH', `/api/repairs/${repairId}/chain-confirmation`, {
      transactionHash: `0x${'1'.repeat(64)}`,
      blockNumber: 999,
    });
    assert.equal(locked.status, 409);
  });

  it('serves aggregate stats', async () => {
    const res = await request<{
      stats: { totalVehicles: number; totalRepairs: number; onChainRepairs: number };
    }>('GET', '/api/stats');

    assert.equal(res.status, 200);
    assert.equal(res.body.stats.totalVehicles, 1);
    assert.equal(res.body.stats.totalRepairs, 1);
    assert.equal(res.body.stats.onChainRepairs, 1);
  });
});
