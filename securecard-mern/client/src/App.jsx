import { useEffect, useState } from 'react';
import { api, setToken } from './api.js';
import Customer from './Customer.jsx';

function Login({ onDone }) {
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [err, setErr] = useState(''); const [mfa, setMfa] = useState(false); const [mfaCode, setMfaCode] = useState('');
  const [forgot, setForgot] = useState(false); const [otp, setOtp] = useState(''); const [newPassword, setNewPassword] = useState(''); const [message, setMessage] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return setErr('Enter a valid email address.');
    if (password.length < 8) return setErr('Password must be at least 8 characters.');
    try {
      const d = await api('/auth/login', { method: 'POST', body: { email, password, ...(mfa ? { mfaCode } : {}) } });
      if (d.mfaRequired) { setMfa(true); setErr(''); return; }
      setToken(d.token); onDone(d.user);
    }
    catch (x) { setErr(x.message); }
  };
  const sendOtp = async () => {
    setErr(''); setMessage('');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return setErr('Enter a valid email address.');
    try { await api('/auth/forgot', { method: 'POST', body: { email } }); setMessage('OTP sent. Demo code: 123456'); }
    catch (x) { setErr(x.message); }
  };
  const resetPassword = async (e) => {
    e.preventDefault();
    if (otp.length !== 6) return setErr('Enter the 6-digit OTP.');
    if (newPassword.length < 8) return setErr('New password must be at least 8 characters.');
    try { await api('/auth/reset', { method: 'POST', body: { email, otp, password: newPassword } }); setMessage('Password reset successfully. Sign in again.'); setForgot(false); setNewPassword(''); setOtp(''); }
    catch (x) { setErr(x.message); }
  };
  if (forgot) return (
    <form className="panel login" onSubmit={resetPassword}>
      <h1>Reset password</h1><p className="mute">Prototype · simulated OTP</p>
      <input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
      <button type="button" className="btn ghost" onClick={sendOtp}>Send OTP</button>
      <input inputMode="numeric" placeholder="6-digit OTP" value={otp} onChange={(e) => setOtp(e.target.value)} />
      <input type="password" placeholder="New password (8+ characters)" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
      {err && <p className="err">{err}</p>} {message && <p className="mute">{message}</p>}
      <button className="btn">Reset password</button>
      <button type="button" className="btn ghost" onClick={() => { setForgot(false); setErr(''); setMessage(''); }}>Back to sign in</button>
    </form>
  );
  return (
    <form className="panel login" onSubmit={submit}>
      <h1>ABC Bank</h1>
      <p className="mute">Prototype · simulated bank</p>
      <input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
      {!mfa && <input placeholder="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />}
      {mfa && <><input inputMode="numeric" placeholder="MFA code (demo: 123456)" value={mfaCode} onChange={(e) => setMfaCode(e.target.value)} /><p className="mute">Enter authenticator code</p></>}
      {err && <p className="err">{err}</p>}
      <button className="btn">{mfa ? 'Verify and sign in' : 'Sign in'}</button>
      {!mfa && <button type="button" className="btn ghost" onClick={() => { setForgot(true); setErr(''); }}>Forgot password?</button>}
    </form>
  );
}

