import { ArrowRight, KeyRound } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Brand } from '../components/Brand';
import { ErrorNotice } from '../components/States';
import { loginSchema, useLogin } from './auth';

export function Login() {
  const login = useLogin();
  const [fields, setFields] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState<{
    email?: string[];
    password?: string[];
  }>({});
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    login.reset();
    const result = loginSchema.safeParse(fields);
    if (!result.success) {
      setErrors(result.error.flatten().fieldErrors);
      return;
    }
    setErrors({});
    login.mutate(result.data);
  }

  return (
    <main className="login-layout">
      <section className="login-brand" aria-label="RightsTrack">
        <Brand />
        <div>
          <div className="login-mark">
            <KeyRound size={30} aria-hidden="true" />
          </div>
          <h1>
            Rights &amp; royalties
            <br />
            in one place.
          </h1>
          <p>
            Manage titles, licensing agreements, and royalty statements in your
            workspace.
          </p>
        </div>
      </section>
      <section className="login-main" aria-labelledby="login-title">
        <form className="login-form" noValidate onSubmit={submit}>
          <div className="mobile-brand">
            <Brand />
          </div>
          <h2 id="login-title">Sign in</h2>
          <p className="muted">Use your RightsTrack workspace account.</p>
          <ErrorNotice error={login.error} />
          <div className="field">
            <label htmlFor="email">Email address</label>
            <input
              id="email"
              type="email"
              autoComplete="username"
              placeholder="you@example.com"
              value={fields.email}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'email-error' : undefined}
              onChange={(event) =>
                setFields({ ...fields, email: event.target.value })
              }
            />
            {errors.email && (
              <span className="field-error" id="email-error">
                {errors.email[0]}
              </span>
            )}
          </div>
          <div className="field">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              value={fields.password}
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'password-error' : undefined}
              onChange={(event) =>
                setFields({ ...fields, password: event.target.value })
              }
            />
            {errors.password && (
              <span className="field-error" id="password-error">
                {errors.password[0]}
              </span>
            )}
          </div>
          <button
            className="button primary login-submit"
            disabled={login.isPending}
          >
            {login.isPending ? 'Signing in…' : 'Sign in'}
            <ArrowRight size={17} aria-hidden="true" />
          </button>
        </form>
      </section>
    </main>
  );
}
