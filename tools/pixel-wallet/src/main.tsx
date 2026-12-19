import React from 'react';
import ReactDOM from 'react-dom/client';
import { AppShell } from './components/AppShell';
import { WalletProvider } from './state/walletStore';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <WalletProvider>
      <AppShell />
    </WalletProvider>
  </React.StrictMode>
);
