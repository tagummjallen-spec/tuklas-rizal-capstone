import { createContext, useContext, useId, useState } from 'react';
import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';
import { Icon } from './Icon';

type ButtonVariant = 'primary' | 'gold' | 'outline' | 'ghost' | 'danger';

const BUTTON_STYLES: Record<ButtonVariant, string> = {
  primary:
    'bg-forest text-white hover:bg-forest-light focus-visible:ring-forest/30 disabled:bg-forest/50 dark:bg-forest-light dark:hover:bg-[#0e6a00]',
  gold: 'bg-gold text-forest hover:bg-gold-dark focus-visible:ring-gold/40 disabled:bg-gold/50',
  outline:
    'border border-slate-300 bg-white text-forest hover:border-forest hover:bg-forest-soft/50 focus-visible:ring-forest/20 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-gold dark:hover:bg-slate-800',
  ghost:
    'text-slate-600 hover:bg-slate-100 focus-visible:ring-slate-300 dark:text-slate-300 dark:hover:bg-slate-800',
  danger:
    'border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 focus-visible:ring-red-200 dark:border-red-800 dark:bg-red-950 dark:text-red-200 dark:hover:bg-red-900',
};

export function Button({
  variant = 'primary',
  className = '',
  type = 'button',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 disabled:cursor-not-allowed ${BUTTON_STYLES[variant]} ${className}`}
      {...props}
    />
  );
}

export function Card({
  className = '',
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={`rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900 ${className}`}
    >
      {children}
    </div>
  );
}

type BadgeTone = 'green' | 'gold' | 'red' | 'slate' | 'blue';

const BADGE_STYLES: Record<BadgeTone, string> = {
  green:
    'bg-forest-soft text-forest dark:bg-emerald-950 dark:text-emerald-200',
  gold: 'bg-gold-soft text-[#7a5a00] dark:bg-amber-950 dark:text-amber-200',
  red: 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-200',
  slate: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  blue: 'bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-200',
};

export function Badge({
  tone = 'slate',
  children,
  className = '',
}: {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${BADGE_STYLES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

/**
 * Shares the error state of a `Field` with the control inside it, so a missing
 * or invalid value gets a red border and `aria-invalid` without every call site
 * passing the flag again.
 */
const FieldContext = createContext<{ invalid: boolean; errorId?: string }>({
  invalid: false,
});

export function Field({
  label,
  hint,
  error,
  required,
  children,
  className = '',
}: {
  label: string;
  hint?: string;
  error?: string | null;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const generatedId = useId();
  const errorId = `field-error-${generatedId.replace(/:/g, '')}`;
  return (
    <label className={`block ${className}`}>
      <span className="field-label">
        {label}
        {required ? (
          <span className="ml-1 text-red-500" aria-hidden="true">
            *
          </span>
        ) : null}
      </span>
      <FieldContext.Provider value={{ invalid: Boolean(error), errorId }}>
        {children}
      </FieldContext.Provider>
      {/* Reserved height keeps labels and controls aligned across a grid row. */}
      <span className="mt-1 block min-h-[1rem] text-xs leading-4">
        {error ? (
          <span
            id={errorId}
            role="alert"
            className="block font-medium text-red-600 dark:text-red-400"
          >
            {error}
          </span>
        ) : hint ? (
          <span className="block text-slate-500 dark:text-slate-400">{hint}</span>
        ) : null}
      </span>
    </label>
  );
}

export function Input({ className = '', ...props }: InputHTMLAttributes<HTMLInputElement>) {
  const { invalid, errorId } = useContext(FieldContext);
  return (
    <input
      {...props}
      aria-invalid={invalid || undefined}
      aria-describedby={errorId}
      className={`field-control ${invalid ? 'field-control-error' : ''} ${className}`}
    />
  );
}

/** Password box with a Show / Hide eye toggle. */
export function PasswordInput({
  className = '',
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  const [visible, setVisible] = useState(false);
  const { invalid, errorId } = useContext(FieldContext);
  return (
    <span className="relative block">
      <input
        {...props}
        type={visible ? 'text' : 'password'}
        aria-invalid={invalid || undefined}
        aria-describedby={errorId}
        className={`field-control pr-11 ${invalid ? 'field-control-error' : ''} ${className}`}
      />
      <button
        type="button"
        onClick={() => setVisible((current) => !current)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-lg text-slate-500 transition hover:text-forest focus:outline-none focus-visible:ring-2 focus-visible:ring-forest/30 dark:text-slate-400 dark:hover:text-gold"
      >
        <Icon name={visible ? 'eye-off' : 'eye'} className="h-4 w-4" />
      </button>
    </span>
  );
}

export function Select({
  className = '',
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  const { invalid, errorId } = useContext(FieldContext);
  return (
    <select
      {...props}
      aria-invalid={invalid || undefined}
      aria-describedby={errorId}
      className={`field-control ${invalid ? 'field-control-error' : ''} ${className}`}
    />
  );
}

export function Textarea({
  className = '',
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const { invalid, errorId } = useContext(FieldContext);
  return (
    <textarea
      {...props}
      aria-invalid={invalid || undefined}
      aria-describedby={errorId}
      className={`field-control ${invalid ? 'field-control-error' : ''} ${className}`}
    />
  );
}

export function Modal({
  open,
  title,
  subtitle,
  onClose,
  children,
  footer,
  width = 'max-w-3xl',
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  width?: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-forest/60 p-4 backdrop-blur-sm sm:p-8 dark:bg-black/70">
      <div
        className={`w-full ${width} overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-white px-4 py-4 sm:px-6 dark:border-slate-700 dark:bg-slate-900">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-forest sm:text-lg dark:text-slate-100">
              {title}
            </h2>
            {subtitle ? (
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            aria-label="Close dialog"
          >
            <Icon name="close" />
          </button>
        </div>
        <div className="max-h-[70vh] overflow-y-auto px-4 py-5 sm:px-6">{children}</div>
        {footer ? (
          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 bg-white px-4 py-4 sm:px-6 dark:border-slate-700 dark:bg-slate-900">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
      <div className="min-w-0">
        <h1 className="text-xl font-bold tracking-tight text-forest sm:text-2xl dark:text-slate-100">
          {title}
        </h1>
        {subtitle ? (
          <p className="mt-1 max-w-3xl text-sm text-slate-500 dark:text-slate-400">
            {subtitle}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </div>
  );
}

export function Alert({
  tone = 'error',
  title,
  children,
}: {
  tone?: 'error' | 'info' | 'success';
  title?: string;
  children: ReactNode;
}) {
  const styles =
    tone === 'error'
      ? 'border-red-200 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-100'
      : tone === 'success'
        ? 'border-forest/20 bg-forest-soft text-forest dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-100'
        : 'border-gold/60 bg-gold-soft text-[#6b4f00] dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100';
  return (
    <div className={`rounded-lg border px-4 py-3 text-sm ${styles}`}>
      {title ? <p className="font-semibold">{title}</p> : null}
      <div className={title ? 'mt-1' : ''}>{children}</div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
      <div className="rounded-full bg-forest-soft p-3 text-forest dark:bg-emerald-950 dark:text-emerald-200">
        <Icon name="shield" className="h-6 w-6" />
      </div>
      <p className="text-base font-semibold text-slate-700 dark:text-slate-200">{title}</p>
      {description ? (
        <p className="max-w-md text-sm text-slate-500 dark:text-slate-400">{description}</p>
      ) : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

export function Spinner({ className = 'h-6 w-6' }: { className?: string }) {
  return (
    <span
      className={`inline-block animate-spin rounded-full border-2 border-forest/20 border-t-forest ${className}`}
      role="status"
      aria-label="Loading"
    />
  );
}

export function LoadingPanel({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white py-16 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
      <Spinner />
      {label}
    </div>
  );
}
