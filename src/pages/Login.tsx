import { useSearchParams } from 'react-router-dom';
import DeveloperBadge from '@/components/DeveloperBadge';
import LoginCard from '@/components/LoginCard';
import { useSEO } from '@/hooks/useSEO';

export default function Login() {
  const [searchParams, setSearchParams] = useSearchParams();

  // Dynamic Technical SEO
  useSEO({
    title: 'Sign In | Vinner Lab — VIT Innovation & Startup Lab',
    description: 'Student and Administrator portal login for Vinner Lab at the VIT Innovation and Startup Lab (IIC VIT), developed by Nithesh Kumar T.',
    canonical: 'https://vinner-lab-iic.web.app/login'
  });

  const loginType = searchParams.get('type') === 'admin' ? 'admin' : 'student';

  return (
    <div className="min-h-screen bg-[#F9FAFB] flex items-center justify-center p-3 sm:p-4 relative">
      <div className="absolute top-4 right-4 z-20">
        <DeveloperBadge />
      </div>
      <LoginCard
        initialType={loginType}
        onTypeChange={(type) => setSearchParams({ type })}
      />
    </div>
  );
}
