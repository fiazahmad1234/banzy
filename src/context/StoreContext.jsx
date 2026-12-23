import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';

const StoreContext = createContext(null);

export const ROLES = ['Super Admin', 'Dispatcher', 'Sales'];
export const MODULES = ['dashboard', 'loads', 'carriers', 'performance', 'access'];
export const ACTIONS = ['view', 'add', 'edit', 'delete', 'export'];

const roleKey = (role) => {
  const value = String(role || '').toLowerCase();
  if (['admin', 'super admin', 'superadmin'].includes(value)) return 'Super Admin';
  if (['sales', 'salesperson'].includes(value)) return 'Sales';
  return 'Dispatcher';
};

const defaultPermissions = {
  'Super Admin': Object.fromEntries(MODULES.map((m) => [m, Object.fromEntries(ACTIONS.map((a) => [a, true]))])),
  Dispatcher: {
    dashboard: { view: true, add: false, edit: false, delete: false, export: true },
    loads: { view: true, add: true, edit: true, delete: false, export: true },
    carriers: { view: true, add: true, edit: true, delete: false, export: true },
    performance: { view: true, add: false, edit: false, delete: false, export: true },
    access: { view: false, add: false, edit: false, delete: false, export: false },
  },
  Sales: {
    dashboard: { view: true, add: false, edit: false, delete: false, export: true },
    loads: { view: true, add: true, edit: false, delete: false, export: true },
    carriers: { view: true, add: true, edit: false, delete: false, export: true },
    performance: { view: true, add: false, edit: false, delete: false, export: true },
    access: { view: false, add: false, edit: false, delete: false, export: false },
  },
};

