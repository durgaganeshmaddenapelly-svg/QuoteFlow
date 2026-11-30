import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Activity, ArrowDownRight, ArrowUpRight, Bell, Building2, Check,
  ChevronDown, CircleHelp, ClipboardList, Clock3, FilePlus2, FileText,
  Files, LayoutDashboard, LockKeyhole, LogOut, Menu, Plus, Search, Download, Package,
  Settings, ShieldCheck, Sparkles, Users, X
} from 'lucide-react';

type Business = {
  id: number;
  name: string;
  category: string;
  initials: string;
  color: string;
};

type Quote = {
  id: string;
  dbId: number;
  customer: string;
  business: string;
  date: string;
  amount: string;
  amountValue: number;
  status: 'Accepted' | 'Sent' | 'Draft' | 'Expired';
  createdAt: string;
};

type CustomerRecord = {
  id: number;
  name: string;
  company?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  gstin?: string | null;
  state?: string | null;
  quotation_count: number;
  last_quotation_date?: string | null;
};

type CustomerQuotation = {
  id: number;
  quotation_ref: string;
  status: string;
  created_at: string;
  payload: {
    fields?: Record<string, unknown>;
    customer?: Record<string, unknown>;
    quote?: Record<string, unknown>;
    totals?: Record<string, unknown>;
  };
};

type SavedQuotationRow = {
  id: number;
  quotation_ref: string;
  status: string;
  created_at: string;
};

type SavedQuotationDetail = {
  id: number;
  quotation_ref: string;
  status: string;
  created_at: string;
  payload?: {
    fields?: Record<string, unknown>;
    customer?: Record<string, unknown>;
    quote?: Record<string, unknown>;
    totals?: Record<string, unknown>;
  };
};

const API_BASE = 'http://localhost:4000/api';

function normalizeIndianPhone(value: string): string {
  let digits = value.replace(/\\D/g, '');
  while (digits.startsWith('91') && digits.length > 10) digits = digits.slice(2);
  digits = digits.slice(-10);
  return digits ? `+91${digits}` : '';
}

function normalizeGstin(value: string): string {
  return value.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 15);
}
const apiFetch = (input: RequestInfo | URL, init: RequestInit = {}) =>
  fetch(input, { ...init, credentials: 'include' });
const initialBusinesses: Business[] = [
  { id: 1, name: 'Tejaswini Electronics', category: 'Business profile', initials: 'TE', color: 'blue' }
];

const formatMoney = (value: number) => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2
}).format(Number.isFinite(value) ? value : 0);

