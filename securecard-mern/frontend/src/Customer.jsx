import { useEffect, useState } from 'react';
import { api } from './api.js';
import Modal from './components/Modal.jsx';
import CountUp from './components/CountUp.jsx';
import Skeleton from './components/Skeleton.jsx';
import { useToast } from './components/Toast.jsx';

const money = (n) => 'LKR ' + Number(n).toLocaleString('en', { minimumFractionDigits: 2 });

function Home({ user }) {
  const [sum, setSum] = useState([]); const [cards, setCards] = useState([]); const [tx, setTx] = useState([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    Promise.all([
      api('/me/summary').then(setSum).catch(() => setSum([])),
      api('/me/cards').then(setCards).catch(() => setCards([])),
      api('/me/transactions').then(setTx).catch(() => setTx([])),
    ]).finally(() => setLoading(false));
  }, []);
  const max = Math.max(1, ...sum.map((s) => s.total));
  const totalBalance = cards.reduce((total, card) => total + Number(card.balance || 0), 0);
  return (<div className="panel">
    <h2>Good day, {user.name}</h2>
    <p className="mute">{cards.length} linked cards · {cards.filter((c) => c.status === 'frozen').length} frozen · Security: Good</p>
    {loading ? <div className="panel balance-summary"><Skeleton /><Skeleton className="skeleton-short" /></div> : <div className="panel balance-summary"><span className="mute">Total card balance</span><h2><CountUp value={totalBalance} formatter={(n) => money(n)} /></h2></div>}
    <h3>Monthly spending summary</h3>
    {sum.length === 0 ? <p className="mute">No spending yet.</p> : sum.map((s) => (
      <div key={s._id}><div className="row"><span>{s._id}</span><span>{money(s.total)}</span></div>
      <div className="bar"><i style={{ width: (s.total / max) * 100 + '%' }} /></div></div>
    ))}
    <h3>Recent transactions</h3>
    {tx.slice(0, 5).map((t) => <div className="row" key={t._id}>
      <span>{t.merchant}<small className="mute"> · {t.status}</small></span><span>{money(t.amount)}</span>
    </div>)}
  </div>);
}

