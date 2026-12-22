import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
} from 'firebase/auth';
import { auth, db } from '@/lib/firebase';
import { doc, getDoc } from 'firebase/firestore';
import type { UserProfile } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';
import { X, Mail, CheckCircle2, AlertCircle } from 'lucide-react';

const REMEMBER_EMAIL_KEY = 'vinner_remember_email';
const REMEMBER_UNTIL_KEY = 'vinner_remember_until';
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

function readRememberedAuth(): { email: string; active: boolean } {
  try {
    const until = Number(localStorage.getItem(REMEMBER_UNTIL_KEY) || '0');
    const savedEmail = localStorage.getItem(REMEMBER_EMAIL_KEY) || '';
    if (until > Date.now() && savedEmail) {
      return { email: savedEmail, active: true };
    }
    if (until && until <= Date.now()) {
      localStorage.removeItem(REMEMBER_EMAIL_KEY);
      localStorage.removeItem(REMEMBER_UNTIL_KEY);
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }
  return { email: '', active: false };
}

interface LoginCardProps {
  initialType?: 'student' | 'admin';
  onTypeChange?: (type: 'student' | 'admin') => void;
}

/**
 * Shared sign-in card with Student & Faculty / Admin toggle, 30-day persistence,
 * dedicated Forgot Password email reset modal, and role-based post-login redirection.
 */
export default function LoginCard({ initialType = 'student', onTypeChange }: LoginCardProps) {
  const [remembered] = useState(() => readRememberedAuth());
  const [localType, setLocalType] = useState<'student' | 'admin'>(initialType);
  const loginType = onTypeChange ? initialType : localType;

  const [email, setEmail] = useState(remembered.email);
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(remembered.active);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Dedicated Forgot Password modal state
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [resetError, setResetError] = useState('');
  const [resetSentTo, setResetSentTo] = useState<string | null>(null);

  const navigate = useNavigate();

  const handleTypeChange = (type: 'student' | 'admin') => {
    setLocalType(type);
    onTypeChange?.(type);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const cleanEmail = email.trim();
    try {
      await setPersistence(
        auth,
        rememberMe ? browserLocalPersistence : browserSessionPersistence
      );

      if (rememberMe) {
        localStorage.setItem(REMEMBER_EMAIL_KEY, cleanEmail);
        localStorage.setItem(REMEMBER_UNTIL_KEY, String(Date.now() + THIRTY_DAYS_MS));
      } else {
        localStorage.removeItem(REMEMBER_EMAIL_KEY);
        localStorage.removeItem(REMEMBER_UNTIL_KEY);
      }

      const userCredential = await signInWithEmailAndPassword(auth, cleanEmail, password);

      const docRef = doc(db, 'users', userCredential.user.uid);
      const docSnap = await getDoc(docRef);

      if (docSnap.exists()) {
        const profile = docSnap.data() as UserProfile;
        if (profile.role === 'admin') {
          navigate('/admin');
        } else {
          navigate('/dashboard');
        }
      } else {
        navigate('/dashboard');
      }
    } catch (err: any) {
      console.error(err);
      const code = err?.code || '';
      if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        setError('Invalid email or password. Use "Forgot password" if you need to reset it.');
      } else if (code === 'auth/too-many-requests') {
        setError('Too many failed attempts. Please wait a few minutes or reset your password.');
      } else {
        setError(err.message || 'Failed to log in');
      }
    } finally {
      setLoading(false);
    }
  };

  const openResetModal = () => {
    setResetEmail(email.trim());
    setResetError('');
    setResetSentTo(null);
    setShowResetModal(true);
  };

  const dispatchPasswordReset = async (targetEmail: string) => {
    const cleanTarget = targetEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanTarget)) {
      setResetError('Please enter a valid registered email address.');
      return;
    }

    setResetError('');
    setResetLoading(true);
    try {
      const continueUrl = `${window.location.origin}/login`;
      try {
        await sendPasswordResetEmail(auth, cleanTarget, {
          url: continueUrl,
          handleCodeInApp: false,
        });
      } catch (err: any) {
        if (err?.code === 'auth/unauthorized-continue-uri') {
          await sendPasswordResetEmail(auth, cleanTarget);
        } else {
          throw err;
        }
      }
      setResetSentTo(cleanTarget);
    } catch (err: any) {
      console.error('Password reset error:', err);
      const code = err?.code || '';
      if (code === 'auth/invalid-email') {
        setResetError('The email address format is invalid.');
      } else if (code === 'auth/too-many-requests') {
        setResetError('Too many reset requests right now. Please wait a few minutes before retrying.');
      } else {
        setResetError(err?.message || 'Could not send reset email. Please try again.');
      }
    } finally {
      setResetLoading(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await dispatchPasswordReset(resetEmail);
  };

  return (
    <>
      <div className="w-full max-w-[440px] bg-white rounded-2xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] p-3.5 sm:p-7 md:p-8 border border-slate-100 text-left">
        {/* Toggle */}
        <div className="flex p-0.5 sm:p-1 bg-slate-100/80 rounded-lg mb-2.5 sm:mb-5">
          <button
            type="button"
            onClick={() => handleTypeChange('student')}
            className={cn(
              'flex-1 py-1.5 sm:py-2 text-xs sm:text-sm font-medium rounded-md transition-all',
              loginType === 'student'
                ? 'bg-white text-slate-900 shadow-sm font-semibold'
                : 'text-slate-500 hover:text-slate-700'
            )}
          >
            Student &amp; Faculty
          </button>
          <button
            type="button"
            onClick={() => handleTypeChange('admin')}
            className={cn(
              'flex-1 py-1.5 sm:py-2 text-xs sm:text-sm font-medium rounded-md transition-all',
              loginType === 'admin'
                ? 'bg-white text-slate-900 shadow-sm font-semibold'
                : 'text-slate-500 hover:text-slate-700'
            )}
          >
            Admin login
          </button>
        </div>

        {error && (
          <div className="bg-red-50 text-red-600 p-2 sm:p-3 rounded-lg text-xs sm:text-sm mb-2.5 sm:mb-4 border border-red-100">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-2 sm:space-y-4">
          <div>
            <label className="block text-xs sm:text-sm font-medium text-slate-700 mb-0.5 sm:mb-1.5">Email address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 sm:px-4 py-1.5 sm:py-2.5 text-sm rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all placeholder:text-slate-400"
              placeholder="john.doe@example.com"
            />
          </div>

          <div>
            <label className="block text-xs sm:text-sm font-medium text-slate-700 mb-0.5 sm:mb-1.5">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 sm:px-4 py-1.5 sm:py-2.5 text-sm rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all placeholder:text-slate-400"
              placeholder="••••••••"
            />
          </div>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <label className="flex items-center gap-2 cursor-pointer select-none min-w-0">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="w-3.5 h-3.5 sm:w-4 sm:h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
              />
              <span className="text-xs sm:text-sm text-slate-600 truncate">Remember for 30 days</span>
            </label>
            <button
              type="button"
              onClick={openResetModal}
              className="text-xs sm:text-sm text-blue-600 hover:text-blue-700 font-medium hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Forgot password
            </button>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-[#1F0460] hover:bg-[#170349] active:bg-[#12023A] text-white text-xs sm:text-sm font-medium py-2 sm:py-2.5 rounded-lg transition-colors mt-1 sm:mt-1.5 flex justify-center items-center cursor-pointer disabled:opacity-60"
          >
            {loading ? (
              <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
            ) : loginType === 'admin' ? (
              'Sign in as Admin'
            ) : (
              'Sign in'
            )}
          </button>
        </form>

        {loginType === 'student' ? (
          <p className="text-center text-xs sm:text-sm text-slate-500 mt-2.5 sm:mt-5">
            Don't have an account?{' '}
            <Link to="/register" className="text-blue-600 font-medium hover:underline">
              Sign up
            </Link>
          </p>
        ) : (
          <p className="text-center text-[11px] sm:text-xs text-slate-400 mt-2.5 sm:mt-5">
            Lab Administrator authorization only · No registration
          </p>
        )}
      </div>

      {/* Dedicated Password Reset Modal */}
      {showResetModal && (
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4"
          onClick={() => setShowResetModal(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-md w-full p-6 sm:p-7 text-left space-y-5 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                  <Mail className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Reset your password</h3>
                  <p className="text-xs text-slate-500">
                    We&apos;ll email you a secure password reset link.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowResetModal(false)}
                className="w-8 h-8 rounded-full bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-500 flex items-center justify-center cursor-pointer"
                aria-label="Close password reset dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {resetSentTo ? (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm space-y-2">
                  <div className="flex items-center gap-2 font-bold">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Password reset email requested</span>
                  </div>
                  <p className="text-xs text-emerald-800 leading-relaxed">
                    If an account is registered for <strong>{resetSentTo}</strong>, a password reset
                    link has been sent to your inbox. Open the link in that email to set a new
                    password and sign back in.
                  </p>
                  <p className="text-[11px] text-emerald-700 leading-relaxed">
                    Tip: Check your <strong>Spam / Junk</strong> folder for emails from{' '}
                    <span className="font-mono">noreply@vinner-lab-f5973.firebaseapp.com</span> if it
                    doesn&apos;t appear in your main inbox within a minute.
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    disabled={resetLoading}
                    onClick={() => dispatchPasswordReset(resetSentTo)}
                    className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                  >
                    {resetLoading ? 'Sending...' : 'Resend link'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowResetModal(false)}
                    className="px-5 py-2 rounded-lg bg-[#1F0460] hover:bg-[#170349] active:bg-[#12023A] text-white text-xs font-semibold cursor-pointer"
                  >
                    Back to Sign In
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleResetSubmit} className="space-y-4">
                {resetError && (
                  <div className="p-3 rounded-lg bg-red-50 border border-red-100 text-red-700 text-xs flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{resetError}</span>
                  </div>
                )}

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    Registered email address
                  </label>
                  <input
                    type="email"
                    required
                    autoFocus
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="yourname@vitstudent.ac.in"
                    className="w-full px-4 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowResetModal(false)}
                    className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={resetLoading}
                    className="px-5 py-2 rounded-lg bg-[#1F0460] hover:bg-[#170349] active:bg-[#12023A] text-white text-xs font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {resetLoading ? (
                      <>
                        <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                        <span>Sending...</span>
                      </>
                    ) : (
                      <span>Send Reset Email</span>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
