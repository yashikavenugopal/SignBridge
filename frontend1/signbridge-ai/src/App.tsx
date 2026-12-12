import React from 'react';
import { BrowserRouter } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { AppRoutes } from './routes/AppRoutes';
import { DialectProvider } from './context/DialectContext';

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <DialectProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </DialectProvider>
    </MotionConfig>
  );
}

export default App;