function Cards() {
  const [cards, setCards] = useState([]); const [q, setQ] = useState('');
  const [busy, setBusy] = useState(''); const [msg, setMsg] = useState('');
  const load = () => api('/cards?q=' + encodeURIComponent(q)).then(setCards).catch((e) => setMsg(e.message));
  useEffect(() => { load(); }, [q]);
  const toggle = async (c) => {
    const frozen = c.status === 'active';
    const reason = window.prompt(`${frozen ? 'Freeze' : 'Unfreeze'} card •••• ${c.last4}. Reason?`);
    if (!reason) return;
    setBusy(c._id); setMsg('');
    try { await api(`/cards/${c._id}/freeze`, { method: 'POST', body: { frozen, reason } }); setMsg('Bank confirmed (simulated).'); await load(); }
    catch (e) { setMsg(e.message); } finally { setBusy(''); }
  };
  return (
    <div className="panel">
      <input placeholder="Search name, customer ID or last 4 digits" value={q} onChange={(e) => setQ(e.target.value)} />
      {msg && <p className="mute">{msg}</p>}
      {cards.length === 0 ? <p className="mute">No cards found.</p> : (
        <table><thead><tr><th>Customer</th><th>Card</th><th>Type</th><th>Balance</th><th>Status</th><th></th></tr></thead>
          <tbody>{cards.map((c) => (
            <tr key={c._id}><td>{c.customerName}</td><td>•••• {c.last4}</td><td>{c.kind}</td>
              <td>LKR {Number(c.balance || 0).toLocaleString('en', { minimumFractionDigits: 2 })}</td>
              <td><span className={'chip ' + c.status}>{c.status}</span></td>
              <td><button className="btn small" disabled={busy === c._id || c.status === 'blocked'} onClick={() => toggle(c)}>
                {busy === c._id ? 'Waiting for bank…' : c.status === 'active' ? 'Freeze' : 'Unfreeze'}</button></td></tr>))}
          </tbody></table>)}
    </div>
  );
}

function Audit() {
  const [rows, setRows] = useState([]); const [err, setErr] = useState('');
  const [action, setAction] = useState(''); const [admin, setAdmin] = useState('');
  useEffect(() => { api(`/audit?action=${encodeURIComponent(action)}&admin=${encodeURIComponent(admin)}`).then(setRows).catch((e) => setErr(e.message)); }, [action, admin]);
  return (
    <div className="panel">
      <div className="filters"><input placeholder="Filter action" value={action} onChange={(e) => setAction(e.target.value)} /><input placeholder="Filter admin" value={admin} onChange={(e) => setAdmin(e.target.value)} /></div>
      {err ? <p className="err">{err}</p> : (
        <table><thead><tr><th>When</th><th>Admin</th><th>Action</th><th>Reason</th><th>Result</th></tr></thead>
          <tbody>{rows.map((a) => (<tr key={a._id}><td>{new Date(a.createdAt).toLocaleString()}</td>
            <td>{a.adminEmail}</td><td>{a.action}</td><td>{a.reason}</td><td>{a.result}</td></tr>))}</tbody></table>)}
    </div>
  );
}

function Dashboard({ user }) {
  const [d, setD] = useState(null); const [err, setErr] = useState('');
  useEffect(() => { api('/admin/dashboard').then(setD).catch((e) => setErr(e.message)); }, []);
  if (err) return <div className="panel err">{err}</div>;
  if (!d) return <div className="panel">Loading dashboard…</div>;
  return <div className="panel"><h2>Operations dashboard</h2><div className="dashboard">
    {[['Active cards',d.active],['Frozen cards',d.frozen],['Blocked cards',d.blocked],['Open reports',d.openReports],['Pending requests',d.pendingRequests],['Open fraud cases',d.openFraud]].map(([l,v]) =>
      <div className="metric" key={l}><span className="mute">{l}</span><b>{v}</b></div>)}
  </div></div>;
}

function Reports() {
  const [rows, setRows] = useState([]); const [status, setStatus] = useState(''); const [msg, setMsg] = useState('');
  const load = () => api('/admin/reports' + (status ? '?status=' + status : '')).then(setRows).catch((e) => setMsg(e.message));
  useEffect(() => { load(); }, [status]);
  const decide = async (r, next) => {
    const reason = window.prompt(`Reason for ${next} this report:`);
    if (!reason) return;
    try { await api('/admin/reports/' + r._id, { method: 'PATCH', body: { status: next, reason } }); setMsg('Report updated and logged.'); load(); } catch (e) { setMsg(e.message); }
  };
  return <div className="panel"><div className="row"><h2>Card reports</h2><select value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option><option value="replacement_processing">Replacement processing</option><option value="completed">Completed</option></select></div>
    {msg && <p className="mute">{msg}</p>}<table><thead><tr><th>Customer</th><th>Card</th><th>Type</th><th>Status</th><th>Action</th></tr></thead><tbody>
      {rows.map((r) => <tr key={r._id}><td>{r.customerId}</td><td>{r.cardId}</td><td>{r.type}{r.replacementRequested ? ' · replacement' : ''}</td><td>{r.status}</td><td>
        {r.status === 'pending' && <><button className="btn small" onClick={() => decide(r,'approved')}>Approve</button>{' '}<button className="btn small danger" onClick={() => decide(r,'rejected')}>Reject</button></>}
      </td></tr>)}</tbody></table></div>;
}

