import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Lock, Mail, ShieldCheck, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { getUserRoleName } from '@/hooks/useUserRole';
import { useNavigate } from 'react-router-dom';
import { useToast } from '@/hooks/use-toast';

interface AdminLoginFormProps {
  onLogin: (email: string, role: string) => void;
  redirectTo?: string;
}

const AdminLoginForm: React.FC<AdminLoginFormProps> = ({ onLogin, redirectTo }) => {
  const { signIn, resetPassword, signOut } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [resetMessage, setResetMessage] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const { data, error: authError } = await signIn(email, password);
      if (authError) throw new Error(authError.message);

      if (data.user) {
        const roleName = await getUserRoleName(data.user.id);
        if (roleName !== 'admin') {
          await signOut();
          localStorage.removeItem('hotel-role');
          setError('');
          toast({
            title: 'Access restricted',
            description: 'Please use an administrator account to sign in.',
            variant: 'destructive',
          });
          return;
        }

        onLogin(data.user.email || '', 'admin');
        if (redirectTo) {
          navigate(redirectTo, { replace: true });
        }
      }
    } catch (err: any) {
      setError(err.message || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) {
      setError('Please enter your email address');
      return;
    }

    setError('');
    setLoading(true);

    try {
      const { error: resetError } = await resetPassword(email);
      if (resetError) throw new Error(resetError.message);
      setResetMessage('Password reset email sent! Check your inbox.');
    } catch (err: any) {
      setError(err.message || 'Failed to send reset email');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0f1c16] flex items-center justify-center p-6">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(130,155,138,0.18),_transparent_40%),linear-gradient(180deg,_#0f1c16_0%,_#0f1c16_60%,_#14261e_100%)]" />
      <Card className="relative z-10 w-full max-w-md border border-[#2a3a33] bg-white/95 backdrop-blur-sm shadow-2xl">
        <CardHeader className="text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#1f3028]">
            <ShieldCheck className="h-6 w-6 text-[#c7d4cf]" />
          </div>
          <CardTitle className="text-2xl font-semibold text-[#1e2a23]">Admin Panel Login</CardTitle>
          <CardDescription className="text-slate-600">
            Secure access for authorized administrators only.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form onSubmit={showForgotPassword ? handleForgotPassword : handleSubmit} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="email">Email Address</Label>
              <div className="relative">
                <Mail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  id="email"
                  type="email"
                  placeholder="Enter your admin email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="pl-10"
                  required
                />
              </div>
            </div>

            {!showForgotPassword && (
              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pl-10 pr-10"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-3 h-4 w-4 text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            )}

            {error && <div className="text-sm text-red-600 text-center">{error}</div>}
            {resetMessage && <div className="text-sm text-green-600 text-center">{resetMessage}</div>}

            <Button
              type="submit"
              className="w-full bg-[#1f3028] hover:bg-[#192720] text-white h-11 text-base font-semibold rounded-full"
              disabled={loading}
            >
              {loading ? (showForgotPassword ? 'Sending...' : 'Signing In...') : (showForgotPassword ? 'Send Reset Email' : 'Sign In')}
            </Button>
          </form>

          <div className="mt-5 text-center">
            <button
              type="button"
              onClick={() => {
                setShowForgotPassword(!showForgotPassword);
                setError('');
                setResetMessage('');
              }}
              className="text-sm text-slate-500 hover:text-[#1f3028] transition-colors"
            >
              {showForgotPassword ? 'Back to Sign In' : 'Forgot your password?'}
            </button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default AdminLoginForm;
