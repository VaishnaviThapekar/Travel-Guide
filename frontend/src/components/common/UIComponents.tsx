import { type ReactNode } from 'react';

export function FormField({
    label,
    value,
    onChange,
    type = 'text',
    placeholder,
    list,
}: {
    label: string;
    value: string;
    onChange: (value: string) => void;
    type?: string;
    placeholder?: string;
    list?: string;
}) {
    return (
        <label className="flex flex-col gap-2 text-sm font-medium text-slate-700">
            {label}
            <input
                aria-label={label}
                className="form-input rounded-2xl bg-white px-4 py-3 text-slate-900 outline-none transition placeholder:text-slate-400"
                type={type}
                value={value}
                onChange={(event) => onChange(event.target.value)}
                placeholder={placeholder}
                list={list}
            />
        </label>
    );
}

export function InfoCard({
    title,
    value,
    description,
    accent,
}: {
    title: string;
    value: string;
    description: string;
    accent: string;
}) {
    return (
        <div className={`rounded-3xl ${accent} p-4`}>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-slate-500">{title}</p>
            <p className="mt-2 text-2xl font-black text-ink">{value}</p>
            <p className="mt-1 text-sm text-slate-700">{description}</p>
        </div>
    );
}

export function MiniBlock({ label, text }: { label: string; text: string }) {
    return (
        <div className="rounded-2xl bg-white p-3 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-400">{label}</p>
            <p className="mt-2 leading-6 text-slate-700">{text}</p>
        </div>
    );
}

export function PulseStat({ icon, value, label }: { icon: string; value: string; label: string }) {
    return (
        <div className="rounded-2xl bg-white/10 px-3 py-3">
            <p className="text-lg">{icon}</p>
            <p className="mt-1 text-sm font-black">{value}</p>
            <p className="mt-1 text-[10px] uppercase tracking-[0.15em] text-white/60">{label}</p>
        </div>
    );
}

export function TimelineItem({
    time,
    icon,
    label,
    text,
    last = false,
}: {
    time: string;
    icon: string;
    label: string;
    text: string;
    last?: boolean;
}) {
    return (
        <div className={`timeline-item ${last ? 'timeline-item-last' : ''}`}>
            <div className="timeline-time">{time}</div>
            <div className="timeline-node">{icon}</div>
            <div className="min-w-0 flex-1">
                <p className="text-xs font-black uppercase tracking-[0.15em] text-coral">{label}</p>
                <p className="mt-1 leading-6">{text}</p>
            </div>
        </div>
    );
}

export function Panel({
    title,
    subtitle,
    children,
    icon,
    action,
}: {
    title: string;
    subtitle: string;
    children: ReactNode;
    icon?: string;
    action?: ReactNode;
}) {
    return (
        <div className="panel shadow-glow backdrop-blur rounded-[28px] border border-slate-200/70 bg-white/90 p-5 sm:p-6 transition hover:border-slate-300" data-reveal>
            <div className="flex items-start justify-between gap-3 mb-3">
                <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.24em] text-coral">{subtitle}</p>
                    <h3 className="mt-1 text-xl font-bold text-ink flex items-center gap-2">
                        {icon && <span className="text-lg">{icon}</span>}
                        {title}
                    </h3>
                </div>
                {action && <div>{action}</div>}
            </div>
            <div>{children}</div>
        </div>
    );
}
