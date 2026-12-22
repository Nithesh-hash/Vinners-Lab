import { Link, Navigate } from 'react-router-dom';
import { Mail } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import DeveloperBadge from '@/components/DeveloperBadge';
import LoginCard from '@/components/LoginCard';
import { useSEO } from '@/hooks/useSEO';

export default function Landing() {
  const { user, profile, loading } = useAuth();

  // Dynamic Technical SEO
  useSEO({
    title: 'Nithesh Kumar T | Vinner Lab — VIT Innovation & Startup Lab (IIC VIT)',
    description: 'Vinner Lab is an advanced hardware inventory & component tracking ecosystem for the VIT Innovation and Startup Lab (IIC VIT), architected & developed by Nithesh Kumar T (Nithesh VIT).',
    canonical: 'https://vinner-lab-iic.web.app/'
  });

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center bg-slate-50"><div className="w-10 h-10 border-4 border-brand-500 border-t-transparent rounded-full animate-spin"></div></div>;
  }

  if (user && profile) {
    return <Navigate to={profile.role === 'admin' ? '/admin' : '/dashboard'} replace />;
  }

  return (
    <div className="h-dvh bg-slate-50 relative overflow-hidden flex flex-col font-sans">
      {/* Decorative Background */}
      <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-brand-200/50 rounded-full blur-3xl pointer-events-none"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-brand-300/40 rounded-full blur-3xl pointer-events-none"></div>
      
      {/* Global Header */}
      <header className="w-full shrink-0 bg-white/95 backdrop-blur-md border-b border-slate-200/90 z-20 px-3 sm:px-6 md:px-10 py-2 sm:py-4 flex flex-col justify-center relative">
        {/* Top-Right Auth & Developer Actions */}
        <div className="flex items-center justify-end gap-1.5 sm:gap-3 lg:absolute lg:top-4 lg:right-8 mb-1 sm:mb-2 lg:mb-0">
          <DeveloperBadge />
          <Link to="/login" className="px-2 sm:px-3.5 py-0.5 sm:py-1.5 text-slate-700 font-semibold hover:text-brand-600 transition-colors text-[11px] sm:text-sm">Log In</Link>
          <Link to="/register" className="inline-flex items-center px-2.5 sm:px-4 py-0.5 sm:py-1.5 rounded-full bg-slate-50 hover:bg-slate-100 text-slate-800 font-semibold text-[11px] sm:text-sm border border-slate-300/80 shadow-2xs transition-all">Register</Link>
        </div>

        {/* Centered VIT & IIC Official Header */}
        <div className="max-w-5xl mx-auto w-full flex flex-col items-center text-center">
          <div className="flex items-center justify-center gap-4 sm:gap-10 md:gap-12 flex-nowrap">
            <img
              src="/vit-logo.png"
              alt="VIT - Vellore Institute of Technology"
              className="h-8 sm:h-14 md:h-16 w-auto max-w-[45%] object-contain"
            />
            <img
              src="/iic-logo.png"
              alt="Institution's Innovation Council (IIC)"
              className="h-8 sm:h-14 md:h-16 w-auto max-w-[45%] object-contain"
            />
          </div>
          <p className="text-[10px] sm:text-sm md:text-base font-mono font-medium text-slate-700 tracking-tight sm:tracking-wide mt-1 sm:mt-2 leading-tight px-1">
            Office of Innovation, Startup and Technology Transfer (VIT-IST)
          </p>
          <h1 className="text-[13px] sm:text-xl md:text-2xl font-black text-slate-950 tracking-[0.08em] sm:tracking-[0.13em] uppercase leading-tight mt-0.5">
            VINNER MAKER SPACE LAB
          </h1>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1 min-h-0 flex flex-col items-center justify-center px-3 sm:px-4 py-1.5 sm:py-4 z-10 overflow-hidden">
        <LoginCard />
      </main>

      {/* Institutional Footer */}
      <footer className="shrink-0 bg-[#1F0460] text-white z-10">
        <div className="max-w-7xl mx-auto px-3.5 sm:px-10 py-2 sm:py-3.5 grid grid-cols-2 md:grid-cols-3 gap-x-2.5 gap-y-1.5 sm:gap-6 items-start">
          {/* Left Column: VIT Emblem + VIT INNOVATIONS */}
          <div className="col-span-2 md:col-span-1 flex items-center md:items-start gap-2 sm:gap-3">
            <img
              src="/vit-emblem-white.png"
              alt="VIT Emblem"
              className="w-6 h-6 sm:w-10 sm:h-10 object-contain shrink-0"
            />
            <div className="min-w-0 flex items-baseline gap-2 md:block">
              <h2 className="text-[11px] sm:text-base font-extrabold tracking-wide uppercase leading-tight shrink-0">
                VIT INNOVATIONS
              </h2>
              <p className="text-[9.5px] sm:text-[11px] font-semibold text-white/95 md:mt-0.5 truncate">
                Copyright @ VIT | Privacy Policy
              </p>
            </div>
          </div>

          {/* Middle Column: Policies */}
          <div className="space-y-0.5 sm:space-y-1 min-w-0">
            <h3 className="text-[10px] sm:text-xs font-bold text-white leading-tight">Policies:</h3>
            <ul className="space-y-0.5 text-[9.5px] sm:text-[11px] leading-tight sm:leading-snug text-white/85">
              <li>Innovation, Startup and Incubation Policy</li>
              <li>National Innovation and Startup Policy</li>
              <li>Faculty Startup Venture Policy</li>
              <li>Student Startup Venture Policy</li>
            </ul>
          </div>

          {/* Right Column: Contact */}
          <div className="space-y-0.5 sm:space-y-1 min-w-0">
            <h3 className="text-[10px] sm:text-xs font-bold text-white leading-tight">Contact:</h3>
            <ul className="space-y-0.5 sm:space-y-1 text-[9.5px] sm:text-[11px] leading-tight sm:leading-snug text-white/90">
              <li>
                <a
                  href="mailto:director.innovation@vit.ac.in"
                  className="inline-flex items-start sm:items-center gap-1 sm:gap-2 hover:text-white hover:underline transition-colors break-all"
                >
                  <Mail className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 text-white/80 mt-0.5 sm:mt-0" />
                  <span>director.innovation@vit.ac.in</span>
                </a>
              </li>
              <li>
                <a
                  href="mailto:iic@vit.ac.in"
                  className="inline-flex items-start sm:items-center gap-1 sm:gap-2 hover:text-white hover:underline transition-colors break-all"
                >
                  <Mail className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 text-white/80 mt-0.5 sm:mt-0" />
                  <span>iic@vit.ac.in</span>
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-white/10 py-1 sm:py-1.5 px-3 sm:px-6 text-center text-[9.5px] sm:text-[11px] text-white/65">
          Site Developed by Innovations Dept, IIC, VIT Vellore
        </div>
      </footer>
    </div>
  );
}
