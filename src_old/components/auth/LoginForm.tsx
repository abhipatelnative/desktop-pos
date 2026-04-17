import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Hotel, Lock, Mail, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useLocation } from 'react-router-dom';

import heroImage from '@/assets/hotel-hero.jpg';
import Logo2 from '@/assets/logo2.png';
import Logo3 from '@/assets/logo3.png';

interface LoginFormProps {
  onLogin: (email: string, role: string) => void;
}

export const LoginForm: React.FC<LoginFormProps> = ({ onLogin }) => {
  const { signIn, resetPassword } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [resetMessage, setResetMessage] = useState('');
  const location = useLocation();


  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const { data, error: authError } = await signIn(email, password);

      if (authError) {
        throw new Error(authError.message);
      }

      if (data.user) {
        // Default role for all users
        const userRole = 'hotel-manager';
        onLogin(data.user.email || '', userRole);
      }
    } catch (error: any) {
      setError(error.message || 'Authentication failed');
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
      if (resetError) {
        throw new Error(resetError.message);
      }
      setResetMessage('Password reset email sent! Check your inbox.');
    } catch (error: any) {
      setError(error.message || 'Failed to send reset email');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex bg-[#1e2a23]">
      {/* Hero Section */}
      <div className="hidden lg:flex lg:w-1/2 relative overflow-hidden">

        <div className="absolute inset-0 bg-gradient-to-br from-emerald-950/80 via-emerald-950/60 to-emerald-950/80"></div>
        <div className="absolute inset-0 flex flex-col justify-center px-12 text-white">
          <div className="max-w-md">
            <img src={Logo2} alt="Meadow De Jalsa" className="h-32 w-42 rounded-full object-contain mb-6" />
            <h1 className="text-4xl font-bold mb-2 leading-tight font-serif">
              Meadow De
            </h1>
            <h1 className="text-4xl font-bold mb-6 leading-tight font-mono italic">
              Jalsa
            </h1>
            <p className="text-lg opacity-90 leading-relaxed">
              Access your luxury hospitality management dashboard.
              Manage bookings, events, and guest experiences seamlessly.
            </p>
          </div>
        </div>
      </div>

      {/* Login Section */}
      <div className="w-full lg:w-1/2 flex items-center justify-center bg-white p-8">
        <Card className="w-full max-w-md shadow-2xl border-0 bg-white/95 backdrop-blur-sm">
          <CardHeader className="text-center pb-6">
            <div className="flex justify-center mb-4">
              <div className="h-16 w-16 rounded-full bg-[#344F1F] flex items-center justify-center">
                <img src={Logo3} alt="Meadow De Jalsa" className="h-10 w-10 rounded-full object-contain" />
              </div>
            </div>
            <CardTitle className="text-2xl font-bold text-[#1e2a23] font-serif">
              {showForgotPassword ? 'Reset Password' : 'Welcome Back'}
            </CardTitle>
            <CardDescription className="text-slate-600">
              {showForgotPassword ? 'Enter your email to receive reset instructions' : 'Sign in to your Meadow De Jalsa dashboard'}
            </CardDescription>
          </CardHeader>

          <CardContent>
            {location.state?.message && (
              <div className="mb-4 p-3 bg-green-50 border border-green-200 rounded-md">
                <p className="text-green-800 text-sm">{location.state.message}</p>
              </div>
            )}

            <form onSubmit={showForgotPassword ? handleForgotPassword : handleSubmit} className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="email">Email Address</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="email"
                    type="email"
                    placeholder="Enter your email"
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
                      type={showPassword ? "text" : "password"}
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



              {error && (
                <div className="text-red-500 text-sm text-center">
                  {error}
                </div>
              )}

              {resetMessage && (
                <div className="text-green-600 text-sm text-center">
                  {resetMessage}
                </div>
              )}

              <Button
                type="submit"
                className="w-full bg-[#81928d] hover:bg-[#6d7d78] text-white h-11 text-base font-semibold rounded-full shadow-lg hover:shadow-xl transition-all duration-300"
                disabled={loading}
              >
                {loading ? (showForgotPassword ? 'Sending...' : 'Signing In...') : (showForgotPassword ? 'Send Reset Email' : 'Sign In')}
              </Button>
            </form>

            <div className="mt-6 text-center">
              <button
                type="button"
                onClick={() => {
                  setShowForgotPassword(!showForgotPassword);
                  setError('');
                  setResetMessage('');
                }}
                className="text-sm text-slate-500 hover:text-[#81928d] transition-colors"
              >
                {showForgotPassword ? 'Back to Sign In' : 'Forgot your password?'}
              </button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default LoginForm;