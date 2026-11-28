import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import axios from 'axios';
import './BackupManager.css';

const readAsBase64 = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '');
  reader.onerror = () => reject(new Error('Could not read the file'));
  reader.readAsDataURL(file);
});

const saveBlob = (blob, filename) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

const daysText = (days) => (Array.isArray(days) && days.length ? days.join(',') : '—');

const RowDetails = ({ row }) => (
  <span>
    <b>{row.name}</b>
    <span className="bm-muted"> · {row.phone || 'no mobile'} · {row.city || 'no city'} · Days {daysText(row.days)}</span>
  </span>
);

const BackupManager = ({ mode = 'users', visible = true, onHide, headers = {}, onChanged }) => {
  const isSuper = mode === 'super';
  const fileRef = useRef(null);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(null);
  const [decisions, setDecisions] = useState({});
  const [selectedMissing, setSelectedMissing] = useState({});
  const [backups, setBackups] = useState([]);

  const loadBackups = async () => {
    if (!isSuper) return;
    try {
      const response = await axios.get('/api/backups', { headers });
      setBackups(response.data || []);
    } catch (err) {
      setError(err.response?.data?.error || 'Could not load backups.');
    }
  };

  useEffect(() => {
    if (visible && isSuper) loadBackups();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, isSuper]);

  const download = async (url, filename) => {
    const response = await axios.get(url, { headers, responseType: 'blob' });
    saveBlob(response.data, filename);
  };

  const handleExportUsers = async () => {
    setBusy('export'); setMessage(''); setError('');
    try {
      await download('/api/backups/users/export', `manage_users_backup_${new Date().toISOString().slice(0, 16).replace(/[:.]/g, '-')}.xlsx`);
      setMessage('Manage Users backup downloaded.');
    } catch (err) {
      setError(err.response?.data?.error || 'Could not export backup.');
    } finally {
      setBusy('');
    }
  };

  const handleTemplate = async () => {
    setBusy('template'); setMessage(''); setError('');
    try {
      await download('/api/backups/template', 'manage_users_template.xlsx');
      setMessage('Template downloaded.');
    } catch (err) {
      setError(err.response?.data?.error || 'Could not download template.');
    } finally {
      setBusy('');
    }
  };

  const handleFile = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setBusy('preview'); setMessage(''); setError(''); setPreview(null);
    try {
      const content = await readAsBase64(file);
      const response = await axios.post('/api/backups/users/preview', { content }, { headers });
      setPreview(response.data);
      const nextDecisions = {};
      const nextMissing = {};
      ['users', 'folders', 'entries'].forEach(group => {
        (response.data[group] || []).forEach(row => {
          if (row.status === 'conflict') nextDecisions[row.key] = 'addNew';
          if (row.status === 'missing') nextMissing[row.key] = true;
        });
      });
      setDecisions(nextDecisions);
      setSelectedMissing(nextMissing);
    } catch (err) {
      setError(err.response?.data?.error || 'Could not read that backup file.');
    } finally {
      setBusy('');
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleApply = async () => {
    if (!preview) return;
    setBusy('apply'); setMessage(''); setError('');
    try {
      const response = await axios.post('/api/backups/users/apply', {
        users: preview.users,
        folders: preview.folders,
        entries: preview.entries,
        decisions,
        selectedMissing,
      }, { headers });
      const total = Object.values(response.data || {}).reduce((sum, value) => {
        if (value && typeof value === 'object') return sum + (value.added || value.updated || 0);
        return sum;
      }, 0);
      setMessage(`Import complete. ${total} record${total === 1 ? '' : 's'} added or updated. A safety backup was created.`);
      setPreview(null);
      if (onChanged) onChanged();
      if (isSuper) loadBackups();
    } catch (err) {
      setError(err.response?.data?.error || 'Could not apply the import.');
    } finally {
      setBusy('');
    }
  };

  const handleCreate = async () => {
    setBusy('create'); setMessage(''); setError('');
    try {
      await axios.post('/api/backups/create', { label: 'Manual backup', type: 'manual' }, { headers });
      setMessage('Backup created.');
      if (onChanged) onChanged();
      loadBackups();
    } catch (err) {
      setError(err.response?.data?.error || 'Could not create backup.');
    } finally {
      setBusy('');
    }
  };

  const handleRestore = async (backup) => {
    if (!window.confirm(`Merge restore "${backup.label || backup.key}"? Missing/older records will be added. Nothing will be deleted.`)) return;
    setBusy(`restore-${backup.key}`); setMessage(''); setError('');
    try {
      const response = await axios.post(`/api/backups/${backup.key}/restore`, {}, { headers });
      setMessage('Backup merged successfully.');
      if (onChanged) onChanged();
      if (response.data?.summary) console.info('Restore summary', response.data.summary);
      loadBackups();
    } catch (err) {
      setError(err.response?.data?.error || 'Could not restore backup.');
    } finally {
      setBusy('');
    }
  };

  const handleDelete = async (backup) => {
    if (!window.confirm('Delete this saved backup?')) return;
    setBusy(`delete-${backup.key}`); setMessage(''); setError('');
    try {
      await axios.delete(`/api/backups/${backup.key}`, { headers });
      setMessage('Backup deleted.');
      loadBackups();
    } catch (err) {
      setError(err.response?.data?.error || 'Could not delete backup.');
    } finally {
      setBusy('');
    }
  };

  const renderGroup = (title, rows, kind) => {
    if (!rows || !rows.length) return null;
    return (
      <div className="bm-group" key={kind}>
        <h4>{title}</h4>
        <div className="bm-rows">
          {rows.map(row => (
            <div className={`bm-row bm-${row.status}`} key={row.key}>
              <div className="bm-row-main">
                {row.status === 'missing' ? (
                  <label className="bm-check">
                    <input
                      type="checkbox"
                      checked={selectedMissing[row.key] !== false}
                      onChange={(e) => setSelectedMissing(prev => ({ ...prev, [row.key]: e.target.checked }))}
                    />
                    <span />
                  </label>
                ) : null}
                <div>
                  <RowDetails row={row} />
                  <small className="bm-reason">{row.reason}</small>
                </div>
              </div>
              {kind === 'conflict' ? (
                <div className="bm-conflict">
                  {row.current ? <span className="bm-muted">Current: {row.current.name || '—'} · {row.current.phone || '—'} · {row.current.city || '—'} · Days {daysText(row.current.days)}</span> : null}
                  <select value={decisions[row.key] || 'addNew'} onChange={(e) => setDecisions(prev => ({ ...prev, [row.key]: e.target.value }))}>
                    <option value="addNew">Add as new entry</option>
                    <option value="update">Update existing</option>
                    <option value="keep">Keep existing</option>
                  </select>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </div>
    );
  };

  const content = (
    <div className="bm-panel">
      <div className="bm-head">
        <div>
          <h3><i className="pi pi-database"></i> Backup &amp; Restore</h3>
          <p>Download the current Manage Users table, then import it later to add back missing data.</p>
        </div>
        {onHide ? <button type="button" className="bm-close" onClick={onHide}><i className="pi pi-times"></i></button> : null}
      </div>

      {message ? <div className="bm-message ok">{message}</div> : null}
      {error ? <div className="bm-message err">{error}</div> : null}

      <div className="bm-actions">
        <button type="button" className="bm-btn primary" disabled={!!busy} onClick={handleExportUsers}>
          <i className="pi pi-download"></i> Export Users Backup
        </button>
        <button type="button" className="bm-btn" disabled={!!busy} onClick={handleTemplate}>
          <i className="pi pi-file-excel"></i> Download Template
        </button>
        <label className={`bm-btn upload ${busy === 'preview' ? 'disabled' : ''}`}>
          <i className="pi pi-upload"></i> Import Users Backup
          <input ref={fileRef} type="file" accept=".xlsx,.xls" onChange={handleFile} disabled={!!busy} />
        </label>
        {isSuper ? (
          <button type="button" className="bm-btn dark" disabled={!!busy} onClick={handleCreate}>
            <i className="pi pi-save"></i> Backup Now
          </button>
        ) : null}
      </div>

      {preview ? (
        <div className="bm-preview">
          <div className="bm-summary">
            {['users', 'folders', 'entries'].map(group => (
              <span key={group}>
                <b>{group === 'folders' ? 'Folders/Groups' : group === 'entries' ? 'Session entries' : 'Users'}</b>
                {preview.summary?.[group]?.missing || 0} missing · {preview.summary?.[group]?.conflict || 0} conflicts
              </span>
            ))}
          </div>
          {renderGroup('Missing — will be added', preview.users.filter(r => r.status === 'missing'), 'missing')}
          {renderGroup('Conflicts — choose one', preview.users.filter(r => r.status === 'conflict'), 'conflict')}
          {renderGroup('Missing folders/groups', preview.folders.filter(r => r.status === 'missing'), 'missing')}
          {renderGroup('Folder conflicts', preview.folders.filter(r => r.status === 'conflict'), 'conflict')}
          {renderGroup('Missing session entries', preview.entries.filter(r => r.status === 'missing'), 'missing')}
          {renderGroup('Session entry conflicts', preview.entries.filter(r => r.status === 'conflict'), 'conflict')}
          <div className="bm-preview-actions">
            <button type="button" className="bm-btn" onClick={() => setPreview(null)}>Cancel</button>
            <button type="button" className="bm-btn primary" disabled={!!busy} onClick={handleApply}>
              {busy === 'apply' ? 'Adding…' : 'Confirm Import'}
            </button>
          </div>
        </div>
      ) : null}

      {isSuper ? (
        <div className="bm-history">
          <h4><i className="pi pi-history"></i> Saved backups</h4>
          {backups.length === 0 ? <p className="bm-muted">No backups yet.</p> : (
            <div className="bm-table">
              {backups.map(backup => (
                <div className="bm-table-row" key={backup.key}>
                  <div>
                    <b>{backup.label || backup.type}</b>
                    <small>{new Date(backup.createdAt).toLocaleString()} · {backup.createdBy || 'system'}</small>
                  </div>
                  <div className="bm-table-counts">
                    {backup.counts?.users || 0} users · {backup.counts?.committeeSessions || 0} folders · {backup.counts?.scans || 0} scans
                  </div>
                  <div className="bm-table-actions">
                    <button type="button" disabled={!!busy} onClick={() => download(`/api/backups/${backup.key}/download?format=json`, `qrapp_backup_${backup.key}.json`)}>JSON</button>
                    <button type="button" disabled={!!busy} onClick={() => download(`/api/backups/${backup.key}/download?format=xlsx`, `qrapp_backup_${backup.key}.xlsx`)}>Excel</button>
                    <button type="button" disabled={!!busy} onClick={() => handleRestore(backup)}>Restore</button>
                    <button type="button" className="danger" disabled={!!busy} onClick={() => handleDelete(backup)}>Delete</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );

  if (!visible) return null;
  if (!onHide) return content;
  return createPortal(
    <div className="bm-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onHide(); }}>
      <div className="bm-modal">{content}</div>
    </div>,
    document.body,
  );
};

export default BackupManager;
