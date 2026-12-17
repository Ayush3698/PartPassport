import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus, Trash2, Shield, Wallet, CheckCircle2, AlertTriangle, Loader2, ArrowRight } from 'lucide-react';
import { api, type Vehicle } from '../lib/api';
import { useWallet, friendlyTxError, isUserRejected } from '../lib/wallet';
import { Notice, Spinner, Badge } from '../components/ui';
import { formatMoney, shortAddr } from '../lib/format';

type PartForm = { name: string; manufacturer: string; serialNumber: string; warrantyMonths: string; cost: string };

const emptyPart = (): PartForm => ({ name: '', manufacturer: '', serialNumber: '', warrantyMonths: '0', cost: '' });

export function AddRepair() {
  const [params] = useSearchParams();
  const preVin = params.get('vin') || '';
  const { account, connect, connecting, getContract, config, chainId } = useWallet();

  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [vehiclesLoading, setVehiclesLoading] = useState(true);
  const [form, setForm] = useState({
    vehicleVin: preVin,
    garageName: '',
    garageAddress: '',
    serviceDescription: '',
    serviceDate: new Date().toISOString().slice(0, 10),
    laborCost: '',
  });
  const [parts, setParts] = useState<PartForm[]>([emptyPart()]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [txStatus, setTxStatus] = useState<'idle' | 'saving' | 'wallet' | 'pending' | 'confirming' | 'success' | 'error'>('idle');
  const [txHash, setTxHash] = useState<string | null>(null);
  const [createdRepairId, setCreatedRepairId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error' | 'info'; msg: string } | null>(null);

  useEffect(() => {
    (async () => {
      try {
        setVehiclesLoading(true);
        const data = await api.get<{ vehicles: Vehicle[] }>('/api/vehicles');
        setVehicles(data.vehicles);
      } catch {
        // ignore; form will show empty select
      } finally {
        setVehiclesLoading(false);
      }
    })();
  }, []);

  const partsCost = useMemo(() => parts.reduce((s, p) => s + (Number(p.cost) || 0), 0), [parts]);
  const laborCostNum = Number(form.laborCost) || 0;
  const totalCost = useMemo(() => partsCost + laborCostNum, [partsCost, laborCostNum]);

  const setField = (k: string, v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => { const n = { ...e }; delete n[k]; return n; });
  };
  const setPart = (i: number, k: keyof PartForm, v: string) => {
    setParts((ps) => ps.map((p, idx) => idx === i ? { ...p, [k]: v } : p));
  };
  const addPart = () => setParts((ps) => [...ps, emptyPart()]);
  const removePart = (i: number) => setParts((ps) => ps.length === 1 ? ps : ps.filter((_, idx) => idx !== i));

  const validate = () => {
    const e: Record<string, string> = {};
    if (!form.vehicleVin) e.vehicleVin = 'Select a vehicle.';
    if (!form.garageName.trim()) e.garageName = 'Garage name is required.';
    if (!form.serviceDescription.trim()) e.serviceDescription = 'Service description is required.';
    if (!form.serviceDate) e.serviceDate = 'Service date is required.';
    else if (Number.isNaN(new Date(form.serviceDate).getTime())) e.serviceDate = 'Enter a valid date.';
    if (form.laborCost === '' || Number.isNaN(Number(form.laborCost)) || Number(form.laborCost) < 0) e.laborCost = 'Enter a valid labor cost (0 or more).';
    parts.forEach((p, i) => {
      if (!p.name.trim()) e[`part_${i}_name`] = 'Part name is required.';
      if (p.cost !== '' && (Number.isNaN(Number(p.cost)) || Number(p.cost) < 0)) e[`part_${i}_cost`] = 'Cost must be 0 or more.';
      if (p.warrantyMonths !== '' && (Number.isNaN(Number(p.warrantyMonths)) || Number(p.warrantyMonths) < 0)) e[`part_${i}_warranty`] = 'Warranty must be 0 or more.';
    });
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const reset = () => {
    setForm({ vehicleVin: preVin, garageName: '', garageAddress: '', serviceDescription: '', serviceDate: new Date().toISOString().slice(0, 10), laborCost: '' });
    setParts([emptyPart()]);
    setErrors({});
    setTxStatus('idle');
    setTxHash(null);
    setCreatedRepairId(null);
    setNotice(null);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    if (!validate()) return;

    let activeAccount = account;
    if (!activeAccount) {
      const a = await connect();
      if (!a) { setNotice({ tone: 'error', msg: 'Connect your MetaMask wallet before submitting a repair record.' }); return; }
      activeAccount = a;
    }

    if (!config?.contractAddress) {
      setNotice({ tone: 'error', msg: 'Contract address is not configured. Deploy the contract and set CONTRACT_ADDRESS in backend/.env, then refresh.' });
      return;
    }

    try {
      setSubmitting(true);
      setTxStatus('saving');
      setNotice({ tone: 'info', msg: 'Saving repair record and computing its hash…' });

      const payload = {
        vehicleVin: form.vehicleVin.trim().toUpperCase(),
        garageName: form.garageName.trim(),
        garageAddress: form.garageAddress.trim(),
        garageWallet: activeAccount || '',
        serviceDescription: form.serviceDescription.trim(),
        serviceDate: new Date(form.serviceDate).toISOString(),
        laborCost: Number(form.laborCost),
        parts: parts.map((p) => ({
          name: p.name.trim(),
          manufacturer: p.manufacturer.trim(),
          serialNumber: p.serialNumber.trim(),
          warrantyMonths: Math.max(0, Math.floor(Number(p.warrantyMonths) || 0)),
          cost: Number(p.cost) || 0,
        })),
      };

      const created = await api.post<{ repair: any }>('/api/repairs', payload);
      const repair = created.repair;
      setCreatedRepairId(repair.repairId);

      setTxStatus('wallet');
      setNotice({ tone: 'info', msg: 'Record saved. Confirm the blockchain transaction in MetaMask…' });

      const contract = await getContract();
      const tx = await contract.recordRepair(repair.vehicleIdHash, repair.repairIdHash, repair.recordHash);
      setTxStatus('pending');
      setTxHash(tx.hash);
      setNotice({ tone: 'info', msg: `Transaction submitted (${shortAddr(tx.hash, 8)}). Waiting for confirmation…` });

      const receipt = await tx.wait();
      setTxStatus('confirming');

      await api.post(`/api/repairs/${encodeURIComponent(repair.repairId)}/confirm`, {
        txHash: tx.hash,
        garageWallet: activeAccount,
        blockNumber: receipt?.blockNumber ?? null,
        chainTimestamp: null,
      });

      setTxStatus('success');
      setNotice({ tone: 'success', msg: `Repair ${repair.repairId} was recorded on-chain successfully.` });
    } catch (err: any) {
      console.error(err);
      setTxStatus('error');
      if (isUserRejected(err)) {
        setNotice({ tone: 'error', msg: 'MetaMask transaction was rejected. The repair record was saved off-chain but is not anchored on the blockchain yet.' });
      } else {
        setNotice({ tone: 'error', msg: friendlyTxError(err) });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const expectedChain = config?.chainId ?? 31337;
  const wrongNetwork = account && chainId !== null && chainId !== expectedChain;

  return (
    <div className="page">
      <div className="page-header row">
        <div>
          <p className="eyebrow">Service ledger</p>
          <h2 className="section-title">Add Repair Record</h2>
          <p className="section-lead">Log a vehicle repair and anchor its hash on the blockchain for tamper-proof verification.</p>
        </div>
        <div className="header-meta">
          <Badge tone={account ? 'green' : 'amber'}>{account ? `Wallet: ${shortAddr(account)}` : 'Wallet not connected'}</Badge>
        </div>
      </div>

      {notice && <Notice tone={notice.tone} title={notice.tone === 'success' ? 'Success' : notice.tone === 'error' ? 'Action required' : 'In progress'}>{notice.msg}</Notice>}
      {wrongNetwork && <Notice tone="warn" title="Unsupported network">You are connected to chain {chainId}. Switch to the local Hardhat network (chain {expectedChain}) before submitting.</Notice>}
      {!config?.contractAddress && <Notice tone="warn" title="Contract not configured">The backend has no contract address configured. You can still fill the form, but blockchain submission will fail until the contract is deployed and <span className="mono">CONTRACT_ADDRESS</span> is set.</Notice>}

      <form className="form-layout" onSubmit={submit}>
        <div className="panel">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Repair details</h3>
              <p className="panel-sub">Select the vehicle and describe the service performed.</p>
            </div>
          </div>
          <div className="form" style={{ padding: 20 }}>
            <div className="form-grid">
              <label className="field field-span-2">
                <span className="field-label">Vehicle <span className="req">*</span></span>
                <select className="input" value={form.vehicleVin} onChange={(e) => setField('vehicleVin', e.target.value)} disabled={vehiclesLoading}>
                  <option value="">{vehiclesLoading ? 'Loading vehicles…' : 'Select a registered vehicle'}</option>
                  {vehicles.map((v) => (
                    <option key={v._id} value={v.vin}>{v.vin} — {v.make} {v.model} ({v.year})</option>
                  ))}
                </select>
                {errors.vehicleVin && <span className="field-error">{errors.vehicleVin}</span>}
                {!vehiclesLoading && vehicles.length === 0 && (
                  <span className="field-hint">No vehicles found. <Link to="/vehicles" className="inline-link">Register a vehicle</Link> first.</span>
                )}
              </label>

              <label className="field">
                <span className="field-label">Garage name <span className="req">*</span></span>
                <input className="input" value={form.garageName} onChange={(e) => setField('garageName', e.target.value)} placeholder="e.g. Ayush Auto Works" />
                {errors.garageName && <span className="field-error">{errors.garageName}</span>}
              </label>

              <label className="field">
                <span className="field-label">Garage address / location</span>
                <input className="input" value={form.garageAddress} onChange={(e) => setField('garageAddress', e.target.value)} placeholder="City, area (optional)" />
              </label>

              <label className="field">
                <span className="field-label">Service date <span className="req">*</span></span>
                <input className="input" type="date" value={form.serviceDate} onChange={(e) => setField('serviceDate', e.target.value)} />
                {errors.serviceDate && <span className="field-error">{errors.serviceDate}</span>}
              </label>

              <label className="field">
                <span className="field-label">Labor cost (INR) <span className="req">*</span></span>
                <input className="input" type="number" min="0" step="0.01" value={form.laborCost} onChange={(e) => setField('laborCost', e.target.value)} placeholder="0.00" />
                {errors.laborCost && <span className="field-error">{errors.laborCost}</span>}
              </label>

              <label className="field field-span-2">
                <span className="field-label">Service description <span className="req">*</span></span>
                <textarea className="input textarea" rows={3} value={form.serviceDescription} onChange={(e) => setField('serviceDescription', e.target.value)} placeholder="Describe the repair/service performed..." />
                {errors.serviceDescription && <span className="field-error">{errors.serviceDescription}</span>}
              </label>
            </div>
          </div>
        </div>

        <div className="panel">
          <div className="panel-header row">
            <div>
              <h3 className="panel-title">Replacement parts</h3>
              <p className="panel-sub">Add each spare part used in this service.</p>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={addPart}><Plus size={14} /> Add part</button>
          </div>
          <div style={{ padding: 20, display: 'grid', gap: 16 }}>
            {parts.map((p, i) => (
              <div className="part-card" key={i}>
                <div className="part-card-header">
                  <span className="part-card-title">Part {i + 1}</span>
                  {parts.length > 1 && (
                    <button type="button" className="btn-icon-danger" onClick={() => removePart(i)} aria-label="Remove part">
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
                <div className="form-grid">
                  <label className="field">
                    <span className="field-label">Part name <span className="req">*</span></span>
                    <input className="input" value={p.name} onChange={(e) => setPart(i, 'name', e.target.value)} placeholder="e.g. Brake Pad" />
                    {errors[`part_${i}_name`] && <span className="field-error">{errors[`part_${i}_name`]}</span>}
                  </label>
                  <label className="field">
                    <span className="field-label">Manufacturer</span>
                    <input className="input" value={p.manufacturer} onChange={(e) => setPart(i, 'manufacturer', e.target.value)} placeholder="e.g. Bosch" />
                  </label>
                  <label className="field">
                    <span className="field-label">Serial number</span>
                    <input className="input" value={p.serialNumber} onChange={(e) => setPart(i, 'serialNumber', e.target.value)} placeholder="e.g. BP-001-XYZ" />
                  </label>
                  <label className="field">
                    <span className="field-label">Warranty (months)</span>
                    <input className="input" type="number" min="0" step="1" value={p.warrantyMonths} onChange={(e) => setPart(i, 'warrantyMonths', e.target.value)} />
                    {errors[`part_${i}_warranty`] && <span className="field-error">{errors[`part_${i}_warranty`]}</span>}
                  </label>
                  <label className="field">
                    <span className="field-label">Part cost (INR)</span>
                    <input className="input" type="number" min="0" step="0.01" value={p.cost} onChange={(e) => setPart(i, 'cost', e.target.value)} placeholder="0.00" />
                    {errors[`part_${i}_cost`] && <span className="field-error">{errors[`part_${i}_cost`]}</span>}
                  </label>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Cost summary & submission</h3>
              <p className="panel-sub">Review totals, connect your wallet, and anchor the record on-chain.</p>
            </div>
          </div>
          <div style={{ padding: 20 }}>
            <div className="cost-summary">
              <div className="cost-row"><span>Parts total</span><span className="cost-val">{formatMoney(partsCost)}</span></div>
              <div className="cost-row"><span>Labor cost</span><span className="cost-val">{formatMoney(laborCostNum)}</span></div>
              <div className="cost-row total"><span>Total cost</span><span className="cost-val">{formatMoney(totalCost)}</span></div>
            </div>

            <div className="submit-box">
              <div className="submit-box-left">
                <div className="submit-wallet-row">
                  <Wallet size={16} />
                  <span>{account ? <>Connected: <span className="mono">{shortAddr(account, 6)}</span></> : 'MetaMask not connected'}</span>
                </div>
                <p className="muted small">The repair hash is computed by the backend and signed on-chain by your connected garage wallet.</p>
              </div>
              <div className="submit-box-actions">
                {!account && (
                  <button type="button" className="btn btn-secondary" onClick={connect} disabled={connecting}>
                    <Wallet size={16} /> {connecting ? 'Connecting…' : 'Connect MetaMask'}
                  </button>
                )}
                <button type="submit" className="btn btn-primary" disabled={submitting || vehiclesLoading}>
                  {submitting ? <><Spinner size={16} /> {txStatus === 'saving' ? 'Saving…' : txStatus === 'wallet' ? 'Confirm in wallet…' : txStatus === 'pending' ? 'Transaction pending…' : 'Finalizing…'}</> : <><Shield size={16} /> Submit & record on blockchain</>}
                </button>
              </div>
            </div>

            {txStatus !== 'idle' && (
              <div className="tx-status">
                <TxStep label="Save record & compute hash" state={stepState(txStatus, 'saving')} />
                <TxStep label="Sign transaction in MetaMask" state={stepState(txStatus, 'wallet')} />
                <TxStep label="Blockchain confirmation" state={stepState(txStatus, 'pending')} />
                <TxStep label="Record confirmed" state={stepState(txStatus, 'success')} />
              </div>
            )}

            {txHash && (
              <div className="tx-hash-row">
                <span className="muted">Transaction hash:</span> <span className="mono">{txHash}</span>
              </div>
            )}

            {txStatus === 'success' && createdRepairId && (
              <div className="success-actions">
                <Link to={`/verify?repairId=${encodeURIComponent(createdRepairId)}`} className="btn btn-secondary">
                  Verify this repair <ArrowRight size={14} />
                </Link>
                <button type="button" className="btn btn-ghost" onClick={reset}>Add another repair</button>
              </div>
            )}
          </div>
        </div>
      </form>
    </div>
  );
}

function stepState(txStatus: string, step: 'saving' | 'wallet' | 'pending' | 'success'): 'done' | 'active' | 'pending' | 'error' {
  const order = ['saving', 'wallet', 'pending', 'success'];
  if (txStatus === 'error') {
    // mark steps before error as done, current as error
    return 'error';
  }
  const cur = order.indexOf(txStatus === 'confirming' ? 'pending' : txStatus);
  const me = order.indexOf(step);
  if (cur > me) return 'done';
  if (cur === me) return 'active';
  return 'pending';
}

function TxStep({ label, state }: { label: string; state: 'done' | 'active' | 'pending' | 'error' }) {
  return (
    <div className={`tx-step tx-step-${state}`}>
      <span className="tx-step-icon">
        {state === 'done' ? <CheckCircle2 size={16} /> : state === 'active' ? <Loader2 size={16} className="spin" /> : state === 'error' ? <AlertTriangle size={16} /> : <span className="tx-dot" />}
      </span>
      <span>{label}</span>
    </div>
  );
}
