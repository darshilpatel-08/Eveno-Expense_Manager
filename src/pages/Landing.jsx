import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  LogIn,
  Mail,
  Moon,
  ReceiptText,
  Split,
  Sun,
  User,
  UserPlus,
} from 'lucide-react';
import { formatMoney } from '../store/constants.js';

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

const FEATURES = [
  {
    icon: ReceiptText,
    tone: 'indigo',
    title: 'Personal expense tracking',
    subtitle: 'Daily spending, categories, and monthly totals',
    body: 'Log groceries, rent, utilities, and travel in seconds. Filter by date or category and keep a clear view of your monthly cashflow.',
  },
  {
    icon: Split,
    tone: 'indigo',
    title: 'Flexible split expenses',
    subtitle: 'Equal, percentage or custom shares',
    body: 'Split any bill with roommates, trips, or dinner groups. Record who paid and divide the cost fairly so everyone sees their exact share.',
  },
  {
    icon: ArrowLeftRight,
    tone: 'indigo',
    title: 'Simplified settlements',
    subtitle: 'Clear balances and fewer transfers',
    body: 'Eveno nets out overlapping IOUs automatically so your group settles up in the fewest possible transfers, with zero confusion.',
  },
  {
    icon: BarChart3,
    tone: 'green',
    title: 'Spending insights & reports',
    subtitle: 'Category and group breakdowns',
    body: 'See where your money goes with clean visual breakdowns, full activity history, and automatic sync across all your devices.',
  },
];

const STEPS = [
  {
    step: 'Step 1',
    title: 'Add an expense',
    body: 'Enter the amount, category, and date to keep your personal ledger up to date.',
  },
  {
    step: 'Step 2',
    title: 'Choose who to split with',
    body: 'Split equally or customize shares for roommates, trips, or shared outings.',
  },
  {
    step: 'Step 3',
    title: 'Track & settle up',
    body: 'Monitor monthly spending and clear pending balances in one clean overview.',
  },
];

