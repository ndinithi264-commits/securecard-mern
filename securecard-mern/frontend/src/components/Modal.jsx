import { useEffect, useRef, useState } from 'react';

export default function Modal({ open, title, description, fields = [], confirmLabel = 'Confirm', cancelLabel = 'Cancel', danger = false, busy = false, onCancel, onConfirm }) {
  const firstInput = useRef(null);
  const [values, setValues] = useState({});

  useEffect(() => {
    if (!open) return;
    const initial = {};
    fields.forEach((field) => { initial[field.name] = field.defaultValue ?? ''; });
    setValues(initial);
    const timer = window.setTimeout(() => firstInput.current?.focus(), 40);
    const onKey = (event) => { if (event.key === 'Escape' && !busy) onCancel(); };
    document.addEventListener('keydown', onKey);
    document.body.classList.add('modal-open');
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('keydown', onKey);
      document.body.classList.remove('modal-open');
    };
  }, [open]);

  if (!open) return null;

  const submit = (event) => {
    event.preventEvent?.();
    event.preventDefault();
    if (fields.some((field) => field.required && !String(values[field.name] ?? '').trim())) return;
    onConfirm(values);
  };

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onCancel(); }}>
      <form className="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title" onSubmit={submit}>
        <div className="modal-heading">
          <div>
            <p className="modal-eyebrow">ABC BANK SECURE ACTION</p>
            <h2 id="modal-title">{title}</h2>
          </div>
          <button type="button" className="modal-close" aria-label="Close" disabled={busy} onClick={onCancel}>×</button>
        </div>
        {description && <p className="modal-description">{description}</p>}
        {fields.map((field, index) => (
          <label className="modal-field" key={field.name}>
            <span>{field.label}</span>
            {field.type === 'textarea'
              ? <textarea ref={index === 0 ? firstInput : null} required={field.required} placeholder={field.placeholder} value={values[field.name] ?? ''} onChange={(event) => setValues({ ...values, [field.name]: event.target.value })} />
              : <input ref={index === 0 ? firstInput : null} type={field.type || 'text'} required={field.required} placeholder={field.placeholder} value={values[field.name] ?? ''} onChange={(event) => setValues({ ...values, [field.name]: event.target.value })} />}
          </label>
        ))}
        <div className="modal-actions">
          <button type="button" className="btn ghost" disabled={busy} onClick={onCancel}>{cancelLabel}</button>
          <button type="submit" className={`btn ${danger ? 'danger' : ''}`} disabled={busy}>
            {busy && <span className="spinner" aria-hidden="true" />} {busy ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </form>
    </div>
  );
}
