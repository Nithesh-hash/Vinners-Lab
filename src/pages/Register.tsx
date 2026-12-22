import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import {
  GraduationCap,
  Briefcase,
  CheckCircle2,
  Copy,
  Check,
  ArrowRight,
  ShieldCheck,
  Search,
  Lock,
  RotateCcw
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  getNextStudentCode,
  getAcademicYear,
  verifySsvFsvMember,
  type SsvFsvMemberRecord
} from '@/lib/projectCodeService';
import DeveloperBadge from '@/components/DeveloperBadge';
import { useSEO } from '@/hooks/useSEO';

type RegistrationTrack = 'IIC' | 'SSV' | 'FSV';

export default function Register() {
  const [accountType, setAccountType] = useState<'student' | 'faculty'>('student');
  const [registrationType, setRegistrationType] = useState<RegistrationTrack>('IIC');

  // Dynamic Technical SEO
  useSEO({
    title: 'Create Account | Vinner Lab — VIT Innovation & Startup Lab',
    description: 'Register for student or faculty account at Vinner Lab (VIT Innovation and Startup Lab, IIC VIT). System architected by Nithesh Kumar T.',
    canonical: 'https://vinner-lab-iic.web.app/register'
  });

  const [formData, setFormData] = useState({
    name: '',
    regNumber: '',
    mobileNumber: '',
    email: '',
    password: '',
    confirmPassword: ''
  });

  // SSV / FSV verification states
  const [verifyingMember, setVerifyingMember] = useState(false);
  const [hasCheckedVerification, setHasCheckedVerification] = useState(false);
  const [verifiedMember, setVerifiedMember] = useState<SsvFsvMemberRecord | null>(null);
  const [verifyNotice, setVerifyNotice] = useState('');

  // Post-registration success screen
  const [createdCodeInfo, setCreatedCodeInfo] = useState<{ code: string; label: string } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const resetFormState = (keepReg = false) => {
    setVerifiedMember(null);
    setHasCheckedVerification(false);
    setVerifyNotice('');
    setError('');
    setFormData(prev => ({
      name: '',
      regNumber: keepReg ? prev.regNumber : '',
      mobileNumber: '',
      email: '',
      password: '',
      confirmPassword: ''
    }));
  };

  const handleAccountTypeChange = (type: 'student' | 'faculty') => {
    setAccountType(type);
    resetFormState(false);
  };

  const handleTrackChange = (track: RegistrationTrack) => {
    setRegistrationType(track);
    resetFormState(false);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.name === 'regNumber' && registrationType !== 'IIC' && !verifiedMember) {
      setHasCheckedVerification(false);
      setVerifyNotice('');
    }
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleVerifyMember = async () => {
    if (registrationType === 'IIC') return;
    setVerifyNotice('');
    setError('');

    const cleanId = formData.regNumber.trim().toUpperCase();
    if (!cleanId) {
      setError(
        accountType === 'faculty'
          ? 'Please enter your Faculty Employee ID first.'
          : 'Please enter your Registration Number first.'
      );
      return;
    }

    setVerifyingMember(true);
    try {
      const res = await verifySsvFsvMember(cleanId, accountType, registrationType);
      if (res.exists && res.member) {
        setVerifiedMember(res.member);
        setHasCheckedVerification(true);
        setFormData(prev => ({
          ...prev,
          name: res.member!.name || '',
          regNumber: res.member!.regNumber || cleanId,
          mobileNumber: res.member!.mobileNumber || '',
          email: res.member!.email || '',
          password: '',
          confirmPassword: ''
        }));
      } else {
        setVerifiedMember(null);
        // If ID belongs to opposite role, show error and block; otherwise allow manual entry
        if (res.error?.includes('switch tabs above')) {
          setHasCheckedVerification(false);
          setError(res.error);
        } else {
          setHasCheckedVerification(true);
          setVerifyNotice(
            `No pre-registered ${registrationType} record found for "${cleanId}". Please enter your details below — your ${registrationType} project code will be assigned by the Lab Administrator.`
          );
          setFormData(prev => ({
            ...prev,
            regNumber: cleanId
          }));
        }
      }
    } finally {
      setVerifyingMember(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (registrationType !== 'IIC' && !hasCheckedVerification) {
      return setError(
        `Please click Verify on your ${accountType === 'faculty' ? 'Employee ID' : 'Registration Number'} first.`
      );
    }

    if (formData.password !== formData.confirmPassword) {
      return setError('Passwords do not match');
    }

    if (formData.password.length < 6) {
      return setError('Password must be at least 6 characters');
    }

    if (!formData.name.trim()) {
      return setError(accountType === 'faculty' ? 'Faculty name is required' : 'Full name is required');
    }

    if (!formData.regNumber.trim()) {
      return setError(accountType === 'faculty' ? 'Employee ID is required' : 'Registration number is required');
    }

    const cleanPhone = formData.mobileNumber.trim();
    if (!cleanPhone || cleanPhone.length !== 10 || !/^\d{10}$/.test(cleanPhone)) {
      return setError(
        accountType === 'faculty'
          ? 'Faculty mobile number is compulsory and must be exactly 10 digits.'
          : 'Student mobile number is compulsory and must be exactly 10 digits.'
      );
    }

    const cleanEmail = formData.email.trim().toLowerCase();
    if (!cleanEmail) {
      return setError('Email address is required');
    }
    if (accountType === 'student' && !verifiedMember?.email) {
      if (!cleanEmail.endsWith('@vitstudent.ac.in')) {
        return setError('Student email ID must end only at @vitstudent.ac.in');
      }
    }

    setLoading(true);

    try {
      // Create auth user
      const userCredential = await createUserWithEmailAndPassword(auth, cleanEmail, formData.password);
      const user = userCredential.user;

      const acadYear = getAcademicYear();
      let assignedCode: string | null = null;

      if (registrationType === 'IIC') {
        // Code generation only done for IIC
        assignedCode = accountType === 'student' ? await getNextStudentCode() : null;
      } else {
        // For SSV / FSV: preserve pre-assigned code if mapped, otherwise Lab Admin assigns inside
        assignedCode = verifiedMember?.projectCode || null;
      }

      // Create profile in Firestore
      await setDoc(doc(db, 'users', user.uid), {
        uid: user.uid,
        name: formData.name.trim(),
        email: cleanEmail,
        regNumber: formData.regNumber.trim().toUpperCase(),
        mobileNumber: cleanPhone,
        role: accountType,
        registrationType,
        studentCode: assignedCode,
        projectCode: verifiedMember?.projectCode || null,
        academicYear: acadYear,
        createdAt: new Date()
      });

      if (assignedCode) {
        setCreatedCodeInfo({
          code: assignedCode,
          label:
            registrationType === 'IIC'
              ? 'Your Unique IIC Code'
              : `Your Registered ${registrationType} Project Code`
        });
      } else {
        navigate('/dashboard');
      }
    } catch (err: any) {
      console.error(err);
      if (err?.code === 'auth/email-already-in-use') {
        setError('An account with this email already exists. Please log in instead.');
      } else {
        setError(err.message || 'Failed to create an account');
      }
    } finally {
      setLoading(false);
    }
  };

  if (createdCodeInfo) {
    return (
      <div className="min-h-screen bg-[#F9FAFB] flex items-center justify-center p-3 sm:p-4 font-sans relative">
        <div className="absolute top-4 right-4 z-20">
          <DeveloperBadge />
        </div>
        <div className="w-full max-w-[480px] bg-white rounded-3xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] p-6 sm:p-8 md:p-9 border border-slate-200/90 text-center space-y-5 animate-in zoom-in-95 duration-300">
          <div className="w-16 h-16 rounded-3xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-xs">
            <CheckCircle2 className="w-8 h-8" />
          </div>

          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
              {registrationType} Registration Successful
            </span>
            <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight mt-3">
              Welcome, {formData.name}!
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              {registrationType === 'IIC'
                ? 'Your official laboratory member identification code has been generated.'
                : `Your verified ${registrationType} account has been activated.`}
            </p>
          </div>

          {/* CODE DISPLAY BOX */}
          <div className="p-5 rounded-2xl bg-slate-900 text-white space-y-3 shadow-lg">
            <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400 block">
              {createdCodeInfo.label}
            </span>
            <div className="flex items-center justify-center gap-2">
              <span className="font-mono text-2xl sm:text-3xl font-black tracking-widest text-emerald-400">
                {createdCodeInfo.code}
              </span>
            </div>
            <div className="flex items-center justify-center gap-2 pt-1 text-slate-300 text-xs">
              <span className="font-mono text-[11px] bg-slate-800 px-2 py-0.5 rounded">AY {getAcademicYear()}</span>
              <span>•</span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(createdCodeInfo.code);
                  setCopiedCode(true);
                  setTimeout(() => setCopiedCode(false), 2000);
                }}
                className="px-3 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer border border-emerald-500/30"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedCode ? 'Copied!' : 'Copy Code'}
              </button>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 text-left text-xs text-slate-600 space-y-1">
            <p className="font-bold text-slate-900 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              Keep this code safe
            </p>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Lab admins will use this unique code along with your {accountType === 'faculty' ? 'employee ID' : 'registration number'} ({formData.regNumber.toUpperCase()}) to issue authorized hardware components directly to you.
            </p>
          </div>

          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="w-full bg-[#1F0460] hover:bg-[#170349] text-white font-bold py-3.5 rounded-xl transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer text-xs sm:text-sm"
          >
            <span>Proceed to {accountType === 'faculty' ? 'Portal' : 'Student'} Dashboard</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  const isVerificationTrack = registrationType === 'SSV' || registrationType === 'FSV';
  const showFullForm = !isVerificationTrack || hasCheckedVerification;

  return (
    <div className="min-h-dvh bg-[#F9FAFB] flex flex-col items-center justify-center p-3 sm:p-4 font-sans relative">
      <div className="w-full max-w-[460px] flex justify-end mb-2 sm:mb-0 sm:w-auto sm:max-w-none sm:absolute sm:top-4 sm:right-4 z-20">
        <DeveloperBadge />
      </div>
      <div className="w-full max-w-[460px] bg-white rounded-3xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] p-4 sm:p-8 md:p-9 border border-slate-200/90">

        {/* Role Toggle: Student vs Faculty Guide */}
        <div className="flex p-1 bg-slate-100 rounded-xl mb-5">
          <button
            type="button"
            onClick={() => handleAccountTypeChange('student')}
            className={cn(
              'flex-1 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all flex items-center justify-center gap-2 cursor-pointer',
              accountType === 'student' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
            )}
          >
            <GraduationCap className="w-4 h-4" />
            Student
          </button>
          <button
            type="button"
            onClick={() => handleAccountTypeChange('faculty')}
            className={cn(
              'flex-1 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all flex items-center justify-center gap-2 cursor-pointer',
              accountType === 'faculty' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
            )}
          >
            <Briefcase className="w-4 h-4" />
            Faculty Guide
          </button>
        </div>

        <div className="mb-5">
          <p className="text-slate-400 text-xs font-semibold uppercase tracking-wider mb-1">Create an account</p>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            {accountType === 'faculty' ? 'Faculty Portal Registration' : 'Student Registration'}
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            {accountType === 'faculty'
              ? 'Register your official faculty account to supervise project hardware.'
              : 'Register to checkout hardware components and track team loans.'}
          </p>
        </div>

        {/* FIRST OPTION: Registration Track Selector (IIC / SSV / FSV) */}
        <div className="mb-5 space-y-2">
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
            Select Category (IIC / SSV / FSV)
          </label>
          <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-xl">
            {(['IIC', 'SSV', 'FSV'] as RegistrationTrack[]).map((track) => (
              <button
                key={track}
                type="button"
                onClick={() => handleTrackChange(track)}
                className={cn(
                  'py-2 px-3 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5',
                  registrationType === track
                    ? 'bg-[#1F0460] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                )}
              >
                <span>{track}</span>
              </button>
            ))}
          </div>
          <p className="text-[11px] text-slate-500 leading-relaxed">
            {registrationType === 'IIC'
              ? accountType === 'student'
                ? 'Standard IIC registration — generates your unique IIC member code.'
                : 'Standard IIC faculty registration.'
              : `Verify your ${accountType === 'faculty' ? 'Employee ID' : 'Registration Number'} in the ${registrationType} database to auto-fill your details.`}
          </p>
        </div>

        {error && (
          <div className="bg-red-50 text-red-600 p-3 rounded-xl text-xs sm:text-sm mb-4 border border-red-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {/* STEP 1 FOR SSV / FSV: ID INPUT + VERIFY BUTTON FIRST */}
          {isVerificationTrack && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  {accountType === 'faculty' ? 'Faculty Employee ID' : 'Registration Number'}
                </label>
                {verifiedMember && (
                  <button
                    type="button"
                    onClick={() => resetFormState(true)}
                    className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Change ID
                  </button>
                )}
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  name="regNumber"
                  required
                  disabled={!!verifiedMember || verifyingMember}
                  value={formData.regNumber}
                  onChange={handleChange}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !verifiedMember) {
                      e.preventDefault();
                      handleVerifyMember();
                    }
                  }}
                  className={cn(
                    'flex-1 px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm uppercase transition-all placeholder:text-slate-400 font-mono focus:outline-none',
                    verifiedMember
                      ? 'bg-emerald-50/70 border-emerald-300 text-emerald-950 font-bold'
                      : 'border-slate-200 focus:ring-1 focus:ring-black focus:border-black'
                  )}
                  placeholder={accountType === 'faculty' ? 'EMP5041' : '21BCE0000'}
                />

                {!verifiedMember && (
                  <button
                    type="button"
                    onClick={handleVerifyMember}
                    disabled={verifyingMember || !formData.regNumber.trim()}
                    className="px-4 py-2.5 rounded-xl bg-[#1F0460] hover:bg-[#170349] disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 cursor-pointer shadow-xs"
                  >
                    {verifyingMember ? (
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <>
                        <Search className="w-3.5 h-3.5" />
                        <span>Verify</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              {verifiedMember ? (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center justify-between gap-2 animate-in fade-in duration-200">
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="font-bold truncate">
                      Verified {registrationType} {accountType === 'faculty' ? 'Faculty' : 'Student'}
                    </span>
                  </div>
                  {verifiedMember.projectCode && (
                    <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-md bg-white border border-emerald-200 text-emerald-800 shrink-0">
                      {verifiedMember.projectCode}
                    </span>
                  )}
                </div>
              ) : verifyNotice ? (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] leading-relaxed animate-in fade-in duration-200">
                  {verifyNotice}
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px] text-slate-600">
                  Enter your {accountType === 'faculty' ? 'Employee ID' : 'Registration Number'} and click{' '}
                  <strong className="text-slate-900">Verify</strong> to fetch your {registrationType} details.
                </div>
              )}
            </div>
          )}

          {/* MAPPED OR STANDARD FORM FIELDS */}
          {showFullForm && (
            <div className="space-y-3.5 animate-in fade-in duration-200">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  {accountType === 'faculty' ? 'Faculty Name' : 'Full Name'}
                </label>
                <input
                  type="text"
                  name="name"
                  required
                  readOnly={isVerificationTrack && !!verifiedMember?.name}
                  value={formData.name}
                  onChange={handleChange}
                  className={cn(
                    'w-full px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm transition-all placeholder:text-slate-400 focus:outline-none',
                    isVerificationTrack && verifiedMember?.name
                      ? 'bg-slate-50 border-slate-200 text-slate-800 font-semibold cursor-not-allowed'
                      : 'border-slate-200 focus:ring-1 focus:ring-black focus:border-black'
                  )}
                  placeholder={accountType === 'faculty' ? 'Dr. John Doe' : 'Alex Johnson'}
                />
              </div>

              {/* For IIC, show Registration Number / Employee ID right here as usual */}
              {!isVerificationTrack && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    {accountType === 'faculty' ? 'Faculty Employee ID (Compulsory)' : 'Registration Number'}
                  </label>
                  <input
                    type="text"
                    name="regNumber"
                    required
                    value={formData.regNumber}
                    onChange={handleChange}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-1 focus:ring-black focus:border-black text-xs sm:text-sm uppercase transition-all placeholder:text-slate-400 font-mono"
                    placeholder={accountType === 'faculty' ? 'EMP5041' : '21BCE0000'}
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Mobile Number (Compulsory - 10 Digits)
                </label>
                <input
                  type="tel"
                  name="mobileNumber"
                  required
                  maxLength={10}
                  readOnly={isVerificationTrack && !!verifiedMember?.mobileNumber && verifiedMember.mobileNumber.length === 10}
                  value={formData.mobileNumber}
                  onChange={(e) => {
                    const val = e.target.value.replace(/\D/g, '').slice(0, 10);
                    setFormData(prev => ({ ...prev, mobileNumber: val }));
                  }}
                  className={cn(
                    'w-full px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm transition-all placeholder:text-slate-400 font-mono focus:outline-none',
                    isVerificationTrack && verifiedMember?.mobileNumber && verifiedMember.mobileNumber.length === 10
                      ? 'bg-slate-50 border-slate-200 text-slate-800 font-semibold cursor-not-allowed'
                      : 'border-slate-200 focus:ring-1 focus:ring-black focus:border-black'
                  )}
                  placeholder="9876543210"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Email address {accountType === 'student' ? '(@vitstudent.ac.in only)' : '(@vit.ac.in)'}
                </label>
                <input
                  type="email"
                  name="email"
                  required
                  readOnly={isVerificationTrack && !!verifiedMember?.email}
                  value={formData.email}
                  onChange={handleChange}
                  className={cn(
                    'w-full px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm transition-all placeholder:text-slate-400 focus:outline-none',
                    isVerificationTrack && verifiedMember?.email
                      ? 'bg-slate-50 border-slate-200 text-slate-800 font-semibold cursor-not-allowed'
                      : 'border-slate-200 focus:ring-1 focus:ring-black focus:border-black'
                  )}
                  placeholder={accountType === 'faculty' ? 'name@vit.ac.in' : 'name@vitstudent.ac.in'}
                />
              </div>

              {isVerificationTrack && (
                <div className="pt-1 flex items-center gap-1.5 text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                  <Lock className="w-3.5 h-3.5 text-slate-500" />
                  <span>Create Your Login Password</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">Password</label>
                  <input
                    type="password"
                    name="password"
                    required
                    value={formData.password}
                    onChange={handleChange}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-1 focus:ring-black focus:border-black text-xs sm:text-sm transition-all placeholder:text-slate-400"
                    placeholder="••••••••"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">Confirm Password</label>
                  <input
                    type="password"
                    name="confirmPassword"
                    required
                    value={formData.confirmPassword}
                    onChange={handleChange}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-1 focus:ring-black focus:border-black text-xs sm:text-sm transition-all placeholder:text-slate-400"
                    placeholder="••••••••"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-[#1F0460] hover:bg-[#170349] text-white font-bold py-3 rounded-xl transition-all mt-2 flex justify-center items-center shadow-xs cursor-pointer text-xs sm:text-sm"
              >
                {loading ? (
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                ) : (
                  accountType === 'faculty'
                    ? `Register ${registrationType} Faculty Account`
                    : `Create ${registrationType} Student Account`
                )}
              </button>
            </div>
          )}
        </form>

        <p className="text-center text-xs text-slate-500 mt-6">
          Already have an account?{' '}
          <Link to="/login" className="text-slate-900 font-bold hover:underline">
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
}