export default function LandingPage({
  theme,
  onToggleTheme,
  onLogin,
  onSignup,
  onGoogleSignIn,
}) {
  const [billAmount, setBillAmount] = useState('1800');
  const [splitPeople, setSplitPeople] = useState(3);

  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleReady, setGoogleReady] = useState(false);
  const googleBtnRef = useRef(null);
  const authSectionRef = useRef(null);

  const numericBill = Number(billAmount);
  const perPerson =
    Number.isFinite(numericBill) && numericBill > 0 ? numericBill / splitPeople : 0;

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return undefined;
    let cancelled = false;

    const initGoogle = () => {
      if (cancelled || !window.google?.accounts?.id || !googleBtnRef.current) return;
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: async (response) => {
          setError('');
          setSubmitting(true);
          try {
            const result = await onGoogleSignIn(response.credential);
            if (result && !result.ok) setError(result.error);
          } catch {
            setError('Failed to verify Google sign-in response.');
          } finally {
            setSubmitting(false);
          }
        },
      });
      googleBtnRef.current.innerHTML = '';
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: theme === 'dark' ? 'filled_black' : 'outline',
        size: 'large',
        width: 340,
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
      if (!cancelled) setError('Could not load Google Sign-In script.');
    };
    script.addEventListener('load', onLoad);
    script.addEventListener('error', onError);

    return () => {
      cancelled = true;
      script.removeEventListener('load', onLoad);
      script.removeEventListener('error', onError);
    };
  }, [theme, onGoogleSignIn]);

  const jumpToAuth = (nextMode) => {
    setMode(nextMode);
    setError('');
    authSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const result =
        mode === 'login'
          ? await onLogin({ email, password })
          : await onSignup({ name, email, password });
      if (!result.ok) setError(result.error);
    } finally {
      setSubmitting(false);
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
    <div className="landing-page">
      <header className="landing-nav">
        <div className="landing-container landing-nav-inner">
          <a href="#top" className="landing-brand">
            <div className="brand-mark">EV</div>
            <div>
              <strong>Eveno</strong>
              <span>Expense Manager</span>
            </div>
          </a>

          <nav className="landing-links" aria-label="Landing navigation">
            <a href="#features">Features</a>
            <a href="#how-it-works">How it works</a>
            <button type="button" onClick={() => jumpToAuth('login')}>
              Sign in
            </button>
          </nav>

          <div className="landing-nav-actions">
            <button
              type="button"
              className="icon-button"
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              onClick={onToggleTheme}
            >
              {isDark ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            <button
              type="button"
              className="secondary-button"
              onClick={() => jumpToAuth('login')}
            >
              Sign in
            </button>
            <button
              type="button"
              className="primary-button"
              onClick={() => jumpToAuth('signup')}
            >
              Sign up
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        <section className="landing-hero">
          <div className="landing-container landing-hero-grid">
            <div className="hero-copy">
              <div className="hero-pill">
                <i />
                <span>Personal &amp; shared expense manager</span>
              </div>
              <h1>Manage your expenses and split bills in one place.</h1>
              <p>
                Track daily spending, organize budgets by category, and split any expense with friends or roommates—without spreadsheets or awkward follow-ups.
              </p>
              <div className="hero-ctas">
                <button
                  type="button"
                  className="primary-button hero-cta-btn"
                  onClick={() => jumpToAuth('signup')}
                >
                  <UserPlus size={16} />
                  <span>Create free account</span>
                </button>
                <button
                  type="button"
                  className="secondary-button hero-cta-btn"
                  onClick={() => jumpToAuth('login')}
                >
                  <LogIn size={16} />
                  <span>Sign in</span>
                </button>
              </div>
            </div>

            <div className="hero-preview-frame" aria-label="Interactive bill split preview">
              <div className="hero-preview-card">
                <div className="preview-stats">
                  <div>
                    <span>Monthly expenses</span>
                    <strong>₹18,450.00</strong>
                  </div>
                  <div className="align-right">
                    <span>Owed to you</span>
                    <strong className="positive">+₹2,400.00</strong>
                  </div>
                </div>

                <div className="preview-list-head">
                  <span>Recent expenses</span>
                  <span>This week</span>
                </div>

                <div className="preview-row">
                  <span className="preview-icon indigo">
                    <ReceiptText size={16} />
                  </span>
                  <div>
                    <strong>Groceries &amp; household</strong>
                    <small>Personal · Dec 28</small>
                  </div>
                  <b>₹2,150.00</b>
                </div>

                <div className="preview-row">
                  <span className="preview-icon green">
                    <Split size={16} />
                  </span>
                  <div>
                    <strong>Dinner at Swati Snacks</strong>
                    <small>Split with 3 people · Dec 27</small>
                  </div>
                  <b>₹1,800.00</b>
                </div>

                <div className="quick-split-box">
                  <div className="quick-split-head">
                    <span>
                      <Split size={14} /> Quick split expense
                    </span>
                    <strong>{formatMoney(perPerson, 'INR')} / person</strong>
                  </div>
                  <div className="quick-split-grid">
                    <label>
                      Bill amount (₹)
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={billAmount}
                        onChange={(e) => setBillAmount(e.target.value)}
                      />
                    </label>
                    <label>
                      Split between
                      <select
                        value={splitPeople}
                        onChange={(e) => setSplitPeople(Number(e.target.value))}
                      >
                        {[2, 3, 4, 5, 6, 8, 10].map((n) => (
                          <option key={n} value={n}>
                            {n} people
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="features" className="landing-section">
          <div className="landing-container">
            <div className="section-heading">
              <h2>Everything you need to track and split expenses</h2>
              <p>
                Built as a complete expense manager for both your personal spending and shared group bills.
              </p>
            </div>
            <div className="feature-grid">
              {FEATURES.map(({ icon: Icon, tone, title, subtitle, body }) => (
                <article className="feature-card" key={title}>
                  <div className={`feature-icon ${tone}`}>
                    <Icon size={18} />
                  </div>
                  <h3>{title}</h3>
                  <span className="feature-subtitle">{subtitle}</span>
                  <p>{body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="how-it-works" className="landing-section">
          <div className="landing-container">
            <div className="steps-grid">
              {STEPS.map(({ step, title, body }) => (
                <article className="step-card" key={step}>
                  <span className="step-label">{step}</span>
                  <h3>{title}</h3>
                  <p>{body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="auth" className="landing-section" ref={authSectionRef}>
          <div className="landing-container">
            <div className="landing-auth-banner">
              <div className="landing-auth-copy">
                <h2>Take control of your expenses and shared bills.</h2>
                <p>
                  Sign in to your Eveno account or create a free account in seconds to start tracking spending and splitting expenses.
                </p>
                <div className="landing-checks">
                  <span>
                    <CheckCircle2 size={15} /> Personal &amp; group tracking
                  </span>
                  <span>
                    <CheckCircle2 size={15} /> Instant bill splitting
                  </span>
                </div>
              </div>

              <div className="landing-auth-card">
                <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'login'}
                    className={mode === 'login' ? 'active' : ''}
                    onClick={() => {
                      setMode('login');
                      setError('');
                    }}
                  >
                    Sign in
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'signup'}
                    className={mode === 'signup' ? 'active' : ''}
                    onClick={() => {
                      setMode('signup');
                      setError('');
                    }}
                  >
                    Sign up
                  </button>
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
                    Email
                    <div className="input-with-icon">
                      <Mail size={16} />
                      <input
                        required
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@eveno.app"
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
                        placeholder={
                          mode === 'signup' ? 'At least 6 characters' : 'Enter your password'
                        }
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

                  <button className="primary-button auth-submit" type="submit" disabled={submitting}>
                    <LogIn size={15} />
                    <span>
                      {submitting
                        ? 'Please wait...'
                        : mode === 'login'
                          ? 'Sign in to Eveno'
                          : 'Create free account'}
                    </span>
                  </button>
                </form>

                <div className="auth-divider">
                  <span>or</span>
                </div>

                {GOOGLE_CLIENT_ID ? (
                  <div className="google-btn-host" ref={googleBtnRef} />
                ) : (
                  <button
                    type="button"
                    className="google-button"
                    onClick={handleGoogleFallbackClick}
                  >
                    <GoogleLogo />
                    <span>Continue with Google</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-container landing-footer-inner">
          <div className="landing-footer-brand">
            <div className="brand-mark sm">EV</div>
            <span>Eveno Expense Manager</span>
          </div>
          <div className="landing-footer-links">
            <a href="#features">Features</a>
            <a href="#how-it-works">How it works</a>
            <button type="button" onClick={() => jumpToAuth('login')}>
              Sign in
            </button>
            <button type="button" onClick={() => jumpToAuth('signup')}>
              Sign up
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