function CardsTab() {
  const [cards, setCards] = useState([]); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState('');
  const [shown, setShown] = useState({}); const [modal, setModal] = useState(null); const [loading, setLoading] = useState(true);
  const toast = useToast();
  const load = () => api('/me/cards').then(setCards).catch((e) => setMsg(e.message));
  useEffect(() => { load().finally(() => setLoading(false)); }, []);
  const secureAction = async (values) => {
    const { c, path, body } = modal;
    setBusy(c._id); setMsg('');
    try { await api(`/me/cards/${c._id}/${path}`, { method: 'POST', body: { ...body, password: values.password } }); setMsg('Bank confirmed (simulated).'); toast.success('Card action confirmed by the simulated bank.'); setModal(null); await load(); }
    catch (e) { setMsg(e.message + ' Card status unchanged.'); toast.error(e.message); } finally { setBusy(''); }
  };
  const updateSettings = async (values) => {
    const { c, body } = modal;
    setBusy(c._id); setMsg('');
    try { await api(`/me/cards/${c._id}/settings`, { method: 'PATCH', body: { ...body, password: values.password } }); setMsg('Card settings updated and confirmed.'); toast.success('Card settings updated.'); setModal(null); await load(); }
    catch (e) { setMsg(e.message); toast.error(e.message); } finally { setBusy(''); }
  };
  return (<div>{msg && <p className={msg.includes('unchanged') ? 'err' : 'mute'}>{msg}</p>}
    {loading && <><div className="panel"><Skeleton /><Skeleton /><Skeleton className="skeleton-short" /></div><div className="panel"><Skeleton /><Skeleton /></div></>}
    {!loading && cards.map((c) => (<div className="panel glass" key={c._id} style={{ marginBottom: 12 }}>
      <div className="row"><span>{c.kind.toUpperCase()} CARD</span><span className={'chip ' + c.status}>{c.status === 'blocked' ? 'PERMANENTLY BLOCKED' : c.status}</span></div>
      <p className="num">•••• •••• •••• {c.last4}</p>
      <div className="row"><span className="mute">Available balance</span><b>{money(c.balance)}</b></div>
      <p className="mute">{shown[c._id] ? `${c.customerName} · Exp ${c.expiry} · ${c.kind.toUpperCase()} · Masked only` : 'Details hidden · Only masked card data is stored'}</p>
      <button className="btn small ghost" onClick={() => setShown({ ...shown, [c._id]: !shown[c._id] })}>{shown[c._id] ? 'Hide details' : 'Show details'}</button>{' '}
      <button className="btn" disabled={busy === c._id || c.status === 'blocked'}
        onClick={() => setModal({ c, path: 'freeze', body: { frozen: c.status === 'active' }, title: c.status === 'active' ? 'Freeze this card?' : 'Unfreeze this card?', action: 'freeze' })}>
        {busy === c._id ? <><span className="spinner" /> Processing</> : c.status === 'active' ? 'Freeze card' : c.status === 'frozen' ? 'Unfreeze card' : 'Permanent block'}
      </button>
      <div className="card-settings">
        <label>Daily limit (LKR)<input type="number" min="0" max="1000000" defaultValue={c.dailyLimit} onBlur={(e) => setModal({ c, body: { dailyLimit: Number(e.target.value) }, title: 'Change daily limit?', action: 'settings' })} /></label>
        {['online', 'international', 'atm'].map((k) => <label className="row" key={k}><span>{k === 'atm' ? 'ATM transactions' : k[0].toUpperCase() + k.slice(1) + ' transactions'}</span>
          <input type="checkbox" checked={!!c.controls?.[k]} onChange={(e) => setModal({ c, body: { [k]: e.target.checked }, title: `Change ${k} transactions?`, action: 'settings' })} disabled={c.status === 'blocked'} /></label>)}
      </div>
      <hr className="line" />
      <h3>Emergency protection</h3>
      <p className="mute">A temporary freeze can be reversed. A lost, stolen or permanent block stops the card permanently.</p>
      <button className="btn small danger" disabled={c.status === 'blocked' || busy === c._id}
        onClick={() => setModal({ c, path: 'report', body: { type: 'lost', replacement: false }, title: 'Permanently report this card lost?', action: 'freeze' })}>Report lost</button>{' '}
      <button className="btn small danger" disabled={c.status === 'blocked' || busy === c._id}
        onClick={() => setModal({ c, path: 'report', body: { type: 'stolen', replacement: false }, title: 'Permanently report this card stolen?', action: 'freeze' })}>Report stolen</button>{' '}
      <button className="btn small danger" disabled={c.status === 'blocked' || busy === c._id}
        onClick={() => setModal({ c, path: 'report', body: { type: 'block', replacement: true }, title: 'Permanently block and replace this card?', action: 'freeze' })}>Block & replace</button>
    </div>))}
    <div className="panel"><h3>Emergency bank contact</h3><p className="mute">Sample hotline: <b>+94 11 555 0100</b> · Available 24/7 (simulated)</p></div>
    {modal && <Modal open title={modal.title} description="For security, re-enter your password to continue." confirmLabel={modal.action === 'settings' ? 'Apply change' : 'Confirm'} danger={modal.action === 'freeze'} busy={busy === modal.c._id} fields={[{ name: 'password', label: 'Password', type: 'password', required: true }]} onCancel={() => setModal(null)} onConfirm={modal.action === 'settings' ? updateSettings : secureAction} />}
  </div>);
}

