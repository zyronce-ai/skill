/**
 * Firebase ki setting .env se aati hai (ya GitHub Secrets se build ke waqt).
 * Ye value secret nahi hoti (browser mein dikhti hai), asli suraksha
 * firestore.rules se aati hai.
 */

export interface FbConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
  messagingSenderId: string;
  storageBucket?: string;
}

const env = import.meta.env as unknown as Record<string, string | undefined>;

export const fbConfig: FbConfig = {
  apiKey: env.VITE_FB_API_KEY ?? '',
  authDomain: env.VITE_FB_AUTH_DOMAIN ?? '',
  projectId: env.VITE_FB_PROJECT_ID ?? '',
  appId: env.VITE_FB_APP_ID ?? '',
  messagingSenderId: env.VITE_FB_MESSAGING_SENDER_ID ?? '',
  storageBucket: env.VITE_FB_STORAGE_BUCKET,
};

export const isConfigured = Boolean(fbConfig.apiKey && fbConfig.projectId && fbConfig.appId);

/** Username ko internal email bana do: raju -> raju@karkhana.app */
export const LOGIN_DOMAIN = 'karkhana.app';

export const APP_VERSION = (env.VITE_APP_VERSION as string) || 'dev';
