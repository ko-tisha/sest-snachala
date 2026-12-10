import React from 'react';
import ReactDOM from 'react-dom/client';
import { MantineProvider, createTheme } from '@mantine/core';
import '@mantine/core/styles.css';
import './styles.css';
import App from './App';

const theme = createTheme({
  primaryColor: 'forest',
  colors: {
    forest: [
      '#e7efe6', '#d5e3d6', '#b5cfbb', '#91b39a', '#709b7d',
      '#568666', '#276749', '#1d5139', '#183629', '#10271d',
    ],
  },
  fontFamily: 'Inter, Arial, system-ui, sans-serif',
  defaultRadius: 'md',
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <MantineProvider theme={theme}>
      <App />
    </MantineProvider>
  </React.StrictMode>,
);