function Fraud() {
  const [rows, setRows] = useState([]); const [msg, setMsg] = useState('');
  const load = () => api('/admin/fraud').then(setRows).catch((e) => setMsg(e.message));
  useEffect(() => { load(); }, []);
  const update = async (c, status, escalate = false) => {
    const reason = window.prompt(escalate ? 'Reason for escalation:' : `Add a note for ${status}:`);
    if (!reason) return;
    try { await api('/admin/fraud/' + c._id, { method: 'PATCH', body: { status, reason, escalate } }); setMsg('Fraud case updated.'); load(); } catch (e) { setMsg(e.message); }
  };
  return <div className="panel"><h2>Fraud cases</h2>{msg && <p className="mute">{msg}</p>}
    {rows.length === 0 ? <p className="mute">No fraud cases.</p> : <table><thead><tr><th>Customer</th><th>Merchant</th><th>Amount</th><th>Status</th><th>Actions</th></tr></thead><tbody>
      {rows.map((c) => <tr key={c._id}><td>{c.customerId}</td><td>{c.merchant}</td><td>LKR {Number(c.amount || 0).toLocaleString()}</td><td>{c.status}</td><td>
        <button className="btn small ghost" onClick={() => update(c,'under_review')}>Review</button>{' '}
        <button className="btn small" onClick={() => update(c,'confirmed_fraud')}>Confirm fraud</button>{' '}
        <button className="btn small ghost" onClick={() => update(c,'resolved')}>Resolve</button>{' '}
        <button className="btn small danger" onClick={() => update(c,c.status,true)}>Escalate</button>
      </td></tr>)}</tbody></table>}
  </div>;
}

function Customers() {
  const [rows, setRows] = useState([]); const [q, setQ] = useState(''); const [selected, setSelected] = useState(null); const [sessions, setSessions] = useState([]); const [msg, setMsg] = useState('');
  const load = () => api('/admin/customers?q=' + encodeURIComponent(q)).then(setRows).catch((e) => setMsg(e.message));
  useEffect(() => { load(); }, [q]);
  const openCustomer = async (customer) => {
    setSelected(customer);
    try { setSessions(await api('/admin/customers/' + customer.customerId + '/sessions')); } catch (e) { setMsg(e.message); }
  };
  const endSession = async (session) => {
    const reason = window.prompt('Reason for ending this session:');
    if (!reason) return;
    try { await api('/admin/sessions/' + session._id + '/end', { method: 'POST', body: { reason } }); setSessions(sessions.map((s) => s._id === session._id ? { ...s, active: false, endedAt: new Date() } : s)); } catch (e) { setMsg(e.message); }
  };
  return <div>
    <div className="panel"><h2>Customers</h2><input placeholder="Search name, email or customer ID" value={q} onChange={(e) => setQ(e.target.value)} />
      {msg && <p className="err">{msg}</p>}
      <table><thead><tr><th>Customer</th><th>ID</th><th>Cards</th><th>Status</th><th></th></tr></thead><tbody>
        {rows.map((customer) => <tr key={customer._id}><td>{customer.name}<br/><small className="mute">{customer.email}</small></td><td>{customer.customerId}</td><td>{customer.cards.length}</td><td>{customer.active ? 'Active' : 'Inactive'}</td><td><button className="btn small ghost" onClick={() => openCustomer(customer)}>View</button></td></tr>)}
      </tbody></table>
    </div>
    {selected && <div className="panel" style={{ marginTop: 12 }}><h3>{selected.name} · {selected.customerId}</h3>
      {selected.cards.map((card) => <p key={card._id}>•••• {card.last4} · {card.kind} · {card.status} · Limit LKR {Number(card.dailyLimit || 0).toLocaleString()}</p>)}
      <h3>Login activity and sessions</h3>{sessions.length === 0 ? <p className="mute">No recorded sessions.</p> : sessions.map((session) => <div className="row" key={session._id}><span><b>{session.active ? 'Active' : 'Ended'}</b><br/><small className="mute">{session.device}</small></span>{session.active && <button className="btn small danger" onClick={() => endSession(session)}>End session</button>}</div>)}
    </div>}
  </div>;
}

