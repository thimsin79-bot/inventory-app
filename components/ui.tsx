import type { ReactNode, ButtonHTMLAttributes, InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react'

const fieldBase =
  'w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 ' +
  'placeholder-zinc-400 outline-none focus:border-zinc-500 focus:ring-2 focus:ring-zinc-900/10 ' +
  'disabled:cursor-not-allowed disabled:bg-zinc-100 disabled:text-zinc-500 ' +
  'dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder-zinc-500 ' +
  'dark:focus:border-zinc-500 dark:disabled:bg-zinc-800/60 ' +
  'aria-invalid:border-red-500 aria-invalid:focus:border-red-500 aria-invalid:focus:ring-red-500/20 ' +
  'dark:aria-invalid:border-red-400 dark:aria-invalid:focus:border-red-400'

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`rounded-lg border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900 ${className}`}
    >
      {children}
    </div>
  )
}

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'danger'
  size?: 'sm' | 'md'
}

export function Button({ variant = 'secondary', size = 'md', className = '', ...props }: ButtonProps) {
  const variants = {
    primary: 'bg-zinc-900 text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white',
    secondary:
      'border border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800',
    danger: 'border border-red-300 bg-white text-red-700 hover:bg-red-50 dark:border-red-900 dark:bg-zinc-900 dark:text-red-400 dark:hover:bg-red-950/40',
  }[variant]

  const sizes = { sm: 'px-2 py-1 text-xs', md: 'px-3 py-2 text-sm' }[size]

  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-1.5 rounded-md font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${variants} ${sizes} ${className}`}
    />
  )
}

export function Label({ children, htmlFor, className = '' }: { children: ReactNode; htmlFor?: string; className?: string }) {
  return (
    <label
      htmlFor={htmlFor}
      className={`mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400 ${className}`}
    >
      {children}
    </label>
  )
}

export function Input({ className = '', ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`${fieldBase} ${className}`} />
}

export function Select({ className = '', ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`${fieldBase} ${className}`} />
}

export function Textarea({ className = '', ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={`${fieldBase} min-h-[72px] ${className}`} />
}

/**
 * One field in a form: label, optional required marker, the control, an optional
 * hint, and the field's validation error. Every form in the app wraps its inputs
 * in this so validation reads the same everywhere — under the field, inside the
 * open modal, rather than in a banner behind it.
 */
export function Field({
  label,
  htmlFor,
  required,
  hint,
  error,
  className = '',
  children,
}: {
  label: string
  htmlFor?: string
  required?: boolean
  hint?: string
  error?: string
  className?: string
  children: ReactNode
}) {
  return (
    <div className={className}>
      <Label htmlFor={htmlFor}>
        {label}
        {required && (
          <span className="text-red-600 dark:text-red-400" aria-hidden="true">
            {' '}
            *
          </span>
        )}
      </Label>
      {children}
      {error ? (
        <p className="mt-1 text-xs text-red-600 dark:text-red-400">{error}</p>
      ) : (
        hint && <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">{hint}</p>
      )}
    </div>
  )
}

/**
 * Inline feedback banner. `good` for success (insert/update/delete notices),
 * `bad` for submit and action errors. Replaces the copy-pasted emerald/red
 * paragraphs each screen used to carry.
 */
export function Notice({
  tone = 'good',
  className = '',
  children,
}: {
  tone?: 'good' | 'bad'
  className?: string
  children: ReactNode
}) {
  const tones = {
    good: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300',
    bad: 'bg-red-50 text-red-800 dark:bg-red-950/50 dark:text-red-300',
  }[tone]

  return <p className={`rounded-md px-3 py-2 text-sm ${tones} ${className}`}>{children}</p>
}

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'good' | 'warn' | 'bad' | 'info' | 'purple' }) {
  const tones = {
    neutral: 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300',
    good: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
    warn: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
    bad: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300',
    info: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300',
    purple: 'bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300',
  }[tone]

  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${tones}`}>
      {children}
    </span>
  )
}

/** Maps the free-text status columns used across tables to a badge tone. */
export function StatusBadge({ status }: { status: string }) {
  const s = status.toLowerCase()
  let tone: 'neutral' | 'good' | 'warn' | 'bad' | 'info' | 'purple' = 'neutral'
  if (['1st', '2nd', '3rd'].includes(s)) tone = 'purple'
  else if (['active', 'received', 'approved', 'issued', 'matched', 'returned', 'adjusted', 'completed'].includes(s)) tone = 'good'
  else if (['pending', 'partial', 'in progress'].includes(s)) tone = 'warn'
  else if (['out of stock', 'rejected', 'low stock'].includes(s)) tone = 'bad'
  else if (['transfer', 'adjustment', 'scheduled'].includes(s)) tone = 'info'
  return <Badge tone={tone}>{status}</Badge>
}

/**
 * 3-button segmented selector for status ('1st', '2nd', '3rd') matching AppSheet styling.
 * Active button is solid purple (#8e24aa / purple-700) with white text.
 */
export function SegmentedStatus({
  value,
  onChange,
  disabled = false,
  size = 'md',
  options = ['1st', '2nd', '3rd'],
}: {
  value: string
  onChange: (val: string) => void
  disabled?: boolean
  size?: 'sm' | 'md'
  options?: readonly string[]
}) {
  return (
    <div className="inline-flex items-center gap-1.5" role="group" aria-label="Status selector">
      {options.map((opt) => {
        const isSelected = value?.toLowerCase() === opt.toLowerCase()
        return (
          <button
            key={opt}
            type="button"
            disabled={disabled}
            onClick={() => onChange(opt)}
            className={
              size === 'sm'
                ? `px-2.5 py-1 text-xs font-medium rounded transition-colors duration-150 border ${
                    isSelected
                      ? 'bg-[#8e24aa] text-white border-[#8e24aa] shadow-sm'
                      : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-300 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                  } ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`
                : `px-5 py-2 text-sm font-medium rounded transition-colors duration-150 border ${
                    isSelected
                      ? 'bg-[#8e24aa] text-white border-[#8e24aa] shadow-sm'
                      : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-300 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                  } ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`
            }
          >
            {opt}
          </button>
        )
      })}
    </div>
  )
}

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">{title}</h1>
        {description && <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-12 text-sm text-zinc-500 dark:text-zinc-400">
      <span className="size-4 animate-spin rounded-full border-2 border-zinc-300 border-t-zinc-600 dark:border-zinc-700 dark:border-t-zinc-300" />
      {label}…
    </div>
  )
}

export function EmptyState({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-16 text-center">
      <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">{title}</p>
      {hint && <p className="max-w-sm text-sm text-zinc-500 dark:text-zinc-400">{hint}</p>}
      {action}
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
      <Badge tone="bad">Error</Badge>
      <p className="max-w-lg break-words text-sm text-zinc-700 dark:text-zinc-300">{message}</p>
      {onRetry && (
        <Button onClick={onRetry} size="sm">
          Retry
        </Button>
      )}
    </div>
  )
}