import { AlertCircle, Inbox, LoaderCircle } from 'lucide-react';
import { message } from '../lib/api';

export function ErrorNotice({
  error,
  retry,
}: {
  error: unknown;
  retry?: () => void;
}) {
  if (!error) return null;
  return (
    <div className="error-notice" role="alert">
      <AlertCircle size={18} aria-hidden="true" />
      <span>{message(error)}</span>
      {retry && (
        <button type="button" className="button" onClick={retry}>
          Try again
        </button>
      )}
    </div>
  );
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="status-state" role="status">
      <LoaderCircle className="spinner" size={19} aria-hidden="true" /> {label}
    </div>
  );
}

export function Empty({ label }: { label: string }) {
  return (
    <div className="status-state">
      <Inbox size={22} aria-hidden="true" /> {label}
    </div>
  );
}
