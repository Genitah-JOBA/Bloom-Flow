"use client";

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps } from "recharts";
import type { NameType, ValueType } from "recharts/types/component/DefaultTooltipContent";
import { formatAmount, type Currency } from "@/shared/format";
import type { MonthlyPoint } from "@/shared/types/domain";

/**
 * Courbe mensuelle Entrées vs Sorties (en ariary, ou en euros pour la vue International).
 * Le vert et le rouge de la charte (sens des montants) se confondent pour un lecteur
 * daltonien : chaque série a donc aussi son trait (plein / pointillé), sa forme de
 * marqueur (rond / carré) et son nom au bout de la courbe. Une vue tableau suit le graphique.
 */

const SERIES = [
  { key: "income", label: "Entrées", color: "var(--positive)", dash: undefined, shape: "circle" },
  { key: "expense", label: "Sorties", color: "var(--negative)", dash: "6 4", shape: "square" },
] as const;

const monthShort = new Intl.DateTimeFormat("fr-FR", { month: "short", timeZone: "UTC" });
const monthLong = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
const compact = new Intl.NumberFormat("fr-FR", { notation: "compact", maximumFractionDigits: 1 });

const toDate = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`);

function Marker({ cx, cy, shape, color, size = 8 }: { cx?: number; cy?: number; shape: "circle" | "square"; color: string; size?: number }) {
  if (cx == null || cy == null) return null;
  const r = size / 2;
  // Anneau couleur de la surface : le marqueur se détache de la courbe et de la grille.
  return shape === "circle" ? (
    <circle cx={cx} cy={cy} r={r} fill={color} stroke="var(--background)" strokeWidth={2} />
  ) : (
    <rect x={cx - r} y={cy - r} width={size} height={size} rx={1.5} fill={color} stroke="var(--background)" strokeWidth={2} />
  );
}

function ChartTooltip({ active, payload, label, currency }: TooltipContentProps<ValueType, NameType> & { currency: Currency }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="grid min-w-48 gap-1.5 rounded-lg border bg-popover px-3 py-2.5 text-sm text-popover-foreground shadow-md">
      <p className="font-medium capitalize">{monthLong.format(toDate(String(label)))}</p>
      {SERIES.map((s) => {
        const item = payload.find((p) => p.dataKey === s.key);
        return (
          <p key={s.key} className="flex items-center justify-between gap-6">
            <span className="flex items-center gap-2 text-muted-foreground">
              <svg aria-hidden width="10" height="10" viewBox="0 0 10 10">
                <Marker cx={5} cy={5} shape={s.shape} color={s.color} size={8} />
              </svg>
              {s.label}
            </span>
            <span className="type-amount text-foreground">{formatAmount(Number(item?.value ?? 0), { currency, decimals: 0 })}</span>
          </p>
        );
      })}
    </div>
  );
}

export function FlowChart({ data, currency = "MGA" }: { data: MonthlyPoint[]; currency?: Currency }) {
  const unit = currency === "EUR" ? "en euros" : "en ariary";
  const last = data.length - 1;

  return (
    <figure className="grid gap-4">
      {/* Légende : nom + trait + marqueur, jamais la couleur seule. */}
      <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground" aria-hidden>
        {SERIES.map((s) => (
          <li key={s.key} className="flex items-center gap-2">
            <svg width="28" height="10" viewBox="0 0 28 10">
              <line x1="0" y1="5" x2="28" y2="5" stroke={s.color} strokeWidth="2" strokeDasharray={s.dash} />
              <Marker cx={14} cy={5} shape={s.shape} color={s.color} size={8} />
            </svg>
            {s.label}
          </li>
        ))}
      </ul>

      <div className="h-72 w-full" role="img" aria-label={`Entrées et sorties mensuelles sur ${data.length} mois, ${unit}. Détail dans le tableau ci-dessous.`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 12, right: 64, bottom: 4, left: 4 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="month"
              tickFormatter={(v: string) => monthShort.format(toDate(v)).replace(".", "")}
              tickLine={false}
              axisLine={{ stroke: "var(--border)" }}
              tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
              interval="preserveStartEnd"
              minTickGap={12}
            />
            <YAxis
              tickFormatter={(v: number) => compact.format(v)}
              tickLine={false}
              axisLine={false}
              width={56}
              tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
            />
            <Tooltip content={(props) => <ChartTooltip {...props} currency={currency} />} cursor={{ stroke: "var(--muted-foreground)", strokeWidth: 1, strokeDasharray: "3 3" }} />
            {SERIES.map((s) => (
              <Line
                key={s.key}
                type="linear"
                dataKey={s.key}
                name={s.label}
                stroke={s.color}
                strokeWidth={2}
                strokeDasharray={s.dash}
                isAnimationActive={false}
                dot={(props: { cx?: number; cy?: number; index?: number }) => (
                  <Marker key={`${s.key}-${props.index}`} cx={props.cx} cy={props.cy} shape={s.shape} color={s.color} />
                )}
                activeDot={(props: { cx?: number; cy?: number }) => (
                  <Marker cx={props.cx} cy={props.cy} shape={s.shape} color={s.color} size={11} />
                )}
                label={(props: { x?: number | string; y?: number | string; index?: number }) =>
                  // Nom de la série au bout de la courbe (étiquette directe, en couleur de texte).
                  props.index === last ? (
                    <text
                      key={`${s.key}-label`}
                      x={Number(props.x) + 10}
                      y={Number(props.y) + 4}
                      fontSize={12}
                      fontWeight={600}
                      fill="var(--foreground)"
                    >
                      {s.label}
                    </text>
                  ) : (
                    <g key={`${s.key}-nolabel-${props.index}`} />
                  )
                }
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>

      <details className="group text-sm">
        <summary className="inline-flex min-h-10 cursor-pointer items-center font-medium text-brand hover:underline">
          Voir les données en tableau
        </summary>
        <div className="mt-2 overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-card text-left text-muted-foreground">
                <th scope="col" className="px-3 py-2 font-medium">Mois</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Entrées</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Sorties</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Solde du mois</th>
              </tr>
            </thead>
            <tbody>
              {data.map((p) => {
                const net = p.income - p.expense;
                return (
                  <tr key={p.month} className="border-b last:border-0">
                    <th scope="row" className="px-3 py-2 text-left font-normal capitalize">{monthLong.format(toDate(p.month))}</th>
                    <td className="type-amount px-3 py-2 text-right">{formatAmount(p.income, { currency, decimals: 0 })}</td>
                    <td className="type-amount px-3 py-2 text-right">{formatAmount(p.expense, { currency, decimals: 0 })}</td>
                    <td className={`type-amount px-3 py-2 text-right ${net < 0 ? "text-negative" : net > 0 ? "text-positive" : ""}`}>
                      {formatAmount(net, { currency, decimals: 0, sign: net < 0 ? "out" : net > 0 ? "in" : "none" })}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
