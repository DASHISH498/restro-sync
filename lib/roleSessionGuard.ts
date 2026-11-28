'use client';

import { supabase } from '@/lib/supabase';

export type SessionRole = 'owner' | 'staff';

const LEGACY_TOKEN_KEY = 'restro_role_session_token';

function getTokenStorageKey(restaurantId: string, role: SessionRole): string {
  return `restro_role_session_token_${restaurantId}_${role}`;
}

function generateSessionToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export function getLocalSessionToken(
  restaurantId?: string,
  role: SessionRole = 'owner'
): string | null {
  try {
    if (restaurantId) {
      const scoped = localStorage.getItem(getTokenStorageKey(restaurantId, role));
      if (scoped) return scoped;
    }
    return localStorage.getItem(LEGACY_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setLocalSessionToken(
  token: string,
  restaurantId?: string,
  role: SessionRole = 'owner'
): void {
  try {
    localStorage.setItem(LEGACY_TOKEN_KEY, token);
    if (restaurantId) {
      localStorage.setItem(getTokenStorageKey(restaurantId, role), token);
    }
  } catch {
    // Ignore storage errors
  }
}

export function clearLocalSessionToken(
  restaurantId?: string,
  role: SessionRole = 'owner'
): void {
  try {
    if (restaurantId) {
      localStorage.removeItem(getTokenStorageKey(restaurantId, role));
    }
    localStorage.removeItem(LEGACY_TOKEN_KEY);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Called right after PIN login succeeds.
 * Claims the single active slot for (restaurantId, role) and invalidates any previous login for that same role.
 */
export async function claimSingleRoleSession(
  restaurantId: string,
  role: SessionRole
): Promise<string> {
  const token = generateSessionToken();
  setLocalSessionToken(token, restaurantId, role);

  await supabase.from('active_role_sessions').upsert(
    {
      restaurant_id: restaurantId,
      role,
      session_token: token,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'restaurant_id,role' }
  );

  return token;
}

/**
 * Re-claims the active session slot for the current browser/device,
 * making this session the sole active one and invalidating any other session.
 */
export async function stayLoggedInHere(
  restaurantId: string,
  role: SessionRole
): Promise<string> {
  return claimSingleRoleSession(restaurantId, role);
}

/**
 * Checks if this browser/device still holds the active session_token for (restaurantId, role).
 * Returns false only when a different session_token is actively recorded in DB.
 */
export async function isRoleSessionActive(
  restaurantId: string,
  role: SessionRole
): Promise<boolean> {
  const localToken = getLocalSessionToken(restaurantId, role);
  if (!localToken) {
    return true;
  }

  const { data, error } = await supabase
    .from('active_role_sessions')
    .select('session_token')
    .eq('restaurant_id', restaurantId)
    .eq('role', role)
    .maybeSingle();

  if (error) {
    return true;
  }

  if (!data || !data.session_token) {
    return true;
  }

  return data.session_token === localToken;
}

/**
 * Releases the current role slot only if this browser still owns the active session_token.
 */
export async function releaseRoleSessionIfOwner(
  restaurantId: string,
  role: SessionRole
): Promise<void> {
  const localToken = getLocalSessionToken(restaurantId, role);
  clearLocalSessionToken(restaurantId, role);

  if (!localToken) return;

  await supabase
    .from('active_role_sessions')
    .delete()
    .eq('restaurant_id', restaurantId)
    .eq('role', role)
    .eq('session_token', localToken);
}