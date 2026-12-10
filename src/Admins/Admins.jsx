import { useState, useEffect, useRef } from 'react';
import { DataTable } from 'primereact/datatable';
import { Column } from 'primereact/column';
import { Button } from 'primereact/button';
import { InputText } from 'primereact/inputtext';
import { Dialog } from 'primereact/dialog';
import axios from 'axios';
import './Admins.css';
import EditAdmin from './EditAdmin/EditAdmin';
import DeleteAdmin from './DeleteAdmin/DeleteAdmin';
import GenerateQR from './GenerateQR/GenerateQR';
import PrintQROptions from '../components/PrintQROptions';
import { buildQRData } from '../utils/qrDates';
import { adminAuthHeaders } from '../utils/adminAuth';

const ROLES = [
  'None',
  'President', 'Vice President', 'Secretary', 'Joint Secretary',
  'Treasurer', 'Joint Treasurer', 'Committee Member',
  'Project Convener', 'Project Co-convener'
];

function Admins({ showError, showSuccess }) {
    const [admins, setAdmins] = useState([]);
    const [name, setName] = useState('');
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [qrOnly, setQrOnly] = useState(true);
    const [role, setRole] = useState('None');
    const [phone, setPhone] = useState('');
    const [city, setCity] = useState('');
    const [showAdminPwd, setShowAdminPwd] = useState(false);
    const [fetching, setFetching] = useState(true);
    const [saving, setSaving] = useState(false);
    const [qrDialog, setQrDialog] = useState(false);
    const [qrAdmin, setQrAdmin] = useState(null);
    const [showSelection, setShowSelection] = useState(false);
    const [selectedAdmins, setSelectedAdmins] = useState([]);
    const [printDialogVisible, setPrintDialogVisible] = useState(false);
    const [printCurrentItem, setPrintCurrentItem] = useState(null);
    const tableContainerRef = useRef(null);
    const showSelectionRef = useRef(showSelection);
    useEffect(() => { showSelectionRef.current = showSelection; }, [showSelection]);

    useEffect(() => {
        fetchAdmins();
    }, []);

    useEffect(() => {
        const handleClickOutside = (e) => {
            if (!showSelectionRef.current) return;
            if (e.target.closest('.p-dialog')) return;
            if (tableContainerRef.current && !tableContainerRef.current.contains(e.target)) {
                setShowSelection(false);
                setSelectedAdmins([]);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const fetchAdmins = async () => {
        const cached = localStorage.getItem('admins_cache');
        if (cached) {
            try {
                const parsed = JSON.parse(cached);
                if (Array.isArray(parsed)) {
                    const safe = parsed.map(a => ({
                        id: a.id,
                        name: a.name,
                        username: a.username,
                        role: a.role,
                        phone: a.phone || '',
                        city: a.city || '',
                        qrOnly: !!a.qrOnly,
                        origin: a.origin || 'qr',
                        createdAt: a.createdAt,
                    }));
                    setAdmins(safe);
                    localStorage.setItem('admins_cache', JSON.stringify(safe));
                    setFetching(false);
                }
            } catch (error) {
                console.warn('Ignoring stale admin cache:', error);
            }
        }

        try {
            const response = await axios.get('/admins');
            setAdmins(response.data);
            localStorage.setItem('admins_cache', JSON.stringify(response.data));
        } catch (error) {
            console.error("Error fetching admins: ", error);
            if (!localStorage.getItem('admins_cache')) {
                showError("Could not load admins. Server is starting up — please wait a moment and refresh.");
            }
        } finally {
            setFetching(false);
        }
    };

    const handleSaveAdmin = async (e) => {
        e.preventDefault();
        
        if (!name || !username || !phone || !city || (!qrOnly && !password)) {
            showError(qrOnly ? "Please fill out all fields" : "Please fill out all fields including password");
            return;
        }

        const exists = admins.some(a => a.username.toLowerCase() === username.toLowerCase());
        if (exists) {
            showError("Username already exists");
            return;
        }

        setSaving(true);
        try {
            const newAdmin = {
                name,
                username,
                password: '',
                role: role === 'None' ? '' : role,
                phone,
                city,
                qrOnly: true,
            };
            const response = await axios.post('/admins', newAdmin, { headers: adminAuthHeaders() });
            showSuccess(qrOnly ? "QR-only admin created successfully!" : "New Administrator registered successfully!");
            
            const saved = response.data;
            
            setName('');
            setUsername('');
            setPassword('');
            setQrOnly(true);
            setRole('None');
            setPhone('');
            setCity('');
            
            const updated = [...admins, saved];
            setAdmins(updated);
            localStorage.setItem('admins_cache', JSON.stringify(updated));
            
            setQrAdmin(saved);
            setQrDialog(true);
        } catch (error) {
            console.error("Error creating admin: ", error);
            const msg = error.response?.data?.error || "Failed to register new administrator";
            if (error.response?.status === 401) {
                showError(msg + ". Please log out and log in again.");
            } else {
                showError(msg);
            }
        } finally {
            setSaving(false);
        }
    };

    const handleAdminUpdated = (updatedAdmin) => {
        const index = admins.findIndex(a => a.id === updatedAdmin.id);
        if (index !== -1) {
            const _admins = [...admins];
            _admins[index] = updatedAdmin;
            setAdmins(_admins);
            localStorage.setItem('admins_cache', JSON.stringify(_admins));
        }
    };

    const handleAdminDeleted = (deletedAdminId) => {
        const _admins = admins.filter(a => a.id !== deletedAdminId);
        setAdmins(_admins);
        localStorage.setItem('admins_cache', JSON.stringify(_admins));
    };

    const actionBodyTemplate = (rowData) => {
        return (
            <div className="action-buttons">
                <EditAdmin rowData={rowData} canManage={!!rowData.qrOnly} onAdminUpdated={handleAdminUpdated} showError={showError} showSuccess={showSuccess} />
                <GenerateQR rowData={rowData} onPrintClick={(item) => { setPrintCurrentItem(item); setPrintDialogVisible(true); }} />
                <DeleteAdmin rowData={rowData} canManage={!!rowData.qrOnly} onAdminDeleted={handleAdminDeleted} showError={showError} showSuccess={showSuccess} />
                <Button icon="pi pi-print" className="p-button-rounded p-button-text p-button-sm print-icon-btn" onClick={() => { setPrintCurrentItem(rowData); setPrintDialogVisible(true); }} title="Print QR" />
            </div>
        );
    };

    const qrData = qrAdmin ? buildQRData({ name: qrAdmin.name, role: qrAdmin.role === 'None' ? '' : qrAdmin.role, phone: qrAdmin.phone }, 'A') : '';
    const qrImageUrl = qrData ? `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(qrData)}&color=050816&bgcolor=ffffff` : '';

    const qrDialogFooter = (
        <div className="dialog-footer mt-4">
            <Button label="Close" icon="pi pi-times" onClick={() => setQrDialog(false)} style={{ backgroundColor: '#ef4444', color: '#ffffff', border: 'none' }} />
        </div>
    );

    const header = (
        <div className="table-header">
            <div className="d-flex align-items-center gap-3">
                <h4 className="m-0 text-primary gradient-heading gradient-text">Manage Admins</h4>
                {showSelection && (
                    <button type="button" className="selection-done-btn" onClick={() => { setShowSelection(false); setSelectedAdmins([]); }}>
                        <i className="pi pi-times me-1"></i> Done Selection
                    </button>
                )}
            </div>
            <div className="header-actions">
                <Button
                    type="button"
                    label="Print QR"
                    icon="pi pi-print"
                    onClick={() => { setPrintCurrentItem(null); setPrintDialogVisible(true); }}
                    title="Print QR"
                    style={{ borderRadius: '12px', padding: '0.6rem 1.5rem', backgroundColor: '#6366f1', color: '#ffffff', border: '1px solid transparent', minWidth: '200px' }}
                />
            </div>
        </div>
    );

    return (
        <div className="admins-section mt-4">
            {/* Create Admin Form */}
            <div className="add-user-card p-4 mb-4 shadow-sm">
                <h3 className="section-title mb-4">Create Admin Panel</h3>
                <form onSubmit={handleSaveAdmin}>
                    <div className="row g-3">
                        <div className="col-md-4">
                            <label className="form-label text-slate-300">Full Name</label>
                            <InputText 
                                value={name} 
                                onChange={(e) => setName(e.target.value)} 
                                placeholder="Enter full name" 
                                className="w-full p-inputtext-sm"
                            />
                        </div>
                        <div className="col-md-4">
                            <label className="form-label text-slate-300">Username</label>
                            <InputText 
                                value={username} 
                                onChange={(e) => setUsername(e.target.value)} 
                                placeholder="Enter login username" 
                                className="w-full p-inputtext-sm"
                            />
                        </div>
                        <div className="col-md-4">
                            <label className="form-label text-slate-300">Password</label>
                            <div className="pwd-input-wrap">
                                <InputText 
                                    type={showAdminPwd ? "text" : "password"}
                                    value={password} 
                                    onChange={(e) => setPassword(e.target.value)} 
                                    placeholder={qrOnly ? "No password for QR-only admin" : "Enter secret password"} 
                                    className="w-full p-inputtext-sm"
                                    disabled={qrOnly}
                                />
                                <button type="button" className="pwd-toggle-btn" onClick={() => setShowAdminPwd(!showAdminPwd)} tabIndex={-1} disabled={qrOnly}>
                                    <i className={`pi ${showAdminPwd ? "pi-eye-slash" : "pi-eye"}`}></i>
                                </button>
                            </div>
                        </div>
                        <div className="col-md-4">
                            <label className="form-label text-slate-300">Role</label>
                            <select
                                value={role}
                                onChange={(e) => setRole(e.target.value)}
                                className="admin-role-select w-full"
                            >
                                {ROLES.map((r) => (
                                    <option key={r} value={r}>{r}</option>
                                ))}
                            </select>
                        </div>
                        <div className="col-md-4">
                            <label className="form-label text-slate-300">Mobile Number</label>
                            <InputText 
                                value={phone} 
                                onChange={(e) => setPhone(e.target.value)} 
                                placeholder="Enter phone number" 
                                className="w-full p-inputtext-sm"
                            />
                        </div>
                        <div className="col-md-4">
                            <label className="form-label text-slate-300">City</label>
                            <InputText 
                                value={city} 
                                onChange={(e) => setCity(e.target.value)} 
                                placeholder="Enter city name" 
                                className="w-full p-inputtext-sm"
                            />
                        </div>
                        <div className="col-12">
                            <label className="qr-only-toggle" style={{ cursor: 'default' }}>
                                <input type="checkbox" checked={true} readOnly />
                                <span>
                                    <strong>QR only</strong> ? no password, no admin page access. Only Super Admin can create full login admins.
                                </span>
                            </label>
                        </div>
                    </div>
                    <div className="d-flex justify-content-end gap-2 mt-4">
                        <button 
                            type="submit" 
                            className="btn-action-add"
                            disabled={saving || !name || !username || !phone || !city || (!qrOnly && !password)}
                        >
                            {saving ? 'Saving...' : qrOnly ? 'Create QR-only Admin' : 'Save Admin'}
                        </button>
                    </div>
                </form>
            </div>

            {/* Admins Table */}
            <div ref={tableContainerRef}><DataTable value={admins} className="p-datatable-users shadow-sm" emptyMessage="No admins registered yet." loading={fetching} header={header}
                selection={selectedAdmins}
                onSelectionChange={(e) => {
                    setSelectedAdmins(e.value);
                    if (e.value.length === 0) {
                        setShowSelection(false);
                    }
                }}
                selectionMode={showSelection ? "multiple" : null}
                onRowClick={(e) => {
                    if (!showSelection) {
                        setShowSelection(true);
                        setSelectedAdmins([e.data]);
                    }
                }}
                dataKey={(rowData) => String(rowData.id || rowData._id)}>
                {showSelection ? (
                    <Column key="col-select" columnKey="col-select" selectionMode="multiple" headerStyle={{ width: '3.5rem' }} style={{ width: '3.5rem' }} />
                ) : null}
                <Column key="col-id" columnKey="col-id" header="ID" body={(rowData, options) => options.rowIndex + 1} align="center" style={{ width: showSelection ? '4%' : '5%' }}></Column>
                <Column key="col-name" columnKey="col-name" field="name" header="Name" align="left" style={{ width: showSelection ? '15%' : '17%' }} className="pl-6"></Column>
                <Column key="col-username" columnKey="col-username" field="username" header="Username" align="left" style={{ width: showSelection ? '12%' : '13%' }} className="pl-6"></Column>
                <Column key="col-role" columnKey="col-role" field="role" header="Role" align="left" style={{ width: showSelection ? '12%' : '13%' }} className="pl-6"></Column>
                <Column key="col-phone" columnKey="col-phone" field="phone" header="Mobile Number" align="left" style={{ width: showSelection ? '12%' : '13%' }} className="pl-6"></Column>
                <Column key="col-city" columnKey="col-city" field="city" header="City" align="left" style={{ width: showSelection ? '8%' : '9%' }} className="pl-6"></Column>
                <Column key="col-account" columnKey="col-account" header="Account" align="center" style={{ width: showSelection ? '9%' : '10%' }} body={(rowData) => (
                    <span className={`admin-type-badge ${rowData.qrOnly ? 'qr-only' : 'full'}`}>
                        {rowData.qrOnly ? 'QR only' : 'Full admin'}
                    </span>
                )}></Column>
                <Column key="col-actions" columnKey="col-actions" body={actionBodyTemplate} header="Actions" align="right" alignHeader="center" style={{ width: showSelection ? '28%' : '30%' }}></Column>
            </DataTable></div>

            {/* Auto QR Dialog after create */}
            <Dialog visible={qrDialog} style={{ width: '400px' }} header={<div className="p-dialog-title gradient-text">Generated QR Code</div>} modal className="p-fluid" footer={qrDialogFooter} onHide={() => setQrDialog(false)} closeIcon={<span className="pi pi-times"></span>} draggable={false} resizable={false}>
                {qrAdmin && (
                    <div className="d-flex flex-column align-items-center text-center" style={{ gap: '1.5rem', padding: '1rem 0' }}>
                        <div style={{ background: '#ffffff', padding: '1.5rem', borderRadius: '1.5rem', boxShadow: '0 10px 30px rgba(0, 0, 0, 0.25)', border: '1px solid rgba(255, 255, 255, 0.1)' }}>
                            <img src={qrImageUrl} alt={`QR Code for ${qrAdmin.name}`} style={{ width: '220px', height: '220px', display: 'block' }} />
                        </div>
                        <div style={{ marginTop: '0.5rem' }}>
                            <h4 style={{ color: '#f8fafc', fontWeight: '700', fontSize: '1.25rem', marginBottom: '0.25rem' }}>{qrAdmin.name}</h4>
                            {qrAdmin.role && qrAdmin.role !== 'None' ? <p style={{ color: '#94a3b8', fontSize: '1rem', fontWeight: '500', margin: '0.15rem 0' }}>{qrAdmin.role}</p> : null}
                            <p style={{ color: '#94a3b8', fontSize: '1rem', fontWeight: '500', margin: 0 }}>{qrAdmin.phone}</p>
                        </div>
                    </div>
                )}
            </Dialog>

            <PrintQROptions
                visible={printDialogVisible}
                onHide={(clearSelection) => {
                    setPrintDialogVisible(false);
                    if (clearSelection) { setShowSelection(false); setSelectedAdmins([]); }
                }}
                currentItem={printCurrentItem}
                selectedItems={showSelection ? selectedAdmins : []}
                type="A"
                fetchAllUrl="/admins"
            />
        </div>
    );
}

export default Admins;
