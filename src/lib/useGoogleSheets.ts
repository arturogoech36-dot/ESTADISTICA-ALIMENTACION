import { useState, useEffect, useCallback } from 'react';
import { User } from 'firebase/auth';
import { 
  initAuth, 
  googleSignIn, 
  getAccessToken, 
  googleLogout,
  setCachedAccessToken 
} from './googleAuth';
import { 
  createGoogleSpreadsheet, 
  syncAllTabsToGoogleSheets, 
  appendItemsToGoogleSheets 
} from './googleSheetsSync';
import { InventoryItem } from '../types';
import { MASTER_CATALOG } from '../data/masterCatalog';

const STORAGE_SHEET_ID_KEY = 'google_sheets_spreadsheet_id';
const STORAGE_SHEET_URL_KEY = 'google_sheets_spreadsheet_url';
const STORAGE_AUTO_SYNC_KEY = 'google_sheets_auto_sync';
const STORAGE_APPS_SCRIPT_URL_KEY = 'google_apps_script_url';

export async function sendToAppsScript(url: string, bodyObj: any): Promise<any> {
  const cleanUrl = url.trim();
  try {
    const res = await fetch(cleanUrl, {
      method: 'POST',
      mode: 'cors',
      redirect: 'follow',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(bodyObj),
    });

    try {
      return await res.json();
    } catch {
      return { success: true, message: 'Datos transmitidos a Google Apps Script correctamente.' };
    }
  } catch (clientErr) {
    console.warn('Direct Apps Script fetch failed, attempting server proxy fallback...', clientErr);
    try {
      const proxyRes = await fetch('/api/apps-script-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: cleanUrl, payload: bodyObj }),
      });
      const proxyData = await proxyRes.json();
      if (proxyData.success) {
        return proxyData.data || { success: true };
      }
    } catch (proxyErr) {
      console.error('Server proxy fallback failed:', proxyErr);
    }
    throw clientErr;
  }
}

export async function pingAppsScript(url: string): Promise<any> {
  const cleanUrl = url.trim();
  const testUrl = cleanUrl.includes('?') ? `${cleanUrl}&action=ping` : `${cleanUrl}?action=ping`;
  try {
    const res = await fetch(testUrl, {
      method: 'GET',
      mode: 'cors',
      redirect: 'follow',
    });
    if (res.ok) {
      return await res.json();
    }
  } catch (clientErr) {
    console.warn('Direct Apps Script ping failed, trying proxy...', clientErr);
  }

  // Fallback to proxy
  const proxyRes = await fetch('/api/apps-script-sync', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: cleanUrl, payload: { action: 'ping' } }),
  });
  if (!proxyRes.ok) {
    throw new Error('No se pudo establecer conexión con Apps Script.');
  }
  const proxyData = await proxyRes.json();
  return proxyData.data || { success: true, message: 'Apps Script responde correctamente vía proxy.' };
}

