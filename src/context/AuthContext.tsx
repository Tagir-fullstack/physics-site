import { Fragment, createContext, useCallback, useContext, useMemo, useEffect, useState, type ReactNode } from 'react';
import { AccessPreviewContext } from '../lib/accessPreview';
import { useLocation } from 'react-router-dom';
import { useUser, useClerk, useAuth as useClerkAuth } from '@clerk/clerk-react';
import type {
  AuthContextType,
  AuthUser,
  Profile,
  UserRole,
} from '../types/auth';

const AuthContext = createContext<AuthContextType | null>(null);

function toProfile(user: ReturnType<typeof useUser>['user']): Profile | null {
  if (!user) return null;
  const meta = {
    ...(user.publicMetadata ?? {}),
    ...(user.unsafeMetadata ?? {}),
  } as Record<string, unknown>;
  return {
    id: user.id,
    email: user.primaryEmailAddress?.emailAddress ?? null,
    full_name: typeof meta.full_name === 'string' && meta.full_name.trim() ? meta.full_name.trim() : user.fullName,
    first_name: typeof meta.first_name === 'string' ? meta.first_name : user.firstName ?? '',
    last_name: typeof meta.last_name === 'string' ? meta.last_name : user.lastName ?? '',
    avatar_url: user.imageUrl,
    role: (meta.role as UserRole) ?? 'pupil',
    grade: meta.grade as number | undefined,
    course: meta.course as number | undefined,
    institution: meta.institution as string | undefined,
    city: meta.city as string | undefined,
    subject: meta.subject as string | undefined,
    experience: meta.experience as number | undefined,
    profile_completed: Boolean(meta.profile_completed),
    created_at: user.createdAt?.toISOString() ?? new Date().toISOString(),
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const { pathname: navigationKey } = useLocation();
  const { isLoaded, user } = useUser();
  const { signOut: clerkSignOut, session } = useClerk();
  const { getToken } = useClerkAuth();
  const [access, setAccess] = useState<{ userId: string; premium: boolean; navigationKey: string; role: string; liteUntil: string | null } | null>(null);
  const userId = user?.id;
  const [checkedAt,setCheckedAt]=useState(()=>Date.now());
  const [previewUsers, setPreviewUsers] = useState<string[]>(() => {
    try { const value: unknown = JSON.parse(sessionStorage.getItem('physez-basic-preview') || '[]'); return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : []; }
    catch { return []; }
  });
  const [litePreviewUsers,setLitePreviewUsers]=useState<string[]>(()=>{
    try { const value:unknown=JSON.parse(sessionStorage.getItem('physez-lite-preview')||'[]');return Array.isArray(value)?value.filter((id):id is string=>typeof id==='string'):[] } catch {return []}
  });
  useEffect(() => {
    if (!userId) return;
    let live = true;
    let request = 0;
    const refresh = async () => {
      const current = ++request;
      setCheckedAt(Date.now());
      try {
        const token = await getToken();
        if (!token) throw Error('Missing session');
        const response = await fetch('/api/account', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
        if (!response.ok) throw Error('Access unavailable');
        const result = await response.json();
        if (live && current === request) setAccess({ userId, navigationKey, role: result.userId === userId ? result.role : 'user', premium: result.userId === userId && result.isPremium === true, liteUntil: result.userId===userId&&typeof result.liteUntil==='string'?result.liteUntil:null });
      } catch { if (live && current === request) setAccess({ userId, navigationKey, role: 'user', premium: false, liteUntil:null }); }
    };
    void refresh();
    const listener = () => { void refresh(); };
    const interval = window.setInterval(listener, 60000);
    window.addEventListener('billing-access-changed', listener);
    window.addEventListener('focus', listener);
    return () => { live = false; clearInterval(interval); window.removeEventListener('billing-access-changed', listener); window.removeEventListener('focus', listener); };
  }, [userId, getToken, navigationKey]);
  const currentAccess = access?.userId === userId && access?.navigationKey === navigationKey;
  const premium = currentAccess && access?.premium === true;

  const isBasicPreview = Boolean(access?.userId === userId && access?.premium && userId && previewUsers.includes(userId));
  const isLitePreview=Boolean(access?.userId === userId && access?.premium && userId && !isBasicPreview && litePreviewUsers.includes(userId));
  const effectivePremium = premium && !isBasicPreview && !isLitePreview;
  const setBasicPreview = useCallback((enabled: boolean) => {
    if (!userId || !premium) return;
    if(enabled)setLitePreviewUsers(previous=>{const next=previous.filter(id=>id!==userId);try{sessionStorage.setItem('physez-lite-preview',JSON.stringify(next))}catch{/* In-memory preview. */}return next});
    setPreviewUsers(previous => {
      const next = previous.filter(id => id !== userId);
      if (enabled) next.push(userId);
      try { sessionStorage.setItem('physez-basic-preview', JSON.stringify(next)); } catch { /* In-memory preview still works. */ }
      return next;
    });
  }, [userId, premium]);

  const setLitePreview=useCallback((enabled:boolean)=>{
    if(!userId||!premium)return;
    setBasicPreview(false);
    setLitePreviewUsers(previous=>{const next=previous.filter(id=>id!==userId);if(enabled)next.push(userId);try{sessionStorage.setItem('physez-lite-preview',JSON.stringify(next))}catch{/* In-memory preview. */}return next});
  },[userId,premium,setBasicPreview]);

  const value = useMemo<AuthContextType>(() => {
    const authUser: AuthUser | null = user
      ? {
          id: user.id,
          email: user.primaryEmailAddress?.emailAddress ?? '',
          fullName: user.fullName,
          avatarUrl: user.imageUrl,
        }
      : null;

    return {
      user: authUser,
      profile: toProfile(user),
      subscription: null,
      isLoading: !isLoaded || Boolean(userId && !currentAccess),
      canMonitor: effectivePremium && (access?.role === 'owner' || access?.role === 'admin'),
      isPremium: effectivePremium,
      isLite: !isBasicPreview && (premium || Boolean(currentAccess&&access?.liteUntil&&Date.parse(access.liteUntil)>checkedAt)),
      liteUntil: access?.userId===userId?access?.liteUntil??null:null,
      canPreviewBasic: premium,
      isBasicPreview,
      isLitePreview,
      setBasicPreview,
      setLitePreview,
      signOut: async () => {
        if (session) await clerkSignOut({ sessionId: session.id });
      },
      hasFeature: () => effectivePremium,
      updateProfile: async (data: Partial<Profile>) => {
        if (!user) throw new Error('Not authenticated');
        const nextMeta: Record<string, unknown> = { ...(user.unsafeMetadata ?? {}) };
        const editableFields = new Set(['full_name', 'first_name', 'last_name', 'role', 'grade', 'course', 'institution', 'city', 'subject', 'experience', 'profile_completed']);
        for (const [key, val] of Object.entries(data)) {
          if (val !== undefined && editableFields.has(key)) nextMeta[key] = val;
        }
        await user.update({ unsafeMetadata: nextMeta });
        await user.reload();
      },
    };
  }, [currentAccess, isLoaded, user, userId, access, checkedAt, clerkSignOut, session, premium, effectivePremium, isBasicPreview, isLitePreview, setBasicPreview, setLitePreview]);

  return <AuthContext.Provider value={value}><AccessPreviewContext.Provider value={isBasicPreview ? 'basic' : isLitePreview ? 'lite' : null}><Fragment key={userId ?? 'guest'}>{children}</Fragment></AccessPreviewContext.Provider></AuthContext.Provider>;
}

// Context hooks intentionally live beside their provider.
// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}