function Communications() {
  const [customers, setCustomers] = useState([]); const [form, setForm] = useState({ customerId: '', title: '', message: '', kind: 'security' }); const [msg, setMsg] = useState('');
  useEffect(() => { api('/admin/customers').then(setCustomers).catch((e) => setMsg(e.message)); }, []);
  const send = async (e) => {
    e.preventEvent?.();
    e.preventDefault();
    if (!form.customerId || !form.title.trim() || !form.message.trim()) return setMsg('Select a customer and enter a title and message.');
    try { await api('/admin/notifications', { method: 'POST', body: { ...form, reason: 'Security notification or announcement sent' } }); setMsg('Notification sent.'); setForm({ ...form, title: '', message: '' }); } catch (e) { setMsg(e.message); }
  };
  return <form className="panel" onSubmit={send}><h2>Customer notifications</h2>
    <label>Customer<select value={form.customerId} onChange={(e) => setForm({ ...form, customerId: e.target.value })}><option value="">Select customer</option>{customers.map((c)=><option key={c._id} value={c.customerId}>{c.name} · {c.customerId}</option>)}</select></label>
    <label>Type<select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}><option value="security">Security notification</option><option value="transaction">Transaction alert</option><option value="card">Card announcement</option></select></label>
    <input placeholder="Title" value={form.title} onChange={(e)=>setForm({...form,title:e.target.value})}/><textarea placeholder="Message" value={form.message} onChange={(e)=>setForm({...form,message:e.target.value})}/>
    {msg&&<p className="mute">{msg}</p>}<button className="btn">Send notification</button>
  </form>;
}

function Accounts() {
  const [rows, setRows] = useState([]); const [msg, setMsg] = useState('');
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'support' });
  const load = () => api('/admin/accounts').then(setRows).catch((e) => setMsg(e.message));
  useEffect(() => { load(); }, []);
  const create = async (e) => { e.preventDefault(); try { await api('/admin/accounts', { method: 'POST', body: form }); setMsg('Admin account created.'); setForm({ name: '', email: '', password: '', role: 'support' }); load(); } catch (e) { setMsg(e.message); } };
  const edit = async (a, patch) => { const reason = window.prompt('Reason for this account change:'); if (!reason) return; try { await api('/admin/accounts/' + a._id, { method: 'PATCH', body: { ...patch, reason } }); load(); } catch (e) { setMsg(e.message); } };
  return <div><form className="panel" onSubmit={create}><h2>Admin accounts</h2>
    <input placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /><input placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /><input type="password" placeholder="Password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
    <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}><option value="super_admin">Super Admin</option><option value="card_ops">Card Operations Officer</option><option value="fraud_analyst">Fraud Analyst</option><option value="support">Support Agent</option></select><button className="btn">Create account</button></form>
    {msg && <p className="mute">{msg}</p>}<div className="panel" style={{marginTop:12}}><table><thead><tr><th>Name</th><th>Role</th><th>Status</th><th>Actions</th></tr></thead><tbody>{rows.map((a)=><tr key={a._id}><td>{a.name}<br/><small className="mute">{a.email}</small></td><td>{a.role}</td><td>{a.active?'Active':'Inactive'}</td><td><button className="btn small ghost" onClick={()=>edit(a,{role: a.role==='support'?'card_ops':'support'})}>Toggle role</button>{' '}<button className="btn small" onClick={()=>edit(a,{active:!a.active})}>{a.active?'Deactivate':'Activate'}</button></td></tr>)}</tbody></table></div></div>;
}

