import React, { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Lock, Mail, Moon, Sun, User } from 'lucide-react';

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() || '';
const GSI_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

function decodeJwtPayload(token) {
  const base64Url = token.split('.')[1];
  const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
  const json = decodeURIComponent(
    atob(padded)
      .split('')
      .map((c) => `%${`00${c.charCodeAt(0).toString(16)}`.slice(-2)}`)
      .join(''),
  );
  return JSON.parse(json);
}

export default function AuthPage({
  theme,
  onToggleTheme,
  onLogin,
  onSignup,
  onGoogleSignIn,
}) {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [googleReady, setGoogleReady] = useState(false);
  const googleBtnRef = useRef(null);

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return undefined;

    let cancelled = false;

    const initGoogle = () => {
      if (cancelled || !window.google?.accounts?.id || !googleBtnRef.current) return;
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: (response) => {
          try {
            const payload = decodeJwtPayload(response.credential);
            const result = onGoogleSignIn({
              name: payload.name,
              email: payload.email,
              picture: payload.picture || '',
            });
            if (result && !result.ok) {
              setError(result.error);
            }
          } catch {
            setError('Failed to verify Google sign-in response.');
          }
        },
      });
      googleBtnRef.current.innerHTML = '';
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: theme === 'dark' ? 'filled_black' : 'outline',
        size: 'large',
        width: 364,
        text: 'continue_with',
      });
      setGoogleReady(true);
    };

    const existingScript = document.querySelector(`script[src="${GSI_SCRIPT_SRC}"]`);
    if (window.google?.accounts?.id) {
      initGoogle();
      return () => {
        cancelled = true;
      };
    }

    const script = existingScript || document.createElement('script');
    if (!existingScript) {
      script.src = GSI_SCRIPT_SRC;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }

    const onLoad = () => initGoogle();
    const onError = () => {
      if (!cancelled) {
        setError('Could not load Google Sign-In script. Check your network connection.');
      }
    };
    script.addEventListener('load', onLoad);
    script.addEventListener('error', onError);

    return () => {
      cancelled = true;
      script.removeEventListener('load', onLoad);
      script.removeEventListener('error', onError);
    };
  }, [theme, onGoogleSignIn]);

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError('');
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    setError('');
    const result =
      mode === 'login'
        ? onLogin({ email, password })
        : onSignup({ name, email, password });

    if (!result.ok) {
      setError(result.error);
    }
  };

  const handleGoogleFallbackClick = () => {
    if (!GOOGLE_CLIENT_ID) {
      setError(
        'Google Sign-In is not configured yet. Add VITE_GOOGLE_CLIENT_ID to a .env file in the project root and restart the dev server.',
      );
      return;
    }
    if (!googleReady) {
      setError('Google Sign-In is still loading. Please try again in a moment.');
    }
  };

  const isDark = theme === 'dark';

  return (
    <div className="auth-shell">
      <button
        type="button"
        className="icon-button auth-theme-btn"
        aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
        onClick={onToggleTheme}
      >
        {isDark ? <Sun size={18} /> : <Moon size={18} />}
      </button>

      <div className="auth-card">
        <div className="auth-brand">
          <div className="brand-mark">EV</div>
          <div>
            <strong>Eveno</strong>
            <span>Expense Manager</span>
          </div>
        </div>

        <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            className={mode === 'login' ? 'active' : ''}
            onClick={() => switchMode('login')}
          >
            Sign in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signup'}
            className={mode === 'signup' ? 'active' : ''}
            onClick={() => switchMode('signup')}
          >
            Create account
          </button>
        </div>

        <div className="auth-heading">
          <h1>{mode === 'login' ? 'Welcome back' : 'Create your account'}</h1>
          <p>
            {mode === 'login'
              ? 'Sign in to manage shared expenses and balances.'
              : 'Start splitting trips, hostel bills, and flat expenses.'}
          </p>
        </div>

        {GOOGLE_CLIENT_ID ? (
          <div className="google-btn-host" ref={googleBtnRef} />
        ) : (
          <button type="button" className="google-button" onClick={handleGoogleFallbackClick}>
            <GoogleLogo />
            <span>Continue with Google</span>
          </button>
        )}

        <div className="auth-divider">
          <span>or continue with email</span>
        </div>

        {error && (
          <div className="auth-error" role="alert">
            {error}
          </div>
        )}

        <form className="auth-form" onSubmit={handleSubmit}>
          {mode === 'signup' && (
            <label>
              Full name
              <div className="input-with-icon">
                <User size={16} />
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your full name"
                />
              </div>
            </label>
          )}

          <label>
            Email address
            <div className="input-with-icon">
              <Mail size={16} />
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </div>
          </label>

          <label>
            Password
            <div className="input-with-icon">
              <Lock size={16} />
              <input
                required
                type={showPassword ? 'text' : 'password'}
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'signup' ? 'At least 6 characters' : 'Enter your password'}
              />
              <button
                type="button"
                className="pw-toggle"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((prev) => !prev)}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </label>

          <button className="primary-button auth-submit" type="submit">
            {mode === 'login' ? 'Sign in' : 'Create account'}
          </button>
        </form>
      </div>
    </div>
  );
}
