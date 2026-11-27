import { Outlet, Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { LogOut, User, LayoutDashboard, History, Settings, X, Menu, QrCode, Bell, Package2 } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import NotificationsModal from './NotificationsModal';
import DeveloperBadge from './DeveloperBadge';

export default function Layout() {
  const { profile, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  const isAdmin = profile?.role === 'admin';
  const dashboardPath = isAdmin ? "/admin" : "/dashboard";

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
          <Link to={dashboardPath} className={cn("flex items-center gap-3 px-3.5 py-2.5 rounded-xl font-medium text-sm transition-all", (location.pathname === dashboardPath && !location.search.includes('tab=')) ? "bg-slate-900 text-white shadow-xs font-semibold" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900")}>
            <LayoutDashboard className="w-4 h-4" />
            {isAdmin ? 'Dashboard' : 'Explore Components'}
          </Link>
          {!isAdmin && (
            <Link to={`${dashboardPath}?tab=issued`} className={cn("flex items-center gap-3 px-3.5 py-2.5 rounded-xl font-medium text-sm transition-all", location.search.includes('tab=issued') ? "bg-slate-900 text-white shadow-xs font-semibold" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900")}>
              <Package2 className="w-4 h-4" />
              Issued Components
            </Link>
          )}
          <Link to={`${dashboardPath}?tab=history`} className={cn("flex items-center gap-3 px-3.5 py-2.5 rounded-xl font-medium text-sm transition-all", location.search.includes('tab=history') ? "bg-slate-900 text-white shadow-xs font-semibold" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900")}>
            <History className="w-4 h-4" />
            History Log
          </Link>
          {isAdmin && (
            <>
              <Link to="/admin/scan" className={cn("flex items-center gap-3 px-3.5 py-2.5 rounded-xl font-medium text-sm transition-all", location.pathname === '/admin/scan' ? "bg-slate-900 text-white shadow-xs font-semibold" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900")}>
                <QrCode className="w-4 h-4 text-emerald-500" />
                Scan Return QR
              </Link>
              <Link to="/admin/scan-request" className={cn("flex items-center gap-3 px-3.5 py-2.5 rounded-xl font-medium text-sm transition-all", location.pathname === '/admin/scan-request' ? "bg-slate-900 text-white shadow-xs font-semibold" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900")}>
                <QrCode className="w-4 h-4 text-indigo-500" />
                Scan Request QR
              </Link>
              <Link to={`${dashboardPath}?tab=inventory`} className={cn("flex items-center gap-3 px-3.5 py-2.5 rounded-xl font-medium text-sm transition-all", location.search.includes('tab=inventory') ? "bg-slate-900 text-white shadow-xs font-semibold" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900")}>
                <Settings className="w-4 h-4" />
                Manage Inventory
              </Link>
            </>
          )}
          <button 
            type="button" 
            onClick={() => setIsNotificationsOpen(true)}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl font-medium text-sm transition-all text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            Alerts & Notifications
          </button>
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
            <Outlet />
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
              <Link to={dashboardPath} onClick={() => setIsMobileMenuOpen(false)} className={cn("flex items-center gap-3 p-3 rounded-xl font-medium text-sm transition-all", (location.pathname === dashboardPath && !location.search.includes('tab=')) ? "bg-slate-900 text-white font-semibold" : "text-slate-600 hover:bg-slate-100")}>
                <LayoutDashboard className="w-4 h-4" />
                {isAdmin ? 'Dashboard' : 'Explore Components'}
              </Link>
              {!isAdmin && (
                <Link to={`${dashboardPath}?tab=issued`} onClick={() => setIsMobileMenuOpen(false)} className={cn("flex items-center gap-3 p-3 rounded-xl font-medium text-sm transition-all", location.search.includes('tab=issued') ? "bg-slate-900 text-white font-semibold" : "text-slate-600 hover:bg-slate-100")}>
                  <Package2 className="w-4 h-4" />
                  Issued Components
                </Link>
              )}
              <Link to={`${dashboardPath}?tab=history`} onClick={() => setIsMobileMenuOpen(false)} className={cn("flex items-center gap-3 p-3 rounded-xl font-medium text-sm transition-all", location.search.includes('tab=history') ? "bg-slate-900 text-white font-semibold" : "text-slate-600 hover:bg-slate-100")}>
                <History className="w-4 h-4" />
                History Log
              </Link>
              {isAdmin && (
                <>
                  <Link to="/admin/scan" onClick={() => setIsMobileMenuOpen(false)} className={cn("flex items-center gap-3 p-3 rounded-xl font-medium text-sm transition-all", location.pathname === '/admin/scan' ? "bg-slate-900 text-white font-semibold" : "text-slate-600 hover:bg-slate-100")}>
                    <QrCode className="w-4 h-4 text-emerald-500" />
                    Scan Return QR
                  </Link>
                  <Link to="/admin/scan-request" onClick={() => setIsMobileMenuOpen(false)} className={cn("flex items-center gap-3 p-3 rounded-xl font-medium text-sm transition-all", location.pathname === '/admin/scan-request' ? "bg-slate-900 text-white font-semibold" : "text-slate-600 hover:bg-slate-100")}>
                    <QrCode className="w-4 h-4 text-indigo-500" />
                    Scan Request QR
                  </Link>
                  <Link to={`${dashboardPath}?tab=inventory`} onClick={() => setIsMobileMenuOpen(false)} className={cn("flex items-center gap-3 p-3 rounded-xl font-medium text-sm transition-all", location.search.includes('tab=inventory') ? "bg-slate-900 text-white font-semibold" : "text-slate-600 hover:bg-slate-100")}>
                    <Settings className="w-4 h-4" />
                    Manage Inventory
                  </Link>
                </>
              )}
              <button 
                type="button" 
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  setIsNotificationsOpen(true);
                }}
                className="w-full flex items-center gap-3 p-3 rounded-xl font-medium text-sm transition-all text-slate-600 hover:bg-slate-100 text-left"
              >
                <Bell className="w-4 h-4" />
                Alerts & Notifications
              </button>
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
