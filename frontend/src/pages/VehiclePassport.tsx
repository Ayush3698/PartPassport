import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Car, Wrench, ShieldCheck, Calendar, Hash, MapPin, User, QrCode, ExternalLink } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { api, type RepairRecord, type Vehicle } from '../lib/api';
import { formatDate, formatDateTime, formatMoney, shortAddr } from '../lib/format';
import { Badge, Notice, Skeleton, EmptyState } from '../components/ui';

export function VehiclePassport() {
  const { vin = '' } = useParams();
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [repairs, setRepairs] = useState<RepairRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        setLoading(true);
        setError(null);
        const data = await api.get<{ vehicle: Vehicle; repairs: RepairRecord[] }>(`/api/passport/${encodeURIComponent(vin)}`);
        if (!active) return;
        setVehicle(data.vehicle);
        setRepairs(data.repairs);
      } catch (e: any) {
        if (active) setError(e?.message || 'Failed to load vehicle passport.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [vin]);

  const passportUrl = `${window.location.origin}/passport/${encodeURIComponent(vin)}`;

  if (loading) {
    return (
      <div className="page">
        <div className="panel" style={{ padding: 24, display: 'grid', gap: 12 }}>
          <Skeleton height={28} width={260} />
          <Skeleton height={16} width={420} />
          <Skeleton height={120} />
        </div>
      </div>
    );
  }

  if (error || !vehicle) {
    return (
      <div className="page">
        <Notice tone="error" title="Unable to load passport">{error || 'Vehicle not found.'}</Notice>
        <div><Link to="/vehicles" className="btn btn-secondary"><ArrowLeft size={16} /> Back to vehicles</Link></div>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="page-header row">
        <div>
          <Link to="/vehicles" className="back-link"><ArrowLeft size={14} /> Back to vehicles</Link>
          <p className="eyebrow" style={{ marginTop: 10 }}>Vehicle passport</p>
          <h2 className="section-title">{vehicle.make} {vehicle.model} <span className="title-muted">({vehicle.year})</span></h2>
          <p className="section-lead">Verified service history and spare part records for this vehicle.</p>
        </div>
        <Link to={`/repairs/new?vin=${encodeURIComponent(vehicle.vin)}`} className="btn btn-primary">
          <Wrench size={16} /> Add repair record
        </Link>
      </div>

      <div className="passport-grid">
        <div className="panel">
          <div className="panel-header">
            <div className="panel-title-row"><Car size={18} /><h3 className="panel-title">Vehicle information</h3></div>
            <Badge tone="blue">Registered</Badge>
          </div>
          <div className="detail-grid">
            <Detail label="VIN" value={<span className="mono">{vehicle.vin}</span>} />
            <Detail label="Make / Model" value={`${vehicle.make} ${vehicle.model}`} />
            <Detail label="Year" value={String(vehicle.year)} />
            <Detail label="Plate number" value={vehicle.plateNumber || '—'} />
            <Detail label="Color" value={vehicle.color || '—'} />
            <Detail label="Owner" value={vehicle.ownerName || '—'} />
            <Detail label="Vehicle ID hash" value={<span className="mono hash">{vehicle.vehicleIdHash}</span>} />
            <Detail label="Registered on" value={formatDate(vehicle.createdAt)} />
          </div>
        </div>

        <div className="panel passport-qr-panel">
          <div className="panel-header">
            <div className="panel-title-row"><QrCode size={18} /><h3 className="panel-title">Passport QR code</h3></div>
          </div>
          <div className="passport-qr">
            <div className="qr-frame">
              <QRCodeSVG value={passportUrl} size={180} bgColor="#ffffff" fgColor="#0f172a" level="M" includeMargin />
            </div>
            <p className="qr-caption">Scan to open this vehicle's public passport.</p>
            <div className="qr-url" title={passportUrl}>
              <span className="mono">{passportUrl}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header row">
          <div>
            <h3 className="panel-title">Repair & service history</h3>
            <p className="panel-sub">{repairs.length} record{repairs.length === 1 ? '' : 's'} for this vehicle.</p>
          </div>
        </div>

        {repairs.length === 0 ? (
          <EmptyState
            icon={<Wrench size={28} />}
            title="No repair records yet"
            text="Service records added for this vehicle will appear here with their blockchain verification status."
            action={<Link to={`/repairs/new?vin=${encodeURIComponent(vehicle.vin)}`} className="btn btn-primary"><Wrench size={16} /> Add repair record</Link>}
          />
        ) : (
          <div className="repair-list">
            {repairs.map((r) => (
              <div className="repair-card" key={r._id}>
                <div className="repair-card-top">
                  <div>
                    <div className="repair-card-title-row">
                      <span className="repair-id mono">{r.repairId}</span>
                      {r.onChain ? <Badge tone="green">On-chain</Badge> : <Badge tone="amber">Pending chain</Badge>}
                    </div>
                    <p className="repair-desc">{r.serviceDescription}</p>
                  </div>
                  <div className="repair-cost">
                    <div className="repair-cost-label">Total cost</div>
                    <div className="repair-cost-value">{formatMoney(r.totalCost)}</div>
                  </div>
                </div>

                <div className="repair-meta">
                  <span className="meta-chip"><Calendar size={14} /> {formatDate(r.serviceDate)}</span>
                  <span className="meta-chip"><User size={14} /> {r.garageName}</span>
                  {r.garageAddress && <span className="meta-chip"><MapPin size={14} /> {r.garageAddress}</span>}
                  {r.garageWallet && <span className="meta-chip"><Hash size={14} /> Garage: <span className="mono">{shortAddr(r.garageWallet)}</span></span>}
                </div>

                <div className="repair-parts">
                  <div className="repair-parts-title">Spare parts</div>
                  <div className="table-wrap inner">
                    <table className="table table-compact">
                      <thead>
                        <tr>
                          <th>Part</th>
                          <th>Manufacturer</th>
                          <th>Serial no.</th>
                          <th>Warranty</th>
                          <th>Cost</th>
                        </tr>
                      </thead>
                      <tbody>
                        {r.parts.map((p, i) => (
                          <tr key={i}>
                            <td>{p.name}</td>
                            <td>{p.manufacturer || '—'}</td>
                            <td className="mono">{p.serialNumber || '—'}</td>
                            <td>{p.warrantyMonths ? `${p.warrantyMonths} mo` : '—'}</td>
                            <td>{formatMoney(p.cost)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="repair-footer">
                  <div className="repair-footer-left">
                    <span className="muted">Labor: {formatMoney(r.laborCost)}</span>
                    <span className="muted">Parts: {formatMoney(r.partsCost)}</span>
                    {r.txHash && <span className="muted">Tx: <span className="mono">{shortAddr(r.txHash, 6)}</span></span>}
                  </div>
                  <Link to={`/verify?repairId=${encodeURIComponent(r.repairId)}`} className="btn btn-ghost btn-sm">
                    <ShieldCheck size={14} /> Verify record <ExternalLink size={14} />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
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
