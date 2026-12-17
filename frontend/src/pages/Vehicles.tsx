import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Car, Plus, Search, Eye, ChevronRight } from 'lucide-react';
import { api, type Vehicle } from '../lib/api';
import { formatDate } from '../lib/format';
import { Notice, Spinner, EmptyState, Badge, Skeleton } from '../components/ui';

const emptyForm = { vin: '', make: '', model: '', year: String(new Date().getFullYear()), plateNumber: '', ownerName: '', color: '' };

export function Vehicles() {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const load = async (q = '') => {
    try {
      setLoading(true);
      setError(null);
      const data = await api.get<{ vehicles: Vehicle[] }>(`/api/vehicles${q ? `?q=${encodeURIComponent(q)}` : ''}`);
      setVehicles(data.vehicles);
    } catch (e: any) {
      setError(e?.message || 'Failed to load vehicles.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  // debounce search
  useEffect(() => {
    const t = setTimeout(() => { load(query.trim()); }, 300);
    return () => clearTimeout(t);
  }, [query]);

  const onChange = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const validate = (): string | null => {
    if (form.vin.trim().length < 5) return 'VIN must be at least 5 characters.';
    if (!/^[A-HJ-NPR-Z0-9]+$/i.test(form.vin.trim())) return 'VIN may contain only letters and numbers (no I, O, Q).';
    if (!form.make.trim()) return 'Make is required.';
    if (!form.model.trim()) return 'Model is required.';
    const y = Number(form.year);
    if (!Number.isFinite(y) || y < 1900 || y > 2100) return 'Enter a valid model year.';
    return null;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSuccess(null);
    const v = validate();
    if (v) { setFormError(v); return; }
    try {
      setSaving(true);
      await api.post('/api/vehicles', {
        vin: form.vin.trim().toUpperCase(),
        make: form.make.trim(),
        model: form.model.trim(),
        year: Number(form.year),
        plateNumber: form.plateNumber.trim(),
        ownerName: form.ownerName.trim(),
        color: form.color.trim(),
      });
      setSuccess(`Vehicle ${form.vin.trim().toUpperCase()} registered successfully.`);
      setForm(emptyForm);
      setShowForm(false);
      await load(query.trim());
    } catch (e: any) {
      setFormError(e?.message || 'Failed to register vehicle.');
    } finally {
      setSaving(false);
    }
  };

  const countLabel = useMemo(() => `${vehicles.length} vehicle${vehicles.length === 1 ? '' : 's'}`, [vehicles.length]);

  return (
    <div className="page">
      <div className="page-header row">
        <div>
          <p className="eyebrow">Registry</p>
          <h2 className="section-title">Vehicle Management</h2>
          <p className="section-lead">Register vehicles and manage their digital service passports.</p>
        </div>
        <button className="btn btn-primary" onClick={() => { setShowForm((s) => !s); setFormError(null); }}>
          <Plus size={16} />
          <span>{showForm ? 'Close form' : 'Register vehicle'}</span>
        </button>
      </div>

      {success && <Notice tone="success" title="Success" onClose={() => setSuccess(null)}>{success}</Notice>}
      {error && <Notice tone="error" title="Error">{error}</Notice>}

      {showForm && (
        <div className="panel">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Register a new vehicle</h3>
              <p className="panel-sub">The VIN is used to generate a unique vehicle identity hash for on-chain records.</p>
            </div>
          </div>
          {formError && <div style={{ padding: '0 20px' }}><Notice tone="error">{formError}</Notice></div>}
          <form className="form" onSubmit={submit} style={{ padding: 20 }}>
            <div className="form-grid">
              <label className="field">
                <span className="field-label">VIN <span className="req">*</span></span>
                <input className="input" value={form.vin} onChange={(e) => onChange('vin', e.target.value)} placeholder="e.g. MH12AB12345678901" required />
                <span className="field-hint">Vehicle Identification Number (min 5 chars).</span>
              </label>
              <label className="field">
                <span className="field-label">Make <span className="req">*</span></span>
                <input className="input" value={form.make} onChange={(e) => onChange('make', e.target.value)} placeholder="e.g. Toyota" required />
              </label>
              <label className="field">
                <span className="field-label">Model <span className="req">*</span></span>
                <input className="input" value={form.model} onChange={(e) => onChange('model', e.target.value)} placeholder="e.g. Corolla" required />
              </label>
              <label className="field">
                <span className="field-label">Model year <span className="req">*</span></span>
                <input className="input" type="number" min={1900} max={2100} value={form.year} onChange={(e) => onChange('year', e.target.value)} required />
              </label>
              <label className="field">
                <span className="field-label">Plate number</span>
                <input className="input" value={form.plateNumber} onChange={(e) => onChange('plateNumber', e.target.value)} placeholder="e.g. MH 12 AB 1234" />
              </label>
              <label className="field">
                <span className="field-label">Color</span>
                <input className="input" value={form.color} onChange={(e) => onChange('color', e.target.value)} placeholder="e.g. White" />
              </label>
              <label className="field field-span-2">
                <span className="field-label">Owner name</span>
                <input className="input" value={form.ownerName} onChange={(e) => onChange('ownerName', e.target.value)} placeholder="Owner full name (optional)" />
                <span className="field-hint">Stored in the database for your records. Not written to the blockchain.</span>
              </label>
            </div>
            <div className="form-actions">
              <button type="button" className="btn btn-secondary" onClick={() => setShowForm(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? <><Spinner size={16} /> Saving…</> : <><Plus size={16} /> Register vehicle</>}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="panel">
        <div className="panel-header row">
          <div className="panel-title-row">
            <Car size={18} />
            <h3 className="panel-title">Registered vehicles</h3>
            <span className="badge">{countLabel}</span>
          </div>
          <div className="search-wrap">
            <Search size={16} className="search-icon" />
            <input className="input input-search" placeholder="Search by VIN, make, model…" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
        </div>

        {loading ? (
          <div style={{ padding: 20, display: 'grid', gap: 10 }}><Skeleton height={18} /><Skeleton height={18} /><Skeleton height={18} /></div>
        ) : vehicles.length === 0 ? (
          <EmptyState
            icon={<Car size={28} />}
            title={query ? 'No vehicles match your search' : 'No vehicles registered yet'}
            text={query ? 'Try a different VIN, make, or model.' : 'Register your first vehicle to start building its service passport.'}
            action={!query ? <button className="btn btn-primary" onClick={() => setShowForm(true)}><Plus size={16} /> Register vehicle</button> : undefined}
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>VIN</th>
                  <th>Vehicle</th>
                  <th>Year</th>
                  <th>Plate</th>
                  <th>Repairs</th>
                  <th>Registered</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {vehicles.map((v) => (
                  <tr key={v._id}>
                    <td className="mono">{v.vin}</td>
                    <td><div className="cell-main">{v.make} {v.model}</div><div className="cell-sub">{v.color || v.ownerName || '—'}</div></td>
                    <td>{v.year}</td>
                    <td className="mono">{v.plateNumber || '—'}</td>
                    <td><Badge tone={v.repairCount ? 'blue' : 'neutral'}>{v.repairCount ?? 0}</Badge></td>
                    <td>{formatDate(v.createdAt)}</td>
                    <td className="cell-actions">
                      <Link to={`/passport/${encodeURIComponent(v.vin)}`} className="btn btn-ghost btn-sm">
                        <Eye size={14} /> View passport <ChevronRight size={14} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