const toCamel = (value) => {
  if (Array.isArray(value)) return value.map(toCamel);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k.replace(/_([a-z])/g, (_, c) => c.toUpperCase()), toCamel(v)]));
};
const toSnake = (value) => {
  if (Array.isArray(value)) return value.map(toSnake);
  if (!value || typeof value !== 'object' || value instanceof Date) return value;
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`), toSnake(v)]));
};
const cleanRecord = (value) => {
  const out = toSnake(value);
  delete out.id;
  delete out.created_at;
  delete out.updated_at;
  delete out.created_by;
  delete out.new_documents;
  return out;
};

export function StoreProvider({ children }) {
  const [session, setSession] = useState(null);
  const [currentUser, setCurrentUser] = useState(null);
  const [users, setUsers] = useState([]);
  const [carriers, setCarriers] = useState([]);
  const [loads, setLoads] = useState([]);
  const [permissions, setPermissions] = useState(defaultPermissions);
  const [logs, setLogs] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const csrfToken = 'supabase-auth-session';

  const isAdmin = roleKey(currentUser?.role) === 'Super Admin';

  const refreshAll = useCallback(async () => {
    if (!session?.user) {
      setCurrentUser(null); setUsers([]); setCarriers([]); setLoads([]);
      return;
    }
    setError('');
    try {
      const { data: profile, error: profileError } = await supabase.from('profiles')
        .select('*').eq('id', session.user.id).maybeSingle();
      if (profileError) throw profileError;
      if (!profile) throw new Error('Your account profile is missing. Ask the administrator to create your profile.');
      const user = {
        ...toCamel(profile),
        id: session.user.id,
        email: session.user.email,
        name: profile.full_name || profile.name || session.user.user_metadata?.full_name || session.user.email,
        role: roleKey(profile.role),
        isActive: profile.is_active !== false,
        commissionPct: Number(profile.commission_pct || 0),
      };
      if (!user.isActive) {
        await supabase.auth.signOut();
        throw new Error('This account has been deactivated. Contact your administrator.');
      }
      setCurrentUser(user);
      const [cr, lr] = await Promise.all([
        supabase.from('carriers').select('*').order('created_at', { ascending: false }),
        supabase.from('loads').select('*').order('created_at', { ascending: false }),
      ]);
      if (cr.error) throw cr.error;
      if (lr.error) throw lr.error;
      setCarriers((cr.data || []).map(toCamel));
      setLoads((lr.data || []).map(toCamel));

      if (roleKey(user.role) === 'Super Admin') {
        const { data: profiles, error: usersError } = await supabase.from('profiles').select('*').order('created_at', { ascending: false });
        if (usersError) throw usersError;
        setUsers((profiles || []).map((p) => ({
          ...toCamel(p), id: p.id, name: p.full_name || p.name || '',
          role: roleKey(p.role), isActive: p.is_active !== false,
          commissionPct: Number(p.commission_pct || 0),
        })));
        const { data: permRows, error: permError } = await supabase.from('role_permissions').select('role,permissions');
        if (!permError && permRows?.length) {
          const merged = structuredClone(defaultPermissions);
          permRows.forEach((row) => { merged[roleKey(row.role)] = row.permissions; });
          setPermissions(merged);
        }
      } else {
        setUsers([user]);
      }
    } catch (err) {
      console.error('Store refresh failed:', err);
      setError(err?.message || 'Unable to load application data.');
    }
  }, [session]);

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!alive) return;
      if (sessionError) setError(sessionError.message);
      setSession(data?.session || null);
      setLoading(false);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setLoading(false);
    });
    return () => { alive = false; subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (session?.user) refreshAll();
    else { setCurrentUser(null); setUsers([]); setCarriers([]); setLoads([]); setLoading(false); }
  }, [session, refreshAll]);

  const signIn = async (email, password) => {
    const { data, error: authError } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (authError) return { ok: false, error: authError.message };
    setSession(data.session);
    return { ok: true, data };
  };
  const signOut = async () => {
    const { error: e } = await supabase.auth.signOut();
    if (e) throw e;
    setSession(null);
  };

  const authorize = useCallback((module, action = 'view') => {
    if (!currentUser) return false;
    if (roleKey(currentUser.role) === 'Super Admin') return true;
    const role = roleKey(currentUser.role);
    return Boolean(permissions?.[role]?.[module]?.[action]);
  }, [currentUser, permissions]);

  const createCarrier = async (payload) => {
    if (!session?.user) throw new Error('Please sign in first.');
    const record = { ...cleanRecord(payload), created_by: session.user.id };
    const { data, error: e } = await supabase.from('carriers').insert(record).select('*').single();
    if (e) throw e;
    const item = toCamel(data); setCarriers((old) => [item, ...old]); return item;
  };
  const editCarrier = async (id, payload) => {
    const record = cleanRecord(payload);
    const { data, error: e } = await supabase.from('carriers').update({ ...record, updated_at: new Date().toISOString() }).eq('id', id).select('*').single();
    if (e) throw e;
    const item = toCamel(data); setCarriers((old) => old.map((x) => String(x.id) === String(id) ? item : x)); return item;
  };
  const removeCarrier = async (id) => {
    const { error: e } = await supabase.from('carriers').delete().eq('id', id);
    if (e) throw e;
    setCarriers((old) => old.filter((x) => String(x.id) !== String(id)));
    return { ok: true };
  };
  const createLoad = async (payload) => {
    if (!session?.user) throw new Error('Please sign in first.');
    const record = { ...cleanRecord(payload), created_by: session.user.id };
    const { data, error: e } = await supabase.from('loads').insert(record).select('*').single();
    if (e) throw e;
    const item = toCamel(data); setLoads((old) => [item, ...old]); return item;
  };
  const editLoad = async (id, payload) => {
    const record = cleanRecord(payload);
    const { data, error: e } = await supabase.from('loads').update({ ...record, updated_at: new Date().toISOString() }).eq('id', id).select('*').single();
    if (e) throw e;
    const item = toCamel(data); setLoads((old) => old.map((x) => String(x.id) === String(id) ? item : x)); return item;
  };
  const removeLoad = async (id) => {
    const { error: e } = await supabase.from('loads').delete().eq('id', id);
    if (e) throw e;
    setLoads((old) => old.filter((x) => String(x.id) !== String(id)));
    return { ok: true };
  };
  const patchLoadArray = async (loadId, key, next) => {
    const { data, error: e } = await supabase.from('loads').update({ [key]: next, updated_at: new Date().toISOString() }).eq('id', loadId).select('*').single();
    if (e) throw e;
    const item = toCamel(data); setLoads((old) => old.map((x) => String(x.id) === String(loadId) ? item : x)); return item;
  };
  const addPayment = async (id, payment) => {
    const load = loads.find((x) => String(x.id) === String(id));
    if (!load) throw new Error('Load not found.');
    return patchLoadArray(id, 'payments', [...(load.payments || []), { ...payment, id: crypto.randomUUID(), createdBy: session?.user?.id }]);
  };
  const addLoadDoc = async (id, doc) => {
    const load = loads.find((x) => String(x.id) === String(id));
    if (!load) throw new Error('Load not found.');
    return patchLoadArray(id, 'documents', [...(load.documents || []), doc]);
  };
  const removeLoadDoc = async (id, docId) => {
    const load = loads.find((x) => String(x.id) === String(id));
    if (!load) throw new Error('Load not found.');
    return patchLoadArray(id, 'documents', (load.documents || []).filter((d) => String(d.id) !== String(docId)));
  };

  // Auth-user administration must run on a trusted Edge Function, never in the browser with a service-role key.
  const adminInvoke = async (action, payload) => {
    const { data, error: e } = await supabase.functions.invoke('admin-users', { body: { action, ...payload } });
    if (e) return { ok: false, error: `${e.message}. Deploy the admin-users Supabase Edge Function to enable account administration.` };
    if (data?.error) return { ok: false, error: data.error };
    await refreshAll();
    return { ok: true, data };
  };
  const createAccount = (form) => adminInvoke('create', { user: form });
  const updateAccount = (id, updates) => adminInvoke('update', { userId: id, updates });
  const savePermissions = async (matrix) => {
    if (!isAdmin) return { ok: false, error: 'Administrator access required.' };
    const rows = ROLES.filter((r) => r !== 'Super Admin').map((role) => ({ role: role.toLowerCase(), permissions: matrix[role] }));
    const { error: e } = await supabase.from('role_permissions').upsert(rows, { onConflict: 'role' });
    if (e) return { ok: false, error: e.message };
    setPermissions(matrix); return { ok: true };
  };
  const clearNotifications = () => setNotifications([]);

  const value = useMemo(() => ({
    session, currentUser, users, carriers, loads, permissions, logs, notifications,
    loading, error, csrfToken, isAdmin, refreshAll, signIn, signOut, authorize,
    createCarrier, editCarrier, removeCarrier, createLoad, editLoad, removeLoad,
    addPayment, addLoadDoc, removeLoadDoc, createAccount, updateAccount,
    savePermissions, clearNotifications,
  }), [session, currentUser, users, carriers, loads, permissions, logs, notifications, loading, error, isAdmin, refreshAll, authorize]);
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export const useStore = () => {
  const value = useContext(StoreContext);
  if (!value) throw new Error('useStore must be used inside StoreProvider.');
  return value;
};
