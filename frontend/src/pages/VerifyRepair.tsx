import { useEffect, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { SearchCheck, ShieldCheck, ShieldAlert, ShieldX, Hash, Wallet, Clock, FileCheck, AlertCircle, ExternalLink } from 'lucide-react';
import { api, type VerifyResponse } from '../lib/api';
import { formatDate, formatDateTime, shortAddr } from '../lib/format';
import { Notice, Spinner, Badge } from '../components/ui';

export function VerifyRepair() {
  const [params, setParams] = useSearchParams();
  const initial = params.get('repairId') || '';
  const [repairId, setRepairId] = useState(initial);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<VerifyResponse | null>(null);

  const runVerify = async (id: string) => {
    const trimmed = id.trim();
    if (!trimmed) { setError('Enter a repair ID to verify.'); return; }
    try {
      setLoading(true);
      setError(null);
      setResult(null);
      const data = await api.get<VerifyResponse>(`/api/repairs/${encodeURIComponent(trimmed)}/verify`);
      setResult(data);
      setParams({ repairId: trimmed });
    } catch (e: any) {
      setError(e?.message || 'Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initial) runVerify(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const statusInfo = (status: VerifyResponse['status']) => {
    switch (status) {
      case 'verified':
        return { label: 'Verified', tone: 'green' as const, icon: ShieldCheck, desc: 'The on-chain hash matches the recalculated record hash. This record has not been tampered with.' };
      case 'tampered':
        return { label: 'Tampered', tone: 'red' as const, icon: ShieldX, desc: 'The on-chain hash does NOT match the recalculated record hash. The off-chain record may have been modified.' };
      case 'not_on_chain':
        return { label: 'Not on-chain', tone: 'amber' as const, icon: ShieldAlert, desc: 'This repair exists in the database but no matching record was found on the blockchain.' };
      case 'unconfigured':
        return { label: 'Blockchain not configured', tone: 'amber' as const, icon: AlertCircle, desc: 'The backend is not configured with a contract address, so on-chain verification cannot be performed.' };
    }
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <p className="eyebrow">Integrity check</p>
          <h2 className="section-title">Repair Verification</h2>
          <p className="section-lead">Compare the blockchain-anchored hash with the current database record to detect tampering.</p>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <div>
            <h3 className="panel-title">Verify by repair ID</h3>
            <p className="panel-sub">Enter the repair ID shown on the vehicle passport or repair record.</p>
          </div>
        </div>
        <form
          className="verify-form"
          onSubmit={(e) => { e.preventDefault(); runVerify(repairId); }}
        >
          <label className="field" style={{ flex: 1 }}>
            <span className="field-label">Repair ID</span>
            <div className="input-row">
              <input
                className="input"
                value={repairId}
                onChange={(e) => setRepairId(e.target.value)}
                placeholder="e.g. REP-..."
                aria-label="Repair ID"
              />
              <button className="btn btn-primary" type="submit" disabled={loading}>
                {loading ? <><Spinner size={16} /> Verifying…</> : <><SearchCheck size={16} /> Verify</>}
              </button>
            </div>
          </label>
        </form>
        {error && <div style={{ padding: '0 20px 20px' }}><Notice tone="error">{error}</Notice></div>}
      </div>

      {result && (
        <>
          <div className={`verify-banner verify-banner-${result.status}`}>
            {(() => {
              const info = statusInfo(result.status);
              const Icon = info.icon;
              return (
                <>
                  <div className="verify-banner-icon"><Icon size={28} /></div>
                  <div>
                    <div className="verify-banner-title">{info.label}</div>
                    <div className="verify-banner-text">{info.desc}</div>
                  </div>
                  <div className="verify-banner-badge">
                    <Badge tone={info.tone}>{info.label.toUpperCase()}</Badge>
                  </div>
                </>
              );
            })()}
          </div>

          <div className="grid-2">
            <div className="panel">
              <div className="panel-header">
                <div className="panel-title-row"><FileCheck size={18} /><h3 className="panel-title">Hash comparison</h3></div>
              </div>
              <div className="detail-list">
                <div className="detail-list-row">
                  <span className="detail-list-label">Repair ID</span>
                  <span className="detail-list-value mono">{result.repairId}</span>
                </div>
                <div className="detail-list-row">
                  <span className="detail-list-label">Stored record hash (DB)</span>
                  <span className="detail-list-value mono hash">{result.storedHash}</span>
                </div>
                <div className="detail-list-row">
                  <span className="detail-list-label">Recalculated hash (from DB data)</span>
                  <span className="detail-list-value mono hash">{result.recalculatedHash}</span>
                </div>
                <div className="detail-list-row">
                  <span className="detail-list-label">Local data integrity</span>
                  <span className="detail-list-value">
                    {result.hashesMatchLocal ? <Badge tone="green">Match</Badge> : <Badge tone="red">Mismatch</Badge>}
                  </span>
                </div>
                <div className="detail-list-row">
                  <span className="detail-list-label">On-chain record hash</span>
                  <span className="detail-list-value mono hash">{result.onChain.recordHash || '—'}</span>
                </div>
                <div className="detail-list-row">
                  <span className="detail-list-label">On-chain vs recalculated</span>
                  <span className="detail-list-value">
                    {result.onChain.found ? (result.onChain.matches ? <Badge tone="green">Match</Badge> : <Badge tone="red">Mismatch</Badge>) : <Badge tone="amber">Not found</Badge>}
                  </span>
                </div>
              </div>
            </div>

            <div className="panel">
              <div className="panel-header">
                <div className="panel-title-row"><Hash size={18} /><h3 className="panel-title">On-chain details</h3></div>
              </div>
              <div className="detail-list">
                <div className="detail-list-row">
                  <span className="detail-list-label">On-chain record found</span>
                  <span className="detail-list-value">{result.onChain.found ? <Badge tone="green">Yes</Badge> : <Badge tone="amber">No</Badge>}</span>
                </div>
                <div className="detail-list-row">
                  <span className="detail-list-label">Garage wallet (signer)</span>
                  <span className="detail-list-value mono">{result.onChain.garage ? <>{shortAddr(result.onChain.garage, 6)} <span className="muted small">({result.onChain.garage})</span></> : '—'}</span>
                </div>
                <div className="detail-list-row">
                  <span className="detail-list-label">Block timestamp</span>
                  <span className="detail-list-value">{result.onChain.timestamp ? formatDateTime(result.onChain.timestamp * 1000) : '—'}</span>
                </div>
                <div className="detail-list-row">
                  <span className="detail-list-label">Vehicle ID hash</span>
                  <span className="detail-list-value mono hash">{result.onChain.vehicleIdHash || '—'}</span>
                </div>
                <div className="detail-list-row">
                  <span className="detail-list-label">Repair ID hash</span>
                  <span className="detail-list-value mono hash">{result.onChain.repairIdHash || '—'}</span>
                </div>
                <div className="detail-list-row">
                  <span className="detail-list-label">Transaction hash</span>
                  <span className="detail-list-value mono">{result.repair.txHash || '—'}</span>
                </div>
                {result.onChain.error && (
                  <div className="detail-list-row">
                    <span className="detail-list-label">Note</span>
                    <span className="detail-list-value text-warn">{result.onChain.error}</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="panel">
            <div className="panel-header row">
              <div>
                <h3 className="panel-title">Repair record (off-chain)</h3>
                <p className="panel-sub">The data stored in the database for this repair.</p>
              </div>
              <Link to={`/passport/${encodeURIComponent(result.repair.vehicleVin)}`} className="btn btn-ghost btn-sm">
                View vehicle passport <ExternalLink size={14} />
              </Link>
            </div>
            <div className="detail-grid" style={{ padding: 20 }}>
              <Detail label="Vehicle VIN" value={<span className="mono">{result.repair.vehicleVin}</span>} />
              <Detail label="Service date" value={formatDate(result.repair.serviceDate)} />
              <Detail label="Garage" value={result.repair.garageName} />
              <Detail label="Garage wallet" value={result.repair.garageWallet ? <span className="mono">{shortAddr(result.repair.garageWallet, 6)}</span> : '—'} />
              <Detail label="Total cost" value={`₹${Number(result.repair.totalCost).toLocaleString('en-IN')}`} />
              <Detail label="On-chain status" value={result.repair.onChain ? <Badge tone="green">Anchored</Badge> : <Badge tone="amber">Pending</Badge>} />
              <div className="detail detail-span-2">
                <div className="detail-label">Service description</div>
                <div className="detail-value">{result.repair.serviceDescription}</div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function Detail({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="detail">
      <div className="detail-label">{label}</div>
      <div className="detail-value">{value}</div>
    </div>
  );
}
