import { ethers } from 'ethers';
import { env } from '../config/env';
import fs from 'fs';
import path from 'path';

/**
 * Minimal ABI slice for reading/verifying records.
 * The full ABI is exported by the blockchain package (blockchain/abi/PartPassport.json)
 * after compile/deploy and is served to the frontend via the config endpoint.
 */
export const PART_PASSPORT_ABI = [
  'function recordRepair(bytes32 vehicleIdHash, bytes32 repairIdHash, bytes32 recordHash)',
  'function getRepair(bytes32 repairIdHash) view returns (tuple(bytes32 vehicleIdHash, bytes32 repairIdHash, bytes32 recordHash, address garage, uint256 timestamp, bool exists))',
  'function repairExists(bytes32 repairIdHash) view returns (bool)',
  'function repairCount() view returns (uint256)',
  'event RepairRecorded(bytes32 indexed vehicleIdHash, bytes32 indexed repairIdHash, bytes32 recordHash, address indexed garage, uint256 timestamp)',
];

let provider: ethers.JsonRpcProvider | null = null;

export function getProvider(): ethers.JsonRpcProvider {
  if (!provider) {
    provider = new ethers.JsonRpcProvider(env.blockchainRpcUrl);
  }
  return provider;
}

export function getReadContract(): ethers.Contract | null {
  if (!env.contractAddress) return null;
  return new ethers.Contract(env.contractAddress, PART_PASSPORT_ABI, getProvider());
}

export async function getBlockchainStatus(): Promise<{
  configured: boolean;
  connected: boolean;
  chainId: number | null;
  contractAddress: string | null;
}> {
  const configured = Boolean(env.contractAddress);
  try {
    const network = await getProvider().getNetwork();
    return {
      configured,
      connected: true,
      chainId: Number(network.chainId),
      contractAddress: env.contractAddress || null,
    };
  } catch {
    return {
      configured,
      connected: false,
      chainId: null,
      contractAddress: env.contractAddress || null,
    };
  }
}

export type OnChainRepairRecord = {
  vehicleIdHash: string;
  repairIdHash: string;
  recordHash: string;
  garage: string;
  timestamp: number;
  exists: boolean;
};

export async function fetchRepairFromChain(repairIdHash: string): Promise<OnChainRepairRecord | null> {
  const contract = getReadContract();
  if (!contract) {
    throw new Error('Blockchain contract is not configured on the backend.');
  }

  const exists: boolean = await contract.repairExists(repairIdHash);
  if (!exists) return null;

  const record = await contract.getRepair(repairIdHash);
  return {
    vehicleIdHash: String(record.vehicleIdHash),
    repairIdHash: String(record.repairIdHash),
    recordHash: String(record.recordHash),
    garage: String(record.garage),
    timestamp: Number(record.timestamp),
    exists: Boolean(record.exists),
  };
}

export function loadAbiForFrontend(): unknown[] {
  // Prefer the ABI exported by the blockchain package (generated on compile/deploy).
  const candidates = [
    path.resolve(process.cwd(), '../blockchain/abi/PartPassport.json'),
    path.resolve(process.cwd(), 'blockchain/abi/PartPassport.json'),
    path.resolve(__dirname, '../../../blockchain/abi/PartPassport.json'),
    path.resolve(__dirname, '../../../blockchain/artifacts/contracts/PartPassport.sol/PartPassport.json'),
  ];
  for (const p of candidates) {
    try {
      if (!fs.existsSync(p)) continue;
      const raw = JSON.parse(fs.readFileSync(p, 'utf-8')) as { abi?: unknown[] } | unknown[];
      if (Array.isArray(raw)) return raw;
      if (raw && Array.isArray((raw as { abi?: unknown[] }).abi)) return (raw as { abi: unknown[] }).abi;
    } catch {
      // ignore and continue
    }
  }
  // Fallback: human-readable ABI (ethers v6 accepts it)
  return PART_PASSPORT_ABI;
}
