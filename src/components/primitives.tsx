import { useState } from "react";
import {
  Sparkles,
  Info,
  ChevronRight,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Zap,
  Calendar,
  Clock,
  MapPin,
  Navigation,
  Ticket,
  Users,
  type LucideIcon,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export function SectionHeading({
  title,
  subtitle,
  action,
  className,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-3 flex flex-wrap items-end justify-between gap-2 sm:gap-3", className)}>
      <div className="min-w-0">
        <h2 className="font-display text-base font-bold tracking-tight text-foreground sm:text-lg">{title}</h2>
        {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

/**
 * Reasoning trace card — surfaces how route calculations or assistant replies were derived.
 * Displays grounded directory matches, Gemini API attribution, or fallback A* graph steps.
 */
export function ExplainCard({
  reasons,
  confidence,
  title = "Why this recommendation",
  className,
}: {
  reasons: string[];
  confidence?: number;
  title?: string;
  className?: string;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn("rounded-2xl border border-secondary/30 bg-secondary-container/40 p-4 shadow-elevation-1 backdrop-blur-md", className)}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2 text-secondary-container-foreground">
          <span className="grid size-7 shrink-0 place-items-center rounded-xl bg-secondary/15 text-secondary">
            <Zap className="size-4" />
          </span>
          <div className="min-w-0">
            <span className="block truncate text-xs font-bold uppercase tracking-wider text-secondary-container-foreground">{title}</span>
            <p className="truncate text-[11px] text-muted-foreground">MediNav AI Route Analysis</p>
          </div>
        </div>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 text-xs font-medium text-secondary-container-foreground hover:bg-secondary/10"
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "Hide" : "View details"}
          <ChevronRight className={cn("ml-1 size-3.5 transition-transform duration-200", expanded && "rotate-90")} />
        </Button>
      </div>

      <AnimatePresence>
        {(expanded || reasons.length <= 2) && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            className="mt-3 overflow-hidden border-t border-secondary/20 pt-3"
          >
            <ol className="space-y-2">
              {reasons.map((r, i) => (
                <li key={r} className="flex items-start gap-2.5 text-xs leading-relaxed text-foreground">
                  <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-secondary/20 text-[10px] font-bold text-secondary">
                    {i + 1}
                  </span>
                  <span>{r}</span>
                </li>
              ))}
            </ol>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

export function StatusBadge({ label = "AI Assistant Active", className }: { label?: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full bg-primary-container/90 px-3 py-1 text-[11px] font-semibold text-primary-container-foreground border border-primary/20 shadow-elevation-1 backdrop-blur-md",
        className,
      )}
    >
      <Sparkles className="size-3.5 text-primary animate-pulse" />
      {label}
    </span>
  );
}

export function StatPill({
  label,
  value,
  tone = "muted",
}: {
  label: string;
  value: string;
  tone?: "muted" | "primary" | "accent" | "warning" | "destructive" | "secondary";
}) {
  const tones = {
    muted: "bg-muted text-muted-foreground border-border",
    primary: "bg-primary-container text-primary-container-foreground border-primary/20",
    accent: "bg-accent-container text-accent-container-foreground border-accent/20",
    secondary: "bg-secondary-container text-secondary-container-foreground border-secondary/20",
    warning: "bg-warning-container text-warning-foreground border-warning/20",
    destructive: "bg-destructive-container text-destructive-container-foreground border-destructive/20",
  } as const;
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium shadow-elevation-1", tones[tone])}>
      <span className="font-bold">{value}</span>
      <span className="opacity-80">{label}</span>
    </span>
  );
}

export function EmptyState({ title, body, icon }: { title: string; body: string; icon?: ReactNode }) {
  return (
    <div className="surface-card flex flex-col items-center gap-2 px-6 py-12 text-center shadow-elevation-1">
      {icon || <Info className="size-10 text-muted-foreground/60" />}
      <p className="font-display text-base font-bold text-foreground">{title}</p>
      <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">{body}</p>
    </div>
  );
}

export function SkeletonCard({ className }: { className?: string }) {
  return (
    <div className={cn("surface-card shimmer-bg h-28 w-full rounded-2xl p-4", className)}>
      <div className="h-4 w-1/3 rounded-md bg-muted-foreground/20" />
      <div className="mt-3 h-3 w-2/3 rounded-md bg-muted-foreground/15" />
      <div className="mt-4 h-3 w-1/2 rounded-md bg-muted-foreground/10" />
    </div>
  );
}

/* ── New reusable components for redesign ── */

export function AppointmentCard({
  doctorName,
  specialty,
  department,
  time,
  room,
  floor,
  token,
  waitingAhead,
  onNavigate,
}: {
  doctorName: string;
  specialty: string;
  department: string;
  time: string;
  room: string;
  floor: string;
  token: string;
  waitingAhead: number;
  onNavigate?: () => void;
}) {
  return (
    <div className="surface-card appointment-accent-border overflow-hidden p-4 shadow-elevation-1">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <Calendar className="size-4 text-primary" />
            <span className="text-[11px] font-bold uppercase tracking-wider text-primary">Today's Appointment</span>
          </div>
          <h3 className="mt-2 font-display text-sm font-bold text-foreground">{doctorName}</h3>
          <p className="text-xs text-muted-foreground">{specialty} · {department}</p>
        </div>
        <span className="shrink-0 rounded-xl bg-primary-container px-3 py-1.5 text-xs font-bold text-primary-container-foreground">
          {time}
        </span>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-1.5 sm:gap-2">
        <div className="min-w-0 rounded-xl bg-muted/60 p-1.5 text-center sm:p-2">
          <MapPin className="mx-auto size-3.5 text-muted-foreground" />
          <p className="mt-0.5 truncate text-[10px] font-bold text-foreground sm:text-[11px]">Room {room}</p>
          <p className="truncate text-[10px] text-muted-foreground">Level {floor}</p>
        </div>
        <div className="min-w-0 rounded-xl bg-muted/60 p-1.5 text-center sm:p-2">
          <Ticket className="mx-auto size-3.5 text-muted-foreground" />
          <p className="mt-0.5 truncate text-[10px] font-bold text-foreground sm:text-[11px]">{token}</p>
          <p className="truncate text-[10px] text-muted-foreground">Token</p>
        </div>
        <div className="min-w-0 rounded-xl bg-muted/60 p-1.5 text-center sm:p-2">
          <Users className="mx-auto size-3.5 text-muted-foreground" />
          <p className="mt-0.5 truncate text-[10px] font-bold text-foreground sm:text-[11px]">{waitingAhead} ahead</p>
          <p className="truncate text-[10px] text-muted-foreground">Waiting</p>
        </div>
      </div>

      {onNavigate && (
        <Button
          size="sm"
          className="ripple mt-3 w-full rounded-xl font-semibold"
          onClick={onNavigate}
        >
          <Navigation className="size-3.5" /> Navigate to appointment
        </Button>
      )}
    </div>
  );
}

export function HospitalStatusRow({
  title,
  status,
  detail,
}: {
  title: string;
  status: "operational" | "busy" | "maintenance" | "closed";
  detail: string;
}) {
  const dotClass = {
    operational: "status-dot-online",
    busy: "status-dot-warning",
    maintenance: "status-dot-warning",
    closed: "status-dot-offline",
  }[status];

  const statusLabel = {
    operational: "Active",
    busy: "Busy",
    maintenance: "Maintenance",
    closed: "Closed",
  }[status];

  return (
    <div className="flex items-center gap-3 py-2.5">
      <span className={dotClass} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-foreground">{title}</p>
        <p className="text-[11px] text-muted-foreground">{detail}</p>
      </div>
      <span className={cn(
        "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold",
        status === "operational" && "bg-accent-container text-accent-container-foreground",
        status === "busy" && "bg-warning-container text-warning-foreground",
        status === "maintenance" && "bg-warning-container text-warning-foreground",
        status === "closed" && "bg-destructive-container text-destructive-container-foreground",
      )}>
        {statusLabel}
      </span>
    </div>
  );
}

export function QuickDestinationButton({
  icon: Icon,
  label,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="destination-chip shrink-0"
    >
      <Icon className="size-4 text-primary" />
      {label}
    </button>
  );
}

export function RouteFactorItem({
  icon: Icon,
  label,
  value,
  positive = true,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  positive?: boolean;
}) {
  return (
    <div className="flex items-center gap-3 py-2">
      <span className={cn(
        "grid size-8 shrink-0 place-items-center rounded-xl",
        positive ? "bg-accent-container text-accent-container-foreground" : "bg-warning-container text-warning-foreground",
      )}>
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-foreground">{label}</p>
        <p className="text-[11px] text-muted-foreground">{value}</p>
      </div>
      {positive ? (
        <CheckCircle2 className="size-4 shrink-0 text-accent" />
      ) : (
        <AlertTriangle className="size-4 shrink-0 text-warning" />
      )}
    </div>
  );
}

export function GoogleGlyph({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path fill="#4285F4" d="M23 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.2a5.3 5.3 0 0 1-2.3 3.5v2.9h3.7c2.2-2 3.4-5 3.4-8.6Z" />
      <path fill="#34A853" d="M12 23.5c3.1 0 5.7-1 7.6-2.8l-3.7-2.9c-1 .7-2.3 1.1-3.9 1.1-3 0-5.5-2-6.4-4.7H1.8v3A11.5 11.5 0 0 0 12 23.5Z" />
      <path fill="#FBBC05" d="M5.6 14.2a6.9 6.9 0 0 1 0-4.4v-3H1.8a11.5 11.5 0 0 0 0 10.4l3.8-3Z" />
      <path fill="#EA4335" d="M12 5.4c1.7 0 3.2.6 4.4 1.7l3.3-3.3A11.5 11.5 0 0 0 1.8 6.8l3.8 3c.9-2.7 3.4-4.4 6.4-4.4Z" />
    </svg>
  );
}


