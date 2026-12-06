import { initializeApp, getApp, getApps, FirebaseApp } from 'firebase/app';
import { getFirestore, Firestore, doc, getDocFromServer } from 'firebase/firestore';
import {
  getAuth,
  Auth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import { analyticsService } from '../analytics';
import configRaw from '../../firebase-applet-config.json';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

interface FirebaseServiceConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  firestoreDatabaseId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
}

const firebaseConfig: FirebaseServiceConfig = {
  apiKey: configRaw.apiKey,
  authDomain: configRaw.authDomain,
  projectId: configRaw.projectId,
  firestoreDatabaseId: configRaw.firestoreDatabaseId,
  storageBucket: configRaw.storageBucket,
  messagingSenderId: configRaw.messagingSenderId,
  appId: configRaw.appId,
};

class FirebaseService {
  private static instance: FirebaseService;
  private app: FirebaseApp | null = null;
  private db: Firestore | null = null;
  private auth: Auth | null = null;
  private isFirebaseEnabled: boolean = true;
  private currentUser: User | null = null;
  private authListeners: Set<(user: User | null) => void> = new Set();
  private connectionTested: boolean = false;
  private connectionStatus: 'checking' | 'connected' | 'offline' = 'checking';

  private constructor() {
    this.checkConfigValidity();
    if (this.isFirebaseEnabled && typeof window !== 'undefined') {
      try {
        this.getAuth();
        this.getFirestore();
        void this.testConnection();
      } catch (e) {
        console.warn('[Firebase] Deferred initialization:', e);
      }
    }
  }

  public static getInstance(): FirebaseService {
    if (!FirebaseService.instance) {
      FirebaseService.instance = new FirebaseService();
    }
    return FirebaseService.instance;
  }

  private checkConfigValidity() {
    if (
      !firebaseConfig.apiKey ||
      firebaseConfig.apiKey.includes('YOUR_') ||
      !firebaseConfig.projectId ||
      firebaseConfig.projectId === 'remixed-project-id'
    ) {
      console.warn('[Firebase] Invalid or template Firebase credentials found. Operating in Local mode.');
      this.isFirebaseEnabled = false;
      this.connectionStatus = 'offline';
    }
  }

  public setFirebaseEnabled(enabled: boolean) {
    this.isFirebaseEnabled = enabled;
  }

  public getFirebaseEnabled(): boolean {
    return this.isFirebaseEnabled;
  }

  public getConnectionStatus(): 'checking' | 'connected' | 'offline' {
    return this.connectionStatus;
  }

  public getApp(): FirebaseApp {
    if (!this.isFirebaseEnabled) {
      throw new Error('Firebase is disabled or unconfigured.');
    }
    if (!this.app) {
      try {
        if (getApps().length > 0) {
          this.app = getApp();
        } else {
          this.app = initializeApp(firebaseConfig);
        }
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : String(e);
        this.isFirebaseEnabled = false;
        this.connectionStatus = 'offline';
        analyticsService.logCrash('loading', `Firebase App initialization failed: ${msg}`);
        throw e;
      }
    }
    return this.app;
  }

  public getFirestore(): Firestore {
    const app = this.getApp();
    if (!this.db) {
      try {
        if (firebaseConfig.firestoreDatabaseId) {
          this.db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
        } else {
          this.db = getFirestore(app);
        }
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : String(e);
        analyticsService.logCrash('loading', `Firestore initialization failed: ${msg}`);
        throw e;
      }
    }
    return this.db;
  }

  public async testConnection(): Promise<'connected' | 'offline'> {
    if (!this.isFirebaseEnabled) {
      this.connectionStatus = 'offline';
      return 'offline';
    }
    if (this.connectionTested) {
      return this.connectionStatus === 'offline' ? 'offline' : 'connected';
    }
    this.connectionTested = true;
    try {
      const db = this.getFirestore();
      await getDocFromServer(doc(db, 'test', 'connection'));
      this.connectionStatus = 'connected';
    } catch (error) {
      if (error instanceof Error && error.message.includes('the client is offline')) {
        console.error('Please check your Firebase configuration.');
        this.connectionStatus = 'offline';
      } else {
        // Server responded (e.g., permission-denied on unexposed test doc), confirming online connectivity
        this.connectionStatus = 'connected';
      }
    }
    return this.connectionStatus === 'offline' ? 'offline' : 'connected';
  }

  public getAuth(): Auth {
    const app = this.getApp();
    if (!this.auth) {
      try {
        this.auth = getAuth(app);
        this.currentUser = this.auth.currentUser;
        onAuthStateChanged(this.auth, (user) => {
          this.currentUser = user;
          this.authListeners.forEach((cb) => cb(user));
          if (user) {
            analyticsService.trackEvent('session_start', {
              uid: user.uid,
              is_anonymous: user.isAnonymous,
            });
          }
        });
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : String(e);
        analyticsService.logCrash('loading', `Firebase Auth initialization failed: ${msg}`);
        throw e;
      }
    }
    return this.auth;
  }

  public onAuthChange(listener: (user: User | null) => void): () => void {
    this.authListeners.add(listener);
    if (this.isFirebaseEnabled) {
      try {
        this.getAuth();
      } catch {
        // Ignore if disabled
      }
    }
    listener(this.currentUser);
    return () => {
      this.authListeners.delete(listener);
    };
  }

  public async signInWithGoogle(): Promise<User | null> {
    if (!this.isFirebaseEnabled) {
      return null;
    }
    try {
      const auth = this.getAuth();
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const result = await signInWithPopup(auth, provider);
      this.currentUser = result.user;
      return result.user;
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      analyticsService.logCrash('network', `Google Auth SignIn failed: ${msg}`);
      return null;
    }
  }

  public async signOutUser(): Promise<void> {
    if (!this.isFirebaseEnabled || !this.auth) return;
    await signOut(this.auth);
    this.currentUser = null;
  }

  public getCurrentUser(): User | null {
    return this.currentUser;
  }

  public handleFirestoreError(
    error: unknown,
    operationType: OperationType,
    path: string | null
  ): never {
    const auth = this.auth;
    const errInfo: FirestoreErrorInfo = {
      error: error instanceof Error ? error.message : String(error),
      authInfo: {
        userId: auth?.currentUser?.uid ?? null,
        email: auth?.currentUser?.email ?? null,
        emailVerified: auth?.currentUser?.emailVerified ?? null,
        isAnonymous: auth?.currentUser?.isAnonymous ?? null,
        tenantId: auth?.currentUser?.tenantId ?? null,
        providerInfo:
          auth?.currentUser?.providerData?.map((provider) => ({
            providerId: provider.providerId,
            email: provider.email,
          })) || [],
      },
      operationType,
      path,
    };
    console.error('Firestore Error: ', JSON.stringify(errInfo));
    throw new Error(JSON.stringify(errInfo));
  }
}

export const firebaseService = FirebaseService.getInstance();
