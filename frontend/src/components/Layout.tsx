import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  ShieldCheck, LayoutDashboard, Car, PlusCircle, SearchCheck, Wallet, Menu, X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useWallet } from '../lib/wallet';
import { shortAddr } from '../lib/format';

const navItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/vehicles', label: 'Vehicles', icon: Car },
  { to: '/repairs/new', label: 'Add Repair', icon: PlusCircle },
  { to: '/verify', label: 'Verify Repair', icon: SearchCheck },
  { to: '/wallet', label: 'Garage Wallet', icon: Wallet },
];

export function Layout() {
  const { account, chainId, connect, connecting, config } = useWallet();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  const expectedChainId = config?.chainId ?? 31337;
  const networkLabel = chainId === null
    ? 'Not connected'
    : chainId === expectedChainId
      ? (chainId === 31337 ? 'Hardhat Local (31337)' : `Chain ${chainId}`)
      : `Wrong network (${chainId})`;
  const networkOk = chainId !== null && chainId === expectedChainId;

  const pageMeta = useMemo(() => {
    const p = location.pathname;
    if (p === '/') return { eyebrow: 'Overview', title: 'Dashboard' };
    if (p.startsWith('/vehicles')) return { eyebrow: 'Registry', title: 'Vehicle Management' };
    if (p.startsWith('/passport/')) return { eyebrow: 'Public record', title: 'Vehicle Passport' };
    if (p.startsWith('/repairs/new')) return { eyebrow: 'Service ledger', title: 'Add Repair Record' };
    if (p.startsWith('/verify')) return { eyebrow: 'Integrity check', title: 'Repair Verification' };
    if (p.startsWith('/wallet')) return { eyebrow: 'Blockchain identity', title: 'Garage Wallet' };
    return { eyebrow: 'PartPassport', title: 'Vehicle Repair Verification' };
  }, [location.pathname]);

  return (
    <div className="app">
      <aside className={`sidebar ${mobileOpen ? 'open' : ''}`}>
        <div className="brand">
          <div className="brand-mark">
            <ShieldCheck size={22} />
          </div>
          <div className="brand-text">
            <div className="brand-name">PartPassport</div>
            <div className="brand-tag">Trust every repair</div>
          </div>
          <button className="mobile-close" onClick={() => setMobileOpen(false)} aria-label="Close menu">
            <X size={20} />
          </button>
        </div>

        <nav className="nav">
          <div className="nav-section-label">Workspace</div>
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
              onClick={() => setMobileOpen(false)}
            >
              <Icon size={18} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-foot">
          <div className="sidebar-foot-label">Network</div>
          <div className="sidebar-foot-value">
            <span className={`dot ${networkOk ? 'dot-green' : chainId === null ? 'dot-amber' : 'dot-red'}`} />
            <span>{networkLabel}</span>
          </div>
          {config?.contractAddress && (
            <div className="sidebar-foot-contract" title={config.contractAddress}>
              Contract: {shortAddr(config.contractAddress, 4)}
            </div>
          )}
        </div>
      </aside>

      {mobileOpen && <button className="sidebar-overlay" onClick={() => setMobileOpen(false)} aria-label="Close menu overlay" />}

      <div className="main">
        <header className="topbar">
          <div className="topbar-left">
            <button className="mobile-menu-btn" onClick={() => setMobileOpen(true)} aria-label="Open menu">
              <Menu size={20} />
            </button>
            <div>
              <p className="eyebrow">{pageMeta.eyebrow}</p>
              <h1 className="page-title">{pageMeta.title}</h1>
            </div>
          </div>
          <div className="topbar-actions">
            {chainId !== null && !networkOk && (
              <span className="network-warning">Wrong network</span>
            )}
            <button className="btn btn-primary" onClick={connect} disabled={connecting}>
              <Wallet size={16} />
              <span>{connecting ? 'Connecting…' : account ? shortAddr(account) : 'Connect Wallet'}</span>
            </button>
          </div>
        </header>

        <main className="content">
          <Outlet />
        </main>

        <footer className="footer">
          <span>© {new Date().getFullYear()} PartPassport</span>
          <span className="footer-muted">Blockchain-verified vehicle service history</span>
        </footer>
      </div>
    </div>
  );
}