function Activity() {
  const [tx, setTx] = useState([]); const [q, setQ] = useState(''); const [category, setCategory] = useState('All'); const [status, setStatus] = useState('All');
  const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [detail, setDetail] = useState(null); const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(true); const toast = useToast();
  const load = () => api('/me/transactions?q=' + encodeURIComponent(q) + '&category=' + encodeURIComponent(category) + '&status=' + encodeURIComponent(status) + '&from=' + encodeURIComponent(from) + '&to=' + encodeURIComponent(to)).then(setTx).catch((e) => setMsg(e.message));
  useEffect(() => { setLoading(true); load().finally(() => setLoading(false)); }, [q, category, status, from, to]);
  return (<div className="panel">
    <div className="filters">
      <input placeholder="Search merchant or category" value={q} onChange={(e) => setQ(e.target.value)} />
      <select value={category} onChange={(e) => setCategory(e.target.value)}><option>All</option><option>Groceries</option><option>Transport</option><option>Entertainment</option><option>Shopping</option><option>Bills</option></select>
      <select value={status} onChange={(e) => setStatus(e.target.value)}><option>All</option><option value="successful">Successful</option><option value="failed">Failed</option><option value="pending">Pending</option></select>
      <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /><input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
    </div>{msg && <p className="err">{msg}</p>}
    {loading ? <div className="table-skeleton"><Skeleton /><Skeleton /><Skeleton /></div> : tx.length === 0 ? <div className="empty-state"><span>⌕</span><h3>No transactions found</h3><p className="mute">Try changing the filters or date range.</p></div> : <table><tbody>{tx.map((t) => (<tr key={t._id}>
      <td><button className="link" onClick={() => setDetail(t)}>{t.merchant}</button><div className="mute">{t.category} · {new Date(t.date).toLocaleDateString()}</div></td>
      <td>{money(t.amount)}<div className={'chip ' + (t.status === 'successful' ? 'active' : t.status === 'pending' ? 'frozen' : 'blocked')}>{t.status}</div></td>
      <td><button className="btn small ghost" disabled={t.disputed} onClick={async () => { try { await api(`/me/transactions/${t._id}/dispute`, { method: 'POST' }); setMsg('Reported as suspicious.'); toast.success('Transaction reported as suspicious.'); load(); } catch (e) { toast.error(e.message); } }}>{t.disputed ? 'Reported' : 'Report suspicious'}</button></td>
    </tr>))}</tbody></table>}
    {detail && <Modal open title="Transaction details" description={`${detail.merchant} · ${money(detail.amount)} · ${detail.status}`} confirmLabel="Close" cancelLabel="Close" onCancel={() => setDetail(null)} onConfirm={() => setDetail(null)} />}
  </div>);
}

function Security() {
  const [s, setS] = useState(null); const [sessions, setSessions] = useState([]); const [msg, setMsg] = useState('');
  const toast = useToast();
  useEffect(() => { api('/me/security').then(setS).catch((e) => setMsg(e.message)); api('/me/sessions').then(setSessions).catch(() => setSessions([])); }, []);
  if (!s) return <div className="panel"><Skeleton /><Skeleton /><Skeleton /></div>;
  const set = (k) => api('/me/security', { method: 'PATCH', body: { [k]: !s[k] } }).then((saved) => { setS(saved); toast.success('Security preference updated.'); }).catch((e) => { setMsg(e.message); toast.error(e.message); });
  return (<div className="panel">
    {msg && <p className="err">{msg}</p>}
    {[['biometric', 'Biometric login (Face ID / fingerprint)'], ['mfa', 'Multi-factor authentication'], ['alerts', 'Security notifications']].map(([k, l]) => (
      <label className="row" key={k}><span>{l}</span><input type="checkbox" checked={s[k]} onChange={() => set(k)} /></label>
    ))}
    <h3>Trusted devices & active sessions</h3>
    {sessions.length === 0 ? <p className="mute">No recorded sessions.</p> : sessions.map((session) => <div className="row" key={session._id}>
      <span><b>{session.active ? 'Active session' : 'Ended session'}</b><br/><small className="mute">{session.device}</small></span>
      {session.active && <button className="btn small ghost" onClick={async () => { try { await api('/me/sessions/' + session._id + '/end', { method: 'POST' }); setSessions(sessions.map((x) => x._id === session._id ? { ...x, active: false } : x)); } catch (e) { setMsg(e.message); } }}>End session</button>}
    </div>)}
  </div>);
}