const formatQuoteDate = (value: unknown, fallback: string) => {
  const date = value ? new Date(String(value)) : new Date(fallback);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const normalizeStatus = (value: unknown): Quote['status'] => {
  const status = String(value || 'draft').toLowerCase();
  if (status === 'accepted') return 'Accepted';
  if (status === 'sent' || status === 'awaiting response' || status === 'awaiting_response') return 'Sent';
  if (status === 'expired') return 'Expired';
  return 'Draft';
};


function UserManagement({ currentUserId, onNotice }: { currentUserId: number; onNotice: (message: string, type?: 'success'|'error'|'info') => void }) {
  const [users,setUsers] = useState<any[]>([]);
  const [loading,setLoading] = useState(true);
  const [name,setName] = useState('');
  const [email,setEmail] = useState('');
  const [password,setPassword] = useState('');
  const [role,setRole] = useState<'staff'|'admin'>('staff');
  const load = async () => {
    setLoading(true);
    try { const r=await apiFetch(`${API_BASE}/admin/users`); const d=await r.json(); if(!r.ok) throw new Error(d.error); setUsers(d); }
    catch(e){onNotice(e instanceof Error?e.message:'Could not load users.','error');}
    finally{setLoading(false);}
  };
  useEffect(()=>{load();},[]);
  const create = async (e:FormEvent) => {
    e.preventDefault();
    try {
      const r=await apiFetch(`${API_BASE}/admin/users`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,email,password,role})});
      const d=await r.json(); if(!r.ok) throw new Error(d.error);
      setName('');setEmail('');setPassword('');setRole('staff');onNotice('User account created.','success');load();
    } catch(e){onNotice(e instanceof Error?e.message:'Could not create user.','error');}
  };
  const update = async (id:number,patch:any) => {
    try {const r=await apiFetch(`${API_BASE}/admin/users/${id}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(patch)});const d=await r.json();if(!r.ok)throw new Error(d.error);onNotice('User account updated.','success');load();}
    catch(e){onNotice(e instanceof Error?e.message:'Could not update user.','error');}
  };
  const resetUserPassword = async (id:number) => {
    const temporaryPassword = window.prompt('Enter a temporary password (at least 12 characters).');
    if (temporaryPassword === null) return;
    if (temporaryPassword.length < 12) { onNotice('Password must contain at least 12 characters.','error'); return; }
    try {
      const r=await apiFetch(`${API_BASE}/admin/users/${id}/reset-password`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:temporaryPassword})});
      const d=await r.json(); if(!r.ok) throw new Error(d.error);
      onNotice('Password reset. The user must sign in again with the new password.','success');
    } catch(e){onNotice(e instanceof Error?e.message:'Could not reset password.','error');}
  };
  return <div className="settings-workspace">
    <section className="surface-card settings-card">
      <div className="settings-card-heading"><span className="settings-icon"><Users size={20}/></span><div><h2>Create a user</h2><p>Add staff or another administrator. Temporary passwords must be at least 12 characters.</p></div></div>
      <form onSubmit={create} className="user-create-form" style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(190px,1fr))",gap:14,alignItems:"end"}}>
        <label className="login-label">Full name<input className="form-input" style={{padding:"10px 12px",border:"1px solid var(--border, #dbe3ea)",borderRadius:8,background:"var(--surface, white)",color:"inherit",width:"100%"}} required value={name} onChange={e=>setName(e.target.value)} /></label>
        <label className="login-label">Email address<input className="form-input" style={{padding:"10px 12px",border:"1px solid var(--border, #dbe3ea)",borderRadius:8,background:"var(--surface, white)",color:"inherit",width:"100%"}} required type="email" value={email} onChange={e=>setEmail(e.target.value)} /></label>
        <label className="login-label">Temporary password<input className="form-input" style={{padding:"10px 12px",border:"1px solid var(--border, #dbe3ea)",borderRadius:8,background:"var(--surface, white)",color:"inherit",width:"100%"}} required minLength={12} type="password" value={password} onChange={e=>setPassword(e.target.value)} /></label>
        <label className="login-label">Role<select className="form-input" style={{padding:"10px 12px",border:"1px solid var(--border, #dbe3ea)",borderRadius:8,background:"var(--surface, white)",color:"inherit",width:"100%"}} value={role} onChange={e=>setRole(e.target.value as 'staff'|'admin')}><option value="staff">Staff</option><option value="admin">Admin</option></select></label>
        <button className="primary-button" type="submit"><Plus size={16}/> Create account</button>
      </form>
    </section>
    <section className="surface-card settings-card">
      <div className="settings-card-heading"><span className="settings-icon"><ShieldCheck size={20}/></span><div><h2>Team accounts</h2><p>Manage access, roles and account status. Internal account IDs are shown only in this admin view.</p></div></div>
      {loading?<div className="no-results">Loading team accounts…</div>:<div className="quotes-table-wrap"><table className="quotes-table"><thead><tr><th>ID</th><th>USER</th><th>ROLE</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>{users.map(u=><tr key={u.id}><td>{u.id}</td><td><b>{u.name}</b><br/><small>{u.email}</small></td><td><select className="form-input" style={{padding:"10px 12px",border:"1px solid var(--border, #dbe3ea)",borderRadius:8,background:"var(--surface, white)",color:"inherit",width:"100%"}} value={u.role} disabled={u.id===currentUserId} onChange={e=>update(u.id,{role:e.target.value})}><option value="staff">Staff</option><option value="admin">Admin</option></select></td><td>{u.active?'Active':'Deactivated'}</td><td><button className="subtle-link" onClick={()=>resetUserPassword(u.id)}>Reset password</button> <button className="subtle-link" disabled={u.id===currentUserId} onClick={()=>update(u.id,{active:!u.active})}>{u.active?'Deactivate':'Reactivate'}</button></td></tr>)}</tbody></table></div>}
    </section>
  </div>;
}

function App() {
  const [authenticated, setAuthenticated] = useState(false);
  const [authUser, setAuthUser] = useState<{id:number;email:string;name:string;role:'admin'|'staff'} | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [recoveryMode, setRecoveryMode] = useState<'login'|'forgot'|'reset'>('login');
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [recoveryPassword, setRecoveryPassword] = useState('');
  const [recoveryMessage, setRecoveryMessage] = useState('');
  const [email, setEmail] = useState('admin@example.com');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [loginError, setLoginError] = useState('');
  const [activePage, setActivePageState] = useState('Dashboard');
  const [businesses, setBusinesses] = useState(initialBusinesses);
  const [businessId, setBusinessId] = useState(1);
  const [editingQuoteId, setEditingQuoteId] = useState<number | null>(null);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [customerCount, setCustomerCount] = useState(0);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [customerLoading, setCustomerLoading] = useState(false);
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerQuoteSearch, setCustomerQuoteSearch] = useState('');
  const [customerFromDate, setCustomerFromDate] = useState('');
  const [customerToDate, setCustomerToDate] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerRecord | null>(null);
  const [selectedCustomerQuotes, setSelectedCustomerQuotes] = useState<CustomerQuotation[]>([]);
  const [customerDetailLoading, setCustomerDetailLoading] = useState(false);
  const [downloadingQuoteId, setDownloadingQuoteId] = useState<number | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState('');
  const [dashboardRefresh, setDashboardRefresh] = useState(0);
  const [businessMenu, setBusinessMenu] = useState(false);
  const [profileMenu, setProfileMenu] = useState(false);
  const [search, setSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark' | 'system'>(() => (localStorage.getItem('quoteflow-theme') as 'light' | 'dark' | 'system') || 'light');
  const [showAddBusiness, setShowAddBusiness] = useState(false);
  const [newBusiness, setNewBusiness] = useState('');
  const [notice, setNotice] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);
  const showNotice = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
    if (!message) { setNotice(null); return; }
    setNotice({ message, type });
  };

  const setActivePage = (page: string) => {
    if (page !== activePage) {
      window.history.pushState({ quoteFlow: true, page }, '', `#${encodeURIComponent(page.toLowerCase().replace(/\\s+/g, '-'))}`);
    }
    setActivePageState(page);
  };

  useEffect(() => {
    document.title = 'QuoteFlow | Quotation Workspace';
    if (!window.history.state?.quoteFlow) {
      window.history.replaceState({ quoteFlow: true, page: 'Dashboard' }, '', '#dashboard');
      window.history.pushState({ quoteFlow: true, page: 'Dashboard' }, '', '#dashboard');
    }
    const handlePopState = (event: PopStateEvent) => {
      const page = typeof event.state?.page === 'string' ? event.state.page : 'Dashboard';
      setActivePageState(page);
      setSearchFocused(false);
      showNotice('');
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    localStorage.setItem('quoteflow-theme', theme);
    const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
    document.documentElement.dataset.theme = theme === 'system' ? (prefersDark ? 'dark' : 'light') : theme;
  }, [theme]);

  const activeBusiness = businesses.find(b => b.id === businessId) ?? businesses[0];

  useEffect(() => {
    let cancelled = false;

    const loadWorkspaceData = async () => {
      setDashboardLoading(true);
      setDashboardError('');
      try {
        const [quotationResponse, customerResponse] = await Promise.all([
          apiFetch(`${API_BASE}/quotations`),
          apiFetch(`${API_BASE}/customers`)
        ]);
        if (!quotationResponse.ok) throw new Error('Could not load quotation history.');
        const rows = await quotationResponse.json() as SavedQuotationRow[];
        const customerRows = customerResponse.ok ? await customerResponse.json() as unknown[] : [];

        const details = await Promise.all(rows.map(async row => {
          try {
            const response = await apiFetch(`${API_BASE}/quotations/${row.id}`);
            if (!response.ok) return null;
            return await response.json() as SavedQuotationDetail;
          } catch {
            return null;
          }
        }));

        const mapped: Quote[] = details.filter((item): item is SavedQuotationDetail => Boolean(item)).map(item => {
          const payload = item.payload ?? {};
          const fields = payload.fields ?? {};
          const customer = payload.customer ?? {};
          const quote = payload.quote ?? {};
          const totals = payload.totals ?? {};
          const amountValue = Number(totals.grand ?? fields.grand_total ?? 0) || 0;
          const createdAt = item.created_at || '';
          return {
            id: item.quotation_ref || String(item.id),
            dbId: item.id,
            customer: String(customer.name ?? fields.customer_name ?? 'Customer not specified'),
            business: String(fields.company_name ?? 'Business not specified'),
            date: formatQuoteDate(quote.date ?? fields.quotation_date ?? createdAt, createdAt),
            amount: formatMoney(amountValue),
            amountValue,
            status: normalizeStatus(item.status),
            createdAt
          };
        }).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

        if (cancelled) return;
        setQuotes(mapped);
        setCustomerCount(customerRows.length);
        setCustomers(customerRows as CustomerRecord[]);
        const names = Array.from(new Set(mapped.map(q => q.business).filter(name => name && name !== 'Business not specified')));
        if (names.length) {
          setBusinesses(names.map((name, index) => ({
            id: index + 1, name, category: 'Business from saved quotations',
            initials: name.split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase(),
            color: index % 2 ? 'violet' : 'blue'
          })));
          setBusinessId(current => names.some((_, index) => index + 1 === current) ? current : 1);
        }
      } catch (error) {
        if (!cancelled) setDashboardError(error instanceof Error ? error.message : 'Could not load workspace data.');
      } finally {
        if (!cancelled) setDashboardLoading(false);
      }
    };

    loadWorkspaceData();
    return () => { cancelled = true; };
  }, [authenticated, dashboardRefresh]);

  useEffect(() => {
    const refresh = () => {
      setDashboardRefresh(value => value + 1);
      loadCustomers();
    };
    window.addEventListener('quoteflow:records-updated', refresh);
    return () => window.removeEventListener('quoteflow:records-updated', refresh);
  }, []);

  const visibleQuotes = useMemo(
    () => quotes.filter(q =>
      (businessId === 0 || q.business === activeBusiness?.name) &&
      `${q.id} ${q.customer} ${q.status}`.toLowerCase().includes(search.toLowerCase())
    ),
    [quotes, businessId, activeBusiness, search]
  );

  const globalSearchQuotes = search.trim()
    ? quotes.filter(q => `${q.id} ${q.customer} ${q.business} ${q.status}`.toLowerCase().includes(search.trim().toLowerCase())).slice(0, 6)
    : [];
  const globalSearchCustomers = search.trim()
    ? customers.filter(c => `${c.name} ${c.company || ''} ${c.phone || ''} ${c.email || ''}`.toLowerCase().includes(search.trim().toLowerCase())).slice(0, 5)
    : [];

  const loadCustomers = async () => {
    setCustomerLoading(true);
    try {
      const response = await apiFetch(`${API_BASE}/customers`);
      if (!response.ok) throw new Error('Could not load customers.');
      const rows = await response.json() as CustomerRecord[];
      setCustomers(rows);
      setCustomerCount(rows.length);
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Could not load customers.', 'error');
    } finally {
      setCustomerLoading(false);
    }
  };

  const openCustomer = async (customer: CustomerRecord) => {
    setSelectedCustomer(customer);
    setSelectedCustomerQuotes([]);
    setCustomerQuoteSearch('');
    setCustomerFromDate('');
    setCustomerToDate('');
    setCustomerDetailLoading(true);
    try {
      const response = await apiFetch(`${API_BASE}/customers/${customer.id}`);
      if (!response.ok) throw new Error('Could not load this customer history.');
      const result = await response.json();
      setSelectedCustomer(result.customer as CustomerRecord);
      setSelectedCustomerQuotes(result.quotations as CustomerQuotation[]);
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Could not load customer history.', 'error');
    } finally {
      setCustomerDetailLoading(false);
    }
  };

  const visibleCustomers = customers.filter(customer => {
    const text = `${customer.name} ${customer.company || ''} ${customer.phone || ''} ${customer.email || ''}`.toLowerCase();
    const matchesName = text.includes(customerSearch.toLowerCase());
    const lastDate = customer.last_quotation_date ? new Date(customer.last_quotation_date).toISOString().slice(0, 10) : '';
    const matchesFrom = !customerFromDate || (lastDate && lastDate >= customerFromDate);
    const matchesTo = !customerToDate || (lastDate && lastDate <= customerToDate);
    return matchesName && matchesFrom && matchesTo;
  });

  const visibleCustomerQuotes = selectedCustomerQuotes.filter(row => {
    const customer = row.payload?.customer ?? {};
    const fields = row.payload?.fields ?? {};
    const quoteDate = String(row.payload?.quote?.date ?? fields.quotation_date ?? row.created_at ?? '').slice(0, 10);
    const matchesNumber = row.quotation_ref.toLowerCase().includes(customerQuoteSearch.toLowerCase());
    return matchesNumber && (!customerFromDate || quoteDate >= customerFromDate) && (!customerToDate || quoteDate <= customerToDate);
  }).sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  const editQuotation = (id: number) => {
    setEditingQuoteId(id);
    setActivePage('New quotation');
  };

  const downloadCustomerQuotation = async (row: CustomerQuotation) => {
    setDownloadingQuoteId(row.id);
    try {
      const response = await apiFetch(`${API_BASE}/quotations/${row.id}/pdf`, { method: 'POST' });
      if (!response.ok) {
        let message = 'Could not generate this quotation PDF.';
        try { const result = await response.json(); message = result.error || message; } catch { /* non-JSON response */ }
        throw new Error(message);
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${row.quotation_ref.replaceAll('/', '-')}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showNotice(`Downloaded ${row.quotation_ref}.`, 'success');
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Quotation download failed.', 'error');
    } finally {
      setDownloadingQuoteId(null);
    }
  };

  const awaitingCount = quotes.filter(q => q.status === 'Sent').length;
  const acceptedValue = quotes.filter(q => q.status === 'Accepted').reduce((sum, q) => sum + q.amountValue, 0);
  const totalQuotationValue = quotes.reduce((sum, q) => sum + q.amountValue, 0);
  const acceptedCount = quotes.filter(q => q.status === 'Accepted').length;
  const businessNames = Array.from(new Set(quotes.map(q => q.business).filter(name => name && name !== 'Business not specified')));
  const greeting = new Date().getHours() < 12 ? 'Good morning' : new Date().getHours() < 17 ? 'Good afternoon' : 'Good evening';

  const navGroups = [{
    label: 'MENU',
    items: [
      { name: 'Dashboard', icon: LayoutDashboard },
      { name: 'New quotation', icon: FilePlus2 },
      { name: 'All Quotations', icon: Files },
      { name: 'Customers', icon: Users },
      { name: 'Products', icon: Package },
      { name: 'Account', icon: Settings }, ...(authUser?.role === 'admin' ? [{ name: 'User management', icon: Users }] : [])
    ]
  }];

  async function signIn(e: FormEvent) {
    e.preventDefault();
    if (!email.trim() || !password.trim()) {
      setLoginError('Enter your email address and password to continue.');
      return;
    }
    setAuthBusy(true); setLoginError('');
    try {
      const response = await apiFetch(`${API_BASE}/auth/login`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, remember })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Sign-in failed.');
      setAuthUser(data.user); setAuthenticated(true); setPassword('');
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : 'Could not sign in.');
    } finally { setAuthBusy(false); }
  }

  async function requestPasswordReset(e: FormEvent) {
    e.preventDefault(); setAuthBusy(true); setRecoveryMessage(''); setLoginError('');
    try {
      const response = await apiFetch(`${API_BASE}/auth/forgot-password`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: recoveryEmail })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not send reset email.');
      setRecoveryMessage(data.message);
    } catch (error) { setLoginError(error instanceof Error ? error.message : 'Could not send reset email.'); }
    finally { setAuthBusy(false); }
  }

  async function submitNewPassword(e: FormEvent) {
    e.preventDefault(); setAuthBusy(true); setRecoveryMessage(''); setLoginError('');
    const token = new URLSearchParams(window.location.search).get('reset') || '';
    try {
      const response = await apiFetch(`${API_BASE}/auth/reset-password`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password: recoveryPassword })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not reset password.');
      setRecoveryMessage(data.message); setRecoveryMode('login'); setRecoveryPassword('');
      window.history.replaceState({}, '', window.location.pathname);
    } catch (error) { setLoginError(error instanceof Error ? error.message : 'Could not reset password.'); }
    finally { setAuthBusy(false); }
  }

  async function signOut() {
    await apiFetch(`${API_BASE}/auth/logout`, { method: 'POST' }).catch(() => {});
    setAuthenticated(false); setAuthUser(null); setActivePageState('Dashboard');
  }

  function addBusiness(e: FormEvent) {
    e.preventDefault();
    const name = newBusiness.trim();
    if (!name) return;

    const initials = name.split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase();
    const business = {
      id: Date.now(),
      name,
      category: 'New business · Complete profile setup',
      initials,
      color: 'green'
    };

    setBusinesses(old => [...old, business]);
    setBusinessId(business.id);
    setNewBusiness('');
    setShowAddBusiness(false);
    setActivePage('Account');
    showNotice(`${name} has been added. Complete its business profile and upload a quotation template.`);
  }

  if (!authenticated) {
    return (
      <div className="login-screen">
        <style>{`
          .login-art .quoteflow-login-static-brand {
            display:flex; align-items:center; gap:12px; width:max-content;
            margin-top:18px; margin-bottom:28px; color:#173653; font-size:28px;
            font-weight:750; letter-spacing:-1.1px;
          }
          .quoteflow-login-static-brand img { width:48px; height:48px; object-fit:contain; display:block; }
          .quoteflow-login-static-brand > span > span { color:#398fca; }
          .login-panel .login-mobile-brand { display:none !important; align-items:center; gap:10px; }
          .login-mobile-brand img { width:36px; height:36px; object-fit:contain; display:block; }
          .quoteflow-static-icon { display:block; width:36px; height:36px; flex:0 0 auto; object-fit:contain; }
          .sidebar .sidebar-brand { display:flex; align-items:center; gap:10px; }
          @media(max-width:760px) {
            .login-panel .login-mobile-brand { display:flex !important; }
            .login-art .quoteflow-login-static-brand { display:none; }
          }
        `}</style>
        <div className="login-art">
          <div className="login-brand quoteflow-login-static-brand" aria-label="QuoteFlow">
            <img src="/quoteflow-mark.svg" alt="" />
            <span>Quote<span>Flow</span></span>
          </div>
          <div className="art-copy">
            <div className="eyebrow-light">QUOTATIONS, SIMPLIFIED</div>
            <h1>One workspace.<br /><em>Every business.</em></h1>
            <p>Create professional quotations using your own business details and existing templates. Keep customers, products and documents organised in one place.</p>
            <div className="art-points">
              <div><span><Check size={14} /></span> Multiple businesses, one account</div>
              <div><span><Check size={14} /></span> Your templates, your branding</div>
              <div><span><Check size={14} /></span> Clear quotation history</div>
            </div>
          </div>
          <div className="art-footer"><span>© 2026 Quoteflow</span><span>Built for growing businesses</span></div>
        </div>

        <div className="login-panel">
          <div className="login-mobile-brand">
            <img src="/quoteflow-mark.svg" alt="" />
            <b>Quote<span>Flow</span></b>
          </div>
          {recoveryMode === 'forgot' ? (
            <form className="login-card" onSubmit={requestPasswordReset}>
              <div className="welcome-icon"><LockKeyhole size={22} /></div>
              <div className="eyebrow">ACCOUNT RECOVERY</div><h2>Forgot your password?</h2>
              <p className="login-subtitle">Enter your account email and we'll send a secure reset link.</p>
              <label className="login-label">Email address<div className="login-input"><Users size={17}/><input type="email" required value={recoveryEmail} onChange={e=>setRecoveryEmail(e.target.value)} placeholder="you@company.com"/></div></label>
              {loginError && <div className="login-error">{loginError}</div>}
              {recoveryMessage && <div className="login-security">{recoveryMessage}</div>}
              <button className="sign-in-button" type="submit" disabled={authBusy}>{authBusy ? 'Sending…' : 'Send reset link'} <span>→</span></button>
              <div className="login-bottom"><button type="button" className="link-button" onClick={()=>{setRecoveryMode('login');setLoginError('');setRecoveryMessage('');}}>Back to sign in</button></div>
            </form>
          ) : recoveryMode === 'reset' ? (
            <form className="login-card" onSubmit={submitNewPassword}>
              <div className="welcome-icon"><LockKeyhole size={22} /></div>
              <div className="eyebrow">SECURE ACCOUNT</div><h2>Set a new password</h2>
              <p className="login-subtitle">Choose a strong password with at least 12 characters.</p>
              <label className="login-label">New password<div className="login-input"><LockKeyhole size={17}/><input type="password" minLength={12} required value={recoveryPassword} onChange={e=>setRecoveryPassword(e.target.value)} autoComplete="new-password"/></div></label>
              {loginError && <div className="login-error">{loginError}</div>}
              {recoveryMessage && <div className="login-security">{recoveryMessage}</div>}
              <button className="sign-in-button" type="submit" disabled={authBusy}>{authBusy ? 'Updating…' : 'Update password'} <span>→</span></button>
            </form>
          ) : (
          <form className="login-card" onSubmit={signIn}>
            <div className="welcome-icon"><ShieldCheck size={22} /></div>
            <div className="eyebrow">WELCOME BACK</div><h2>Sign in to your account</h2>
            <p className="login-subtitle">Enter your details to access your quotation workspace.</p>
            <label className="login-label">Email address<div className="login-input"><Users size={17}/><input id="login-email" name="email" type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@company.com" autoComplete="username"/></div></label>
            <label className="login-label">Password<div className="login-input"><LockKeyhole size={17}/><input id="login-password" name="password" type={showPassword?'text':'password'} required value={password} onChange={e=>setPassword(e.target.value)} placeholder="Enter your password" autoComplete="current-password"/><button type="button" className="show-password" onClick={()=>setShowPassword(v=>!v)}>{showPassword?'Hide':'Show'}</button></div></label>
            <div className="login-options"><label className="remember"><input type="checkbox" checked={remember} onChange={e=>setRemember(e.target.checked)}/> Remember me</label><button type="button" className="link-button" onClick={()=>{setRecoveryEmail(email);setRecoveryMode('forgot');setLoginError('');setRecoveryMessage('');}}>Forgot password?</button></div>
            {loginError && <div className="login-error">{loginError}</div>}
            <button className="sign-in-button" type="submit" disabled={authBusy}>{authBusy?'Signing in…':'Sign in'} <span>→</span></button>
            <div className="login-security"><LockKeyhole size={13}/> Secure server-side sign-in</div>
            <div className="login-bottom">Don't have an account? <button type="button" className="link-button" onClick={()=>setLoginError('Contact your administrator to request an account.')}>Contact your administrator</button></div>
          </form>
          )}
          <div className="login-legal">By continuing, you agree to the Terms of Service and Privacy Policy.</div>
        </div>
      </div>
    );
  }

  return (
<div className="app-shell">
<style>{`

        .app-shell .global-search-wrap{position:relative;min-width:260px}
        .app-shell .global-search-wrap .global-search{width:100%}
        .app-shell .global-search-results{position:absolute;z-index:1000;top:calc(100% + 9px);left:0;right:0;max-height:390px;overflow:auto;background:var(--surface,#fff);border:1px solid var(--border,#e2e8f0);border-radius:12px;box-shadow:0 18px 45px rgba(20,40,70,.16);padding:8px}
        .app-shell .search-result-label{padding:9px 9px 5px;font-size:10px;font-weight:800;letter-spacing:.8px;color:var(--muted,#7b8ba0)}
        .app-shell .global-search-result{display:flex;width:100%;align-items:center;gap:10px;padding:10px;border:0;border-radius:8px;background:transparent;color:var(--text,#20364f);text-align:left;cursor:pointer}
        .app-shell .global-search-result:hover{background:var(--soft,#f2f6fb)}
        .app-shell .global-search-result>span:nth-child(2){display:grid;gap:3px;min-width:0;flex:1}
        .app-shell .global-search-result b{font-size:12px}.app-shell .global-search-result small{font-size:11px;color:var(--muted,#718198)}
        .app-shell .search-result-arrow{color:var(--muted,#718198)}
        .app-shell .global-search-empty{padding:20px 12px;text-align:center;color:var(--muted,#718198);font-size:12px}
        .app-shell .search-clear{display:grid;place-items:center;color:var(--muted,#718198)}
        .app-shell .settings-workspace{display:grid;gap:18px;max-width:1000px}
        .app-shell .product-catalogue{display:grid;gap:14px}
        .app-shell .catalogue-toolbar{display:flex;justify-content:space-between;gap:12px;align-items:center}
        .app-shell .catalogue-search{display:flex;align-items:center;gap:9px;max-width:460px;flex:1;padding:0 12px;border:1px solid var(--border,#dce5ef);border-radius:9px;background:var(--surface,#fff);color:var(--muted,#718198)}
        .app-shell .catalogue-search input{width:100%;border:0!important;outline:0;padding:12px 0;background:transparent!important;color:var(--text,#233b55)}
        .app-shell .catalogue-context{display:flex;align-items:center;gap:7px;color:var(--muted,#718198);font-size:12px}
        .app-shell .catalogue-card{padding:20px}
        .app-shell .catalogue-actions{display:flex;gap:6px;flex-wrap:wrap}
        .app-shell .catalogue-form{max-width:620px;width:min(620px,calc(100vw - 28px))}
        .app-shell .catalogue-form-grid{display:grid;grid-template-columns:1fr 1fr;gap:0 12px}
        @media(max-width:600px){.app-shell .catalogue-toolbar{align-items:stretch;flex-direction:column}.app-shell .catalogue-form-grid{grid-template-columns:1fr}}
        .app-shell .settings-card{padding:22px}
        .app-shell .settings-card-heading{display:flex;align-items:center;gap:13px;padding-bottom:18px;border-bottom:1px solid var(--border,#e8eef5)}
        .app-shell .settings-icon{width:42px;height:42px;display:grid;place-items:center;border-radius:12px;background:var(--soft-blue,#edf5fc);color:#346d9e}
        .app-shell .settings-card-heading h2{margin:0 0 4px;font-size:16px;color:var(--text,#1e3854)}
        .app-shell .settings-card-heading p{margin:0;color:var(--muted,#718198);font-size:12px}
        .app-shell .settings-row{display:flex;align-items:center;justify-content:space-between;gap:18px;padding:17px 2px 2px}
        .app-shell .settings-row>div:first-child{display:grid;gap:5px}
        .app-shell .settings-row b{font-size:13px;color:var(--text,#233b55)}
        .app-shell .settings-row small{font-size:11px;color:var(--muted,#718198)}
        .app-shell .settings-row strong{font-size:12px;color:var(--text,#233b55)}
        .app-shell .theme-options{display:flex;gap:10px;flex-wrap:wrap}
        .app-shell .theme-option{display:grid;justify-items:center;gap:7px;padding:8px;border:1px solid var(--border,#dce5ef);border-radius:10px;background:var(--surface,#fff);color:var(--text,#233b55);cursor:pointer;min-width:78px}
        .app-shell .theme-option.selected{border:2px solid #3986c8;padding:7px;background:var(--soft-blue,#f0f7ff)}
        .app-shell .theme-option b{font-size:11px}
        .app-shell .theme-preview{width:52px;height:34px;border:1px solid #cbd5e1;border-radius:5px;display:block;position:relative;overflow:hidden}
        .app-shell .theme-preview:before{content:'';position:absolute;left:0;top:0;bottom:0;width:13px;background:#dbeafe}
        .app-shell .theme-preview i{position:absolute;left:18px;right:5px;top:7px;height:5px;border-radius:3px;background:#94a3b8;box-shadow:0 9px 0 #cbd5e1}
        .app-shell .light-preview{background:#fff}.app-shell .dark-preview{background:#182638;border-color:#42546a}.app-shell .dark-preview:before{background:#263c54}.app-shell .dark-preview i{background:#93a9c1;box-shadow:0 9px 0 #53677f}
        .app-shell .system-preview{background:linear-gradient(90deg,#fff 50%,#182638 50%)}
        .app-shell .system-preview:before{background:linear-gradient(90deg,#dbeafe 50%,#263c54 50%)}
        .app-shell .settings-status{font-size:11px;font-weight:700;color:#16804a;background:#eaf8ef;padding:7px 10px;border-radius:20px}
        @media(max-width:700px){.app-shell .settings-row{align-items:flex-start;flex-direction:column}.app-shell .global-search-wrap{min-width:0;width:min(58vw,280px)}}
        html[data-theme="dark"] .app-shell{--surface:#172638;--border:#30445b;--text:#e6eef8;--muted:#9aacc1;--soft:#21354b;--soft-blue:#203d59;background:#0e1b2a;color:#e6eef8}
        html[data-theme="dark"] body{background:#0e1b2a;color:#e6eef8}
        html[data-theme="dark"] .app-shell .sidebar,html[data-theme="dark"] .app-shell .top-header,html[data-theme="dark"] .app-shell .surface-card,html[data-theme="dark"] .app-shell .metric-card,html[data-theme="dark"] .app-shell .business-dropdown,html[data-theme="dark"] .app-shell .profile-menu{background:#172638!important;border-color:#30445b!important;color:#e6eef8}
        html[data-theme="dark"] .app-shell .main-area,html[data-theme="dark"] .app-shell .page-content{background:#0e1b2a!important}
        html[data-theme="dark"] .app-shell h1,html[data-theme="dark"] .app-shell h2,html[data-theme="dark"] .app-shell h3,html[data-theme="dark"] .app-shell b,html[data-theme="dark"] .app-shell strong,html[data-theme="dark"] .app-shell .nav-item,html[data-theme="dark"] .app-shell .breadcrumb{color:#e6eef8}
        html[data-theme="dark"] .app-shell p,html[data-theme="dark"] .app-shell small,html[data-theme="dark"] .app-shell .eyebrow,html[data-theme="dark"] .app-shell .nav-label{color:#9aacc1}
        html[data-theme="dark"] .app-shell input,html[data-theme="dark"] .app-shell textarea,html[data-theme="dark"] .app-shell select{background:#102033!important;color:#e6eef8!important;border-color:#3a5069!important}
        html[data-theme="dark"] .app-shell .quotes-table th{background:#1d3045;color:#a9bdd2}
        html[data-theme="dark"] .app-shell .quotes-table td{color:#d2deeb;border-color:#30445b}
        html[data-theme="dark"] .app-shell .customer-list-item,html[data-theme="dark"] .app-shell .customer-info-cell,html[data-theme="dark"] .app-shell .quick-action,html[data-theme="dark"] .app-shell .business-list-item,html[data-theme="dark"] .app-shell .theme-option{background:#1b2d42!important;color:#e6eef8;border-color:#30445b}
        html[data-theme="dark"] .app-shell .status-badge{filter:brightness(.85)}
        html[data-theme="dark"] .app-shell .secondary-button,html[data-theme="dark"] .app-shell .customer-download-button{background:#20364e;color:#c9e2fa;border-color:#3a5876}
        html[data-theme="dark"] .app-shell .global-search-results{background:#172638;border-color:#30445b}
        html[data-theme="dark"] .app-shell .global-search-result{color:#e6eef8}
        html[data-theme="dark"] .app-shell .settings-status{background:#153b2c;color:#8de2b0}

        .app-shell .notice-banner { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 12px 16px; border: 1px solid #d9e2ec; border-radius: 9px; background: #f8fafc; color: #475569; font-size: 13.5px; font-weight: 600; line-height: 1.45; }
        .app-shell .notice-banner.success { background: #ecfdf3; border-color: #a7f3c0; color: #166534; }
        .app-shell .notice-banner.error { background: #fef2f2; border-color: #fecaca; color: #b91c1c; }
        .app-shell .notice-banner.info { background: #eff6ff; border-color: #bfdbfe; color: #1d4ed8; }
        .app-shell .notice-banner button { flex: 0 0 auto; display: inline-flex; align-items: center; justify-content: center; color: currentColor; opacity: .8; }
        .app-shell .notice-banner button:hover { opacity: 1; }
        .app-shell { font-size: 15px; }
        .app-shell .side-nav .nav-item { font-size: 14px; font-weight: 600; }
        .app-shell .business-switch-copy b, .app-shell .header-profile b, .app-shell .account-row b { font-size: 13.5px; font-weight: 700; }
        .app-shell .dashboard-heading h1, .app-shell .module-page .dashboard-heading h1 { font-size: clamp(27px, 2.2vw, 32px); font-weight: 750; letter-spacing: -0.8px; }
        .app-shell .dashboard-heading p, .app-shell .surface-heading p, .app-shell .welcome-strip p { font-size: 13.5px; line-height: 1.55; font-weight: 500; }
        .app-shell .metric-top > span:first-child { font-size: 13px; font-weight: 650; color: #53657b; }
        .app-shell .metric-value { font-size: 30px; font-weight: 800; letter-spacing: -0.7px; color: #172f4b; }
        .app-shell .metric-foot, .app-shell .metric-bottom-note { font-size: 12px; font-weight: 550; }
        .app-shell .surface-heading h2 { font-size: 17px; font-weight: 750; color: #183451; }
        .app-shell .quotes-table th { font-size: 11px; font-weight: 800; letter-spacing: .45px; }
        .app-shell .quotes-table td { font-size: 13px; font-weight: 550; color: #42556d; }
        .app-shell .quotes-table td b, .app-shell .quotes-table .quote-ref { font-weight: 750; }
        .app-shell .quick-action b, .app-shell .business-list-item b, .app-shell .activity-item b { font-size: 13.5px; font-weight: 750; }
        .app-shell .quick-action small, .app-shell .business-list-item small, .app-shell .activity-item p, .app-shell .activity-item small { font-size: 12px; font-weight: 500; line-height: 1.5; }
        .app-shell .eyebrow, .app-shell .nav-label { font-weight: 800; letter-spacing: 1.15px; }
        .app-shell .primary-button, .app-shell .secondary-button { font-size: 13px; font-weight: 750; }
        /* Complete dark-theme component coverage; presentation only. */
        html[data-theme="dark"] .app-shell .business-switch,
        html[data-theme="dark"] .app-shell .nav-item,
        html[data-theme="dark"] .app-shell .help-box,
        html[data-theme="dark"] .app-shell .account-row,
        html[data-theme="dark"] .app-shell .global-search,
        html[data-theme="dark"] .app-shell .catalogue-search,
        html[data-theme="dark"] .app-shell .notice-banner,
        html[data-theme="dark"] .app-shell .placeholder-module,
        html[data-theme="dark"] .app-shell .customer-empty,
        html[data-theme="dark"] .app-shell .no-results {
          background: #172638 !important; color: #e6eef8 !important; border-color: #30445b !important;
        }
        html[data-theme="dark"] .app-shell .nav-item.selected,
        html[data-theme="dark"] .app-shell .nav-item:hover,
        html[data-theme="dark"] .app-shell .business-dropdown button:hover,
        html[data-theme="dark"] .app-shell .profile-menu button:hover {
          background: #29435e !important; color: #f3f7fc !important;
        }
        html[data-theme="dark"] .app-shell .business-switch-copy b,
        html[data-theme="dark"] .app-shell .business-switch-copy small,
        html[data-theme="dark"] .app-shell .business-switch > svg,
        html[data-theme="dark"] .app-shell .nav-item span,
        html[data-theme="dark"] .app-shell .nav-item svg,
        html[data-theme="dark"] .app-shell .account-row svg,
        html[data-theme="dark"] .app-shell .help-box b,
        html[data-theme="dark"] .app-shell .help-box button,
        html[data-theme="dark"] .app-shell .profile-menu button,
        html[data-theme="dark"] .app-shell .business-dropdown button,
        html[data-theme="dark"] .app-shell .global-search,
        html[data-theme="dark"] .app-shell .global-search input,
        html[data-theme="dark"] .app-shell .global-search input::placeholder {
          color: #e6eef8 !important;
        }
        html[data-theme="dark"] .app-shell .help-box p,
        html[data-theme="dark"] .app-shell .account-row small,
        html[data-theme="dark"] .app-shell .business-dropdown small,
        html[data-theme="dark"] .app-shell .global-search kbd,
        html[data-theme="dark"] .app-shell .global-search-wrap .search-clear {
          color: #9aacc1 !important;
        }
        html[data-theme="dark"] .app-shell .global-search input {
          background: transparent !important; border: 0 !important; box-shadow: none !important;
        }
        html[data-theme="dark"] .app-shell .global-search input::placeholder { opacity: .8; }
        html[data-theme="dark"] .app-shell .business-switch,
        html[data-theme="dark"] .app-shell .help-box,
        html[data-theme="dark"] .app-shell .global-search,
        html[data-theme="dark"] .app-shell .catalogue-search { box-shadow: none !important; }
        html[data-theme="dark"] .app-shell .metric-top > span:first-child,
        html[data-theme="dark"] .app-shell .metric-value,
        html[data-theme="dark"] .app-shell .surface-heading h2,
        html[data-theme="dark"] .app-shell .settings-card-heading h2,
        html[data-theme="dark"] .app-shell .settings-row b,
        html[data-theme="dark"] .app-shell .settings-row strong { color: #e6eef8 !important; }
        html[data-theme="dark"] .app-shell .metric-foot,
        html[data-theme="dark"] .app-shell .metric-bottom-note,
        html[data-theme="dark"] .app-shell .settings-row small,
        html[data-theme="dark"] .app-shell .catalogue-context { color: #9aacc1 !important; }
        html[data-theme="dark"] .app-shell .dropdown-divider { border-color: #30445b !important; }
        html[data-theme="dark"] .app-shell .notice-banner.success { background: #123b2c !important; color: #9ce8b8 !important; border-color: #236448 !important; }
        html[data-theme="dark"] .app-shell .notice-banner.error { background: #421f28 !important; color: #ffc1c8 !important; border-color: #743642 !important; }
        html[data-theme="dark"] .app-shell .notice-banner.info { background: #193653 !important; color: #b9dcff !important; border-color: #315b80 !important; }
        html[data-theme="dark"] .app-shell .theme-option.selected { background: #203d59 !important; }
      `}</style>
      <aside className="sidebar">
        <div className="sidebar-brand">
          <img className="quoteflow-static-icon" src="/quoteflow-mark.svg" alt="" style={{ width: 36, height: 36, minWidth: 36, maxWidth: 36, minHeight: 36, maxHeight: 36, display: "block", flex: "0 0 36px", objectFit: "contain" }} />
          <div><b>Quote<span>Flow</span></b><small>QUOTATION WORKSPACE</small></div>
        </div>

        <div className="business-switch-wrap">
          <button className="business-switch" onClick={() => setBusinessMenu(v => !v)}>
            <div className={`business-avatar ${activeBusiness.color}`}>{activeBusiness.initials}</div>
            <div className="business-switch-copy"><small>ACTIVE BUSINESS</small><b>{activeBusiness.name}</b></div>
            <ChevronDown size={16} />
          </button>
          {businessMenu && <div className="business-dropdown">
            {businesses.map(b => (
              <button key={b.id} onClick={() => { setBusinessId(b.id); setBusinessMenu(false); }}>
                <span className={`business-avatar ${b.color}`}>{b.initials}</span>
                <span><b>{b.name}</b><small>{b.category}</small></span>
                {businessId === b.id && <Check size={15} />}
              </button>
            ))}
            <div className="dropdown-divider" />
            <button className="add-business-option" onClick={() => { setShowAddBusiness(true); setBusinessMenu(false); }}><Plus size={15} /> Add a business</button>
          </div>}
        </div>

        <nav className="side-nav">
          {navGroups.map(group => (
            <div className="nav-group" key={group.label}>
              <div className="nav-label">{group.label}</div>
              {group.items.map(item => (
                <button key={item.name} className={`nav-item ${activePage === item.name ? 'selected' : ''}`} onClick={() => { setActivePage(item.name); showNotice(''); if (item.name === 'Dashboard') setDashboardRefresh(value => value + 1); if (item.name === 'Customers') { setSelectedCustomer(null); loadCustomers(); } }}>
                  <item.icon size={18} /><span>{item.name}</span>
                  {item.name === 'All Quotations' && <small>{quotes.length}</small>}
                </button>
              ))}
            </div>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="help-box">
            <div className="help-box-icon"><CircleHelp size={17} /></div>
            <b>Need a hand?</b>
            <p>Get help creating and managing quotations.</p>
            <button onClick={() => showNotice('Help centre will be available in a future release.')}>Visit help centre <span>↗</span></button>
          </div>
          <button className="account-row" onClick={() => setProfileMenu(v => !v)}>
            <div className="user-avatar">DG</div>
            <div><b>Workspace Admin</b><small>Administrator</small></div>
            <ChevronDown size={15} />
          </button>
          {profileMenu && <div className="profile-menu">
            <button onClick={() => { setActivePage('Settings'); setProfileMenu(false); }}><Settings size={15} /> Account settings</button>
            <button onClick={() => { signOut(); setPassword(''); setProfileMenu(false); }}><LogOut size={15} /> Sign out</button>
          </div>}
        </div>
      </aside>

      <main className="main-area">
        <header className="top-header">
          <div className="header-left">
            <button className="mobile-menu" onClick={() => showNotice('Open the navigation from the desktop sidebar on wider screens.')}><Menu size={19} /></button>
            <div className="breadcrumb">Workspace <span>/</span> <b>{activePage}</b></div>
          </div>
          <div className="header-right">
            <div className="global-search-wrap" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null)) setSearchFocused(false);}}>
              <div className="global-search"><Search size={16} /><input value={search} onFocus={()=>setSearchFocused(true)} onChange={e => {setSearch(e.target.value);setSearchFocused(true);}} onKeyDown={e=>{if(e.key==='Escape'){setSearchFocused(false);setSearch('');} if(e.key==='Enter' && globalSearchQuotes[0]){editQuotation(globalSearchQuotes[0].dbId);setSearchFocused(false);}}} placeholder="Search quotations or customers..." /><kbd>⌘ K</kbd>{search && <button className="search-clear" onClick={()=>setSearch('')} aria-label="Clear search"><X size={13}/></button>}</div>
              {searchFocused && search.trim() && <div className="global-search-results">
                {globalSearchQuotes.length===0 && globalSearchCustomers.length===0 ? <div className="global-search-empty">No quotations or customers found.</div> : <>
                  {globalSearchQuotes.length>0 && <><div className="search-result-label">QUOTATIONS</div>{globalSearchQuotes.map(q=><button key={`q-${q.dbId}`} className="global-search-result" onClick={()=>{editQuotation(q.dbId);setSearchFocused(false);}}><FileText size={16}/><span><b>{q.id}</b><small>{q.customer} · {q.amount} · {q.status}</small></span><span className="search-result-arrow">↗</span></button>)}</>}
                  {globalSearchCustomers.length>0 && <><div className="search-result-label">CUSTOMERS</div>{globalSearchCustomers.map(c=><button key={`c-${c.id}`} className="global-search-result" onClick={()=>{setActivePage('Customers');openCustomer(c);setSearchFocused(false);}}><Users size={16}/><span><b>{c.name}</b><small>{c.company || c.phone || c.email || 'Customer record'}</small></span><span className="search-result-arrow">↗</span></button>)}</>}
                </>}
              </div>}
            </div>
            <button className="header-icon" onClick={() => showNotice('You are all caught up. No new notifications.')}><Bell size={18} /><i /></button>
            <div className="header-divider" />
            <button className="header-profile" onClick={() => setProfileMenu(v => !v)}>
              <div className="user-avatar small">DG</div>
              <span><b>Durga Ganesh</b><small>Workspace Admin</small></span>
              <ChevronDown size={15} />
            </button>
          </div>
        </header>

        <div className="page-content">
          {notice && <div className={`notice-banner ${notice.type}`} role={notice.type === 'error' ? 'alert' : 'status'}><span>{notice.message}</span><button aria-label="Dismiss notification" onClick={() => showNotice('')}><X size={15} /></button></div>}

          {activePage === 'Dashboard' ? <>
            <div className="dashboard-heading">
              <div><div className="eyebrow">OVERVIEW</div><h1>{greeting}, Durga <span>✦</span></h1><p>Your workspace activity, based on saved quotations and customer records.</p></div>
              <button className="primary-button" onClick={() => setActivePage('New quotation')}><Plus size={17} /> Create quotation</button>
            </div>
            {quotes.length === 0 && !dashboardLoading && <div className="welcome-strip"><div className="welcome-strip-icon"><Sparkles size={19} /></div><div><b>Your quotation workspace is ready</b><p>Your dashboard will show real activity as soon as you save your first quotation.</p></div><button onClick={() => setActivePage('New quotation')}>Create your first quotation <span>→</span></button></div>}
            <div className="metric-grid">
              <div className="metric-card"><div className="metric-top"><span>Total quotations</span><span className="metric-icon blue"><Files size={17} /></span></div><div className="metric-value">{dashboardLoading ? '—' : quotes.length}</div><div className="metric-foot neutral">Saved in this workspace</div><div className="metric-bottom-note">All quotation records</div></div>
              <div className="metric-card"><div className="metric-top"><span>Total quotation value</span><span className="metric-icon violet"><Activity size={17} /></span></div><div className="metric-value">{dashboardLoading ? '—' : formatMoney(totalQuotationValue)}</div><div className="metric-foot neutral">All saved quotations</div><div className="metric-bottom-note">Includes drafts and accepted</div></div>
              <div className="metric-card"><div className="metric-top"><span>Awaiting response</span><span className="metric-icon amber"><Clock3 size={17} /></span></div><div className="metric-value">{dashboardLoading ? '—' : awaitingCount}</div><div className="metric-foot neutral">Awaiting customer response</div><div className="metric-bottom-note">Based on quotation status</div></div>
              <div className="metric-card"><div className="metric-top"><span>Accepted value</span><span className="metric-icon green"><Activity size={17} /></span></div><div className="metric-value">{dashboardLoading ? '—' : formatMoney(acceptedValue)}</div><div className="metric-foot neutral">{dashboardLoading ? '—' : acceptedCount} accepted quotations</div><div className="metric-bottom-note">Total accepted value</div></div>
              <div className="metric-card"><div className="metric-top"><span>Customers</span><span className="metric-icon violet"><Users size={17} /></span></div><div className="metric-value">{dashboardLoading ? '—' : customerCount}</div><div className="metric-foot neutral">Saved customer records</div><div className="metric-bottom-note">From your customer directory</div></div>
            </div>
            <div className="dashboard-columns">
              <section className="surface-card recent-card">
                <div className="surface-heading"><div><h2>Recent quotations</h2><p>Latest activity from your businesses</p></div><button className="subtle-link" onClick={() => setActivePage('All Quotations')}>View all <span>→</span></button></div>
                {dashboardError && <div className="no-results">{dashboardError} Make sure the quotation API is running, then refresh the page.</div>}
                <div className="quotes-table-wrap"><table className="quotes-table"><thead><tr><th>QUOTATION</th><th>CUSTOMER</th><th>BUSINESS</th><th>DATE</th><th>AMOUNT</th><th>STATUS</th></tr></thead><tbody>{visibleQuotes.map(q => <tr key={q.id}><td><b className="quote-ref">{q.id}</b></td><td>{q.customer}</td><td><span className="business-name-cell">{q.business}</span></td><td>{q.date}</td><td><b>{q.amount}</b></td><td><span className={`status-badge ${q.status.toLowerCase()}`}>{q.status}</span></td></tr>)}</tbody></table>{dashboardLoading && <div className="no-results">Loading saved quotations…</div>}{!dashboardLoading && !dashboardError && visibleQuotes.length === 0 && <div className="no-results">{quotes.length === 0 ? 'No quotations saved yet. Create your first quotation to see it here.' : 'No matching quotations found.'}</div>}</div>
              </section>
              <section className="surface-card quick-card"><div className="surface-heading"><div><h2>Quick actions</h2><p>Jump into your workflow</p></div></div>
                <button className="quick-action" onClick={() => setActivePage('New quotation')}><span className="quick-icon blue"><FilePlus2 size={18} /></span><span><b>New quotation</b><small>Create a quotation for a customer</small></span><span className="quick-arrow">→</span></button>
                <button className="quick-action" onClick={() => setActivePage('All Quotations')}><span className="quick-icon violet"><Files size={18} /></span><span><b>All Quotations</b><small>View and manage your quotations</small></span><span className="quick-arrow">→</span></button>
                <button className="quick-action" onClick={() => setActivePage('Customers')}><span className="quick-icon green"><Users size={18} /></span><span><b>Customers details</b><small>Manage your customer directory</small></span><span className="quick-arrow">→</span></button>
                <button className="quick-action" onClick={() => setActivePage('Account')}><span className="quick-icon amber"><Settings size={18} /></span><span><b>Account</b><small>Business profiles and templates</small></span><span className="quick-arrow">→</span></button>
              </section>
            </div>
            <div className="bottom-grid">
              <section className="surface-card business-card"><div className="surface-heading"><div><h2>Businesses in your quotations</h2><p>Business names found in saved quotation records</p></div><button className="subtle-link" onClick={() => setActivePage('Account')}>Manage <span>→</span></button></div><div className="business-list">{businessNames.length > 0 ? businesses.filter(b => businessNames.includes(b.name)).map(b => <button key={b.id} className={`business-list-item ${businessId === b.id ? 'current' : ''}`} onClick={() => setBusinessId(b.id)}><span className={`business-avatar ${b.color}`}>{b.initials}</span><span><b>{b.name}</b><small>{quotes.filter(q => q.business === b.name).length} saved quotations</small></span>{businessId === b.id ? <span className="current-label"><Check size={13} /> Selected</span> : <span className="switch-label">Filter ↗</span>}</button>) : <div className="no-results">{dashboardLoading ? 'Loading business records…' : 'Business names will appear here when you save quotations.'}</div>}</div></section>
              <section className="surface-card activity-card"><div className="surface-heading"><div><h2>Recent activity</h2><p>Latest saved quotation records</p></div></div>{quotes.slice(0, 3).map((q, index) => <div className="activity-item" key={`${q.id}-${index}`}><span className={`activity-dot ${q.status === 'Accepted' ? 'green-dot' : q.status === 'Sent' ? 'blue-dot' : 'violet-dot'}`} /><div><b>{q.status === 'Accepted' ? 'Quotation accepted' : q.status === 'Sent' ? 'Quotation sent' : q.status === 'Expired' ? 'Quotation expired' : 'Quotation saved'}</b><p>{q.id} · {q.customer}</p><small>{formatQuoteDate(q.createdAt, q.createdAt)}</small></div></div>)}{!dashboardLoading && quotes.length === 0 && <div className="no-results">No activity yet. Saved quotations will appear here.</div>}</section>
            </div>
            <div className="dashboard-disclaimer">{dashboardLoading ? 'Loading live workspace records…' : dashboardError ? 'Live workspace data could not be loaded.' : 'Dashboard figures are calculated from your saved quotation and customer records.'}</div>
          </> : <section className="module-page">
            <div className="dashboard-heading"><div><div className="eyebrow">WORKSPACE / {activePage.toUpperCase()}</div><h1>{activePage}</h1><p>{activePage === 'Account' ? 'Manage business profiles, branding and quotation templates.' : activePage === 'All Quotations' ? 'Search, review and manage quotations across your workspace.' : activePage === 'Customers' ? 'Keep customer contact and billing details organised.' : activePage === 'Products' ? 'Manage products and default prices for this business only.' : activePage === 'User management' ? 'Create accounts and control administrator and staff access.' : 'Create and manage quotations in your workspace.'}</p></div>{activePage === 'Account' && <button className="primary-button" onClick={() => setShowAddBusiness(true)}><Plus size={17} /> Add business</button>}</div>
            {activePage === 'User management' && authUser?.role === 'admin' ? <UserManagement currentUserId={authUser.id} onNotice={showNotice} /> : activePage === 'Products' ? <ProductCatalogue businessName={activeBusiness?.name || 'Default business'} onNotice={showNotice} /> : activePage === 'Settings' ? <div className="settings-workspace">
              <section className="surface-card settings-card">
                <div className="settings-card-heading"><span className="settings-icon"><Settings size={20}/></span><div><h2>Appearance</h2><p>Choose how QuoteFlow looks on this device.</p></div></div>
                <div className="settings-row"><div><b>Theme</b><small>Choose light, dark or follow your device preference.</small></div>
                  <div className="theme-options">
                    <button className={`theme-option ${theme==='light'?'selected':''}`} onClick={()=>setTheme('light')}><span className="theme-preview light-preview"><i/></span><b>Light</b></button>
                    <button className={`theme-option ${theme==='dark'?'selected':''}`} onClick={()=>setTheme('dark')}><span className="theme-preview dark-preview"><i/></span><b>Dark</b></button>
                    <button className={`theme-option ${theme==='system'?'selected':''}`} onClick={()=>setTheme('system')}><span className="theme-preview system-preview"><i/></span><b>System</b></button>
                  </div>
                </div>
              </section>
              <section className="surface-card settings-card">
                <div className="settings-card-heading"><span className="settings-icon"><Building2 size={20}/></span><div><h2>Workspace</h2><p>General information about this quotation workspace.</p></div></div>
                <div className="settings-row"><div><b>Application name</b><small>The product name shown in the browser and workspace.</small></div><strong>QuoteFlow</strong></div>
                <div className="settings-row"><div><b>Active business</b><small>Your currently selected business profile.</small></div><strong>{activeBusiness?.name || 'No business selected'}</strong></div>
              </section>
              <section className="surface-card settings-card">
                <div className="settings-card-heading"><span className="settings-icon"><ShieldCheck size={20}/></span><div><h2>Data & privacy</h2><p>Your quotation records remain in your local workspace database.</p></div></div>
                <div className="settings-row"><div><b>Quotation storage</b><small>Saved quotations and customer records are managed by your local QuoteFlow server.</small></div><span className="settings-status">Connected to local API</span></div>
              </section>
            </div> : activePage === 'Account' ? <div className="account-layout">
              <div className="business-management-grid">{businesses.map(b => <div className="surface-card business-management-card" key={b.id}><div className="business-card-top"><span className={`business-avatar large ${b.color}`}>{b.initials}</span><span className="status-badge accepted">Active</span></div><h3>{b.name}</h3><p>{b.category}</p><div className="business-setup-progress"><span>Profile setup</span><b>{b.id === 1 ? '60%' : '25%'}</b><div><i style={{ width: b.id === 1 ? '60%' : '25%' }} /></div></div><button className="secondary-button" onClick={() => { setBusinessId(b.id); showNotice(`Selected ${b.name}. Business profile editor will be added next.`); }}>Manage business <span>→</span></button></div>)}<button className="add-business-card" onClick={() => setShowAddBusiness(true)}><span><Plus size={21} /></span><b>Add another business</b><small>Set up a separate business profile</small></button></div>
              <div className="surface-card account-template-row"><div><span className="quick-icon blue"><FileText size={18} /></span></div><div><b>Quotation templates</b><p>Upload DOCX or PDF templates and configure their fields for each business.</p></div><label className="secondary-button upload-template-button">Upload template<input type="file" accept=".docx,.pdf" onChange={e => showNotice(e.target.files?.[0] ? `${e.target.files[0].name} selected. Template configuration will be connected next.` : '')} /></label></div>
            </div> : activePage === 'All Quotations' ? <div className="surface-card recent-card"><div className="surface-heading"><div><h2>All quotations</h2><p>Quotations for {activeBusiness.name}</p></div><button className="primary-button" onClick={() => setActivePage('New quotation')}><Plus size={16} /> New quotation</button></div><div className="quotes-table-wrap"><table className="quotes-table"><thead><tr><th>QUOTATION</th><th>CUSTOMER</th><th>BUSINESS</th><th>DATE</th><th>AMOUNT</th><th>STATUS</th><th>ACTION</th></tr></thead><tbody>{visibleQuotes.map(q => <tr key={q.id}><td><b className="quote-ref">{q.id}</b></td><td>{q.customer}</td><td>{q.business}</td><td>{q.date}</td><td><b>{q.amount}</b></td><td><span className={`status-badge ${q.status.toLowerCase()}`}>{q.status}</span></td><td><button className="customer-download-button" onClick={() => editQuotation(q.dbId)}><FileText size={13}/> Edit</button></td></tr>)}</tbody></table>{visibleQuotes.length === 0 && <div className="no-results">No matching quotations found.</div>}</div></div> : activePage === 'Customers' ? <div className="customer-workspace">
              <style>{`
                .customer-workspace{display:grid;gap:18px}
                .customer-filters{display:grid;grid-template-columns:minmax(220px,1.5fr) repeat(2,minmax(150px,1fr));gap:12px;padding:18px}
                .customer-filters label,.customer-history-filters label{display:grid;gap:6px;color:#53657b;font-size:12px;font-weight:700}
                .customer-filters input,.customer-history-filters input{width:100%;min-height:40px;border:1px solid #dce5ef;border-radius:8px;padding:8px 11px;color:#233b55;background:#fff;font:inherit}
                .customer-grid{display:grid;grid-template-columns:minmax(290px,.85fr) minmax(420px,1.5fr);gap:18px;align-items:start}
                .customer-list{display:grid;gap:8px;padding:12px}.customer-list-item{cursor:pointer;transition:border-color .15s,background .15s}.customer-list-item:hover{border-color:#a9cbed;background:#f8fbff}
                .customer-list-item{display:flex;align-items:center;gap:12px;text-align:left;width:100%;padding:13px;border:1px solid #e5edf5;border-radius:10px;background:#fff;color:#233b55}
                .customer-list-item.selected{border-color:#83b8f4;background:#f2f8ff}
                .customer-avatar{width:39px;height:39px;display:grid;place-items:center;border-radius:11px;background:#e8f2ff;color:#2766a6;font-weight:800;flex:0 0 auto}
                .customer-list-copy{min-width:0;flex:1}.customer-list-copy b{display:block;font-size:13px}.customer-list-copy small{display:block;color:#728197;margin-top:4px;font-size:11px}
                .customer-count{font-size:11px;color:#61758d;white-space:nowrap}
                .customer-detail{padding:20px}.customer-detail-head{display:flex;justify-content:space-between;gap:12px;align-items:flex-start;margin-bottom:16px}
                .customer-detail-head h2{margin:0 0 5px;color:#183451;font-size:19px}.customer-detail-head p{margin:0;color:#6b7d91;font-size:12px}
                .customer-info-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-bottom:20px}
                .customer-info-cell{padding:11px 12px;background:#f7faff;border:1px solid #e8eef6;border-radius:8px;min-width:0}
                .customer-info-cell small{display:block;color:#77869a;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.5px;margin-bottom:5px}
                .customer-info-cell b{display:block;color:#334b64;font-size:12px;overflow-wrap:anywhere}
                .customer-history-filters{display:grid;grid-template-columns:minmax(180px,1fr) repeat(2,minmax(130px,.65fr));gap:10px;margin:12px 0}
                .customer-download-button{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:32px;padding:6px 10px;border:1px solid #cfe0f2;border-radius:7px;background:#f4f9ff;color:#23649e;font-size:11px;font-weight:700;white-space:nowrap;cursor:pointer}.customer-download-button:hover{background:#e8f3ff;border-color:#9fc5e9}.customer-download-button:disabled{opacity:.55;cursor:wait}.customer-empty{padding:32px 18px;text-align:center;color:#718198;font-size:13px}
                .customer-empty b{display:block;color:#304a65;margin-bottom:5px}
                .customer-section-title{display:flex;justify-content:space-between;align-items:center;gap:10px}
                .customer-section-title h3{margin:0;color:#1e3a56;font-size:15px}
                @media(max-width:900px){.customer-grid{grid-template-columns:1fr}.customer-filters,.customer-history-filters{grid-template-columns:1fr 1fr}}
                @media(max-width:560px){.customer-filters,.customer-history-filters,.customer-info-grid{grid-template-columns:1fr}}
              `}</style>
              <div className="surface-card">
                <div className="surface-heading" style={{padding:'18px 18px 0'}}>
                  <div><h2>Customer directory</h2><p>{customers.length} saved customers · Customer details and quotation history in one place</p></div>
                  <button className="secondary-button" onClick={loadCustomers}><Activity size={15}/> Refresh</button>
                </div>
                <div className="customer-filters">
                  <label>Search customer name or details<input value={customerSearch} onChange={e=>setCustomerSearch(e.target.value)} placeholder="Name, company, phone or email"/></label>
                  <label>Quotation date from<input type="date" value={customerFromDate} onChange={e=>setCustomerFromDate(e.target.value)}/></label>
                  <label>Quotation date to<input type="date" value={customerToDate} onChange={e=>setCustomerToDate(e.target.value)}/></label>
                </div>
              </div>
              <div className="customer-grid">
                <section className="surface-card">
                  <div className="surface-heading" style={{padding:'17px 18px 0'}}><div><h2>Customers</h2><p>Alphabetical order · A to Z</p></div><span className="status-badge accepted">{visibleCustomers.length} shown</span></div>
                  <div className="customer-list">
                    {customerLoading && <div className="customer-empty">Loading customer records…</div>}
                    {!customerLoading && [...visibleCustomers].sort((a,b)=>a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })).map(customer=><button key={customer.id} className={`customer-list-item ${selectedCustomer?.id===customer.id?'selected':''}`} onClick={()=>openCustomer(customer)}>
                      <span className="customer-avatar">{customer.name.split(/\s+/).slice(0,2).map(part=>part[0]).join('').toUpperCase()}</span>
                      <span className="customer-list-copy"><b>{customer.name}</b><small>{customer.company || customer.phone || customer.email || 'Customer record'}</small></span>
                      <span className="customer-count">{customer.quotation_count} quotes</span>
                    </button>)}
                    {!customerLoading && visibleCustomers.length===0 && <div className="customer-empty"><b>No customers found</b>Save a quotation with customer details and the customer will appear here automatically.</div>}
                  </div>
                </section>
                <section className="surface-card customer-detail">
                  {!selectedCustomer ? <div className="customer-empty"><div className="placeholder-icon"><Users size={24}/></div><b>Select a customer</b>Choose a customer from the list to see their contact details and quotation history.</div> : <>
                    <div className="customer-detail-head"><div><h2>{selectedCustomer.name}</h2><p>{selectedCustomer.company || 'Customer profile'} · {selectedCustomer.quotation_count} saved quotation(s)</p></div><span className="status-badge accepted">Customer</span></div>
                    <div className="customer-info-grid">
                      <div className="customer-info-cell"><small>Phone</small><b>{selectedCustomer.phone || '—'}</b></div>
                      <div className="customer-info-cell"><small>Email</small><b>{selectedCustomer.email || '—'}</b></div>
                      <div className="customer-info-cell"><small>GSTIN</small><b>{selectedCustomer.gstin || '—'}</b></div>
                      <div className="customer-info-cell"><small>State</small><b>{selectedCustomer.state || '—'}</b></div>
                      <div className="customer-info-cell" style={{gridColumn:'1 / -1'}}><small>Billing address</small><b>{selectedCustomer.address || '—'}</b></div>
                    </div>
                    <div className="customer-section-title"><h3>Quotation history</h3><span className="customer-count">Newest first</span></div>
                    <div className="customer-history-filters">
                      <label>Quotation number<input value={customerQuoteSearch} onChange={e=>setCustomerQuoteSearch(e.target.value)} placeholder="Search quotation number"/></label>
                      <label>Date from<input type="date" value={customerFromDate} onChange={e=>setCustomerFromDate(e.target.value)}/></label>
                      <label>Date to<input type="date" value={customerToDate} onChange={e=>setCustomerToDate(e.target.value)}/></label>
                    </div>
                    <div className="quotes-table-wrap"><table className="quotes-table"><thead><tr><th>QUOTATION</th><th>DATE</th><th>AMOUNT</th><th>STATUS</th><th>ACTION</th></tr></thead><tbody>
                      {visibleCustomerQuotes.map(row=>{const payload=row.payload||{};const fields=payload.fields||{};const totals=payload.totals||{};const date=payload.quote?.date??fields.quotation_date??row.created_at;const amount=Number(totals.grand??fields.grand_total??0)||0;return <tr key={row.id}><td><b className="quote-ref">{row.quotation_ref}</b></td><td>{formatQuoteDate(date,row.created_at)}</td><td><b>{formatMoney(amount)}</b></td><td><span className={`status-badge ${normalizeStatus(row.status).toLowerCase()}`}>{normalizeStatus(row.status)}</span></td><td><div style={{display:'flex',gap:6,flexWrap:'wrap'}}><button className="customer-download-button" onClick={()=>editQuotation(row.id)}><FileText size={13}/>Edit</button><button className="customer-download-button" onClick={()=>downloadCustomerQuotation(row)} disabled={downloadingQuoteId===row.id}><Download size={13}/>{downloadingQuoteId===row.id?'Preparing...':'Download PDF'}</button></div></td></tr>})}
                    </tbody></table>
                    {customerDetailLoading && <div className="no-results">Loading quotation history…</div>}
                    {!customerDetailLoading && visibleCustomerQuotes.length===0 && <div className="no-results">No quotations match these filters.</div>}</div>
                  </>}
                </section>
              </div>
            </div> : activePage === 'New quotation' ? <QuotationBuilder key={editingQuoteId ?? 'new'} businesses={businesses} activeBusiness={activeBusiness} onNotice={showNotice} initialQuoteId={editingQuoteId} /> : <div className="surface-card placeholder-module"><div className="placeholder-icon"><ClipboardList size={25} /></div><h2>{activePage}</h2><p>This workspace section is not available yet.</p><button className="secondary-button" onClick={() => setActivePage('Dashboard')}>Back to dashboard</button></div>}
          </section>}
        </div>
      </main>

      {showAddBusiness && <div className="modal-backdrop" onClick={() => setShowAddBusiness(false)}><form className="modal-card" onSubmit={addBusiness} onClick={e => e.stopPropagation()}><button type="button" className="modal-close" onClick={() => setShowAddBusiness(false)}><X size={18} /></button><div className="modal-icon"><Building2 size={21} /></div><div className="eyebrow">WORKSPACE SETUP</div><h2>Add a business</h2><p>Create a separate profile for another business. You can add its logo, tax details and quotation templates next.</p><label className="login-label">Business name<input className="modal-input" value={newBusiness} onChange={e => setNewBusiness(e.target.value)} placeholder="Enter business name" autoFocus /></label><div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setShowAddBusiness(false)}>Cancel</button><button type="submit" className="primary-button" disabled={!newBusiness.trim()}><Plus size={16} /> Add business</button></div></form></div>}
    </div>
  );
}

