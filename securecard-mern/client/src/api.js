let token = sessionStorage.getItem('sc_token') || '';
export const setToken = (t) => { token = t; t ? sessionStorage.setItem('sc_token', t) : sessionStorage.removeItem('sc_token'); };
export async function api(path, opts = {}) {
  const res = await fetch('/api' + path, {
    ...opts,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !path.startsWith('/auth/')) {
    setToken('');
    window.location.reload();
  }
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}
