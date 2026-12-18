import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { buildQRData, buildQRImageUrl, DEFAULT_QR_TIMES, QR_TIME_SLOT_LABELS, formatTimeRangeAmPm, normalizeQRTimes } from '../utils/qrDates';
import { printQRCards } from '../utils/printQR';
import './SuperAdmin.css';

const BackupManager = lazy(() => import('../components/BackupManager'));

const TOKEN_KEY = 'qr_superadmin_token';
const DEFAULT_DAYS = ['17', '18', '19', '20'];
const DEFAULT_EVENT_MONTH = 12;
const DEFAULT_EVENT_YEAR = 2026;

const readLocal = (key, fallback) => {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(value) && value.length) return value.map(String);
  } catch { /* use fallback */ }
  return [...fallback];
};

const SuperAdmin = () => {
  const navigate = useNavigate();
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) || '');
  const [checking, setChecking] = useState(true);
  const [authed, setAuthed] = useState(false);
  const [username, setUsername] = useState('aishwary');

  const [days, setDays] = useState(() => readLocal('qr_event_dates', DEFAULT_DAYS));
  const [month, setMonth] = useState(() => readLocal('qr_event_month', [String(DEFAULT_EVENT_MONTH)])[0]);
  const [year, setYear] = useState(() => readLocal('qr_event_year', [String(DEFAULT_EVENT_YEAR)])[0]);
  const [times, setTimes] = useState(() => [...DEFAULT_QR_TIMES]);
  const [scanEnabled, setScanEnabled] = useState(true);
  const [timeValidationEnabled, setTimeValidationEnabled] = useState(true);
  const [savingControl, setSavingControl] = useState('');
  const [controlMessage, setControlMessage] = useState('');
  const [controlError, setControlError] = useState(null);
  const controlVersion = useRef(0);
  const [admins, setAdmins] = useState([]);
  const [permissions, setPermissions] = useState({});
  const [savingSettings, setSavingSettings] = useState(false);
  const [savingPermissions, setSavingPermissions] = useState(false);
  const [permissionsMessage, setPermissionsMessage] = useState('');
  const [settingsMessage, setSettingsMessage] = useState('');

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState('');

  const [qrUrl, setQrUrl] = useState('');
  const [showBackup, setShowBackup] = useState(false);

  const [qrAdminForm, setQrAdminForm] = useState({ name: '', username: '', role: 'None', phone: '', city: '' });
  const [promotePasswords, setPromotePasswords] = useState({});
  const [adminBusy, setAdminBusy] = useState(false);
  const [adminMessage, setAdminMessage] = useState('');

  const authHeaders = () => ({ Authorization: `Bearer ${token}` });

  const makeSuperQr = (currentTimes = times) => {
    const data = buildQRData({
      name: 'Aishwary',
      role: 'Super Admin',
      phone: '',
      times: currentTimes,
    }, 'S');
    setQrUrl(buildQRImageUrl(data, 300));
  };

  const loadSettings = async (activeToken) => {
    const headers = { Authorization: `Bearer ${activeToken}` };
    let data;
    try {
      const response = await axios.get('/api/super-admin/sync-from-scanner', { headers });
      data = response.data;
    } catch {
      const response = await axios.get('/api/super-admin/settings', { headers });
      data = response.data;
    }
    const { days: savedDays, month: savedMonth, year: savedYear, times: savedTimes, permissions: savedPermissions, admins: savedAdmins } = data;
    const nextDays = Array.isArray(savedDays) && savedDays.length === 4 ? savedDays.map(String) : readLocal('qr_event_dates', DEFAULT_DAYS);
    const nextMonth = String(savedMonth || DEFAULT_EVENT_MONTH);
    const nextYear = String(savedYear || DEFAULT_EVENT_YEAR);
    const saved = normalizeQRTimes(savedTimes);
    const nextTimes = saved.length === 4 ? saved : [...DEFAULT_QR_TIMES];
    setDays(nextDays);
    setMonth(nextMonth);
    setYear(nextYear);
    setTimes(nextTimes);
    setScanEnabled(data.scanEnabled !== false);
    setTimeValidationEnabled(data.timeValidationEnabled !== false);
    setPermissions(savedPermissions || {});
    setAdmins(savedAdmins || []);
    localStorage.setItem('qr_event_dates', JSON.stringify(nextDays.map(Number)));
    localStorage.setItem('qr_event_month', JSON.stringify([nextMonth]));
    localStorage.setItem('qr_event_year', JSON.stringify([nextYear]));
    localStorage.setItem('qr_event_times_v2', JSON.stringify(nextTimes));
    localStorage.removeItem('qr_event_times');
    makeSuperQr(nextTimes);
  };

  useEffect(() => {
    const verify = async () => {
      if (!token) {
        navigate('/?login=1', { replace: true });
        return;
      }
      try {
        const me = await axios.get('/api/super-admin/me', { headers: authHeaders() });
        setUsername(me.data.username);
        setAuthed(true);
        loadSettings(token).catch(() => {});
      } catch {
        localStorage.removeItem(TOKEN_KEY);
        setToken('');
        setAuthed(false);
        navigate('/?login=1', { replace: true });
      } finally {
        setChecking(false);
      }
    };
    verify();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Show switch changes made on the scanner's control page or another device.
  useEffect(() => {
    if (!authed) return undefined;
    const refresh = async () => {
      if (document.hidden) return;
      const version = controlVersion.current;
      try {
        const { data } = await axios.get('/api/super-admin/controls', { headers: { Authorization: `Bearer ${token}` } });
        if (version !== controlVersion.current) return; // a switch was pressed meanwhile
        setScanEnabled(data.scanEnabled);
        setTimeValidationEnabled(data.timeValidationEnabled);
      } catch { /* pressing a switch reports any problem */ }
    };
    const timer = setInterval(refresh, 10000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [authed, token]);

  const handleLogout = async () => {
    try {
      if (token) {
        await axios.post('/api/super-admin/logout', {}, { headers: authHeaders() });
      }
    } catch {
      /* ignore server error */
    } finally {
      localStorage.removeItem(TOKEN_KEY);
      setToken('');
      setAuthed(false);
      setQrUrl('');
      window.location.replace('/');
    }
  };

  const handlePassword = async (e) => {
    e.preventDefault();
    setPasswordMessage('');
    if (newPassword.length < 6) { setPasswordMessage('Password must be at least 6 characters.'); return; }
    if (newPassword !== confirmPassword) { setPasswordMessage('Passwords do not match.'); return; }
    setChangingPassword(true);
    try {
      const response = await axios.put('/api/super-admin/password', {
        newPassword,
        confirmPassword,
      }, { headers: authHeaders() });
      setPasswordMessage(response.data.message || 'Password updated.');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setPasswordMessage(err.response?.data?.error || 'Could not update password.');
    } finally {
      setChangingPassword(false);
    }
  };

  const handlePermission = (id, field, value) => {
    setPermissions(prev => ({
      ...prev,
      [id]: {
        username: prev[id]?.username || '',
        scanOverride: field === 'scanOverride' ? value : !!(prev[id]?.scanOverride),
        pageAccess: field === 'pageAccess' ? value : !!(prev[id]?.pageAccess),
      },
    }));
  };


  const handleSelectAllPermissions = (field, value) => {
    setPermissions(prev => {
      const next = { ...prev };
      admins.forEach((admin) => {
        next[admin.id] = {
          username: admin.username,
          scanOverride: field === 'scanOverride' ? value : !!(next[admin.id]?.scanOverride ?? prev[admin.id]?.scanOverride),
          pageAccess: field === 'pageAccess' ? value : !!(next[admin.id]?.pageAccess ?? prev[admin.id]?.pageAccess),
        };
      });
      return next;
    });
  };

  const parseTimesOrError = () => {
    const to24 = (raw) => {
      const s = String(raw || '').trim().toUpperCase().replace(/\s+/g, '');
      let m = s.match(/^(\d{1,2}):(\d{2})$/); // 24h
      if (m) {
        const h = Number(m[1]), min = Number(m[2]);
        if (h > 23 || min > 59) return null;
        return `${String(h).padStart(2,'0')}:${String(min).padStart(2,'0')}`;
      }
      m = s.match(/^(\d{1,2}):(\d{2})(AM|PM)$/); // AM/PM
      if (m) {
        let h = Number(m[1]); const min = Number(m[2]); const ap = m[3];
        if (h < 1 || h > 12 || min > 59) return null;
        if (ap === 'AM') h = h === 12 ? 0 : h;
        else h = h === 12 ? 12 : h + 12;
        return `${String(h).padStart(2,'0')}:${String(min).padStart(2,'0')}`;
      }
      return null;
    };
    const cleanTimes = times.map(t => String(t || '').trim());
    const parsed = cleanTimes.map(t => {
      const parts = t.split('-').map(x => x.trim()).filter(Boolean);
      if (parts.length !== 2) return null;
      const start = to24(parts[0]);
      const end = to24(parts[1]);
      if (!start || !end || start === end) return null;
      return `${start}-${end}`;
    });
    if (parsed.some(p => !p)) return { error: 'Use valid time ranges like 07:30-10:00 or 7:30 AM-10:00 AM.' };
    if (new Set(parsed).size !== 4) return { error: 'The 4 time ranges must be different.' };
    return { times: parsed };
  };

  const handleSavePermissions = async () => {
    setPermissionsMessage('');
    setSavingPermissions(true);
    const payloadPermissions = admins.map(a => ({
      id: a.id,
      username: a.username,
      name: a.name,
      phone: a.phone || '',
      ...(permissions[a.id] || {}),
    }));
    try {
      const nums = days.map(Number);
      const eventMonth = Number(month);
      const eventYear = Number(year);
      const parsed = parseTimesOrError();
      if (parsed.error) { setPermissionsMessage(parsed.error); return; }
      const response = await axios.put('/api/super-admin/settings', {
        days: nums,
        month: eventMonth,
        year: eventYear,
        times: parsed.times,
        permissions: payloadPermissions,
      }, { headers: authHeaders() });
      localStorage.setItem('qr_event_times_v2', JSON.stringify(parsed.times));
      localStorage.removeItem('qr_event_times');
      setTimes(parsed.times);
      makeSuperQr(parsed.times);
      if (response.data?.permissions) setPermissions(response.data.permissions);
      setPermissionsMessage('Permissions saved. Time slots synced in real time.');
    } catch (err) {
      setPermissionsMessage(err.response?.data?.error || 'Could not save permissions.');
    } finally {
      setSavingPermissions(false);
    }
  };

  // Each press saves only that switch, straight to the scanner.
  const handleToggleControl = async (field, value) => {
    const name = field === 'scanEnabled' ? 'Scanning' : 'Time validation';
    controlVersion.current += 1;
    setControlMessage('');
    setControlError(null);
    setSavingControl(field);
    try {
      const { data } = await axios.put('/api/super-admin/controls', { [field]: value }, { headers: authHeaders() });
      setScanEnabled(data.scanEnabled);
      setTimeValidationEnabled(data.timeValidationEnabled);
      setControlMessage(`${name} is now ${value ? 'ON' : 'OFF'} in both apps.`);
    } catch (err) {
      const status = err.response?.status;
      const expired = status === 401;
      setControlError({
        field,
        value,
        category: expired ? 'Login' : status ? 'Scanner sync' : 'Connection',
        title: `${name} may not have turned ${value ? 'ON' : 'OFF'}.`,
        fix: expired
          ? 'Your login has expired. Log out, log in again, then press the switch.'
          : `The change was not confirmed (${err.response?.data?.error || 'no internet or server not reachable'}). Press Try again.`,
        canRetry: !expired,
      });
    } finally {
      controlVersion.current += 1;
      setSavingControl('');
    }
  };

  const handleSettingsSave = async (e) => {
    e.preventDefault();
    setSettingsMessage('');
    const nums = days.map(Number);
    if (nums.some(n => !n || n < 1 || n > 31)) { setSettingsMessage('Days must be between 1 and 31.'); return; }
    if (new Set(nums).size !== 4) { setSettingsMessage('The 4 days must be different.'); return; }
    const eventMonth = Number(month);
    const eventYear = Number(year);
    if (!Number.isInteger(eventMonth) || eventMonth < 1 || eventMonth > 12) { setSettingsMessage('Month must be between 1 and 12.'); return; }
    if (!Number.isInteger(eventYear) || eventYear < 2000 || eventYear > 2100) { setSettingsMessage('Year must be between 2000 and 2100.'); return; }
    const parsed = parseTimesOrError();
    if (parsed.error) { setSettingsMessage(parsed.error); return; }
    const finalTimes = parsed.times;

    setSavingSettings(true);
    const payloadPermissions = admins.map(a => ({
      id: a.id,
      username: a.username,
      name: a.name,
      phone: a.phone || '',
      ...(permissions[a.id] || {}),
    }));
    try {
      const response = await axios.put('/api/super-admin/settings', {
        days: nums,
        month: eventMonth,
        year: eventYear,
        times: finalTimes,
        permissions: payloadPermissions,
      }, { headers: authHeaders() });
      localStorage.setItem('qr_event_dates', JSON.stringify(nums));
      localStorage.setItem('qr_event_month', JSON.stringify([String(eventMonth)]));
      localStorage.setItem('qr_event_year', JSON.stringify([String(eventYear)]));
      localStorage.setItem('qr_event_times_v2', JSON.stringify(finalTimes));
      localStorage.removeItem('qr_event_times');
      setDays(nums.map(String));
      setMonth(String(eventMonth));
      setYear(String(eventYear));
      setTimes(finalTimes);
      makeSuperQr(finalTimes);
      setSettingsMessage('Saved. Time slots synced and applied in real time.');
      if (response.data?.permissions) setPermissions(response.data.permissions);
    } catch (err) {
      setSettingsMessage(err.response?.data?.error || 'Could not save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleQrAdminField = (field, value) => {
    setQrAdminForm(prev => ({ ...prev, [field]: value }));
  };

  const handleCreateQrAdmin = async (e) => {
    e.preventDefault();
    setAdminMessage('');
    const { name, username, phone, city } = qrAdminForm;
    if (!name.trim() || !username.trim() || !phone.trim() || !city.trim()) {
      setAdminMessage('Fill in name, username, mobile number and city.');
      return;
    }
    setAdminBusy(true);
    try {
      await axios.post('/admins', { ...qrAdminForm, qrOnly: true, password: '' }, { headers: authHeaders() });
      setQrAdminForm({ name: '', username: '', role: 'None', phone: '', city: '' });
      setAdminMessage('QR-only admin added.');
      await loadSettings(token);
    } catch (err) {
      setAdminMessage(err.response?.data?.error || 'Could not add QR-only admin.');
    } finally {
      setAdminBusy(false);
    }
  };

  const handlePromoteAdmin = async (id) => {
    const password = String(promotePasswords[id] || '');
    if (password.length < 6) {
      setAdminMessage('Promotion password must be at least 6 characters.');
      return;
    }
    setAdminBusy(true);
    setAdminMessage('');
    try {
      await axios.put(`/admins/${id}`, { promote: true, password }, { headers: authHeaders() });
      setPromotePasswords(prev => ({ ...prev, [id]: '' }));
      setAdminMessage('Admin promoted. They can now sign in with the new password.');
      await loadSettings(token);
    } catch (err) {
      setAdminMessage(err.response?.data?.error || 'Could not promote admin.');
    } finally {
      setAdminBusy(false);
    }
  };

  const handleDeleteAdmin = async (admin) => {
    if (!window.confirm(`Delete ${admin.name || admin.username}?`)) return;
    setAdminBusy(true);
    setAdminMessage('');
    try {
      await axios.delete(`/admins/${admin.id}`, { headers: authHeaders() });
      setAdminMessage('Admin deleted.');
      await loadSettings(token);
    } catch (err) {
      setAdminMessage(err.response?.data?.error || 'Could not delete admin.');
    } finally {
      setAdminBusy(false);
    }
  };

  if (checking) {
    return <div className="super-admin-loading">Checking access…</div>;
  }

  // Access is granted only through the app's login modal; unauthenticated
  // visitors are redirected there by the effect above.
  if (!authed) return null;

  return (
    <div className="super-admin-page">
      <div className="sa-topbar">
        <div>
          <h1>Super Admin Control</h1>
          <p>Signed in as <strong>{username}</strong></p>
        </div>
        <div className="sa-top-actions">
          <button
            type="button"
            className="sa-secondary"
            onClick={() => setShowBackup(true)}
            title="Backup and restore app data"
          >
            <i className="pi pi-database"></i> Backup &amp; Restore
          </button>
          <button
            type="button"
            className="sa-secondary"
            onClick={handleLogout}
            title="Sign out of Super Admin"
          >
            <i className="pi pi-sign-out"></i> Log Out
          </button>
        </div>
      </div>

      <div className="sa-grid">
        <section className="sa-card sa-wide">
          <h2><i className="pi pi-power-off"></i> Live Scan Controls</h2>
          <div className="sa-hint">A switch works the moment you press it, in this app and in QR Scan. No Save needed.</div>
          {controlError && (
            <div className="sa-alert" role="alert">
              <div className="sa-alert-tags"><span>High priority · Important</span><span>{controlError.category}</span></div>
              <strong>{controlError.title}</strong>
              <p>{controlError.fix}</p>
              <div className="sa-alert-actions">
                {controlError.canRetry && (
                  <button type="button" className="sa-secondary" onClick={() => handleToggleControl(controlError.field, controlError.value)}>Try again</button>
                )}
                <button type="button" className="sa-secondary" onClick={() => setControlError(null)}>Ignore</button>
              </div>
            </div>
          )}
          {[
            {
              field: 'scanEnabled',
              name: 'Scanning',
              on: scanEnabled,
              text: scanEnabled
                ? 'Scanner is open. Users can log in and scan.'
                : 'Scanner is closed. Login shows "Time is over". Only Super Admin can enter.',
            },
            {
              field: 'timeValidationEnabled',
              name: 'Time validation',
              on: timeValidationEnabled,
              text: timeValidationEnabled
                ? 'Scans work only on the event dates and inside the time slots below.'
                : 'Dates and times are not checked. Any QR App code scans on any day, at any time.',
            },
          ].map(({ field, name, on, text }) => (
            <div className="sa-live-row" key={field}>
              <div>
                <strong>{name}</strong>
                <small>{text}</small>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={on}
                aria-label={name}
                className="sa-switch"
                disabled={!!savingControl}
                onClick={() => handleToggleControl(field, !on)}
              >
                {savingControl === field ? 'Saving…' : on ? 'ON' : 'OFF'}
              </button>
            </div>
          ))}
          {controlMessage && <div className="sa-note" role="status">{controlMessage}</div>}
        </section>

        <section className="sa-card">
          <h2><i className="pi pi-user"></i> Credentials</h2>
          <div className="sa-id-row">
            <span>Username</span>
            <strong>{username}</strong>
          </div>
          <div className="sa-id-row">
            <span>Password</span>
            <strong>••••••••</strong>
          </div>
          <form onSubmit={handlePassword} className="sa-form">
            <label>New password</label>
            <div className="sa-input-wrap">
              <i className="pi pi-lock"></i>
              <input type={showNewPassword ? 'text' : 'password'} value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="New password" required />
              <button type="button" className="sa-eye" onClick={() => setShowNewPassword(v => !v)} tabIndex={-1}><i className={`pi ${showNewPassword ? 'pi-eye-slash' : 'pi-eye'}`}></i></button>
            </div>
            <label>Confirm password</label>
            <div className="sa-input-wrap">
              <i className="pi pi-lock"></i>
              <input type={showNewPassword ? 'text' : 'password'} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} placeholder="Confirm password" required />
            </div>
            <button type="submit" className="sa-primary" disabled={changingPassword}>{changingPassword ? 'Saving…' : 'Change Password'}</button>
            {passwordMessage && <div className="sa-note">{passwordMessage}</div>}
          </form>
        </section>

        <section className="sa-card">
          <h2><i className="pi pi-calendar"></i> Days &amp; Time Slots</h2>
          <form onSubmit={handleSettingsSave} className="sa-form">
            <div className="sa-section-label">Event month &amp; year</div>
            <div className="sa-fields-four">
              <label>
                <span>Month</span>
                <input type="number" min="1" max="12" value={month} onChange={e => setMonth(e.target.value)} />
              </label>
              <label>
                <span>Year</span>
                <input type="number" min="2000" max="2100" value={year} onChange={e => setYear(e.target.value)} />
              </label>
            </div>
            <div className="sa-section-label">Event days (day of month)</div>
            <div className="sa-fields-four">
              {days.map((day, i) => (
                <label key={i}>
                  <span>Day {i + 1}</span>
                  <input type="number" min="1" max="31" value={day} onChange={e => setDays(prev => prev.map((x, j) => j === i ? e.target.value : x))} />
                </label>
              ))}
            </div>
            <div className="sa-section-label">Time slots (IST, HH:mm-HH:mm) — applies in real time to scanning</div>
            <div className="sa-fields-four">
              {times.map((time, i) => {
                const fallback = QR_TIME_SLOT_LABELS[i] || { label: `Slot ${i + 1}` };
                return (
                  <label key={i}>
                    <span>{fallback.label}</span>
                    <input
                      type="text"
                      value={time}
                      placeholder={DEFAULT_QR_TIMES[i]}
                      onChange={e => setTimes(prev => prev.map((x, j) => j === i ? e.target.value : x))}
                    />
                    <small style={{ display: 'block', marginTop: '0.25rem', color: '#94a3b8' }}>{formatTimeRangeAmPm(time) || fallback.display}</small>
                  </label>
                );
              })}
            </div>
            <button type="submit" className="sa-primary" disabled={savingSettings}>{savingSettings ? 'Saving…' : 'Save & Sync'}</button>
            {settingsMessage && <div className="sa-note">{settingsMessage}</div>}
          </form>
        </section>

        <section className="sa-card sa-wide">
          <h2><i className="pi pi-users"></i> Allow Admin Permission</h2>
          <div className="sa-table-wrap">
            <table className="sa-table">
              <thead>
                <tr>
                  <th>Admin</th>
                  <th>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', justifyContent: 'center' }}>
                      <span>Scan anytime</span>
                      <input
                        type="checkbox"
                        title="Select all Scan anytime"
                        checked={admins.length > 0 && admins.every(a => !!permissions[a.id]?.scanOverride)}
                        onChange={e => handleSelectAllPermissions('scanOverride', e.target.checked)}
                      />
                    </div>
                  </th>
                  <th>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', justifyContent: 'center' }}>
                      <span>Page access</span>
                      <input
                        type="checkbox"
                        title="Select all Page access"
                        checked={admins.length > 0 && admins.every(a => !!permissions[a.id]?.pageAccess)}
                        onChange={e => handleSelectAllPermissions('pageAccess', e.target.checked)}
                      />
                    </div>
                  </th>
                </tr>
              </thead>
              <tbody>
                {admins.length === 0 ? (
                  <tr><td colSpan="3" className="sa-muted">No admins found.</td></tr>
                ) : admins.map(admin => (
                  <tr key={admin.id}>
                    <td><strong>{admin.username}</strong><small>{admin.name || admin.role || ''}</small></td>
                    <td><input type="checkbox" checked={!!permissions[admin.id]?.scanOverride} onChange={e => handlePermission(admin.id, 'scanOverride', e.target.checked)} /></td>
                    <td><input type="checkbox" checked={!!permissions[admin.id]?.pageAccess} onChange={e => handlePermission(admin.id, 'pageAccess', e.target.checked)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', marginTop: '1rem', flexWrap: 'wrap' }}>
            <button type="button" className="sa-primary" onClick={handleSavePermissions} disabled={savingPermissions}>
              {savingPermissions ? 'Saving...' : 'Save Permissions'}
            </button>
            {permissionsMessage && <div className="sa-note" style={{ margin: 0 }}>{permissionsMessage}</div>}
          </div>
          <div className="sa-hint">"Scan anytime" lets that admin's QR scan outside the saved days/times. "Page access" is off for everyone except you unless you turn it on. Use Save Permissions after changes.</div>
        </section>

        <section className="sa-card sa-wide">
          <h2><i className="pi pi-user-plus"></i> Add &amp; Manage QR-only Admins</h2>
          <form onSubmit={handleCreateQrAdmin} className="sa-form">
            <div className="sa-fields-four">
              <label><span>Name</span><input type="text" value={qrAdminForm.name} onChange={e => handleQrAdminField('name', e.target.value)} placeholder="Full name" /></label>
              <label><span>Username</span><input type="text" value={qrAdminForm.username} onChange={e => handleQrAdminField('username', e.target.value)} placeholder="Username" /></label>
              <label><span>Role</span>
                <select value={qrAdminForm.role} onChange={e => handleQrAdminField('role', e.target.value)}>
                  {['None', 'President', 'Vice President', 'Secretary', 'Joint Secretary', 'Treasurer', 'Joint Treasurer', 'Committee Member', 'Project Convener', 'Project Co-convener'].map(role => (
                    <option key={role} value={role}>{role}</option>
                  ))}
                </select>
              </label>
              <label><span>Mobile</span><input type="text" value={qrAdminForm.phone} onChange={e => handleQrAdminField('phone', e.target.value)} placeholder="Mobile number" /></label>
              <label><span>City</span><input type="text" value={qrAdminForm.city} onChange={e => handleQrAdminField('city', e.target.value)} placeholder="City" /></label>
            </div>
            <button type="submit" className="sa-primary" disabled={adminBusy}>{adminBusy ? 'Saving…' : 'Add QR-only Admin'}</button>
          </form>

          <div className="sa-table-wrap" style={{ marginTop: '1.2rem' }}>
            <table className="sa-table">
              <thead>
                <tr><th>Admin</th><th>Account</th><th>Promote with password</th><th>Delete</th></tr>
              </thead>
              <tbody>
                {admins.length === 0 ? (
                  <tr><td colSpan="4" className="sa-muted">No admins found.</td></tr>
                ) : admins.map(admin => (
                  <tr key={admin.id}>
                    <td><strong>{admin.username}</strong><small>{admin.name || admin.role || ''}</small></td>
                    <td><span className={`sa-badge ${admin.qrOnly ? 'qr' : 'full'}`}>{admin.qrOnly ? 'QR only' : 'Full admin'}</span></td>
                    <td>
                      {admin.qrOnly ? (
                        <div className="sa-promote-cell">
                          <input type="password" placeholder="New password" value={promotePasswords[admin.id] || ''} onChange={e => setPromotePasswords(prev => ({ ...prev, [admin.id]: e.target.value }))} />
                          <button type="button" className="sa-mini-btn" disabled={adminBusy} onClick={() => handlePromoteAdmin(admin.id)}>Promote</button>
                        </div>
                      ) : <span className="sa-muted">Already full admin</span>}
                    </td>
                    <td><button type="button" className="sa-mini-btn danger" disabled={adminBusy} onClick={() => handleDeleteAdmin(admin)}>Delete</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {adminMessage && <div className="sa-note">{adminMessage}</div>}
          <div className="sa-hint">QR-only admins have no password and cannot open the admin page. Promote one by setting a password here.</div>
        </section>

        <section className="sa-card sa-wide super-qr-card">
          <div className="super-qr-preview">
            {qrUrl && <img src={qrUrl} alt="Super Admin QR" className="super-qr-img" />}
          </div>
          <div className="super-qr-details">
            <h2><i className="pi pi-qrcode"></i> Super Admin QR</h2>
            <p className="super-qr-subtitle">Scans anytime, anywhere, with no warning.</p>
            <div className="super-qr-identity">
              <strong>Aishwary</strong>
              <span>Super Admin | Full access</span>
            </div>
            <div className="sa-qr-actions">
              <button className="sa-primary" onClick={makeSuperQr}><i className="pi pi-refresh"></i> Regenerate</button>
              <button
                className="sa-secondary"
                onClick={() => printQRCards({
                  items: [{ name: 'Aishwary Jhaveri', role: 'Super Admin', phone: '', times, days: [], group: 'Super Admin' }],
                  type: 'S',
                  eventDates: days.map(Number),
                })}
              >
                <i className="pi pi-print"></i> Print QR
              </button>
            </div>
          </div>
        </section>
      </div>

      {showBackup ? (
        <Suspense fallback={null}>
          <BackupManager
            mode="super"
            visible
            onHide={() => setShowBackup(false)}
            headers={{ Authorization: `Bearer ${token}` }}
            onChanged={() => loadSettings(token)}
          />
        </Suspense>
      ) : null}
    </div>
  );
};

export default SuperAdmin;
