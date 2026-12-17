import { Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { Dashboard } from './pages/Dashboard';
import { Vehicles } from './pages/Vehicles';
import { VehiclePassport } from './pages/VehiclePassport';
import { AddRepair } from './pages/AddRepair';
import { VerifyRepair } from './pages/VerifyRepair';
import { GarageWallet } from './pages/GarageWallet';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/vehicles" element={<Vehicles />} />
        <Route path="/passport/:vin" element={<VehiclePassport />} />
        <Route path="/repairs/new" element={<AddRepair />} />
        <Route path="/verify" element={<VerifyRepair />} />
        <Route path="/wallet" element={<GarageWallet />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
