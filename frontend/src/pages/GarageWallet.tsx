import { useEffect, useState } from 'react';
import { Wallet, ShieldCheck, AlertTriangle, Network, Copy, CheckCircle2, RefreshCw, ExternalLink } from 'lucide-react';
import { useWallet } from '../lib/wallet';
import { api } from '../lib/api';
import { Notice, Badge, Spinner } from '../components/ui';
import { shortAddr } from '../lib/format';

export function GarageWallet() {
  const { account, chainId, connect, connecting, disconnect, error, hasProvider, config, configLoading, ensureCorrectNetwork, refreshConfig } = useWallet();
  const [copied, setCopied] = useState(false);
  const [chainStatus, setChainStatus] = useState<{ connected: boolean; chainId: number | null } | null>(null);
  const [checking, setChecking] = useState(false);

  const expectedChain = config?.chainId ?? 31337;
  const isCorrectNetwork = chainId !== null && chainId === expectedChain;
  const networkName = (id: number | null) => {
    if (id === null) return 'Not connected';
    if (id === 31337) return 'Hardhat Local';
    if (id === 1) return 'Ethereum Mainnet';
    if (id === 11155111) return 'Sepolia';
    if (id === 137) return 'Polygon';
    return `Chain ${id}`;
  };

  const copyAddress = async () => {
    if (!account) return;
    await navigator.clipboard.writeText(account);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const checkRpc = async () => {
    try {
      setChecking(true);
      const h = await api.get<{ blockchain: { connected: boolean; chainId: number | null } }>('/api/health');
      setChainStatus(h.blockchain);
    } catch {
      setChainStatus({ connected: false, chainId: null });
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => { checkRpc(); }, []);

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <p className="eyebrow">Blockchain identity</p>
          <h2 className="section-title">Garage Wallet</h2>
          <p className="section-lead">Connect MetaMask to sign repair records on the blockchain. Your wallet address identifies the garage that recorded the service.</p>
        </div>
      </div>

      {error && <Notice tone="error" title="Wallet error">{error}</Notice>}
      {!hasProvider && (
        <Notice tone="warn" title="MetaMask not detected">
          MetaMask is required to sign blockchain transactions. Install it from{' '}
          <a className="inline-link" href="https://metamask.io/download/" target="_blank" rel="noreferrer">metamask.io</a> and refresh this page.
        </Notice>
      )}
      {account && !isCorrectNetwork && (
        <Notice tone="error" title="Unsupported network">
          You are connected to <strong>{networkName(chainId)}</strong> (chain {chainId}). PartPassport requires <strong>{networkName(expectedChain)}</strong> (chain {expectedChain}).
          Transactions are blocked on unsupported networks.
          <div style={{ marginTop: 10 }}>
            <button className="btn btn-secondary btn-sm" onClick={ensureCorrectNetwork}><Network size={14} /> Switch network</button>
          </div>
        </Notice>
      )}

      <div className="grid-2">
        <div className="panel">
          <div className="panel-header">
            <div className="panel-title-row"><Wallet size={18} /><h3 className="panel-title">Wallet connection</h3></div>
            <Badge tone={account ? 'green' : 'neutral'}>{account ? 'Connected' : 'Not connected'}</Badge>
          </div>
          <div style={{ padding: 20 }}>
            <div className="wallet-card">
              <div className="wallet-card-icon">
                <Wallet size={28} />
              </div>
              <div className="wallet-card-body">
                <div className="wallet-card-label">Connected account</div>
                <div className="wallet-card-address">
                  {account ? <span className="mono">{account}</span> : <span className="muted">No wallet connected</span>}
                </div>
                {account && (
                  <div className="wallet-card-actions">
                    <button className="btn btn-ghost btn-sm" onClick={copyAddress}>
                      {copied ? <><CheckCircle2 size={14} /> Copied</> : <><Copy size={14} /> Copy address</>}
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="wallet-actions">
              {!account ? (
                <button className="btn btn-primary" onClick={connect} disabled={connecting || !hasProvider}>
                  {connecting ? <><Spinner size={16} /> Connecting…</> : <><Wallet size={16} /> Connect MetaMask</>}
                </button>
              ) : (
                <>
                  <button className="btn btn-secondary" onClick={disconnect}>Disconnect</button>
                  <button className="btn btn-ghost" onClick={connect} disabled={connecting}><RefreshCw size={14} /> Reconnect</button>
                </>
              )}
            </div>

            <p className="muted small" style={{ marginTop: 16 }}>
              PartPassport never asks for your private key. Transactions are signed locally in MetaMask.
            </p>
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <div className="panel-title-row"><Network size={18} /><h3 className="panel-title">Network & contract</h3></div>
          </div>
          <div className="detail-list">
            <div className="detail-list-row">
              <span className="detail-list-label">MetaMask network</span>
              <span className="detail-list-value">
                {chainId === null ? <Badge tone="neutral">Not connected</Badge> : isCorrectNetwork ? <Badge tone="green">{networkName(chainId)} ({chainId})</Badge> : <Badge tone="red">{networkName(chainId)} ({chainId})</Badge>}
              </span>
            </div>
            <div className="detail-list-row">
              <span className="detail-list-label">Required network</span>
              <span className="detail-list-value">{networkName(expectedChain)} (chain {expectedChain})</span>
            </div>
            <div className="detail-list-row">
              <span className="detail-list-label">Network status</span>
              <span className="detail-list-value">
                {account ? (isCorrectNetwork ? <span className="text-ok">Supported — transactions allowed</span> : <span className="text-danger">Unsupported — transactions blocked</span>) : <span className="muted">Connect wallet to check</span>}
              </span>
            </div>
            <div className="detail-list-row">
              <span className="detail-list-label">Backend RPC</span>
              <span className="detail-list-value">
                {chainStatus ? (chainStatus.connected ? <Badge tone="green">Connected ({chainStatus.chainId ?? '—'})</Badge> : <Badge tone="amber">Disconnected</Badge>) : <span className="muted">Checking…</span>}
                <button className="btn btn-ghost btn-sm" style={{ marginLeft: 8 }} onClick={checkRpc} disabled={checking}>{checking ? 'Checking…' : 'Refresh'}</button>
              </span>
            </div>
            <div className="detail-list-row">
              <span className="detail-list-label">Contract address</span>
              <span className="detail-list-value mono">{configLoading ? 'Loading…' : (config?.contractAddress || 'Not configured')}</span>
            </div>
            <div className="detail-list-row">
              <span className="detail-list-label">Contract config</span>
              <span className="detail-list-value">
                {configLoading ? <Badge tone="neutral">Loading</Badge> : config?.configured ? <Badge tone="green">Configured</Badge> : <Badge tone="amber">Not configured</Badge>}
              </span>
            </div>
          </div>
          <div style={{ padding: '0 20px 20px' }}>
            <button className="btn btn-ghost btn-sm" onClick={() => { refreshConfig(); checkRpc(); }}><RefreshCw size={14} /> Refresh config</button>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <div className="panel-title-row"><ShieldCheck size={18} /><h3 className="panel-title">How signing works</h3></div>
        </div>
        <div className="steps">
          <div className="step">
            <div className="step-num">1</div>
            <div>
              <div className="step-title">Connect your garage wallet</div>
              <div className="step-text">Connect MetaMask on the local Hardhat network. Your wallet address is stored as the garage identity on each record.</div>
            </div>
          </div>
          <div className="step">
            <div className="step-num">2</div>
            <div>
              <div className="step-title">Review the transaction</div>
              <div className="step-text">When you submit a repair, MetaMask will ask you to confirm. The transaction stores only hashes — no personal data.</div>
            </div>
          </div>
          <div className="step">
            <div className="step-num">3</div>
            <div>
              <div className="step-title">Record anchored on-chain</div>
              <div className="step-text">Once confirmed, the repair hash is immutable on the blockchain and can be verified by anyone at any time.</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