export function useGoogleSheets() {
  const [user, setUser] = useState<User | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [spreadsheetId, setSpreadsheetId] = useState<string | null>(() => 
    localStorage.getItem(STORAGE_SHEET_ID_KEY) || '1UBoFMu013zpAnxz5A7pKRtRcV8tyviQIDy7tY2ILH9E'
  );
  const [spreadsheetUrl, setSpreadsheetUrl] = useState<string | null>(() => 
    localStorage.getItem(STORAGE_SHEET_URL_KEY) || 'https://docs.google.com/spreadsheets/d/1UBoFMu013zpAnxz5A7pKRtRcV8tyviQIDy7tY2ILH9E/edit'
  );
  const [appsScriptUrl, setAppsScriptUrlState] = useState<string | null>(() =>
    localStorage.getItem(STORAGE_APPS_SCRIPT_URL_KEY)
  );
  const [autoSync, setAutoSync] = useState<boolean>(() => {
    const saved = localStorage.getItem(STORAGE_AUTO_SYNC_KEY);
    return saved !== null ? saved === 'true' : true;
  });
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'success' | 'error'>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isLoadingAuth, setIsLoadingAuth] = useState<boolean>(true);

  // Sync settings with server on mount
  useEffect(() => {
    fetch('/api/settings')
      .then((r) => r.json())
      .then((data) => {
        if (data.success && data.settings) {
          if (data.settings.appsScriptUrl && !appsScriptUrl) {
            setAppsScriptUrlState(data.settings.appsScriptUrl);
            localStorage.setItem(STORAGE_APPS_SCRIPT_URL_KEY, data.settings.appsScriptUrl);
          }
          if (data.settings.spreadsheetId) {
            setSpreadsheetId(data.settings.spreadsheetId);
            localStorage.setItem(STORAGE_SHEET_ID_KEY, data.settings.spreadsheetId);
          }
        }
      })
      .catch(() => {});
  }, []);

  // Initialize Firebase auth state listener
  useEffect(() => {
    const unsubscribe = initAuth(
      (authenticatedUser) => {
        setUser(authenticatedUser);
        setIsAuthenticated(true);
        setIsLoadingAuth(false);
      },
      () => {
        setUser(null);
        setIsAuthenticated(false);
        setIsLoadingAuth(false);
      }
    );
    return () => unsubscribe();
  }, []);

  // Save autoSync setting
  const toggleAutoSync = (enabled: boolean) => {
    setAutoSync(enabled);
    localStorage.setItem(STORAGE_AUTO_SYNC_KEY, String(enabled));
  };

  // Save Apps Script URL
  const saveAppsScriptUrl = (url: string) => {
    const clean = url.trim();
    if (clean) {
      setAppsScriptUrlState(clean);
      localStorage.setItem(STORAGE_APPS_SCRIPT_URL_KEY, clean);
      fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ appsScriptUrl: clean }),
      }).catch(() => {});
    } else {
      setAppsScriptUrlState(null);
      localStorage.removeItem(STORAGE_APPS_SCRIPT_URL_KEY);
      fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ appsScriptUrl: '' }),
      }).catch(() => {});
    }
  };

  // Test Apps Script connection
  const testAppsScriptConnection = async (customUrl?: string) => {
    const targetUrl = (customUrl || appsScriptUrl || '').trim();
    if (!targetUrl) {
      throw new Error('Debes ingresar la URL de la aplicación web de Google Apps Script.');
    }
    return await pingAppsScript(targetUrl);
  };

  // Sign in with Google
  const login = async () => {
    setErrorMessage(null);
    try {
      const res = await googleSignIn();
      if (res) {
        setUser(res.user);
        setIsAuthenticated(true);
        return res;
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Error al iniciar sesión con Google');
      throw err;
    }
  };

  // Logout from Google
  const logout = async () => {
    await googleLogout();
    setUser(null);
    setIsAuthenticated(false);
    setCachedAccessToken(null);
  };

  // Re-authenticate with Google / Retry sync
  const reconnect = async (inventory?: InventoryItem[]) => {
    setErrorMessage(null);
    setSyncStatus('syncing');

    // 1. If Apps Script backend is available, priority sync with zero OAuth friction
    if (appsScriptUrl && inventory) {
      try {
        await sendToAppsScript(appsScriptUrl, {
          action: 'syncAll',
          items: inventory,
          catalog: MASTER_CATALOG,
        });
        setSyncStatus('success');
        setLastSyncedAt(new Date().toLocaleTimeString('es-CL'));
        return;
      } catch (gasErr: any) {
        console.warn('Sync via Apps Script warning:', gasErr);
      }
    }

    // 2. Direct OAuth re-authentication
    try {
      await googleLogout();
      setUser(null);
      setIsAuthenticated(false);
      setCachedAccessToken(null);
      const res = await googleSignIn();
      if (res) {
        setUser(res.user);
        setIsAuthenticated(true);
        if (spreadsheetId && inventory) {
          try {
            await syncAllTabsToGoogleSheets(res.accessToken, spreadsheetId, inventory);
            setSyncStatus('success');
            setLastSyncedAt(new Date().toLocaleTimeString('es-CL'));
          } catch (syncErr: any) {
            console.warn('Sync error after OAuth reconnect:', syncErr);
            setSyncStatus('error');
            setErrorMessage(syncErr.message || 'Error al sincronizar datos por Google Sheets OAuth');
          }
        }
        return res;
      }
    } catch (err: any) {
      setSyncStatus('error');
      setErrorMessage(err.message || 'Error al reconectar con Google');
    }
  };

  // Create a brand new Google Sheet
  const createNewSheet = async (inventory: InventoryItem[], title?: string) => {
    setErrorMessage(null);
    let token = await getAccessToken();

    if (!token || !isAuthenticated) {
      const res = await login();
      token = res?.accessToken || null;
    }

    if (!token) {
      throw new Error('Debes iniciar sesión con tu cuenta de Google.');
    }

    setSyncStatus('syncing');
    try {
      const sheetInfo = await createGoogleSpreadsheet(token, title);
      setSpreadsheetId(sheetInfo.spreadsheetId);
      setSpreadsheetUrl(sheetInfo.spreadsheetUrl);

      localStorage.setItem(STORAGE_SHEET_ID_KEY, sheetInfo.spreadsheetId);
      localStorage.setItem(STORAGE_SHEET_URL_KEY, sheetInfo.spreadsheetUrl);

      // Perform initial full sync
      await syncAllTabsToGoogleSheets(token, sheetInfo.spreadsheetId, inventory);

      setSyncStatus('success');
      setLastSyncedAt(new Date().toLocaleTimeString('es-CL'));
      return sheetInfo;
    } catch (err: any) {
      setSyncStatus('error');
      setErrorMessage(err.message || 'Error al crear la planilla de Google Sheets');
      throw err;
    }
  };

  // Link existing Google Sheet ID
  const linkExistingSheet = async (id: string, inventory: InventoryItem[]) => {
    setErrorMessage(null);
    const cleanId = id.trim();
    if (!cleanId) return;

    let token = await getAccessToken();
    if (!token || !isAuthenticated) {
      const res = await login();
      token = res?.accessToken || null;
    }

    if (!token) {
      throw new Error('Debes iniciar sesión con tu cuenta de Google.');
    }

    setSyncStatus('syncing');
    try {
      const url = `https://docs.google.com/spreadsheets/d/${cleanId}/edit`;
      setSpreadsheetId(cleanId);
      setSpreadsheetUrl(url);

      localStorage.setItem(STORAGE_SHEET_ID_KEY, cleanId);
      localStorage.setItem(STORAGE_SHEET_URL_KEY, url);

      await syncAllTabsToGoogleSheets(token, cleanId, inventory);

      setSyncStatus('success');
      setLastSyncedAt(new Date().toLocaleTimeString('es-CL'));
    } catch (err: any) {
      setSyncStatus('error');
      setErrorMessage(err.message || 'Error vinculando Google Sheet.');
      throw err;
    }
  };

  // Manually trigger full sync (via Apps Script Web App OR Google Sheets OAuth API)
  const syncNow = async (inventory: InventoryItem[]) => {
    setErrorMessage(null);
    setSyncStatus('syncing');

    let gasSuccess = false;
    let oauthSuccess = false;

    // 1. If Apps Script URL is configured, sync via Apps Script backend
    if (appsScriptUrl) {
      try {
        await sendToAppsScript(appsScriptUrl, {
          action: 'syncAll',
          items: inventory,
          catalog: MASTER_CATALOG,
        });
        gasSuccess = true;
      } catch (err: any) {
        console.warn('Fallo en sincronización por Google Apps Script:', err);
      }
    }

    // 2. Only if Apps Script was not configured or failed, attempt Direct Sheets API via OAuth
    if (!gasSuccess && spreadsheetId) {
      try {
        const token = await getAccessToken();
        if (token) {
          await syncAllTabsToGoogleSheets(token, spreadsheetId, inventory);
          oauthSuccess = true;
        }
      } catch (err: any) {
        console.warn('Fallo en sincronización por Google Sheets API directa:', err);
      }
    }

    if (gasSuccess || oauthSuccess) {
      setSyncStatus('success');
      setLastSyncedAt(new Date().toLocaleTimeString('es-CL'));
    } else {
      if (!appsScriptUrl && !spreadsheetId) {
        setSyncStatus('error');
        setErrorMessage('Configura la URL de Google Apps Script o conecta tu cuenta de Google Sheets para sincronizar.');
      } else {
        setSyncStatus('error');
        setErrorMessage('No se pudo completar la sincronización. Revisa tu conexión.');
      }
    }
  };

  // Automatically append new items if autoSync is active
  const triggerAutoSyncNewItems = useCallback(
    async (newItems: InventoryItem[], fullInventory: InventoryItem[]) => {
      if (!autoSync) return;
      if (!appsScriptUrl && !spreadsheetId) return;

      setSyncStatus('syncing');

      // Primary: Google Apps Script Web App
      if (appsScriptUrl) {
        try {
          await sendToAppsScript(appsScriptUrl, {
            action: 'appendItems',
            newItems,
            fullInventory,
            catalog: MASTER_CATALOG,
          });
          setSyncStatus('success');
          setErrorMessage(null);
          setLastSyncedAt(new Date().toLocaleTimeString('es-CL'));
          return;
        } catch (err: any) {
          console.warn('Auto-sync Apps Script error:', err);
        }
      }

      // Secondary: Direct Google Sheets API via OAuth
      if (spreadsheetId) {
        const token = await getAccessToken();
        if (token) {
          try {
            await appendItemsToGoogleSheets(token, spreadsheetId, newItems, fullInventory);
            setSyncStatus('success');
            setErrorMessage(null);
            setLastSyncedAt(new Date().toLocaleTimeString('es-CL'));
            return;
          } catch (err: any) {
            console.warn('Auto-sync OAuth error:', err);
          }
        }
      }

      setSyncStatus('error');
      setErrorMessage('Sincronización pausada: Por favor reconecta tu planilla o verifica la URL de Google Apps Script.');
    },
    [autoSync, appsScriptUrl, spreadsheetId]
  );

  // Automatically sync full inventory on edits/deletions
  const triggerAutoSyncFullUpdate = useCallback(
    async (fullInventory: InventoryItem[]) => {
      if (!autoSync) return;
      if (!appsScriptUrl && !spreadsheetId) return;

      setSyncStatus('syncing');

      if (appsScriptUrl) {
        try {
          await sendToAppsScript(appsScriptUrl, {
            action: 'syncAll',
            items: fullInventory,
            catalog: MASTER_CATALOG,
          });
          setSyncStatus('success');
          setErrorMessage(null);
          setLastSyncedAt(new Date().toLocaleTimeString('es-CL'));
          return;
        } catch (err: any) {
          console.warn('Auto-sync full Apps Script error:', err);
        }
      }

      if (spreadsheetId) {
        const token = await getAccessToken();
        if (token) {
          try {
            await syncAllTabsToGoogleSheets(token, spreadsheetId, fullInventory);
            setSyncStatus('success');
            setErrorMessage(null);
            setLastSyncedAt(new Date().toLocaleTimeString('es-CL'));
            return;
          } catch (err: any) {
            console.warn('Auto-sync full OAuth error:', err);
          }
        }
      }

      setSyncStatus('error');
      setErrorMessage('Sincronización pausada: Por favor reconecta tu planilla o verifica la URL de Google Apps Script.');
    },
    [autoSync, appsScriptUrl, spreadsheetId]
  );

  return {
    user,
    isAuthenticated,
    spreadsheetId,
    spreadsheetUrl,
    appsScriptUrl,
    saveAppsScriptUrl,
    testAppsScriptConnection,
    autoSync,
    toggleAutoSync,
    syncStatus,
    lastSyncedAt,
    errorMessage,
    isLoadingAuth,
    login,
    logout,
    reconnect,
    createNewSheet,
    linkExistingSheet,
    syncNow,
    triggerAutoSyncNewItems,
    triggerAutoSyncFullUpdate,
  };
}
