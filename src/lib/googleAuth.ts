import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  Auth,
  getAuth,
  initializeAuth,
  browserLocalPersistence,
  browserSessionPersistence,
  inMemoryPersistence,
  browserPopupRedirectResolver,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  User,
  signOut,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

// Initialize Firebase App safely
const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

// Use localStorage/session/memory persistence instead of IndexedDB to avoid "Database is closing/hidden" errors
let authInstance: Auth;
try {
  authInstance = initializeAuth(app, {
    persistence: [browserLocalPersistence, browserSessionPersistence, inMemoryPersistence],
    popupRedirectResolver: browserPopupRedirectResolver,
  });
} catch {
  authInstance = getAuth(app);
}
export const auth = authInstance;

// Provider setup with requested Google Workspace scopes
const provider = new GoogleAuthProvider();
provider.addScope('https://www.googleapis.com/auth/spreadsheets');
provider.addScope('https://www.googleapis.com/auth/drive.file');
provider.setCustomParameters({
  prompt: 'consent select_account',
  access_type: 'offline',
});

const TOKEN_STORAGE_KEY = 'google_sheets_oauth_token';

// Load token from localStorage if available
let cachedAccessToken: string | null = null;
try {
  cachedAccessToken = localStorage.getItem(TOKEN_STORAGE_KEY);
} catch {
  cachedAccessToken = null;
}
let isSigningIn = false;

/**
 * Listener to initialize auth state on application mount
 */
export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(
    auth,
    async (user: User | null) => {
      if (user) {
        let storedToken: string | null = null;
        try {
          storedToken = localStorage.getItem(TOKEN_STORAGE_KEY);
        } catch {
          storedToken = cachedAccessToken;
        }
        if (storedToken) {
          cachedAccessToken = storedToken;
          if (onAuthSuccess) onAuthSuccess(user, storedToken);
        } else if (!isSigningIn) {
          if (onAuthFailure) onAuthFailure();
        }
      } else {
        cachedAccessToken = null;
        try {
          localStorage.removeItem(TOKEN_STORAGE_KEY);
        } catch {}
        if (onAuthFailure) onAuthFailure();
      }
    },
    (error) => {
      console.warn('Error en estado de autenticación Firebase:', error?.message || error);
      if (onAuthFailure) onAuthFailure();
    }
  );
};

let currentSignInPromise: Promise<{ user: User; accessToken: string } | null> | null = null;

/**
 * Triggers Google Popup Sign-in and retrieves the OAuth access token for Google Sheets API
 */
export const googleSignIn = async (): Promise<{ user: User; accessToken: string } | null> => {
  // If a popup operation is already in flight, return the existing promise to prevent cancelled-popup-request
  if (isSigningIn && currentSignInPromise) {
    return currentSignInPromise;
  }

  isSigningIn = true;
  currentSignInPromise = (async () => {
    try {
      const result = await signInWithPopup(auth, provider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (!credential?.accessToken) {
        throw new Error('No se obtuvo el token de acceso de Google. Inténtalo nuevamente.');
      }

      cachedAccessToken = credential.accessToken;
      try {
        localStorage.setItem(TOKEN_STORAGE_KEY, credential.accessToken);
      } catch {}
      return { user: result.user, accessToken: cachedAccessToken };
    } catch (error: any) {
      console.warn('Detalle de autenticación Google:', error?.code || error?.message);
      let userFriendlyMsg = error.message || 'Error al conectar con Google';

      if (error.code === 'auth/popup-closed-by-user') {
        userFriendlyMsg = 'Cerraste la ventana de inicio de sesión de Google antes de finalizar. Vuelve a hacer clic para autorizar.';
      } else if (error.code === 'auth/popup-blocked') {
        userFriendlyMsg = 'El navegador bloqueó la ventana emergente. Por favor permite popups para este sitio o utiliza la pestaña "Backend Apps Script" que no requiere ventanas emergentes.';
      } else if (error.code === 'auth/cancelled-popup-request') {
        // Concurrency collision: wait a moment and return null cleanly
        return null;
      } else if (
        error.code === 'auth/internal-error' ||
        String(error?.message).includes('INTERNAL ASSERTION FAILED') ||
        String(error?.message).includes('Database is closing')
      ) {
        // Firebase internal popup queue race or hidden tab storage lock
        return null;
      }

      const formattedError = new Error(userFriendlyMsg);
      (formattedError as any).code = error.code;
      throw formattedError;
    } finally {
      isSigningIn = false;
      currentSignInPromise = null;
    }
  })();

  return currentSignInPromise;
};

/**
 * Returns current cached access token or null
 */
export const getAccessToken = async (): Promise<string | null> => {
  if (!cachedAccessToken) {
    try {
      cachedAccessToken = localStorage.getItem(TOKEN_STORAGE_KEY);
    } catch {
      cachedAccessToken = null;
    }
  }
  return cachedAccessToken;
};

/**
 * Manually set or update access token in memory and localStorage
 */
export const setCachedAccessToken = (token: string | null) => {
  cachedAccessToken = token;
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {}
};

/**
 * Sign out user and clear token
 */
export const googleLogout = async () => {
  try {
    await signOut(auth);
  } catch (err: any) {
    console.warn('Advertencia al cerrar sesión de Firebase:', err?.message || err);
  } finally {
    cachedAccessToken = null;
    try {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    } catch {}
  }
};