type QuoteLine = {
  id: number;
  productId?: number;
  description: string;
  sku: string;
  qty: string;
  unit: string;
  price: string;
  gst: string;
};


type CatalogueProduct = {
  id: number; business_key: string; sku: string; description: string;
  hsn: string; unit: string; unit_price: string; gst_rate: string; active: number;
};

function ProductCatalogue({ businessName, onNotice }: {
  businessName: string; onNotice: (s: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const blank = { sku: '', description: '', hsn: '', unit: 'Nos', unit_price: '', gst_rate: '18' };
  const [products, setProducts] = useState<CatalogueProduct[]>([]);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState(blank);
  const [editing, setEditing] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const load = async () => {
    setLoading(true);
    try {
      const response = await apiFetch(`${API_BASE}/products?business_key=${encodeURIComponent(businessName)}&include_inactive=1`);
      const rows = await response.json();
      if (!response.ok) throw new Error(rows.error || 'Could not load products.');
      setProducts(rows);
    } catch (error) { onNotice(error instanceof Error ? error.message : 'Could not load products.', 'error'); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [businessName]);
  const visible = products.filter(p => `${p.description} ${p.sku} ${p.hsn}`.toLowerCase().includes(search.toLowerCase()));
  const startNew = () => { setEditing(null); setForm(blank); setShowForm(true); };
  const startEdit = (p: CatalogueProduct) => {
    setEditing(p.id); setForm({ sku:p.sku||'', description:p.description, hsn:p.hsn||'', unit:p.unit||'Nos', unit_price:p.unit_price, gst_rate:p.gst_rate }); setShowForm(true);
  };
  const save = async (e: FormEvent) => {
    e.preventDefault(); setSaving(true);
    try {
      const response = await apiFetch(editing ? `${API_BASE}/products/${editing}` : `${API_BASE}/products`, {
        method: editing ? 'PUT' : 'POST', headers: {'Content-Type':'application/json'},
        body: JSON.stringify({...form, business_key:businessName})
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not save product.');
      setShowForm(false); setForm(blank); setEditing(null); await load();
      onNotice(editing ? 'Product updated.' : 'Product added to this business catalogue.', 'success');
    } catch(error) { onNotice(error instanceof Error ? error.message : 'Could not save product.', 'error'); }
    finally { setSaving(false); }
  };
  const toggleActive = async (p: CatalogueProduct) => {
    try {
      const response = await apiFetch(`${API_BASE}/products/${p.id}`, {method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({active:p.active?0:1,business_key:businessName})});
      const result = await response.json(); if (!response.ok) throw new Error(result.error || 'Could not update product.');
      await load(); onNotice(p.active ? 'Product archived.' : 'Product activated.', 'success');
    } catch(error) { onNotice(error instanceof Error ? error.message : 'Could not update product.', 'error'); }
  };
  return <div className="product-catalogue">
    <div className="catalogue-toolbar"><div className="catalogue-search"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search product name, SKU or HSN..."/></div><button className="primary-button" onClick={startNew}><Plus size={16}/> Add product</button></div>
    <div className="catalogue-context"><Package size={16}/> Catalogue for <b>{businessName}</b> · Separate products and pricing for each business</div>
    <section className="surface-card catalogue-card"><div className="surface-heading"><div><h2>Product catalogue</h2><p>{products.filter(p=>p.active).length} active products · Default prices can be overridden in each quotation.</p></div></div>
      {loading ? <div className="no-results">Loading products…</div> : visible.length===0 ? <div className="no-results">{search?'No products match your search.':'No products yet. Add your first product to this business catalogue.'}</div> :
      <div className="quotes-table-wrap"><table className="quotes-table"><thead><tr><th>PRODUCT</th><th>SKU / MODEL</th><th>HSN</th><th>UNIT</th><th>DEFAULT PRICE</th><th>GST</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>
      {visible.map(p=><tr key={p.id}><td><b>{p.description}</b></td><td>{p.sku||'—'}</td><td>{p.hsn||'—'}</td><td>{p.unit}</td><td><b>{formatMoney(Number(p.unit_price)||0)}</b></td><td>{p.gst_rate}%</td><td><span className={`status-badge ${p.active?'accepted':'expired'}`}>{p.active?'Active':'Archived'}</span></td><td><div className="catalogue-actions"><button className="customer-download-button" onClick={()=>startEdit(p)}>Edit</button><button className="customer-download-button" onClick={()=>toggleActive(p)}>{p.active?'Archive':'Activate'}</button></div></td></tr>)}
      </tbody></table></div>}
    </section>
    {showForm && <div className="modal-backdrop" onClick={()=>setShowForm(false)}><form className="modal-card catalogue-form" onSubmit={save} onClick={e=>e.stopPropagation()}>
      <button type="button" className="modal-close" onClick={()=>setShowForm(false)}><X size={18}/></button><div className="modal-icon"><Package size={21}/></div><div className="eyebrow">PRODUCT CATALOGUE</div><h2>{editing?'Edit product':'Add product'}</h2><p>This product will be saved only under {businessName}.</p>
      <label className="login-label">Product name *<input className="modal-input" required value={form.description} onChange={e=>setForm(v=>({...v,description:e.target.value}))} placeholder="e.g. 55-inch LED Smart TV"/></label>
      <div className="catalogue-form-grid">
        <label className="login-label">SKU / Model<input className="modal-input" value={form.sku} onChange={e=>setForm(v=>({...v,sku:e.target.value}))}/></label>
        <label className="login-label">HSN code<input className="modal-input" value={form.hsn} onChange={e=>setForm(v=>({...v,hsn:e.target.value}))}/></label>
        <label className="login-label">Default selling price (₹) *<input className="modal-input" required type="number" min="0" step="0.01" value={form.unit_price} onChange={e=>setForm(v=>({...v,unit_price:e.target.value}))}/></label>
        <label className="login-label">GST rate<select className="modal-input" value={form.gst_rate} onChange={e=>setForm(v=>({...v,gst_rate:e.target.value}))}><option value="0">0%</option><option value="5">5%</option><option value="12">12%</option><option value="18">18%</option><option value="28">28%</option></select></label>
        <label className="login-label">Unit<select className="modal-input" value={form.unit} onChange={e=>setForm(v=>({...v,unit:e.target.value}))}><option>Nos</option><option>PCS</option><option>Set</option><option>Box</option><option>Pair</option></select></label>
      </div>
      <div className="modal-actions"><button type="button" className="secondary-button" onClick={()=>setShowForm(false)}>Cancel</button><button className="primary-button" type="submit" disabled={saving}>{saving?'Saving…':editing?'Save changes':'Add product'}</button></div>
    </form></div>}
  </div>;
}

function amountInWords(amount: number): string {
  const ones = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven',
    'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen',
    'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'
  ];

  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const words = (n: number): string => {
    if (n === 0) return '';
    if (n < 20) return ones[n];
    if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 ? ' ' + ones[n % 10] : '');
    if (n < 1000) return ones[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' ' + words(n % 100) : '');
    return '';
  };

  const integer = Math.floor(Math.abs(amount));
  const paise = Math.round((Math.abs(amount) - integer) * 100);

  const groups = [
    { value: Math.floor(integer / 10000000), label: 'Crore' },
    { value: Math.floor((integer % 10000000) / 100000), label: 'Lakh' },
    { value: Math.floor((integer % 100000) / 1000), label: 'Thousand' },
    { value: Math.floor((integer % 1000) / 100), label: 'Hundred' }
  ];

  let result = groups.filter(g => g.value > 0).map(g => `${words(g.value)} ${g.label}`).join(' ');
  const remainder = integer % 100;
  if (remainder > 0) result += (result ? ' ' : '') + words(remainder);
  if (!result) result = 'Zero';

  return `${amount < 0 ? 'Minus ' : ''}Rupees ${result}` +
    (paise ? ` and ${words(paise)} Paise` : '') + ' Only';
}

function QuotationBuilder({ businesses, activeBusiness, onNotice, initialQuoteId }: {
  businesses: Business[];
  activeBusiness: Business;
  onNotice: (s: string, type?: 'success' | 'error' | 'info') => void;
  initialQuoteId: number | null;
}) {
  const [business, setBusiness] = useState(String(activeBusiness.id));
  const [customer, setCustomer] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [gstin, setGstin] = useState('');
  const [customerState, setCustomerState] = useState('');
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [savedQuoteId, setSavedQuoteId] = useState<number | null>(null);
  const [quotationRef, setQuotationRef] = useState('');
  const [quoteDate, setQuoteDate] = useState(new Date().toISOString().slice(0, 10));
  const [validUntil, setValidUntil] = useState(() => { const d = new Date(); d.setDate(d.getDate() + 30); return d.toISOString().slice(0, 10); });
  const [discount, setDiscount] = useState('0');
  const [taxMode, setTaxMode] = useState('intra');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<QuoteLine[]>([
    { id: 1, description: '', sku: '', qty: '1', unit: 'Nos', price: '0', gst: '18' }
  ]);
  const [preview, setPreview] = useState(false);
  const [loadingExisting, setLoadingExisting] = useState(false);
  const [catalogueProducts, setCatalogueProducts] = useState<CatalogueProduct[]>([]);
  useEffect(() => {
    let cancelled = false;
    apiFetch(`${API_BASE}/products?business_key=${encodeURIComponent(activeBusiness.name)}`)
      .then(r => r.ok ? r.json() : Promise.reject(new Error('Could not load product catalogue.')))
      .then(rows => { if (!cancelled) setCatalogueProducts(rows as CatalogueProduct[]); })
      .catch(error => onNotice(error instanceof Error ? error.message : 'Could not load products.', 'error'));
    return () => { cancelled = true; };
  }, [activeBusiness.name]);

  useEffect(() => {
    if (!initialQuoteId) return;
    let cancelled = false;
    const loadExisting = async () => {
      setLoadingExisting(true);
      try {
        const response = await apiFetch(`${API_BASE}/quotations/${initialQuoteId}`);
        const record = await response.json();
        if (!response.ok) throw new Error(record.error || 'Could not load quotation.');
        if (cancelled) return;
        const payload = record.payload || {};
        const fields = payload.fields || {};
        const customerData = payload.customer || {};
        const quoteData = payload.quote || {};
        const totals = payload.totals || {};
        setSavedQuoteId(Number(record.id));
        setQuotationRef(String(record.quotation_ref || ''));
        setCustomer(String(customerData.name ?? fields.customer_name ?? ''));
        setPhone(String(customerData.phone ?? fields.customer_phone ?? ''));
        setEmail(String(customerData.email ?? fields.customer_email ?? ''));
        setAddress(String(customerData.address ?? fields.customer_address ?? ''));
        setGstin(String(customerData.gstin ?? fields.customer_gstin ?? ''));
        setCustomerState(String(customerData.state ?? fields.customer_state ?? ''));
        setQuoteDate(String(quoteData.date ?? fields.quotation_date ?? new Date().toISOString().slice(0, 10)).slice(0, 10));
        setValidUntil(String(quoteData.valid ?? fields.valid_until ?? '').slice(0, 10));
        setDiscount(String(totals.discount ?? fields.discount ?? 0));
        setTaxMode(payload.interState ? 'inter' : 'intra');
        setNotes(String(payload.terms ?? ''));
        const existingItems = Array.isArray(payload.items) ? payload.items : [];
        setLines(existingItems.length ? existingItems.map((item: any, index: number) => ({
          id: index + 1,
          description: String(item.description ?? ''),
          sku: String(item.sku ?? ''),
          qty: String(item.qty ?? 1),
          unit: String(item.unit ?? 'Nos'),
          price: String(item.price ?? 0),
          gst: String(item.gst ?? 18)
        })) : [{ id: 1, description: '', sku: '', qty: '1', unit: 'Nos', price: '0', gst: '18' }]);
        const businessName = String(fields.company_name ?? '');
        const matchingBusiness = businesses.find(item => item.name === businessName);
        if (matchingBusiness) setBusiness(String(matchingBusiness.id));
        onNotice(`Editing quotation ${record.quotation_ref}.`, 'info');
      } catch (error) {
        onNotice(error instanceof Error ? error.message : 'Could not load quotation.', 'error');
      } finally {
        if (!cancelled) setLoadingExisting(false);
      }
    };
    loadExisting();
    return () => { cancelled = true; };
  }, [initialQuoteId]);

  const addLine = () => setLines(v => [
    ...v,
    { id: Date.now(), description: '', sku: '', qty: '1', unit: 'Nos', price: '0', gst: '18' }
  ]);

  const updateLine = (id: number, key: keyof QuoteLine, value: string) =>
    setLines(v => v.map(row => row.id === id ? { ...row, [key]: value } : row));

  const money = (n: number) =>
    new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(Number.isFinite(n) ? n : 0);

  const lineTotal = (l: QuoteLine) =>
    Math.max(0, Number(l.qty) || 0) * Math.max(0, Number(l.price) || 0);

  const subtotal = lines.reduce((sum, l) => sum + lineTotal(l), 0);
  const discountValue = Math.min(subtotal, Math.max(0, Number(discount) || 0));
  const taxable = subtotal - discountValue;

  const taxBeforeSplit = lines.reduce((sum, l) => {
    const base = lineTotal(l);
    const share = subtotal ? base / subtotal : 0;
    const itemTaxable = base - discountValue * share;
    const rate = Math.max(0, Number(l.gst) || 0);
    return sum + itemTaxable * rate / 100;
  }, 0);

  const round2 = (value: number) =>
    Math.round((value + Number.EPSILON) * 100) / 100;

  const totalTax = round2(taxBeforeSplit);
  const cgst = taxMode === 'intra' ? round2(totalTax / 2) : 0;
  const sgst = taxMode === 'intra' ? round2(totalTax - cgst) : 0;
  const igst = taxMode === 'inter' ? totalTax : 0;
  const tax = cgst + sgst + igst;
  const total = round2(taxable + tax);

  const totalQuantity = lines.reduce(
    (sum, l) => sum + Math.max(0, Number(l.qty) || 0),
    0
  );

  const invalid = !customer.trim() || !lines.some(l => l.description.trim());

  const selectedBusiness = businesses.find(b => String(b.id) === business);
  const validLines = lines.filter(l => l.description.trim());

  const saveQuotation = async (): Promise<{ id: number; ref: string }> => {
    if (invalid) throw new Error('Please enter a customer name and at least one item.');
    const prefix = `${selectedBusiness?.initials || 'QT'}/QTN/${quoteDate.slice(0, 4)}/`;
    const historyResponse = await apiFetch('http://localhost:4000/api/quotations');
    if (!historyResponse.ok) throw new Error('Could not retrieve quotation history.');
    const history = await historyResponse.json();
    const usedNumbers = history.map((q: { quotation_ref: string }) =>
      q.quotation_ref.startsWith(prefix) ? Number(q.quotation_ref.slice(prefix.length)) || 0 : 0
    );
    const ref = quotationRef || `${prefix}${String(Math.max(0, ...usedNumbers) + 1).padStart(3, '0')}`;

    const payload = {
      fields: {
        quotation_ref: ref,
        quotation_date: quoteDate,
        valid_until: validUntil,
        customer_name: customer,
        customer_phone: phone,
        customer_address: address,
        customer_gstin: gstin,
        customer_state: customerState,
        subtotal: round2(subtotal),
        discount: round2(discountValue),
        taxable_amount: round2(taxable),
        total_tax: round2(tax),
        cgst: round2(cgst),
        sgst: round2(sgst),
        igst: round2(igst),
        grand_total: round2(total),
        amount_in_words: amountInWords(total),
        company_name: selectedBusiness?.name || ''
      },
      customer: { name: customer, phone, email, address, gstin, state: customerState },
      quote: { ref, date: quoteDate, valid: validUntil },
      items: validLines.map(line => {
        const base = lineTotal(line);
        const share = subtotal ? base / subtotal : 0;
        const itemTaxable = base - discountValue * share;
        const itemTax = itemTaxable * (Number(line.gst) || 0) / 100;
        return {
          sku: line.sku,
          description: line.description,
          qty: Number(line.qty) || 0,
          unit: line.unit,
          price: Number(line.price) || 0,
          gst: Number(line.gst) || 0,
          amount: round2(itemTaxable + itemTax)
        };
      }),
      totals: {
        subtotal: round2(subtotal),
        discount: round2(discountValue),
        taxable: round2(taxable),
        tax: round2(tax),
        cgst: round2(cgst),
        sgst: round2(sgst),
        igst: round2(igst),
        grand: round2(total),
        amountInWords: amountInWords(total)
      },
      terms: notes,
      inclusive: false,
      interState: taxMode === 'inter'
    };

    const isEditing = Boolean(savedQuoteId);
    const response = await apiFetch(
      isEditing ? `${API_BASE}/quotations/${savedQuoteId}` : `${API_BASE}/quotations`,
      {
        method: isEditing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quotation_ref: ref, payload })
      }
    );
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not save quotation.');
    const finalId = Number(result.id ?? savedQuoteId);
    setSavedQuoteId(finalId);
    setQuotationRef(ref);
    window.dispatchEvent(new Event('quoteflow:records-updated'));
    onNotice(isEditing ? `Quotation ${ref} updated successfully.` : `Quotation ${ref} saved successfully.`, 'success');
    return { id: finalId, ref };
  };

  const handleSave = async () => {
    setSaving(true);
    try { await saveQuotation(); }
    catch (error) { onNotice(error instanceof Error ? error.message : 'Could not save quotation.', 'error'); }
    finally { setSaving(false); }
  };

  const exportQuotationPdf = async () => {
    setExporting(true);
    try {
      const saved = await saveQuotation();
      const response = await apiFetch(`http://localhost:4000/api/quotations/${saved.id}/pdf`, { method: 'POST' });
      if (!response.ok) {
        let message = 'PDF generation failed.';
        try { const result = await response.json(); message = result.error || message; } catch { /* response was not JSON */ }
        throw new Error(message);
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${saved.ref.replaceAll('/', '-')}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      window.dispatchEvent(new Event('quoteflow:records-updated'));
      onNotice(`PDF for ${saved.ref} generated successfully.`, 'success');
    } catch (error) {
      onNotice(error instanceof Error ? error.message : 'PDF export failed.', 'error');
    } finally { setExporting(false); }
  };

  return (
    <div className="quote-builder">
      <div className="builder-toolbar">
        <div><div className="eyebrow">QUOTATION WORKSPACE</div><h2>{savedQuoteId ? 'Edit quotation' : 'Build a quotation'}</h2><p>{loadingExisting ? 'Loading saved quotation…' : 'Enter customer and item details. Your quotation preview updates as you work.'}</p></div>
        <div className="builder-toolbar-actions">
          <button className="secondary-button" onClick={() => setPreview(v => !v)}><Files size={15} />{preview ? 'Edit details' : 'Preview quotation'}</button>
          <button className="primary-button" onClick={handleSave} disabled={saving || invalid}><FileText size={15} /> {saving ? 'Saving...' : savedQuoteId ? 'Update quotation' : 'Save quotation'}</button>
        </div>
      </div>

      <div className="builder-layout">
        <div className="builder-form-column">
          <section className="surface-card builder-section">
            <div className="builder-section-heading"><span className="step-number">1</span><div><h3>Quotation details</h3><p>Choose which business this quotation belongs to.</p></div></div>
            <div className="builder-fields two">
              <label>Business<select value={business} onChange={e => setBusiness(e.target.value)}>{businesses.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
              <label>Quotation number<input value={quotationRef || 'Generated automatically when saved'} readOnly /></label>
              <label>Quotation date<input type="date" value={quoteDate} onChange={e => setQuoteDate(e.target.value)} /></label>
              <label>Valid until<input type="date" value={validUntil} onChange={e => setValidUntil(e.target.value)} /></label>
            </div>
          </section>

          <section className="surface-card builder-section">
            <div className="builder-section-heading"><span className="step-number">2</span><div><h3>Customer details</h3><p>Who are you preparing this quotation for?</p></div><button className="inline-add" onClick={() => onNotice('Customer directory and saved-customer picker will be connected in the Customers section.')}><Plus size={14} /> Select saved customer</button></div>
            <div className="builder-fields two">
              <label>Customer name <b className="required">*</b><input name="customer" placeholder="Enter customer or company name" value={customer} onChange={e => setCustomer(e.target.value)} /></label>
              <label>Telephone<input name="phone" placeholder="+919876543210" value={phone} onChange={e => setPhone(normalizeIndianPhone(e.target.value))} maxLength={13} inputMode="tel" /></label>
              <label>Email address<input name="customer-email" type="email" placeholder="customer@example.com" value={email} onChange={e => setEmail(e.target.value)} /></label>
              <label>GSTIN<input name="gstin" placeholder="Enter GSTIN (if applicable)" value={gstin} onChange={e => setGstin(normalizeGstin(e.target.value))} maxLength={15} /></label>
              <label>Customer state<input name="customer-state" placeholder="e.g. Telangana" value={customerState} onChange={e => setCustomerState(e.target.value)} /></label>
              <label className="field-full">Billing address<textarea name="billing-address" rows={2} placeholder="Enter customer billing address" value={address} onChange={e => setAddress(e.target.value)} /></label>
            </div>
          </section>

          <section className="surface-card builder-section">
            <div className="builder-section-heading"><span className="step-number">3</span><div><h3>Items & services</h3><p>Add only the products or services you want on this quotation.</p></div></div>
            <div className="line-items-wrap">
              <table className="line-items-table">
                <thead><tr><th>DESCRIPTION</th><th>SKU</th><th>QTY</th><th>UNIT</th><th>UNIT PRICE (₹)</th><th>TOTAL PRICE (₹)</th><th>GST %</th><th /></tr></thead>
                <tbody>
                  {lines.map(l => (
                    <tr key={l.id}>
                      <td><input className="description-input" list={`catalogue-products-${l.id}`} placeholder="Search catalogue or enter manually" value={l.description} onChange={e => {
                        const value = e.target.value;
                        const product = catalogueProducts.find(p => p.description.toLowerCase() === value.trim().toLowerCase() || (p.sku && p.sku.toLowerCase() === value.trim().toLowerCase()));
                        if (product) setLines(current => current.map(row => row.id === l.id ? {...row, productId:product.id, description:product.description, sku:product.sku||'', unit:product.unit||'Nos', price:product.unit_price, gst:product.gst_rate} : row));
                        else updateLine(l.id, 'description', value);
                      }} /><datalist id={`catalogue-products-${l.id}`}>{catalogueProducts.map(p=><option key={p.id} value={p.description}>{p.sku} · ₹{p.unit_price}</option>)}</datalist></td>
                      <td><input placeholder="SKU" value={l.sku} onChange={e => updateLine(l.id, 'sku', e.target.value)} /></td>
                      <td><input className="short-input" type="number" min="0" step="any" value={l.qty} onChange={e => updateLine(l.id, 'qty', e.target.value)} /></td>
                      <td><select value={l.unit} onChange={e => updateLine(l.id, 'unit', e.target.value)}><option>Nos</option><option>PCS</option><option>Set</option><option>Box</option><option>Kg</option><option>Hour</option><option>Day</option></select></td>
                      <td><input className="price-input" type="number" min="0" step="0.01" value={l.price} onChange={e => updateLine(l.id, 'price', e.target.value)} /></td>
                      <td className="line-total">{money(lineTotal(l))}</td>
                      <td><select value={l.gst} onChange={e => updateLine(l.id, 'gst', e.target.value)}><option value="0">0%</option><option value="5">5%</option><option value="12">12%</option><option value="18">18%</option><option value="28">28%</option></select></td>
                      <td><button className="remove-line" title="Remove item" disabled={lines.length === 1} onClick={() => setLines(v => v.filter(x => x.id !== l.id))}><X size={15} /></button></td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={2}><strong>TOTAL</strong></td>
                    <td><strong>{totalQuantity}</strong></td>
                    <td />
                    <td />
                    <td><strong>{money(subtotal)}</strong></td>
                    <td />
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
            <button className="add-line-button" onClick={addLine}><Plus size={15} /> Add another item</button>
          </section>

          <section className="surface-card builder-section">
            <div className="builder-section-heading"><span className="step-number">4</span><div><h3>Tax, discount & notes</h3><p>Set the discount and choose the applicable GST treatment.</p></div></div>
            <div className="builder-fields two">
              <label>Discount amount (₹)<input type="number" min="0" step="0.01" value={discount} onChange={e => setDiscount(e.target.value)} /></label>
              <label>Place of supply / GST type<select value={taxMode} onChange={e => setTaxMode(e.target.value)}><option value="intra">Within same state (CGST + SGST)</option><option value="inter">Other state (IGST)</option></select></label>
              <label className="field-full">Notes / payment terms<textarea rows={2} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Add any additional notes or payment terms" /></label>
            </div>
          </section>

          <div className="builder-bottom-actions">
            <button className="secondary-button" onClick={() => onNotice('Draft clearing will be available with saved quotation management.')}>Clear form</button>
            <button className="primary-button" disabled={invalid} onClick={() => setPreview(true)}><Files size={15} /> Review quotation</button>
          </div>
        </div>

        <aside className="builder-preview-column">
          <div className="preview-sticky">
            <div className="preview-label"><span><Sparkles size={15} /> LIVE SUMMARY</span><span className="live-dot">LIVE</span></div>
            <div className="surface-card summary-card">
              <div className="summary-business"><div className="business-avatar blue">{selectedBusiness?.initials || 'QT'}</div><div><b>{selectedBusiness?.name}</b><small>Quotation draft</small></div></div>
              <div className="summary-rule" />
              <div className="summary-customer"><small>PREPARED FOR</small><b>{customer || 'Customer name'}</b><span>{phone || 'Phone number'}</span><span>{email || 'Email address'}</span><span>{gstin || 'GSTIN not provided'}</span><span>{customerState || 'Customer state not provided'}</span></div>
              <div className="summary-rule" />
              <div className="summary-items-head"><b>Items summary</b><small>{validLines.length} items</small></div>
              {validLines.map(l => <div className="summary-item" key={l.id}><span>{l.description}<small>{l.qty} × {money(Number(l.price) || 0)}</small></span><b>{money(lineTotal(l))}</b></div>)}
              {validLines.length === 0 && <p className="summary-empty">Your added items will appear here.</p>}
              <div className="summary-rule" />
              <div className="summary-total-row"><span>Total quantity</span><b>{totalQuantity}</b></div>
              <div className="summary-total-row"><span>Subtotal</span><b>{money(subtotal)}</b></div>
              <div className="summary-total-row"><span>Discount</span><b>− {money(discountValue)}</b></div>
              <div className="summary-total-row"><span>Taxable amount</span><b>{money(taxable)}</b></div>
              {taxMode === 'intra' ? <>
                <div className="summary-total-row"><span>CGST</span><b>{money(cgst)}</b></div>
                <div className="summary-total-row"><span>SGST</span><b>{money(sgst)}</b></div>
              </> : <div className="summary-total-row"><span>IGST</span><b>{money(igst)}</b></div>}
              <div className="summary-grand-total"><span>Estimated total</span><b>{money(total)}</b></div>
              <p className="summary-amount-words">{amountInWords(total)}</p>
            </div>
            <div className="template-note"><FileText size={16} /><span><b>Template selection</b><small>The selected business's configured quotation template will be applied when generating the PDF.</small></span></div>
          </div>
        </aside>
      </div>

      {preview && <div className="modal-backdrop document-backdrop" onClick={() => setPreview(false)}>
        <div className="document-preview-shell" onClick={e => e.stopPropagation()}>
          <div className="document-preview-toolbar">
            <div><b>Quotation preview</b><small>Sample document layout · Your uploaded template will replace this preview layout</small></div>
            <div>
              <button className="secondary-button" onClick={() => setPreview(false)}>Back to editing</button>
              <button className="primary-button" onClick={exportQuotationPdf} disabled={exporting || invalid}><FileText size={15} /> {exporting ? 'Generating...' : 'Export PDF'}</button>
              <button className="modal-close document-close" onClick={() => setPreview(false)}><X size={18} /></button>
            </div>
          </div>

          <article className="quotation-paper">
            <div className="paper-topline"><span>BUSINESS LOGO</span><span>QUOTATION</span></div>
            <header className="paper-business-head">
              <div><h2>{selectedBusiness?.name || 'Business name'}</h2><p>Business address will appear here once configured in Account.</p><p>Phone · Email · GSTIN</p></div>
              <div className="paper-quote-meta"><b>QUOTATION</b><strong>{quotationRef || 'Generated on save'}</strong><span>Date: {quoteDate}</span><span>Valid until: {validUntil}</span></div>
            </header>
            <div className="paper-divider" />
            <section className="paper-parties">
              <div><small>QUOTATION TO</small><b>{customer || 'Customer name'}</b><span>{address || 'Billing address'}</span><span>{phone || 'Telephone'}</span><span>{email || 'Email address'}</span></div>
              <div><small>SUPPLY DETAILS</small><b>{taxMode === 'intra' ? 'Within same state' : 'Inter-state supply'}</b><span>GST treatment: {taxMode === 'intra' ? 'CGST + SGST' : 'IGST'}</span></div>
            </section>

            <table className="paper-items">
              <thead><tr><th>#</th><th>Description</th><th>SKU</th><th>Qty</th><th>Unit</th><th>Rate</th><th>GST</th><th className="paper-right">Amount</th></tr></thead>
              <tbody>{validLines.map((l, i) => <tr key={l.id}><td>{i + 1}</td><td>{l.description}</td><td>{l.sku || '—'}</td><td>{l.qty}</td><td>{l.unit}</td><td>{money(Number(l.price) || 0)}</td><td>{l.gst}%</td><td className="paper-right">{money(lineTotal(l))}</td></tr>)}</tbody>
            </table>

            <section className="paper-bottom">
              <div className="paper-notes"><b>Notes & payment terms</b><p>{notes || 'Thank you for your business. Please contact us if you have any questions about this quotation.'}</p><small>Generated preview only. Business legal details and approved terms will come from the selected business profile.</small></div>
              <div className="paper-totals">
                <div><span>Total quantity</span><b>{totalQuantity}</b></div>
                <div><span>Subtotal</span><b>{money(subtotal)}</b></div>
                <div><span>Discount</span><b>− {money(discountValue)}</b></div>
                <div><span>Taxable amount</span><b>{money(taxable)}</b></div>
                {taxMode === 'intra' ? <>
                  <div><span>CGST</span><b>{money(cgst)}</b></div>
                  <div><span>SGST</span><b>{money(sgst)}</b></div>
                </> : <div><span>IGST</span><b>{money(igst)}</b></div>}
                <div className="paper-grand-total"><span>Grand total</span><b>{money(total)}</b></div>
                <div className="paper-amount-words"><b>Amount in Words:</b><span>{amountInWords(total)}</span></div>
              </div>
            </section>
            <footer className="paper-footer"><span>Thank you for the opportunity to work with you.</span><b>Authorised Signatory</b></footer>
          </article>
          <div className="document-preview-note">This is a visual preview using sample styling. It does not yet reproduce your uploaded quotation template or create a downloadable PDF.</div>
        </div>
      </div>}
    </div>
  );
}

export default App;