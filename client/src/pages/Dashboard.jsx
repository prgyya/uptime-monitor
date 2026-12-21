
import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import api, { errMsg } from '../api';

const INTERVALS = [1, 5, 10, 15, 30, 60];
const EMPTY = { name: '', url: '', intervalMinutes: 5 };

export default function Dashboard() {
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState(EMPTY);
  const [formError, setFormError] = useState('');
  const [editingId, setEditingId] = useState(null);

  // Loading states for individual operations
  const [saving, setSaving] = useState(false);
  const [togglingIds, setTogglingIds] = useState(new Set());
  const [deletingIds, setDeletingIds] = useState(new Set());

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/services');
      setServices(data.services);
      setError('');
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [load]);

  // Add a new service OR update an existing one
  const save = async (e) => {
    e.preventDefault();

    // Prevent repeated submissions
    if (saving) return;

    setSaving(true);
    setFormError('');

    const payload = {
      ...form,
      intervalMinutes: Number(form.intervalMinutes),
    };

    try {
      if (editingId) {
        await api.put(`/services/${editingId}`, payload);
      } else {
        await api.post('/services', payload);
      }

      setForm(EMPTY);
      setEditingId(null);
      await load();
    } catch (err) {
      setFormError(errMsg(err));
    } finally {
      setSaving(false);
    }
  };

  // Fill the form with the selected service
  const startEdit = (service) => {
    if (saving) return;

    setEditingId(service._id);
    setForm({
      name: service.name,
      url: service.url,
      intervalMinutes: String(service.intervalMinutes),
    });
    setFormError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Cancel editing
  const cancelEdit = () => {
    if (saving) return;

    setEditingId(null);
    setForm(EMPTY);
    setFormError('');
  };

  // Pause or resume a service
  const toggle = async (id) => {
    if (togglingIds.has(id)) return;

    setTogglingIds((prev) => new Set(prev).add(id));

    try {
      await api.patch(`/services/${id}/toggle`);
      await load();
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setTogglingIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  // Delete a service
  const remove = async (id) => {
    if (deletingIds.has(id)) return;

    if (!window.confirm('Delete this service and its history?')) return;

    setDeletingIds((prev) => new Set(prev).add(id));

    try {
      await api.delete(`/services/${id}`);

      if (editingId === id) {
        cancelEdit();
      }

      await load();
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setDeletingIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const badge = (s) => (!s.isActive ? 'paused' : s.lastStatus);

  const label = (s) =>
    (!s.isActive
      ? 'PAUSED'
      : s.lastStatus === 'unknown'
        ? 'PENDING'
        : s.lastStatus.toUpperCase());

  return (
    <div>
      <form className="card add-form" onSubmit={save}>
        <h2>{editingId ? 'Edit service' : 'Add a service'}</h2>

        {formError && <div className="error">{formError}</div>}

        <div className="row">
          <input
            placeholder="Name (e.g. My API)"
            value={form.name}
            onChange={(e) =>
              setForm({ ...form, name: e.target.value })
            }
            required
            disabled={saving}
          />

          <input
            placeholder="https://example.com/health"
            value={form.url}
            onChange={(e) =>
              setForm({ ...form, url: e.target.value })
            }
            required
            disabled={saving}
          />

          <select
            value={form.intervalMinutes}
            onChange={(e) =>
              setForm({ ...form, intervalMinutes: e.target.value })
            }
            disabled={saving}
          >
            {INTERVALS.map((i) => (
              <option key={i} value={i}>
                Every {i} min
              </option>
            ))}
          </select>

          <button
            className="btn primary"
            type="submit"
            disabled={saving}
          >
            {saving
              ? 'Saving...'
              : editingId
                ? 'Save Changes'
                : 'Add'}
          </button>

          {editingId && (
            <button
              className="btn"
              type="button"
              onClick={cancelEdit}
              disabled={saving}
            >
              Cancel
            </button>
          )}
        </div>
      </form>

      <h2>Your services</h2>

      {error && <div className="error">{error}</div>}

      {loading && <p className="muted">Loading...</p>}

      {!loading && services.length === 0 && (
        <p className="muted">No services yet. Add one above.</p>
      )}

      <div className="grid">
        {services.map((s) => {
          const isToggling = togglingIds.has(s._id);
          const isDeleting = deletingIds.has(s._id);

          return (
            <div className="card service" key={s._id}>
              <div className="service-head">
                <h3>{s.name}</h3>
                <span className={`badge ${badge(s)}`}>
                  {label(s)}
                </span>
              </div>

              <p className="url">{s.url}</p>

              <p className="muted small">
                Every {s.intervalMinutes} min
                {s.lastResponseTime != null &&
                  ` · ${s.lastResponseTime} ms`}
                {s.lastCheckedAt &&
                  ` · checked ${new Date(s.lastCheckedAt).toLocaleTimeString()}`}
              </p>

              <div className="actions">
                <Link className="btn" to={`/services/${s._id}`}>
                  Details
                </Link>

                <button
                  className="btn"
                  onClick={() => startEdit(s)}
                  disabled={saving || isDeleting}
                >
                  Edit
                </button>

                <button
                  className="btn"
                  onClick={() => toggle(s._id)}
                  disabled={isToggling || isDeleting}
                >
                  {isToggling
                    ? 'Please wait...'
                    : s.isActive
                      ? 'Pause'
                      : 'Resume'}
                </button>

                <button
                  className="btn danger"
                  onClick={() => remove(s._id)}
                  disabled={isDeleting || isToggling}
                >
                  {isDeleting ? 'Deleting...' : 'Delete'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