function ContentManager() {
  const [rows,setRows]=useState([]);const [msg,setMsg]=useState('');
  const load=()=>api('/admin/content').then(setRows).catch((e)=>setMsg(e.message));
  useEffect(()=>{load()},[]);
  const edit=async(r)=>{const title=window.prompt('Content title',r.title);if(title==null)return;const body=window.prompt('Content body',r.body);if(body==null)return;const reason=window.prompt('Reason for content change:');if(!reason)return;try{await api('/admin/content/'+r.key,{method:'PUT',body:{title,body,reason}});setMsg('Content updated.');load()}catch(e){setMsg(e.message)}};
  return <div className="panel"><h2>Content management</h2>{msg&&<p className="mute">{msg}</p>}<table><thead><tr><th>Key</th><th>Title</th><th>Action</th></tr></thead><tbody>{rows.map(r=><tr key={r.key}><td>{r.key}</td><td>{r.title}</td><td><button className="btn small ghost" onClick={()=>edit(r)}>Edit</button></td></tr>)}</tbody></table></div>;
}

function Register({ done }) {
  const [f, setF] = useState({ name: '', email: '', password: '' }); const [err, setErr] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    if (!f.name.trim()) return setErr('Name is required.');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email)) return setErr('Enter a valid email address.');
    if (f.password.length < 8) return setErr('Password must be at least 8 characters.');
    try { await api('/me/register', { method: 'POST', body: f }); done(); } catch (x) { setErr(x.message); }
  };
  return (<form className="panel login" onSubmit={submit}><h1>Create account</h1>
    {['name', 'email', 'password'].map((k) => <input key={k} type={k === 'password' ? 'password' : 'text'} placeholder={k} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />)}
    {err && <p className="err">{err}</p>}<button className="btn">Register</button>
    <button type="button" className="btn ghost" onClick={done}>Back to sign in</button></form>);
}

function Landing({ onLogin, onRegister }) {
  return (
    <main className="landing">
      <header className="landing-nav">
        <button className="brand" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
          <span className="brand-mark">S</span>
          <b>ABC Bank</b>
        </button>
        <nav className="landing-links" aria-label="Main navigation">
          <a href="#features">Features</a>
          <a href="#cards">Cards</a>
          <a href="#security">Security</a>
          <a href="#support">Support</a>
        </nav>
        <button className="landing-login" onClick={onLogin}>Sign in</button>
      </header>

      <section className="landing-hero">
        <div className="hero-copy">
          <p className="eyebrow">DIGITAL BANKING, SIMPLIFIED</p>
          <h1>Discover the perfect <span>card for you.</span></h1>
          <p>Stay in control of your cards, payments and security from one clear, protected dashboard.</p>
          <div className="hero-actions">
            <button className="hero-primary" onClick={onRegister}>Create an account</button>
            <button className="hero-secondary" onClick={onLogin}>Sign in</button>
          </div>
          <div className="customer-proof"><span className="avatars">D&nbsp;&nbsp;A&nbsp;&nbsp;K</span><b>Trusted by 10,000+ customers</b></div>
        </div>

        <div className="hero-art" id="cards" aria-label="ABC Bank credit card preview">
          <div className="orbit orbit-one"></div>
          <div className="orbit orbit-two"></div>
          <div className="bank-card card-back"><span className="card-chip"></span></div>
          <div className="bank-card card-front">
            <div className="card-top"><span>ABC BANK</span><span className="contactless">)))</span></div>
            <div className="card-number">4821&nbsp;&nbsp;9034&nbsp;&nbsp;1177&nbsp;&nbsp;4821</div>
            <div className="card-bottom"><div><small>CARD HOLDER</small><b>DINITHI PERERA</b></div><div><small>EXPIRES</small><b>08/28</b></div><span className="card-logo"><i></i><i></i></span></div>
          </div>
        </div>
      </section>

      <section className="landing-stats" aria-label="Bank statistics">
        <div><b>16+</b><span>Years of trust</span></div>
        <div><b>250+</b><span>Branches</span></div>
        <div><b>18+</b><span>Countries</span></div>
        <div><b>10.2K+</b><span>Active customers</span></div>
      </section>

      <section className="landing-offers" id="features">
        <p className="section-kicker">SMARTER BANKING</p>
        <h2>What do we offer?</h2>
        <div className="offer-grid">
          <article><span className="offer-icon">◆</span><div><h3>Security guardrails</h3><p>Freeze, block and monitor your cards in one place.</p></div></article>
          <article><span className="offer-icon">◎</span><div><h3>Instant alerts</h3><p>Know about activity as soon as it happens.</p></div></article>
          <article><span className="offer-icon">▦</span><div><h3>Multiple cards</h3><p>Manage debit and credit cards without switching apps.</p></div></article>
        </div>
      </section>

      <section className="landing-personal" id="security">
        <div>
          <p className="section-kicker">DESIGNED AROUND YOU</p>
          <h2>Personalised card controls</h2>
          <p>Choose transaction limits, switch payment channels and access emergency protection whenever you need it.</p>
          <button className="hero-primary" onClick={onLogin}>Explore ABC Bank</button>
        </div>
        <div className="mini-card-stack">
          <div className="mini-card mini-card-one"><span>ABC BANK</span><b>4821&nbsp; 9034&nbsp; 1177</b><small>D. PERERA</small></div>
          <div className="mini-card mini-card-two"><span>ABC BANK</span><b>4821&nbsp; 9034&nbsp; 1177</b><small>D. PERERA</small></div>
        </div>
      </section>
    </main>
  );
}

