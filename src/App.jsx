import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { StoreProvider } from './context/StoreContext';
import Header from './components/Header';
import NavTabs from './components/NavTabs';
import Footer from './components/Footer';
import Guard from './components/Guard';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import LoadsPage from './pages/LoadsPage';
import CarriersPage from './pages/CarriersPage';
import PerformancePage from './pages/PerformancePage';
import AccessPage from './pages/AccessPage';
import CustomersPage from './pages/CustomersPage';
import Nexora from './pages/Nexora';


function Shell({ children }) {
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <NavTabs />
      <main className="mx-auto my-5 w-full max-w-[1560px] flex-1 px-4 sm:px-7">{children}</main>
      <Footer />
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<Guard><Shell><DashboardPage /></Shell></Guard>} />
          <Route path="/loads" element={<Guard module="loads" action="view"><Shell><LoadsPage /></Shell></Guard>} />
          <Route path="/carriers" element={<Guard module="carriers" action="view"><Shell><CarriersPage /></Shell></Guard>} />
          <Route path="/performance" element={<Guard><Shell><PerformancePage /></Shell></Guard>} />
          <Route path="/access" element={<Guard module="access" action="view"><Shell><AccessPage /></Shell></Guard>} />
          <Route path="/access" element={<Guard module="access" action="view"><Shell><AccessPage /></Shell></Guard>} />
          <Route path="/Nexora" element={<Guard module="Nexora" action="view"><Shell><Nexora /></Shell></Guard>} />


          <Route path="/customers" element={<Guard module="access" action="view"><Shell><CustomersPage /></Shell></Guard>} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </StoreProvider>
  );
}