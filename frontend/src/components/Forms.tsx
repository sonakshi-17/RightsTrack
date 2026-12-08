import { useMutation, useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import {
  useDeferredValue,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import type { ZodTypeAny, output } from 'zod';
import { ApiError, list, type Filters } from '../lib/api';
import { ErrorNotice } from './States';

type ErrorMap = Record<string, string | undefined>;
type Draft = Record<string, unknown>;
export type FormState<T extends Draft> = {
  values: T;
  change: <K extends keyof T>(key: K, value: T[K]) => void;
  error: (key: keyof T) => string | undefined;
};

export function Form<T extends Draft, Schema extends ZodTypeAny, Value>({
  initial,
  schema,
  save,
  onSaved,
  cancel,
  children,
  submitLabel = 'Save changes',
}: {
  initial: T;
  schema: Schema;
  save: (body: output<Schema>) => Promise<Value>;
  onSaved: (value: Value) => void;
  cancel: () => void;
  children: (state: FormState<T>) => ReactNode;
  submitLabel?: string;
}) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<ErrorMap>({});
  const mutation = useMutation({ mutationFn: save, onSuccess: onSaved });
  const error = (key: keyof T) => {
    const apiErrors =
      mutation.error instanceof ApiError
        ? mutation.error.details?.[String(key)]
        : undefined;
    return (
      errors[String(key)] ??
      (Array.isArray(apiErrors) && typeof apiErrors[0] === 'string'
        ? apiErrors[0]
        : undefined)
    );
  };
  function change<K extends keyof T>(key: K, value: T[K]) {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
    if (mutation.isError) mutation.reset();
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (mutation.isPending) return;
    mutation.reset();
    const parsed = schema.safeParse(values);
    if (!parsed.success) {
      const fieldErrors = parsed.error.flatten().fieldErrors;
      setErrors(
        Object.fromEntries(
          Object.entries(fieldErrors).map(([key, errors]) => [
            key,
            errors?.[0],
          ]),
        ),
      );
      return;
    }
    setErrors({});
    mutation.mutate(parsed.data);
  }
  return (
    <form className="edit-form" onSubmit={submit} noValidate>
      <ErrorNotice error={mutation.error} />
      {children({ values, change, error })}
      <div className="dialog-actions">
        <button
          className="button"
          type="button"
          disabled={mutation.isPending}
          onClick={cancel}
        >
          Cancel
        </button>
        <button
          className="button primary"
          type="submit"
          disabled={mutation.isPending}
        >
          {mutation.isPending ? 'Saving…' : submitLabel}
        </button>
      </div>
    </form>
  );
}

type BaseField = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  disabled?: boolean;
};
export function TextField({
  label,
  value,
  onChange,
  error,
  disabled,
  type = 'text',
  placeholder,
}: BaseField & {
  type?: 'text' | 'email' | 'date' | 'decimal';
  placeholder?: string;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type={type === 'decimal' ? 'text' : type}
        inputMode={type === 'decimal' ? 'decimal' : undefined}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? id + '-error' : undefined}
      />
      {error && (
        <span className="field-error" id={id + '-error'}>
          {error}
        </span>
      )}
    </div>
  );
}

export type Option = { id: string; label: string };
export function SelectField({
  label,
  value,
  onChange,
  error,
  options,
  placeholder = 'Choose an option',
  disabled,
}: BaseField & { options: Option[]; placeholder?: string }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? id + '-error' : undefined}
      >
        <option value="">{placeholder}</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
      {error && (
        <span className="field-error" id={id + '-error'}>
          {error}
        </span>
      )}
    </div>
  );
}

type Named = { id: string; name: string };
export function ReferenceField<T extends { id: string } = Named>({
  path,
  label,
  value,
  onChange,
  error,
  labelFor,
  filters,
  selectedLabel,
  disabled,
  placeholder,
}: BaseField & {
  path: string;
  labelFor?: (row: T) => string;
  filters?: Filters;
  selectedLabel?: string;
  placeholder?: string;
}) {
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Option>();
  const term = useDeferredValue(search.trim());
  const query = { pageSize: 100, q: term, ...filters };
  const results = useQuery({
    queryKey: ['data', path, 'reference', query],
    enabled: !disabled,
    queryFn: ({ signal }) => list<T>(path, query, signal),
  });
  const options = (results.data?.data ?? []).map((row) => ({
    id: row.id,
    label: labelFor ? labelFor(row) : 'name' in row ? String(row.name) : row.id,
  }));
  if (value && !options.some((option) => option.id === value)) {
    options.unshift({
      id: value,
      label:
        selected?.id === value
          ? selected.label
          : (selectedLabel ?? 'Selected record'),
    });
  }
  return (
    <div className="reference-field">
      <SelectField
        label={label}
        value={value}
        onChange={(id) => {
          setSelected(options.find((option) => option.id === id));
          onChange(id);
        }}
        error={error}
        disabled={disabled || (results.isPending && !value)}
        options={options}
        placeholder={
          disabled
            ? 'Choose a title first'
            : results.isPending
              ? 'Loading options…'
              : placeholder
        }
      />
      {!disabled && (
        <input
          className="picker-search"
          type="search"
          aria-label={`Search options for ${label}`}
          placeholder={`Search ${label.toLowerCase()} options`}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      )}
      <ErrorNotice error={results.error} retry={() => void results.refetch()} />
    </div>
  );
}

export function Dialog({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    }
  }, []);
  return (
    <dialog
      className="dialog"
      ref={ref}
      aria-labelledby={id}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <div className="dialog-title">
        <h2 id={id}>{title}</h2>
        <button
          className="icon-button"
          type="button"
          aria-label="Close dialog"
          onClick={close}
        >
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