export default function App() {
  const [user, setUser] = useState(null); const [tab, setTab] = useState('dashboard');
  const [reg, setReg] = useState(false); const [landing, setLanding] = useState(true);
  const out = () => { api('/auth/logout', { method: 'POST' }).catch(() => {}); setToken(''); setUser(null); };
  if (!user) {
    if (landing) return <Landing onLogin={() => setLanding(false)} onRegister={() => { setLanding(false); setReg(true); }} />;
    return reg ? <Register done={() => setReg(false)} /> : (
      <>
        <button className="auth-back" onClick={() => setLanding(true)}>← Back to home</button>
        <Login onDone={setUser} />
        <p style={{ textAlign: 'center' }}><button className="btn small ghost" onClick={() => setReg(true)}>Create customer account</button></p>
      </>
    );
  }
  if (user.role === 'customer') return <Customer user={user} onLogout={out} />;
  const allowed = {
    super_admin: ['dashboard','cards','customers','communications','reports','fraud','accounts','audit','content'],
    card_ops: ['dashboard','cards','customers','communications','reports','audit'],
    fraud_analyst: ['dashboard','fraud','audit'],
    support: ['dashboard','cards','customers','communications','reports','content'],
  }[user.role] || [];
  const current = allowed.includes(tab) ? tab : allowed[0];
  return (
    <div className="shell">
      <header><b>ABC Bank Admin</b><span className="mute">{user.name} · {user.role}</span>
        <button className="btn small ghost" onClick={() => window.confirm('Log out of ABC Bank?') && out()}>Log out</button></header>
      <nav>{allowed.map((t) => <button key={t} className={current === t ? 'on' : ''} onClick={() => setTab(t)}>{{dashboard:'Dashboard',cards:'Cards',customers:'Customers',communications:'Notifications',reports:'Reports',fraud:'Fraud',accounts:'Admin accounts',audit:'Audit log',content:'Content'}[t]}</button>)}
        {['super_admin','fraud_analyst','card_ops'].includes(user.role) && <button className="btn small ghost" onClick={async () => {
          const type = current === 'fraud' ? 'fraud' : current === 'audit' ? 'activity' : 'card';
          const token = sessionStorage.getItem('sc_token') || '';
          const r = await fetch(`/api/admin/export?type=${type}`, { headers: { Authorization: 'Bearer ' + token } });
          if (!r.ok) return;
          const blob = await r.blob(); const url = URL.createObjectURL(blob); const a = document.createElement('a');
          a.href = url; a.download = type + '-report.csv'; a.click(); URL.revokeObjectURL(url);
        }}>Export CSV</button>}
      </nav>
      {current === 'dashboard' ? <Dashboard user={user}/> : current === 'cards' ? <Cards /> : current === 'customers' ? <Customers /> : current === 'communications' ? <Communications /> : current === 'reports' ? <Reports /> : current === 'fraud' ? <Fraud /> : current === 'accounts' ? <Accounts /> : current === 'content' ? <ContentManager /> : <Audit />}
    </div>
  );
}
