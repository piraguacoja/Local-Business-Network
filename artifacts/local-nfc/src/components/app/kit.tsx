import { cn } from "@/lib/utils";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";

/* =============================================================================
   Kit — the working parts of the "Stamp Card" system.
   Everything here reads from the token layer in index.css. No hex literals.
   ========================================================================== */

type Variant = "primary" | "secondary" | "ghost" | "soft" | "danger";
type Size = "sm" | "md" | "icon" | "iconSm";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-primary text-primary-foreground hover:bg-primary-hover shadow-card",
  secondary: "bg-surface text-foreground border border-rule-strong hover:bg-surface-2",
  ghost: "text-ink-2 hover:bg-surface-2 hover:text-foreground",
  soft: "bg-primary-soft text-primary border border-transparent hover:brightness-[0.97]",
  danger: "bg-destructive text-destructive-foreground hover:brightness-110",
};

/* Every interactive size clears the 24x24 minimum; the icon sizes clear 44x44. */
const SIZES: Record<Size, string> = {
  sm: "h-9 px-3.5 text-[13px] gap-1.5",
  md: "h-11 px-[18px] text-[15px] gap-2",
  icon: "h-11 w-11",
  iconSm: "h-9 w-9",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", extra?: string) {
  return cn(
    "inline-flex items-center justify-center rounded-[10px] font-semibold whitespace-nowrap",
    "transition-[background-color,color,filter] duration-150 active:translate-y-px",
    "disabled:opacity-50 disabled:pointer-events-none cursor-pointer",
    VARIANTS[variant],
    SIZES[size],
    extra,
  );
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
}

export function Button({ variant = "primary", size = "md", className, ...props }: ButtonProps) {
  return <button className={buttonClass(variant, size, className)} {...props} />;
}

/* -------------------------------------------------------------------------- */

export function Panel({
  className,
  children,
  ...rest
}: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("card-surface shadow-card", className)} {...rest}>
      {children}
    </div>
  );
}

export function SectionHeading({
  title,
  count,
  action,
  className,
}: {
  title: string;
  count?: number;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-end justify-between gap-4 mb-4", className)}>
      <h2 className="text-[19px] font-bold leading-tight">
        {title}
        {count !== undefined && (
          <span className="ml-2 text-[15px] font-normal text-muted-foreground tnum">{count}</span>
        )}
      </h2>
      {action}
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between mb-7">
      <div className="min-w-0">
        {eyebrow && (
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground mb-2">
            {eyebrow}
          </p>
        )}
        <h1 className="font-display text-[28px] sm:text-[34px] font-extrabold leading-[1.1]">
          {title}
        </h1>
        {description && (
          <p className="text-[15px] leading-[1.55] text-ink-2 mt-2 max-w-[52ch]">{description}</p>
        )}
      </div>
      {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  titleAs: Title = "p",
  body,
  action,
}: {
  icon?: ReactNode;
  title: string;
  /** Pass "h1" when this state is the whole page — every page needs one. */
  titleAs?: "p" | "h1" | "h2";
  body?: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-[var(--radius)] border border-dashed border-rule-strong bg-surface-2 px-6 py-10 text-center">
      {icon && (
        <div className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-full bg-surface text-muted-foreground border border-rule">
          {icon}
        </div>
      )}
      <Title className={cn("font-semibold", Title === "h1" ? "font-display text-[22px]" : "text-[15px]")}>
        {title}
      </Title>
      {body && <p className="text-[14px] text-muted-foreground mt-1.5 max-w-[42ch] mx-auto">{body}</p>}
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

export function Chip({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: "neutral" | "earned" | "brand";
  className?: string;
}) {
  const tones = {
    neutral: "bg-surface-2 text-ink-2 border-rule",
    earned: "bg-accent-soft text-accent border-transparent",
    brand: "bg-primary-soft text-primary border-transparent",
  } as const;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-semibold leading-none",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Business mark — falls back to a lettered tile when there is no logo. */
export function BizMark({
  name,
  logo,
  size = 48,
  className,
}: {
  name: string;
  logo?: string;
  size?: number;
  className?: string;
}) {
  const box = { width: size, height: size } as const;
  if (logo) {
    return (
      <img
        src={logo}
        alt=""
        style={box}
        className={cn("shrink-0 rounded-[8px] object-cover border border-rule", className)}
      />
    );
  }
  return (
    <div
      style={box}
      aria-hidden="true"
      className={cn(
        "shrink-0 rounded-[8px] bg-primary-soft text-primary grid place-items-center font-display font-extrabold border border-rule",
        className,
      )}
    >
      <span style={{ fontSize: Math.round(size * 0.42) }}>{name.charAt(0).toUpperCase()}</span>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

export const inputClass =
  "w-full h-11 rounded-[10px] border border-input bg-surface px-3.5 text-[15px] text-foreground " +
  "placeholder:text-muted-foreground transition-colors hover:border-rule-strong focus:border-primary";

/** Labelled control. The label is always tied to the input by id. */
export function Field({
  id,
  label,
  hint,
  required,
  children,
  className,
}: {
  id: string;
  label: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={id} className="block text-[13px] font-semibold">
        {label}
        {required && (
          <span className="text-muted-foreground font-normal"> (required)</span>
        )}
      </label>
      {children}
      {hint && <p className="text-[12px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function TextField({
  id,
  label,
  hint,
  required,
  className,
  ...props
}: { id: string; label: string; hint?: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <Field id={id} label={label} hint={hint} required={required} className={className}>
      <input id={id} required={required} className={inputClass} {...props} />
    </Field>
  );
}
