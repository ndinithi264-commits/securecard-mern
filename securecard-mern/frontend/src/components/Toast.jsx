import { createContext, useContext, useRef, useState } from 'react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const timers = useRef([]);

  const notify = (message, tone = 'success') => {
    const id = `${Date.now()}-${Math.random()}`;
    setItems((current) => [...current, { id, message, tone }]);
    timers.current.push(window.setTimeout(() => setItems((current) => current.filter((item) => item.id !== id)), 4200));
  };

  return (
    <ToastContext.Provider value={{ success: (message) => notify(message, 'success'), error: (message) => notify(message, 'error') }}>
      {children}
      <div className="toast-region" aria-live="polite" aria-label="Notifications">
        {items.map((item) => (
          <div className={`toast ${item.tone}`} key={item.id}>
            <span className="toast-dot" />
            <span>{item.message}</span>
            <button type="button" aria-label="Dismiss" onClick={() => setItems((current) => current.filter((x) => x.id !== item.id))}>×</button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used inside ToastProvider');
  return context;
}
