import { Outlet, Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { LogOut, User, LayoutDashboard, History, Settings, X, Menu, QrCode, Bell, Package2, Package } from 'lucide-react';
import { useState, useCallback } from 'react';
import { cn } from '@/lib/utils';
import NotificationsModal from './NotificationsModal';
import DeveloperBadge from './DeveloperBadge';

export interface StudentNavIndicators {
  issuedCount: number;
  hasUrgentAlert: boolean;
  requestsCount: number;
  activeRequestStatus: 'pending' | 'approved' | 'partially_issued' | null;
  unreadAlertsCount: number;
}

export interface LayoutOutletContext {
  setStudentNavIndicators: (indicators: StudentNavIndicators) => void;
}

const DEFAULT_STUDENT_INDICATORS: StudentNavIndicators = {
  issuedCount: 0,
  hasUrgentAlert: false,
  requestsCount: 0,
  activeRequestStatus: null,
  unreadAlertsCount: 0
};

export default function Layout() {
  const { profile, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [studentNavIndicators, setStudentNavIndicatorsState] = useState<StudentNavIndicators>(DEFAULT_STUDENT_INDICATORS);

  const setStudentNavIndicators = useCallback((indicators: StudentNavIndicators) => {
    setStudentNavIndicatorsState(indicators);
  }, []);

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  const isAdmin = profile?.role === 'admin';
  const dashboardPath = isAdmin ? "/admin" : "/dashboard";
  const isOverviewActive = location.pathname === dashboardPath && (!location.search.includes('tab=') || location.search.includes('tab=overview'));
  const isIssuedActive = location.search.includes('tab=issued');
  const isRequestsActive = location.search.includes('tab=requests');
  const isHistoryActive = location.search.includes('tab=history');

  const renderPulseDot = (dotClass: string, pingClass: string) => (
    <span className="relative flex h-2 w-2 shrink-0">
      <span className={cn("animate-ping absolute inline-flex h-full w-full rounded-full opacity-75", pingClass)} />
      <span className={cn("relative inline-flex rounded-full h-2 w-2", dotClass)} />
    </span>
  );

  const renderNavItems = (mobile = false) => {
    const closeMenu = mobile ? () => setIsMobileMenuOpen(false) : undefined;
    const basePadding = mobile ? "p-3" : "px-3.5 py-2.5";
    const activeCls = mobile
      ? "bg-slate-900 text-white font-semibold"
      : "bg-slate-900 text-white shadow-xs font-semibold";
    const inactiveCls = mobile
      ? "text-slate-600 hover:bg-slate-100"
      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900";

    return (
      <>
        <Link to={dashboardPath} onClick={closeMenu} className={cn("flex items-center gap-3 rounded-xl font-medium text-sm transition-all", basePadding, isOverviewActive ? activeCls : inactiveCls)}>
          <LayoutDashboard className="w-4 h-4 shrink-0" />
          <span className="truncate">{isAdmin ? 'Dashboard' : 'Explore Components'}</span>
        </Link>
        {!isAdmin && (
          <>
            <Link to={`${dashboardPath}?tab=issued`} onClick={closeMenu} className={cn("flex items-center gap-2.5 rounded-xl font-medium text-sm transition-all", basePadding, isIssuedActive ? activeCls : inactiveCls)}>
              <Package2 className="w-4 h-4 shrink-0" />
              <span className="truncate flex-1">Issued Components</span>
              <span className="flex items-center gap-1.5 shrink-0">
                {studentNavIndicators.issuedCount > 0 && (
                  <span className={cn(
                    "text-[10px] font-black px-1.5 py-0.5 rounded-full leading-none",
                    isIssuedActive ? "bg-white/20 text-white" : "bg-slate-200 text-slate-700"
                  )}>
                    {studentNavIndicators.issuedCount}
                  </span>
                )}
                {studentNavIndicators.hasUrgentAlert && renderPulseDot("bg-rose-500", "bg-rose-400")}
              </span>
            </Link>
            <Link to={`${dashboardPath}?tab=requests`} onClick={closeMenu} className={cn("flex items-center gap-2.5 rounded-xl font-medium text-sm transition-all", basePadding, isRequestsActive ? activeCls : inactiveCls)}>
              <Package className="w-4 h-4 shrink-0" />
              <span className="truncate flex-1">My Issue Requests</span>
              <span className="flex items-center gap-1.5 shrink-0">
                {studentNavIndicators.requestsCount > 0 && (
                  <span className={cn(
                    "text-[10px] font-black px-1.5 py-0.5 rounded-full leading-none",
                    isRequestsActive ? "bg-white/20 text-white" : "bg-slate-200 text-slate-700"
                  )}>
                    {studentNavIndicators.requestsCount}
                  </span>
                )}
                {(studentNavIndicators.activeRequestStatus === 'approved' || studentNavIndicators.activeRequestStatus === 'pending') &&
                  renderPulseDot(
                    studentNavIndicators.activeRequestStatus === 'approved' ? "bg-emerald-400" : "bg-amber-400",
                    studentNavIndicators.activeRequestStatus === 'approved' ? "bg-emerald-400" : "bg-amber-400"
                  )
                }
              </span>
            </Link>
          </>
        )}
        <Link to={`${dashboardPath}?tab=history`} onClick={closeMenu} className={cn("flex items-center gap-3 rounded-xl font-medium text-sm transition-all", basePadding, isHistoryActive ? activeCls : inactiveCls)}>
          <History className="w-4 h-4 shrink-0" />
          <span className="truncate">{isAdmin ? 'History Log' : 'Return History'}</span>
        </Link>
        {isAdmin && (
          <>
            <Link to="/admin/scan" onClick={closeMenu} className={cn("flex items-center gap-3 rounded-xl font-medium text-sm transition-all", basePadding, location.pathname === '/admin/scan' ? activeCls : inactiveCls)}>
              <QrCode className="w-4 h-4 text-emerald-500 shrink-0" />
              <span className="truncate">Scan Return QR</span>
            </Link>
            <Link to="/admin/scan-request" onClick={closeMenu} className={cn("flex items-center gap-3 rounded-xl font-medium text-sm transition-all", basePadding, location.pathname === '/admin/scan-request' ? activeCls : inactiveCls)}>
              <QrCode className="w-4 h-4 text-indigo-500 shrink-0" />
              <span className="truncate">Scan Request QR</span>
            </Link>
            <Link to={`${dashboardPath}?tab=inventory`} onClick={closeMenu} className={cn("flex items-center gap-3 rounded-xl font-medium text-sm transition-all", basePadding, location.search.includes('tab=inventory') ? activeCls : inactiveCls)}>
              <Settings className="w-4 h-4 shrink-0" />
              <span className="truncate">Manage Inventory</span>
            </Link>
          </>
        )}
        <button 
          type="button" 
          onClick={() => {
            if (closeMenu) closeMenu();
            setIsNotificationsOpen(true);
          }}
          className={cn("w-full flex items-center gap-2.5 rounded-xl font-medium text-sm transition-all text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer text-left", basePadding)}
        >
          <Bell className="w-4 h-4 shrink-0" />
          <span className="truncate flex-1">Alerts & Notifications</span>
          {!isAdmin && studentNavIndicators.unreadAlertsCount > 0 && (
            <span className="w-5 h-5 rounded-full bg-rose-600 text-white text-[10px] font-extrabold flex items-center justify-center shrink-0">
              {studentNavIndicators.unreadAlertsCount}
            </span>
          )}
        </button>
      </>
    );
  };

  return (
    <div className="min-h-screen bg-dot-grid flex flex-col md:flex-row text-slate-900 font-sans">
      {/* Sidebar for Desktop */}
      <aside className="hidden md:flex flex-col w-64 bg-white/90 backdrop-blur-md border-r border-slate-200/80 sticky top-0 h-screen p-5 shadow-xs z-20">
        <div className="flex items-center gap-2.5 px-2 py-3 mb-6">
          <img src="/logo.png" alt="Vinner Lab Logo" className="w-8 h-8 rounded-xl shadow-xs border border-slate-200/80 bg-white object-contain p-0.5" />
          <div className="flex flex-col">
            <span className="text-base font-bold text-slate-900 tracking-tight">Vinner Lab</span>
          </div>
        </div>
        
        <nav className="flex-1 space-y-1.5">
          {renderNavItems(false)}
        </nav>
        
        <div className="mt-auto pt-4 border-t border-slate-100">
          <div className="flex items-center gap-3 px-3 py-2.5 mb-2 bg-slate-50 rounded-xl border border-slate-200/60">
            <div className="w-9 h-9 rounded-full bg-slate-900 flex items-center justify-center text-white font-bold text-xs shadow-xs">
              {profile?.name ? profile.name.charAt(0).toUpperCase() : <User className="w-4 h-4" />}
            </div>
            <div className="flex-1 min-w-0">
              {profile?.regNumber && (
                <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider truncate">
                  {profile.regNumber}
                </p>
              )}
              <p className="text-xs font-bold text-slate-900 truncate">{profile?.name || 'User'}</p>
              <p className="text-[10px] text-slate-500 truncate capitalize font-medium">{profile?.role || 'Guest'}</p>
            </div>
          </div>
          <button 
            onClick={handleSignOut}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-rose-600 hover:bg-rose-50 hover:text-rose-700 rounded-xl transition-colors font-medium text-xs"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-h-dvh min-w-0 max-w-full overflow-x-hidden">
        {/* Top Header */}
        <header className="flex items-center justify-between px-3.5 sm:px-6 py-2.5 sm:py-3 bg-white/95 backdrop-blur-md border-b border-slate-200/80 sticky top-0 z-30 shadow-2xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="md:hidden flex items-center gap-2 min-w-0">
              <img src="/logo.png" alt="Vinner Lab Logo" className="w-7 h-7 rounded-lg shadow-xs border border-slate-200 shrink-0 bg-white object-contain p-0.5" />
              <span className="text-sm font-extrabold text-slate-900 tracking-tight truncate">Vinner Lab</span>
            </div>
            <div className="hidden md:flex items-center gap-2">
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                {isAdmin ? 'Admin Console' : 'Student & Faculty Portal'}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <DeveloperBadge />
            <button 
              type="button"
              className="md:hidden p-2 text-slate-700 bg-slate-100 hover:bg-slate-200 active:scale-95 rounded-xl border border-slate-200 transition-all cursor-pointer shrink-0"
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              aria-label="Toggle navigation menu"
            >
              <Menu className="w-4 h-4" />
            </button>
          </div>
        </header>
        
        <div className="flex-1 px-3.5 py-4 sm:px-6 md:p-8 overflow-y-auto overflow-x-hidden">
          <div className="max-w-6xl mx-auto w-full">
            <Outlet context={{ setStudentNavIndicators }} />
          </div>
        </div>
      </main>

      {/* Mobile Menu Overlay */}
      {isMobileMenuOpen && (
        <div 
          className="md:hidden fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex justify-end animate-in fade-in duration-200"
          onClick={() => setIsMobileMenuOpen(false)}
        >
          <div 
            className="w-72 max-w-[85vw] h-full bg-white shadow-2xl p-4 flex flex-col transform transition-transform animate-in slide-in-from-right duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center mb-8">
              <div className="flex items-center gap-3 px-2">
                <div className="w-10 h-10 rounded-full bg-brand-100 flex items-center justify-center text-brand-700 font-bold">
                  {profile?.name ? profile.name.charAt(0).toUpperCase() : <User className="w-5 h-5" />}
                </div>
                <div>
                  {profile?.regNumber && (
                    <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                      {profile.regNumber}
                    </p>
                  )}
                  <p className="text-sm font-medium text-slate-900">{profile?.name}</p>
                  <p className="text-xs text-slate-500 capitalize">{profile?.role}</p>
                </div>
              </div>
              <button onClick={() => setIsMobileMenuOpen(false)} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="space-y-1.5 flex-1">
              {renderNavItems(true)}
            </nav>
            <div className="mt-auto pt-4 border-t border-slate-100">
              <button 
                onClick={handleSignOut}
                className="w-full flex items-center justify-center gap-2 p-2.5 text-rose-600 hover:bg-rose-50 rounded-xl font-medium text-xs transition-colors"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Global Notifications Modal */}
      <NotificationsModal 
        isOpen={isNotificationsOpen} 
        onClose={() => setIsNotificationsOpen(false)} 
      />
    </div>
  );
}