function Profile() {
  const [p, setP] = useState(null); const [msg, setMsg] = useState('');
  const [notifications, setNotifications] = useState([]);
  const toast = useToast();
  useEffect(() => {
    api('/me/profile').then(setP).catch((e) => setMsg(e.message));
    api('/me/notifications').then(setNotifications).catch(() => setNotifications([]));
  }, []);
  if (!p) return <div className="panel"><Skeleton /><Skeleton /><Skeleton /></div>;
  const save = async (e) => { e.preventDefault(); try { const saved = await api('/me/profile', { method: 'PATCH', body: p }); setP(saved); setMsg('Profile saved.'); toast.success('Profile saved.'); } catch (e) { setMsg(e.message); toast.error(e.message); } };
  return (<div>
    <form className="panel" onSubmit={save}><h3>Profile & preferences</h3>
      <label>Name<input value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} /></label>
      <label>Email<input value={p.email} disabled /></label>
      <label>Phone<input value={p.phone} onChange={(e) => setP({ ...p, phone: e.target.value })} /></label>
      <label>Language<select value={p.language} onChange={(e) => setP({ ...p, language: e.target.value })}><option>English</option><option>Sinhalese</option><option>Tamil</option></select></label>
      {['transaction', 'security', 'marketing'].map((k) => <label className="row" key={k}><span>{k[0].toUpperCase() + k.slice(1)} notifications</span>
        <input type="checkbox" checked={!!p.notificationPreferences?.[k]} onChange={(e) => setP({ ...p, notificationPreferences: { ...p.notificationPreferences, [k]: e.target.checked } })} /></label>)}
      {msg && <p className="mute">{msg}</p>}<button className="btn">Save profile</button>
    </form>
    <div className="panel" style={{ marginTop: 12 }}><h3>Notifications</h3>{notifications.length === 0 ? <p className="mute">No notifications.</p> :
      notifications.map((n) => <div className="row" key={n._id}><span><b>{n.title}</b><br /><small className="mute">{n.message}</small></span>{!n.read && <button className="btn small ghost" onClick={async () => { await api(`/me/notifications/${n._id}/read`, { method: 'PATCH' }); setNotifications(notifications.map((x) => x._id === n._id ? { ...x, read: true } : x)); }}>Mark read</button>}</div>)}</div>
    <details className="panel" style={{ marginTop: 12 }}><summary>Help & FAQ</summary><p>Freeze a card for temporary protection. Permanent lost/stolen or block actions cannot be reversed.</p></details>
    <details className="panel" style={{ marginTop: 12 }}><summary>Terms & privacy</summary><p>This prototype stores only masked card data and never stores CVV or PIN. Only necessary information is collected.</p></details>
  </div>);
}

export default function Customer({ user, onLogout }) {
  const tabs = { Home, Cards: CardsTab, Activity, Security, Profile };
  const [tab, setTab] = useState('Home'); const Tab = tabs[tab];
  const [logoutModal, setLogoutModal] = useState(false); const toast = useToast();
  return (<div className="shell"><header><b>ABC Bank</b><span className="mute">PROTOTYPE · simulated bank</span>
    <button className="btn small ghost" onClick={() => setLogoutModal(true)}>Log out</button></header>
    <nav>{Object.keys(tabs).map((t) => <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t}</button>)}</nav>
    <div key={tab} className="tab-panel"><Tab user={user} /></div>
    {logoutModal && <Modal open title="Log out of ABC Bank?" description="You will need to sign in again to access your account." confirmLabel="Log out" onCancel={() => setLogoutModal(false)} onConfirm={() => { setLogoutModal(false); toast.success('Signed out securely.'); onLogout(); }} />}
  </div>);
}
