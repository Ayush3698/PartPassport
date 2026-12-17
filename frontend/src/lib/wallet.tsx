import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { BrowserProvider, Contract, type Eip1193Provider } from 'ethers';
import { api, type BlockchainConfig } from './api';

type Ethereum = Eip1193Provider & {
  on?: (event: string, handler: (...args: any[]) => void) => void;
  removeListener?: (event: string, handler: (...args: any[]) => void) => void;
  request: (args: { method: string; params?: unknown[] | object }) => Promise<any>;
};

declare global {
  interface Window {
    ethereum?: Ethereum;
  }
}

type WalletState = {
  account: string | null;
  chainId: number | null;
  connecting: boolean;
  error: string | null;
  hasProvider: boolean;
  config: BlockchainConfig | null;
  configLoading: boolean;
  connect: () => Promise<string | null>;
  disconnect: () => void;
  ensureCorrectNetwork: () => Promise<boolean>;
  getContract: () => Promise<Contract>;
  refreshConfig: () => Promise<BlockchainConfig | null>;
};

const WalletContext = createContext<WalletState | null>(null);

const HARDHAT_CHAIN_HEX = '0x7a69'; // 31337

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [account, setAccount] = useState<string | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [config, setConfig] = useState<BlockchainConfig | null>(null);
  const [configLoading, setConfigLoading] = useState(true);

  const hasProvider = typeof window !== 'undefined' && !!window.ethereum;

  const refreshConfig = useCallback(async () => {
    try {
      setConfigLoading(true);
      const c = await api.get<BlockchainConfig>('/api/config/blockchain');
      setConfig(c);
      return c;
    } catch (e) {
      // keep null; UI will show config error
      setConfig(null);
      return null;
    } finally {
      setConfigLoading(false);
    }
  }, []);

  useEffect(() => { refreshConfig(); }, [refreshConfig]);

  useEffect(() => {
    if (!window.ethereum) return;
    const eth = window.ethereum;
    const handleAccounts = (accs: string[]) => {
      setAccount(accs && accs.length > 0 ? accs[0] : null);
    };
    const handleChain = (hex: string) => {
      try { setChainId(parseInt(hex, 16)); } catch { setChainId(null); }
    };
    eth.request({ method: 'eth_accounts' }).then(handleAccounts).catch(() => {});
    eth.request({ method: 'eth_chainId' }).then(handleChain).catch(() => {});
    eth.on?.('accountsChanged', handleAccounts);
    eth.on?.('chainChanged', handleChain);
    return () => {
      eth.removeListener?.('accountsChanged', handleAccounts);
      eth.removeListener?.('chainChanged', handleChain);
    };
  }, []);

  const connect = useCallback(async () => {
    setError(null);
    if (!window.ethereum) {
      setError('MetaMask is not installed. Install the MetaMask extension to continue.');
      return null;
    }
    try {
      setConnecting(true);
      const accs: string[] = await window.ethereum.request({ method: 'eth_requestAccounts' });
      const a = accs && accs.length > 0 ? accs[0] : null;
      setAccount(a);
      const hex: string = await window.ethereum.request({ method: 'eth_chainId' });
      setChainId(parseInt(hex, 16));
      return a;
    } catch (e: any) {
      if (e?.code === 4001) setError('Connection request was rejected in MetaMask.');
      else setError(e?.message || 'Failed to connect wallet.');
      return null;
    } finally {
      setConnecting(false);
    }
  }, []);

  const disconnect = useCallback(() => {
    // MetaMask cannot be programmatically disconnected; we clear local state.
    setAccount(null);
    setError(null);
  }, []);

  const ensureCorrectNetwork = useCallback(async () => {
    if (!window.ethereum) {
      setError('MetaMask is not installed.');
      return false;
    }
    const expected = config?.chainId ?? 31337;
    const hexExpected = '0x' + expected.toString(16);
    try {
      const currentHex: string = await window.ethereum.request({ method: 'eth_chainId' });
      if (parseInt(currentHex, 16) === expected) return true;
      try {
        await window.ethereum.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: hexExpected }] });
        setChainId(expected);
        return true;
      } catch (switchErr: any) {
        // If the chain is unknown to MetaMask, add it (useful for local Hardhat).
        if (switchErr?.code === 4902) {
          await window.ethereum.request({
            method: 'wallet_addEthereumChain',
            params: [{
              chainId: hexExpected,
              chainName: expected === 31337 ? 'Hardhat Local' : `Chain ${expected}`,
              rpcUrls: [config?.rpcUrl || 'http://127.0.0.1:8545'],
              nativeCurrency: { name: 'ETH', symbol: 'ETH', decimals: 18 },
            }],
          });
          setChainId(expected);
          return true;
        }
        if (switchErr?.code === 4001) {
          setError('Network switch was rejected. Please switch to the correct network in MetaMask.');
        } else {
          setError(switchErr?.message || 'Failed to switch network.');
        }
        return false;
      }
    } catch (e: any) {
      setError(e?.message || 'Failed to verify network.');
      return false;
    }
  }, [config]);

  const getContract = useCallback(async () => {
    if (!window.ethereum) throw new Error('MetaMask is not installed.');
    const cfg = config || (await refreshConfig());
    if (!cfg?.contractAddress) throw new Error('Contract address is not configured. Deploy the contract and set CONTRACT_ADDRESS in backend/.env.');
    if (!cfg.abi || !Array.isArray(cfg.abi) || cfg.abi.length === 0) throw new Error('Contract ABI is not available.');
    const ok = await ensureCorrectNetwork();
    if (!ok) throw new Error('Wrong network. Please switch to the supported Hardhat local network (chain 31337).');
    const provider = new BrowserProvider(window.ethereum);
    const signer = await provider.getSigner();
    return new Contract(cfg.contractAddress, cfg.abi as any, signer);
  }, [config, ensureCorrectNetwork, refreshConfig]);

  const value = useMemo<WalletState>(() => ({
    account, chainId, connecting, error, hasProvider, config, configLoading,
    connect, disconnect, ensureCorrectNetwork, getContract, refreshConfig,
  }), [account, chainId, connecting, error, hasProvider, config, configLoading, connect, disconnect, ensureCorrectNetwork, getContract, refreshConfig]);

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export function useWallet() {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error('useWallet must be used within WalletProvider');
  return ctx;
}

export function isUserRejected(err: any): boolean {
  return err?.code === 4001 || err?.code === 'ACTION_REJECTED' || /user rejected|denied/i.test(err?.message || '');
}

export function friendlyTxError(err: any): string {
  if (isUserRejected(err)) return 'Transaction was rejected in MetaMask.';
  const msg = err?.reason || err?.shortMessage || err?.message || 'Transaction failed.';
  if (/Repair ID already exists/i.test(msg)) return 'This repair ID has already been recorded on-chain.';
  if (/Vehicle ID hash required|Repair ID hash required|Record hash required/i.test(msg)) return 'Invalid record data. Please re-create the repair and try again.';
  if (/network|chain/i.test(msg) && /wrong|unsupported|mismatch/i.test(msg)) return 'Unsupported network. Switch MetaMask to the local Hardhat network (chain 31337).';
  return msg;
}
