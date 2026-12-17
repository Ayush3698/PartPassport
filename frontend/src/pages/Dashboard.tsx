import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Car, Wrench, ShieldCheck, AlertTriangle, ArrowRight, PlusCircle, SearchCheck, Activity, Link2, Clock,
} from 'lucide-react';
import { api, type StatsResponse } from '../lib/api';
import { formatDate, shortAddr } from '../lib/format';
import { Badge, Notice, Skeleton } from '../components/ui';

type Health = {
  status: string;
  database: { state: string };
  blockchain: { configured: boolean; connected: boolean; chainId: number | null };
};

export function Dashboard() {
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      setLoading(true);
      setError(null);
      const [s, h] = await Promise.all([
        api.get<StatsResponse>('/api/stats'),
        api.get<Health>('/api/health').catch(() => null),
      ]);
      setStats(s);
      setHealth(h);
    } catch (e: any) {
      setError(e?.message || 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const cards = [
    { label: 'Registered vehicles', value: stats?.stats.totalVehicles, icon: Car, tone: 'blue' as const, hint: 'Total vehicles in the registry' },
    { label: 'Repair records', value: stats?.stats.totalRepairs, icon: Wrench, tone: 'blue' as const, hint: 'All service records logged' },
    { label: 'Blockchain verified', value: stats?.stats.verifiedRepairs, icon: ShieldCheck, tone: 'green' as const, hint: 'On-chain records matching hashes' },
    { label: 'Tampered records', value: stats?.stats.tamperedRepairs, icon: AlertTriangle, tone: 'red' as const, hint: 'Hash mismatch or missing on-chain' },
  ];

  return (
    <div className="page">
      {error && <Notice tone="error" title="Could not load dashboard">{error}</Notice>}

      <section className="stat-grid">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div className="stat-card" key={c.label}>
              <div className={`stat-icon stat-icon-${c.tone}`}>
                <Icon size={20} />
              </div>
              <div className="stat-body">
                <div className="stat-label">{c.label}</div>
                <div className="stat-value">
                  {loading ? <Skeleton height={28} width={64} /> : (c.value ?? 0)}
                </div>
                <div className="stat-hint">{c.hint}</div>
              </div>
            </div>
          );
        })}
      </section>

      <section className="grid-2">
        <div className="panel">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Quick actions</h3>
              <p className="panel-sub">Common tasks for managing vehicle service records.</p>
            </div>
          </div>
          <div className="action-list">
            <Link to="/vehicles" className="action-item">
              <div className="action-icon"><Car size={18} /></div>
              <div className="action-body">
                <div className="action-title">Register a vehicle</div>
                <div className="action-text">Add a vehicle to the registry before logging repairs.</div>
              </div>
              <ArrowRight size={16} className="action-arrow" />
            </Link>
            <Link to="/repairs/new" className="action-item">
              <div className="action-icon"><PlusCircle size={18} /></div>
              <div className="action-body">
                <div className="action-title">Add a repair record</div>
                <div className="action-text">Log a service and anchor its hash on the blockchain.</div>
              </div>
              <ArrowRight size={16} className="action-arrow" />
            </Link>
            <Link to="/verify" className="action-item">
              <div className="action-icon"><SearchCheck size={18} /></div>
              <div className="action-body">
                <div className="action-title">Verify a repair</div>
                <div className="action-text">Compare the on-chain hash with the stored record.</div>
              </div>
              <ArrowRight size={16} className="action-arrow" />
            </Link>
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">System status</h3>
              <p className="panel-sub">Live connectivity of core services.</p>
            </div>
          </div>
          <div className="status-list">
            <div className="status-row">
              <div className="status-left"><Activity size={16} /><span>API server</span></div>
              <StatusPill ok={health?.status === 'ok'} label={health?.status === 'ok' ? 'Operational' : health ? 'Degraded' : 'Unknown'} />
            </div>
            <div className="status-row">
              <div className="status-left"><span className="status-dot-icon" /> <span style={{display:'inline-flex',alignItems:'center',gap:10}}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5V19A9 3 0 0 0 21 19V5"/><path d="M3 12A9 3 0 0 0 21 12"/></svg>Database</span></div>
              <StatusPill ok={health?.database?.state === 'connected'} label={health?.database?.state || 'Unknown'} />
            </div>
            <div className="status-row">
              <div className="status-left"><Link2 size={16} /><span>Blockchain RPC</span></div>
              <StatusPill ok={!!health?.blockchain?.connected} label={health?.blockchain?.connected ? `Connected (${health.blockchain.chainId ?? '—'})` : 'Disconnected'} />
            </div>
            <div className="status-row">
              <div className="status-left"><ShieldCheck size={16} /><span>Contract configured</span></div>
              <StatusPill ok={!!health?.blockchain?.configured} label={health?.blockchain?.configured ? 'Configured' : 'Not set'} />
            </div>
          </div>
          <div className="status-foot">
            <Clock size={14} />
            <span>Stats reflect the latest data from the backend.</span>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-header row">
          <div>
            <h3 className="panel-title">Recent repair activity</h3>
            <p className="panel-sub">Latest service records recorded in the system.</p>
          </div>
          <Link to="/verify" className="btn btn-ghost">View verification <ArrowRight size={14} /></Link>
        </div>
        {loading ? (
          <div className="table-wrap"><div style={{ padding: 20, display: 'grid', gap: 10 }}><Skeleton height={18} /><Skeleton height={18} /><Skeleton height={18} /></div></div>
        ) : !stats?.recentRepairs?.length ? (
          <div className="empty-inline">
            <p>No repair records yet. <Link to="/repairs/new" className="inline-link">Add the first repair</Link>.</p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Repair ID</th>
                  <th>Vehicle (VIN)</th>
                  <th>Garage</th>
                  <th>Service date</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {stats.recentRepairs.map((r) => (
                  <tr key={r._id}>
                    <td><Link className="mono link" to={`/verify?repairId=${encodeURIComponent(r.repairId)}`}>{r.repairId}</Link></td>
                    <td className="mono">{r.vehicleVin}</td>
                    <td>{r.garageName}</td>
                    <td>{formatDate(r.serviceDate)}</td>
                    <td>
                      {r.onChain ? <Badge tone="green">On-chain</Badge> : <Badge tone="amber">Pending</Badge>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function StatusPill({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span className={`status-pill ${ok ? 'ok' : 'warn'}`}>
      <span className="status-pill-dot" />
      {label}
    </span>
  );
}
