import { useEffect, useState, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer } from 'recharts';
import api, { errMsg } from '../api';

export default function ServiceDetail() {
  const { id } = useParams();
  const [service, setService] = useState(null);
  const [stats, setStats] = useState(null);
  const [checks, setChecks] = useState({ checks: [], total: 0, page: 1, pages: 1 });
  const [chartData, setChartData] = useState([]);
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const params = { page, limit: 10 };
      if (status) params.status = status;
      const [s, st, c, ch] = await Promise.all([
        api.get(`/services/${id}`),
        api.get(`/services/${id}/stats`),
        api.get(`/services/${id}/checks`, { params }),
        api.get(`/services/${id}/checks`, { params: { limit: 50 } }),
      ]);
      setService(s.data.service);
      setStats(st.data);
      setChecks(c.data);
      // newest first from the API, so reverse for a left-to-right chart
      setChartData(
        [...ch.data.checks].reverse().map((x) => ({
          time: new Date(x.checkedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          ms: x.responseTime,
        }))
      );
      setError('');
    } catch (e) {
      setError(errMsg(e));
    }
  }, [id, page, status]);

  useEffect(() => {
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [load]);

  const checkNow = async () => {
    setBusy(true);
    try { await api.post(`/services/${id}/check`); await load(); } catch (e) { setError(errMsg(e)); }
    setBusy(false);
  };

  if (error && !service) return (<div><Link to="/">← Back</Link><div className="error">{error}</div></div>);
  if (!service) return <p className="muted">Loading...</p>;

  return (
    <div>
      <Link to="/">← Back to dashboard</Link>
      <div className="card" style={{ marginTop: 12 }}>
        <div className="service-head">
          <h2>{service.name}</h2>
          <button className="btn primary" onClick={checkNow} disabled={busy}>{busy ? 'Checking...' : 'Check now'}</button>
        </div>
        <p className="url">{service.url}</p>
        {error && <div className="error">{error}</div>}
        <div className="stats">
          <div><strong>{stats?.uptimePercent ?? '—'}{stats?.uptimePercent != null && '%'}</strong><span>Uptime (24h)</span></div>
          <div><strong>{stats?.avgResponseTime ?? '—'}{stats?.avgResponseTime != null && ' ms'}</strong><span>Avg response</span></div>
          <div><strong>{stats?.totalChecks ?? 0}</strong><span>Checks (24h)</span></div>
        </div>
      </div>

      <div className="card">
        <h3>Response time (last 50 checks)</h3>
        {chartData.length === 0 ? (
          <p className="muted">No checks yet. Wait a minute or click "Check now".</p>
        ) : (
          <div style={{ width: '100%', height: 260 }}>
            <ResponsiveContainer>
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="time" />
                <YAxis unit=" ms" />
                <Tooltip />
                <Line type="monotone" dataKey="ms" stroke="#2563eb" dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className="card">
        <div className="service-head">
          <h3>Check history</h3>
          <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            <option value="">All</option>
            <option value="up">Up only</option>
            <option value="down">Down only</option>
          </select>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Time</th><th>Result</th><th>Status code</th><th>Response</th><th>Error</th></tr></thead>
            <tbody>
              {checks.checks.map((c) => (
                <tr key={c._id}>
                  <td>{new Date(c.checkedAt).toLocaleString()}</td>
                  <td><span className={`badge ${c.isUp ? 'up' : 'down'}`}>{c.isUp ? 'UP' : 'DOWN'}</span></td>
                  <td>{c.statusCode ?? '—'}</td>
                  <td>{c.responseTime} ms</td>
                  <td>{c.error || '—'}</td>
                </tr>
              ))}
              {checks.checks.length === 0 && (<tr><td colSpan="5" className="muted">No checks found.</td></tr>)}
            </tbody>
          </table>
        </div>
        <div className="pager">
          <button className="btn" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span className="muted">Page {checks.page} of {checks.pages || 1}</span>
          <button className="btn" disabled={page >= checks.pages} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      </div>
    </div>
  );
}