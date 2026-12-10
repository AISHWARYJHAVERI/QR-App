import { lazy, Suspense, useState, useEffect, useRef } from 'react';
import { Routes, Route, Link, useNavigate, useLocation } from 'react-router-dom';
import { Toast } from 'primereact/toast';
import axios from 'axios';
import { setAdminToken } from './utils/adminAuth';
import './App.css';
import './pages/Pages.css';
import Users from './Users/Users';
const Features = lazy(() => import('./pages/Features'));
const Solutions = lazy(() => import('./pages/Solutions'));
const Developer = lazy(() => import('./pages/Developer'));
const About = lazy(() => import('./pages/About'));
const Contact = lazy(() => import('./pages/Contact'));
const MoltenMetal = lazy(() => import('./components/MoltenMetal'));
const SuperAdmin = lazy(() => import('./pages/SuperAdmin'));

function App() {
  const navigate = useNavigate();
  const location = useLocation();

  const [isLoggedIn, setIsLoggedIn] = useState(() => {
    return localStorage.getItem('isAdminLoggedIn') === 'true' && !!localStorage.getItem('qr_admin_token');
  });
  
  const [loggedInAdmin, setLoggedInAdmin] = useState(() => {
    if (!localStorage.getItem('qr_admin_token')) return null;
    const savedAdmin = localStorage.getItem('loggedInAdmin');
    return savedAdmin ? JSON.parse(savedAdmin) : null;
  });

  const [showLogin, setShowLogin] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [loginMode, setLoginMode] = useState('login'); // 'login' or 'register'
  const [regName, setRegName] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [showLoginPwd, setShowLoginPwd] = useState(false);
  const [showRegPwd, setShowRegPwd] = useState(false);
  const [regRole, setRegRole] = useState('President');
  const [regPhone, setRegPhone] = useState('');
  const [regCity, setRegCity] = useState('');
  const [registerStatus, setRegisterStatus] = useState({ open: true, remaining: 2, limit: 2 });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  
  const appToast = useRef(null);
  const navRef = useRef(null);
  const hamburgerRef = useRef(null);

  const [menuPanelStyle, setMenuPanelStyle] = useState({});

  useEffect(() => {
    const handleGlobalMouseMove = (e) => {
      if (window.innerWidth <= 768) return;
      
      const containers = document.querySelectorAll(
        '.capsule-nav, .dialog-footer, .action-buttons, .form-row, .d-flex, .search-bar-container, .hero-nav-actions, .p-paginator, .excel-actions, .input-group'
      );
      
      containers.forEach(container => {
        const rect = container.getBoundingClientRect();
        const isNearVertical = e.clientY >= rect.top - 60 && e.clientY <= rect.bottom + 60;
        const isNearHorizontal = e.clientX >= rect.left - 60 && e.clientX <= rect.right + 60;
        
        const items = container.querySelectorAll(
          '.p-button, .hero-button, .nav-link, .nav-btn-solid, .p-inputtext, .p-paginator-page'
        );
        
        if (isNearVertical && isNearHorizontal && items.length > 0) {
          const maxScale = 1.15; 
          const maxDistance = 120;
          
          items.forEach(item => {
            if (item.classList.contains('p-disabled') || item.disabled) {
              item.style.transform = 'scale(1) translateY(0)';
              return;
            }
            
            const itemRect = item.getBoundingClientRect();
            const itemCenterX = itemRect.left + itemRect.width / 2;
            const distance = Math.abs(e.clientX - itemCenterX);
            
            if (distance < maxDistance) {
              const scale = 1 + (maxScale - 1) * Math.cos((distance / maxDistance) * (Math.PI / 2));
              item.style.transform = `scale(${scale}) translateY(-${(scale - 1) * 6}px)`;
            } else {
              item.style.transform = 'scale(1) translateY(0)';
            }
          });
        } else {
          items.forEach(item => {
            item.style.transform = '';
          });
        }
      });
    };

    const handleGlobalMouseLeave = () => {
      const items = document.querySelectorAll(
        '.p-button, .hero-button, .nav-link, .nav-btn-solid, .p-inputtext, .p-paginator-page'
      );
      items.forEach(item => {
        item.style.transform = '';
      });
    };

    window.addEventListener('mousemove', handleGlobalMouseMove);
    document.addEventListener('mouseleave', handleGlobalMouseLeave);
    
    return () => {
      window.removeEventListener('mousemove', handleGlobalMouseMove);
      document.removeEventListener('mouseleave', handleGlobalMouseLeave);
    };
  }, []);

  useEffect(() => {
    if (showLogin) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [showLogin]);

  useEffect(() => {
    if (mobileMenuOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [mobileMenuOpen]);

  useEffect(() => {
    if (!mobileMenuOpen) { setMenuPanelStyle({}); return; }
    requestAnimationFrame(() => {
      const btn = hamburgerRef.current;
      if (!btn) { setMenuPanelStyle({ top: '64px', left: '16px', width: '290px' }); return; }
      const r = btn.getBoundingClientRect();
      const panelWidth = Math.min(290, window.innerWidth - 24);
      let left = r.left;
      if (left + panelWidth > window.innerWidth - 12) left = window.innerWidth - panelWidth - 12;
      if (left < 12) left = 12;
      setMenuPanelStyle({ top: (r.bottom + 10) + 'px', left: left + 'px', width: panelWidth + 'px' });
    });
  }, [mobileMenuOpen]);

  useEffect(() => {
    const keepAlive = setInterval(() => {
      axios.get('/api/health').catch(() => {});
    }, 4 * 60 * 1000);
    return () => clearInterval(keepAlive);
  }, []);

  const fetchRegisterStatus = async () => {
    try {
      const response = await axios.get('/api/public-register/status');
      setRegisterStatus(response.data);
    } catch {
      // Keep the tab usable if the status call fails.
      setRegisterStatus({ open: true, remaining: 2, limit: 2 });
    }
  };

  useEffect(() => {
    fetchRegisterStatus();
  }, []);

  useEffect(() => {
    if (showLogin) fetchRegisterStatus();
  }, [showLogin]);

  // Private pages send visitors back here with ?login=1 to open the login modal.
  useEffect(() => {
    if (new URLSearchParams(location.search).get('login') === '1') {
      setLoginMode('login');
      setLoginError('');
      setShowLogin(true);
      navigate('/', { replace: true });
    }
  }, [location.search, navigate]);

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      setLoginError("Please enter both username and password");
      return;
    }

    setSubmitting(true);
    setLoginError('');

    try {
      // Super admin uses this same login modal, then opens the private panel.
      if (username.trim().toLowerCase() === 'aishwary') {
        try {
          const superRes = await axios.post('/api/super-admin/login', {
            username: username.trim(),
            password,
          });
          localStorage.setItem('qr_superadmin_token', superRes.data.token);
          setShowLogin(false);
          setUsername('');
          setPassword('');
          navigate('/super-admin');
          return;
        } catch {
          setLoginError('Incorrect password. Please try again.');
          return;
        }
      }

      // Login is checked on the server so QR-only admins can never sign in.
      const response = await axios.post('/admins/login', {
        username: username.trim(),
        password,
      });
      const { token, admin } = response.data;

      setAdminToken(token);
      setIsLoggedIn(true);
      setLoggedInAdmin(admin);
      localStorage.setItem('isAdminLoggedIn', 'true');
      localStorage.setItem('loggedInAdmin', JSON.stringify(admin));
      
      appToast.current?.show({ 
        severity: 'success', 
        summary: 'Login Successful', 
        detail: `Welcome back, ${admin.name}!`, 
        life: 3000 
      });

      setShowLogin(false);
      setUsername('');
      setPassword('');
    } catch (error) {
      console.error("Login request failed:", error);
      setLoginError(error.response?.data?.error || "Authentication server error.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    if (!registerStatus.open) {
      setLoginMode('login');
      setLoginError('Registration is closed. Only 2 public admin accounts are allowed.');
      return;
    }
    if (!regName.trim() || !regUsername.trim() || !regPassword.trim() || !regRole.trim() || !regPhone.trim() || !regCity.trim()) {
      setLoginError("Please fill in all fields");
      return;
    }

    setSubmitting(true);
    setLoginError('');

    try {
      const newAdmin = {
        name: regName.trim(),
        username: regUsername.trim(),
        password: regPassword.trim(),
        role: (regRole.trim() === 'None' ? '' : regRole.trim()) || '',
        phone: regPhone.trim(),
        city: regCity.trim()
      };

      const response = await axios.post('/api/public-register', newAdmin);
      const { token, admin } = response.data;

      setAdminToken(token);
      setIsLoggedIn(true);
      setLoggedInAdmin(admin);
      localStorage.setItem('isAdminLoggedIn', 'true');
      localStorage.setItem('loggedInAdmin', JSON.stringify(admin));

      appToast.current?.show({
        severity: 'success',
        summary: 'Account Created',
        detail: `Welcome, ${admin.name}! You are now signed in.`,
        life: 3000
      });

      setShowLogin(false);
      setLoginMode('login');
      setRegName('');
      setRegUsername('');
      setRegPassword('');
      setRegRole('President');
      setRegPhone('');
      setRegCity('');
      fetchRegisterStatus();
    } catch (error) {
      console.error("Registration failed:", error);
      if (error.response?.data?.code === 'REGISTRATION_CLOSED') {
        setRegisterStatus({ open: false, remaining: 0, limit: 2 });
        setLoginMode('login');
      }
      setLoginError(error.response?.data?.error || "Registration server error.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = () => {
    setIsLoggedIn(false);
    setLoggedInAdmin(null);
    localStorage.removeItem('isAdminLoggedIn');
    localStorage.removeItem('loggedInAdmin');
    setAdminToken('');
    
    window.location.reload();
  };

  const registerDisabled = submitting || !registerStatus.open;

  return (
    <div className="App" style={{ position: 'relative' }}>
      <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', zIndex: 0, pointerEvents: 'none', overflow: 'hidden' }}>
        <Suspense fallback={null}>
        <MoltenMetal
          color1="#5227FF"
          color2="#FF9FFC"
          color3="#FFFFFF"
          speed={0.35}
          scale={4}
          detail={3}
          glow={1.6}
          coreSize={0.1}
          swirl={1}
          fold={-0.2}
          blackPoint={0.05}
          brightness={1.3}
          colorMode="molten"
          grain={true}
          grainIntensity={0.05}
          mouseInteraction={true}
          mouseStrength={0.3}
          opacity={1.0}
        />
        </Suspense>
      </div>
      <Toast ref={appToast} />
      
      <header className="hero-nav" style={{ position: 'relative', zIndex: 100 }}>
        <Link className="brand" to="/">AJ</Link>
        
        <nav className="capsule-nav" ref={navRef}>
          <button
            className={`hamburger-btn ${mobileMenuOpen ? 'open' : ''}`}
            onClick={() => setMobileMenuOpen(prev => !prev)}
            aria-label="Toggle navigation menu"
            ref={hamburgerRef}
          >
            <span></span><span></span><span></span>
          </button>
          <Link to="/" className="nav-link" onClick={() => setMobileMenuOpen(false)}>Home</Link>
          <Link to="/features" className="nav-link" onClick={() => setMobileMenuOpen(false)}>Features</Link>
          <Link to="/solutions" className="nav-link" onClick={() => setMobileMenuOpen(false)}>Solutions</Link>
          <Link to="/developer" className="nav-link" onClick={() => setMobileMenuOpen(false)}>Developer</Link>
          <Link to="/about" className="nav-link" onClick={() => setMobileMenuOpen(false)}>About Us</Link>
          <Link to="/contact" className="nav-btn-solid" onClick={() => setMobileMenuOpen(false)}>Contact Us</Link>
        </nav>

        {mobileMenuOpen && (
          <>
            <div className="mobile-backdrop" onClick={() => setMobileMenuOpen(false)}></div>
            <nav className="mobile-panel" style={menuPanelStyle} onClick={e => e.stopPropagation()}>
              <Link to="/" className="mobile-link" onClick={() => setMobileMenuOpen(false)}>Home</Link>
              <Link to="/features" className="mobile-link" onClick={() => setMobileMenuOpen(false)}>Features</Link>
              <Link to="/solutions" className="mobile-link" onClick={() => setMobileMenuOpen(false)}>Solutions</Link>
              <Link to="/developer" className="mobile-link" onClick={() => setMobileMenuOpen(false)}>Developer</Link>
              <Link to="/about" className="mobile-link" onClick={() => setMobileMenuOpen(false)}>About Us</Link>
              <Link to="/contact" className="mobile-link" onClick={() => setMobileMenuOpen(false)}>Contact Us</Link>
            </nav>
          </>
        )}

        <div className="header-right">
          {isLoggedIn ? (
            <div className="admin-status">
              <span className="admin-name">Hi, {loggedInAdmin.name}</span>
              <button className="nav-login-btn logout" onClick={handleLogout}>
                <i className="pi pi-sign-out mr-2"></i> Log Out
              </button>
            </div>
          ) : (
            <button className="nav-login-btn login" onClick={() => { setLoginMode('login'); setLoginError(''); setShowLogin(true); }}>
              <i className="pi pi-user mr-2"></i> Log In
            </button>
          )}
        </div>
      </header>

      <Suspense fallback={<div className="route-loading">Loading…</div>}>
      <Routes>
        <Route path="/" element={
          <>
            <main className="hero">
              <div className="hero-copy">
                <p className="eyebrow">QR User Management Dashboard</p>
                <h1 className="hero-title">
                  Aishwary Jhaveri's
                  <span>QR App</span>
                </h1>
                <p className="hero-description">
                  Full-stack user management with QR code generation, Excel import, and admin controls — powered by React, Express &amp; MongoDB.
                </p>
              </div>
            </main>

            <section id="dashboard" className="dashboard-section">
              <Users isLoggedIn={isLoggedIn} />
            </section>
          </>
        } />
        <Route path="/features" element={<Features />} />
        <Route path="/solutions" element={<Solutions />} />
        <Route path="/developer" element={<Developer />} />
        <Route path="/about" element={<About />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/super-admin" element={<SuperAdmin />} />
      </Routes>
      </Suspense>

      <footer className="footer-brand-section">
        <div className="footer-brand-text">aishwary jhaveri</div>
      </footer>

      {/* Glassmorphic Login Overlay Modal */}
      {showLogin && (
        <div className="login-overlay" onClick={() => setShowLogin(false)}>
          <div className="login-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="login-modal-body">
              <button className="login-close-btn" onClick={() => setShowLogin(false)}>
                <i className="pi pi-times"></i>
              </button>
              
              <div className="login-tabs-container">
                <button 
                  type="button" 
                  className={`login-tab-btn ${loginMode === 'login' ? 'active' : ''}`}
                  onClick={() => { setLoginMode('login'); setLoginError(''); }}
                >
                  Sign In
                </button>
                <button 
                  type="button" 
                  className={`login-tab-btn ${loginMode === 'register' ? 'active' : ''} ${!registerStatus.open ? 'disabled-register' : ''}`}
                  onClick={() => {
                    if (!registerStatus.open) {
                      setLoginMode('login');
                      setLoginError('Registration is closed. Only 2 public admin accounts are allowed.');
                      return;
                    }
                    setLoginMode('register');
                    setLoginError('');
                  }}
                  disabled={!registerStatus.open}
                  aria-disabled={!registerStatus.open}
                  title={!registerStatus.open ? 'Registration closed' : 'Register a new admin'}
                >
                  Register
                </button>
              </div>

              {!registerStatus.open && (
                <div className="register-closed-note">
                  <i className="pi pi-lock mr-2"></i>
                  Registration closed — 2 admin accounts are already registered.
                </div>
              )}

              <h2 className="login-title animated-gradient">
                {loginMode === 'login' ? 'Admin Sign In' : 'Create Admin Account'}
              </h2>
              <p className="login-subtitle">
                {loginMode === 'login' ? 'Access your administrator dashboard panel' : 'Register a new administrator profile'}
              </p>

              {loginMode === 'login' ? (
                <form onSubmit={handleLogin}>
                  {loginError && (
                    <div className="login-error-alert animate-shake">
                      <i className="pi pi-exclamation-triangle mr-2"></i>
                      {loginError}
                    </div>
                  )}

                  <div className="login-field">
                    <label>Admin Username</label>
                    <div className="login-input-wrapper">
                      <i className="pi pi-user login-input-icon"></i>
                      <input 
                        type="text" 
                        value={username} 
                        onChange={(e) => setUsername(e.target.value)} 
                        placeholder="Enter admin username"
                        required
                        disabled={submitting}
                      />
                    </div>
                  </div>

                  <div className="login-field">
                    <label>Admin Password</label>
                    <div className="login-input-wrapper">
                      <i className="pi pi-lock login-input-icon"></i>
                      <input 
                        type={showLoginPwd ? "text" : "password"} 
                        value={password} 
                        onChange={(e) => setPassword(e.target.value)} 
                        placeholder="Enter secret password"
                        required
                        disabled={submitting}
                      />
                      <button type="button" className="pwd-toggle-btn" onClick={() => setShowLoginPwd(!showLoginPwd)} tabIndex={-1}>
                        <i className={`pi ${showLoginPwd ? "pi-eye-slash" : "pi-eye"}`}></i>
                      </button>
                    </div>
                  </div>

                  <button type="submit" className="login-submit-btn" disabled={submitting || !username || !password}>
                    {submitting ? (
                      <span><i className="pi pi-spin pi-spinner mr-2"></i> Signing In...</span>
                    ) : (
                      <span>Sign In <i className="pi pi-arrow-right ml-2"></i></span>
                    )}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleRegister} className={!registerStatus.open ? 'register-form-disabled' : ''}>
                  {loginError && (
                    <div className="login-error-alert animate-shake">
                      <i className="pi pi-exclamation-triangle mr-2"></i>
                      {loginError}
                    </div>
                  )}

                  <div className="login-field">
                    <label>Full Name</label>
                    <div className="login-input-wrapper">
                      <i className="pi pi-id-card login-input-icon"></i>
                      <input 
                        type="text" 
                        value={regName} 
                        onChange={(e) => setRegName(e.target.value)} 
                        placeholder="Enter full name"
                        required
                        disabled={registerDisabled}
                      />
                    </div>
                  </div>

                  <div className="login-row">
                    <div className="login-field">
                      <label>Username</label>
                      <div className="login-input-wrapper">
                        <i className="pi pi-user login-input-icon"></i>
                        <input 
                          type="text" 
                          value={regUsername} 
                          onChange={(e) => setRegUsername(e.target.value)} 
                          placeholder="Username"
                          required
                          disabled={registerDisabled}
                        />
                      </div>
                    </div>

                    <div className="login-field">
                      <label>Password</label>
                      <div className="login-input-wrapper">
                        <i className="pi pi-lock login-input-icon"></i>
                        <input 
                          type={showRegPwd ? "text" : "password"} 
                          value={regPassword} 
                          onChange={(e) => setRegPassword(e.target.value)} 
                          placeholder="Password"
                          required
                          disabled={registerDisabled}
                        />
                        <button type="button" className="pwd-toggle-btn" onClick={() => setShowRegPwd(!showRegPwd)} tabIndex={-1} disabled={registerDisabled}>
                          <i className={`pi ${showRegPwd ? "pi-eye-slash" : "pi-eye"}`}></i>
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="login-row">
                    <div className="login-field">
                      <label>Mobile Number</label>
                      <div className="login-input-wrapper">
                        <i className="pi pi-phone login-input-icon"></i>
                        <input 
                          type="text" 
                          value={regPhone} 
                          onChange={(e) => setRegPhone(e.target.value)} 
                          placeholder="Mobile No."
                          required
                          disabled={registerDisabled}
                        />
                      </div>
                    </div>

                    <div className="login-field">
                      <label>City</label>
                      <div className="login-input-wrapper">
                        <i className="pi pi-map-marker login-input-icon"></i>
                        <input 
                          type="text" 
                          value={regCity} 
                          onChange={(e) => setRegCity(e.target.value)} 
                          placeholder="City"
                          required
                          disabled={registerDisabled}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="login-field">
                    <label>Role</label>
                    <select
                      value={regRole}
                      onChange={(e) => setRegRole(e.target.value)}
                      className="login-role-select"
                      required
                      disabled={registerDisabled}
                    >
                      <option value="None">None</option>
                      <option value="President">President</option>
                      <option value="Vice President">Vice President</option>
                      <option value="Secretary">Secretary</option>
                      <option value="Joint Secretary">Joint Secretary</option>
                      <option value="Treasurer">Treasurer</option>
                      <option value="Joint Treasurer">Joint Treasurer</option>
                      <option value="Committee Member">Committee Member</option>
                      <option value="Project Convener">Project Convener</option>
                      <option value="Project Co-convener">Project Co-convener</option>
                    </select>
                  </div>

                  <button type="submit" className="login-submit-btn" disabled={registerDisabled || !regName || !regUsername || !regPassword || !regRole || !regPhone || !regCity}>
                    {submitting ? (
                      <span><i className="pi pi-spin pi-spinner mr-2"></i> Registering...</span>
                    ) : (
                      <span>Register Account <i className="pi pi-arrow-right ml-2"></i></span>
                    )}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;