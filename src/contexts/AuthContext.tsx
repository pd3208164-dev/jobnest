import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase, isSchemaMissingError } from '../lib/supabase';
import type { Profile, UserRole } from '../types/database';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  schemaMissing: boolean;
  unreadNotifications: number;
  setSchemaMissing: (val: boolean) => void;
  refreshProfile: () => Promise<void>;
  refreshUnreadCount: () => Promise<void>;
  signIn: (
    email: string,
    password: string
  ) => Promise<{ error: string | null; needsEmailConfirmation?: boolean }>;
  signUp: (params: {
    email: string;
    password: string;
    fullName: string;
    role: 'job_seeker' | 'recruiter';
  }) => Promise<{ error: string | null; needsEmailConfirmation?: boolean }>;
  resendConfirmation: (email: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  getDashboardPath: (role?: UserRole | null) => string;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function getDashboardPath(role?: UserRole | null): string {
  if (role === 'admin') return '/dashboard/admin';
  if (role === 'recruiter') return '/dashboard/recruiter';
  return '/dashboard/seeker';
}

function getSafeSignupRole(raw: unknown): 'job_seeker' | 'recruiter' {
  return String(raw ?? '').toLowerCase() === 'recruiter'
    ? 'recruiter'
    : 'job_seeker';
}

function buildFallbackFullName(authUser: User): string {
  const metaName =
    typeof authUser.user_metadata?.full_name === 'string'
      ? authUser.user_metadata.full_name.trim()
      : '';
  if (metaName) return metaName;
  const email = authUser.email?.trim() || '';
  if (email.includes('@')) return email.split('@')[0];
  return 'JobNest Member';
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [schemaMissing, setSchemaMissing] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  const ensureAndLoadProfile = useCallback(async (authUser: User) => {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', authUser.id)
      .maybeSingle();

    if (error) {
      if (isSchemaMissingError(error)) {
        setSchemaMissing(true);
      } else {
        console.error('[JobNest] Error loading profile:', error);
      }
      setProfile(null);
      return null;
    }

    setSchemaMissing(false);

    if (data) {
      setProfile(data as Profile);
      return data as Profile;
    }

    // Backfill profile if this account signed up before db/schema.sql created the trigger
    const safeRole = getSafeSignupRole(authUser.user_metadata?.role);
    const { data: created, error: insertError } = await supabase
      .from('profiles')
      .upsert(
        {
          id: authUser.id,
          email: authUser.email ?? `${authUser.id}@users.local`,
          full_name: buildFallbackFullName(authUser),
          role: safeRole,
        },
        { onConflict: 'id', ignoreDuplicates: true }
      )
      .select('*')
      .maybeSingle();

    if (insertError) {
      if (isSchemaMissingError(insertError)) {
        setSchemaMissing(true);
      } else {
        console.error('[JobNest] Error auto-creating profile row:', insertError);
      }
      setProfile(null);
      return null;
    }

    if (created) {
      setProfile(created as Profile);
      return created as Profile;
    }

    // Re-select in case ignoreDuplicates skipped returning the existing row
    const { data: refetched } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', authUser.id)
      .maybeSingle();

    setProfile((refetched as Profile | null) ?? null);
    return (refetched as Profile | null) ?? null;
  }, []);

  const loadUnreadCount = useCallback(async (userId: string) => {
    const { count, error } = await supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('is_read', false);

    if (!error && typeof count === 'number') {
      setUnreadNotifications(count);
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!user) return;
    await ensureAndLoadProfile(user);
  }, [user, ensureAndLoadProfile]);

  const refreshUnreadCount = useCallback(async () => {
    if (!user?.id) {
      setUnreadNotifications(0);
      return;
    }
    await loadUnreadCount(user.id);
  }, [user?.id, loadUnreadCount]);

  useEffect(() => {
    let active = true;

    supabase.auth
      .getSession()
      .then(async ({ data, error }) => {
        if (!active) return;
        if (error) {
          console.error('[JobNest] getSession error:', error);
        }
        setSession(data.session);
        setUser(data.session?.user ?? null);
        if (data.session?.user) {
          await Promise.all([
            ensureAndLoadProfile(data.session.user),
            loadUnreadCount(data.session.user.id),
          ]);
        }
        if (active) setLoading(false);
      })
      .catch((err) => {
        console.error('[JobNest] Failed to restore session:', err);
        if (active) setLoading(false);
      });

    // Defer Supabase table queries out of onAuthStateChange callback to prevent auth lock deadlocks
    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, nextSession) => {
        if (!active) return;
        setSession(nextSession);
        setUser(nextSession?.user ?? null);

        if (nextSession?.user) {
          const authUser = nextSession.user;
          window.setTimeout(() => {
            if (!active) return;
            Promise.all([
              ensureAndLoadProfile(authUser),
              loadUnreadCount(authUser.id),
            ]).finally(() => {
              if (active) setLoading(false);
            });
          }, 0);
        } else {
          setProfile(null);
          setUnreadNotifications(0);
          setLoading(false);
        }
      }
    );

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [ensureAndLoadProfile, loadUnreadCount]);

  const signIn = async (email: string, password: string) => {
    const cleanEmail = email.trim().toLowerCase();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });

    if (error) {
      const msg = error.message || 'Unable to sign in.';
      const needsEmailConfirmation = msg
        .toLowerCase()
        .includes('email not confirmed');
      return { error: msg, needsEmailConfirmation };
    }

    if (data.user) {
      setSession(data.session);
      setUser(data.user);
      await Promise.all([
        ensureAndLoadProfile(data.user),
        loadUnreadCount(data.user.id),
      ]);
    }

    return { error: null };
  };

  const signUp = async ({
    email,
    password,
    fullName,
    role,
  }: {
    email: string;
    password: string;
    fullName: string;
    role: 'job_seeker' | 'recruiter';
  }) => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = fullName.trim();
    const safeRole: 'job_seeker' | 'recruiter' =
      role === 'recruiter' ? 'recruiter' : 'job_seeker';

    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        data: {
          full_name: cleanName,
          role: safeRole,
        },
        emailRedirectTo: `${window.location.origin}/login`,
      },
    });

    if (error) {
      const rawMsg = error.message || 'Unable to create account.';
      if (rawMsg.toLowerCase().includes('database error saving new user')) {
        setSchemaMissing(true);
        return {
          error:
            'Supabase could not save your user profile yet. Run db/schema.sql in your Supabase SQL Editor, then try signing up again.',
        };
      }
      return { error: rawMsg };
    }

    // Supabase returns empty identities when email already exists and confirmation is enabled
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return {
        error: 'An account with this email already exists. Try signing in instead.',
      };
    }

    // If session is returned immediately (email confirmation disabled), ensure profile row exists
    if (data.session && data.user) {
      setSession(data.session);
      setUser(data.user);

      const { error: profileError } = await supabase.from('profiles').upsert(
        {
          id: data.user.id,
          email: data.user.email ?? cleanEmail,
          full_name: cleanName,
          role: safeRole,
        },
        { onConflict: 'id', ignoreDuplicates: true }
      );

      if (profileError) {
        if (isSchemaMissingError(profileError)) {
          setSchemaMissing(true);
        } else {
          console.error('[JobNest] Profile creation error after signup:', profileError);
        }
      }

      await Promise.all([
        ensureAndLoadProfile(data.user),
        loadUnreadCount(data.user.id),
      ]);

      return { error: null, needsEmailConfirmation: false };
    }

    return { error: null, needsEmailConfirmation: true };
  };

  const resendConfirmation = async (email: string) => {
    const cleanEmail = email.trim().toLowerCase();
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: cleanEmail,
      options: {
        emailRedirectTo: `${window.location.origin}/login`,
      },
    });
    if (error) return { error: error.message };
    return { error: null };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setSession(null);
    setUser(null);
    setProfile(null);
    setUnreadNotifications(0);
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile,
        loading,
        schemaMissing,
        unreadNotifications,
        setSchemaMissing,
        refreshProfile,
        refreshUnreadCount,
        signIn,
        signUp,
        resendConfirmation,
        signOut,
        getDashboardPath,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
