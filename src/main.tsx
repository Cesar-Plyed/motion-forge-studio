import React from 'react';
import ReactDOM from 'react-dom/client';
import { Tabs } from './Tabs';
import { ErrorBoundary } from './components/ErrorBoundary';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <Tabs />
    </ErrorBoundary>
  </React.StrictMode>
);
