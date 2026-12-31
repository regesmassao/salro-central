import * as React from 'react';
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  CheckSquare,
  ChevronRight,
  Coins,
  ExternalLink,
  FileText,
  Landmark,
  LayoutGrid,
  Plane,
  RefreshCw,
  Settings2,
  TrendingUp,
  Wallet
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Progress } from '@/components/ui/controls';
import { SalroIsotype } from '@/components/SalroLogo';
import {
  type ChecklistItem,
  daysUntil,
  fmtBRL,
  fmtJPY,
  fmtPctPlain
} from '@/lib/salroCalc';
import { APP_URLS } from '@/lib/storage';
import { cn } from '@/lib/utils';

export type SheetId =
  | 'sal'
  | 'rec'
  | 'ir'
  | 'ven'
  | 'remessas'
  | 'checklist'
  | 'anuais'
  | 'comprovantes'
  | 'conexoes'
  | 'ciclo'
  | 'manual'
  | null;

interface HojeTabProps {
  todayLabel: string;
  periodoLabel: string;
  cycleActive: boolean;
  demo: boolean;
  hasAnySource: boolean;
  syncing: boolean;
  salSummary: { totalNet: number; totalGross: number; anySnap: boolean; complete: boolean; employees: Array<{ id: string; name: string }> } | null;
  recSummary: { monthTotal: number; monthCount: number; billsCount: number; billsTotal: number; overdueCount: number } | null;
  irSummary: { totalCost: number; market: number | null; total12: number; nAssets: number } | null;
  venSummary: { mes: { bruto: number; lucro: number; qtd: number } | null; empty: boolean } | null;
  remessasTotal: { count: number; totalJpy: number; totalBrl: number };
  anuaisProvisao: number;
  anuaisCount: number;
  sobra: number | null;
  sobraPct: number | null;
  sobraLivre: number | null;
  meta: { goal: number; invested: number; pct: number } | null;
  checklist: ChecklistItem[];
  onOpenSheet: (id: SheetId) => void;
  onGoTab: (tab: 'hoje' | 'vida' | 'apps' | 'mais') => void;
  onToggleDemo: () => void;
  onSync: () => void;
}

export function HojeTab(props: HojeTabProps) {
  const {
    todayLabel,
    periodoLabel,
    cycleActive,
    demo,
    hasAnySource,
    syncing,
    salSummary,
    recSummary,
    irSummary,
    venSummary,
    remessasTotal,
    anuaisProvisao,
    anuaisCount,
    sobra,
    sobraPct,
    sobraLivre,
    meta,
    checklist,
    onOpenSheet,
    onGoTab,
    onToggleDemo,
    onSync
  } = props;

  const urgentChecklist = checklist
    .filter((i) => !i.done && i.due != null && (daysUntil(i.due) ?? 99) <= 3)
    .sort((a, b) => (a.due || '').localeCompare(b.due || ''));
  const pendingCount = checklist.filter((i) => !i.done).length;
  const overdueBills = recSummary?.overdueCount || 0;

  const connectedAppsCount = [salSummary, recSummary, irSummary, venSummary].filter(Boolean).length;

  return (
    <div className="space-y-6">
      {/* Top context row */}
      <div className="flex flex-wrap items-end justify-between gap-3 pt-1">
        <div className="min-w-0">
          <p className="text-[14px] font-medium text-muted-foreground">
            {todayLabel} · {cycleActive ? `Ciclo ${periodoLabel}` : `Mês ${periodoLabel}`}
          </p>
          <h2 className="mt-0.5 text-[30px] sm:text-[32px] leading-[1.15] font-bold tracking-[-0.025em] text-foreground">
            Central da Salro
          </h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {demo && (
            <Button variant="secondary" size="sm" onClick={onToggleDemo} className="min-h-[48px]">
              Sair da demonstração
            </Button>
          )}
          {hasAnySource && !demo && (
            <Button
              variant="secondary"
              size="sm"
              onClick={onSync}
              disabled={syncing}
              className="min-h-[48px]"
              aria-label="Atualizar dados das pontes"
            >
              <RefreshCw className={cn('h-4 w-4', syncing && 'animate-spin')} />
              <span>Atualizar</span>
            </Button>
          )}
        </div>
      </div>

      {/* Signature Salro Navy Hero Dashboard: two separated currency pillars (¥ | R$) */}
      <section
        aria-label="Visão geral dos dois lados"
        className="relative overflow-hidden rounded-[24px] bg-[#091835] text-[#FFFCF5] border border-[#FFFCF5]/16 border-t-4 border-t-[#7C5CD6] px-[22px] pt-7 pb-6 sm:p-8"
      >
        <div className="flex items-center justify-between gap-3 pb-5 border-b border-[#FFFCF5]/14">
          <div className="flex items-center gap-3 min-w-0">
            <SalroIsotype variant="bare" className="h-9 w-9" />
            <div className="min-w-0">
              <p className="text-[15px] font-semibold text-[#FFFCF5]">
                A vida está progredindo
              </p>
              <p className="text-[13.5px] text-[#FFFCF5]/70">
                {demo ? 'Modo demonstração · ' : ''}
                {connectedAppsCount > 0
                  ? `${connectedAppsCount} de 4 apps com leitura · ¥ e R$ sempre separados`
                  : 'Conecte as pontes para reunir seus saldos'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onGoTab('vida')}
            className="hidden sm:inline-flex min-h-[52px] items-center gap-1.5 rounded-xl px-4 text-[15px] font-semibold text-[#FFFCF5] hover:bg-white/10 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
          >
            <span>Painel da Vida</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-6 sm:gap-8 sm:divide-x sm:divide-[#FFFCF5]/14">
          {/* Japão ¥ Pillar */}
          <div className="space-y-2">
            <p className="text-[15px] font-medium text-[#FFFCF5]">
              Japão · Iene (¥) · sobra do período
              {sobraPct != null && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span className="tabular-nums salro-sensitive">{fmtPctPlain(sobraPct)} do líquido</span>
                </>
              )}
            </p>
            <p className={cn(
              'text-[clamp(44px,11vw,56px)] leading-none font-[850] tracking-[-0.03em] tabular-nums salro-sensitive',
              sobra != null && sobra < 0 ? 'text-[#F87171]' : sobra != null && sobra > 0 ? 'text-[#4ADE80]' : 'text-[#FFFCF5]'
            )}>
              {fmtJPY(sobra)}
            </p>
            <p className="text-[14px] text-[#FFFCF5]/80 tabular-nums">
              {sobra != null ? 'Sobra do período' : 'Sem leitura de Salário e Recibos'}
              {anuaisCount > 0 && sobraLivre != null && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span className="salro-sensitive">Livre {fmtJPY(sobraLivre)}</span>
                  <span aria-hidden="true"> · </span>
                  <span className="text-[#FFFCF5]">ESTIMATIVA</span>
                </>
              )}
            </p>
          </div>

          {/* Brasil R$ Pillar */}
          <div className="space-y-2 sm:pl-8 pt-5 sm:pt-0 border-t sm:border-t-0 border-[#FFFCF5]/14">
            <p className="text-[15px] font-medium text-[#FFFCF5]">
              Brasil · Real (R$) · patrimônio
              {meta && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span className="tabular-nums salro-sensitive">{fmtPctPlain(meta.pct)} da meta</span>
                </>
              )}
            </p>
            <p className="text-[clamp(32px,8vw,40px)] leading-none font-[800] tracking-[-0.03em] tabular-nums text-[#FFFCF5] salro-sensitive">
              {irSummary ? fmtBRL(irSummary.totalCost) : '—'}
            </p>
            {meta ? (
              <div className="space-y-1.5 pt-0.5 max-w-xs">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15 salro-sensitive-chart">
                  <div
                    className="h-full origin-left rounded-full bg-[#7C5CD6] transition-transform duration-300"
                    style={{ transform: `scaleX(${Math.max(0, Math.min(100, meta.pct)) / 100})` }}
                  />
                </div>
                <p className="text-[13.5px] text-[#FFFCF5]/80 tabular-nums salro-sensitive">
                  Meta Liberdade: {fmtBRL(meta.invested)} de {fmtBRL(meta.goal)}
                </p>
              </div>
            ) : (
              <p className="text-[14px] text-[#FFFCF5]/80">
                Patrimônio a custo no Meu IR
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onGoTab('vida')}
          className="mt-5 sm:hidden inline-flex w-full min-h-[52px] items-center justify-center gap-1.5 rounded-xl bg-white/10 text-[15px] font-semibold text-[#FFFCF5] hover:bg-white/15 transition-colors cursor-pointer"
        >
          <span>Abrir Painel da Vida</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </section>

      {/* First-run CTA when nothing connected yet */}
      {!hasAnySource && !demo && (
        <Card className="p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
                <Landmark className="h-5 w-5" />
              </span>
              <div className="space-y-1">
                <h3 className="text-[16px] font-bold tracking-[-0.015em] text-foreground">
                  Ligue os aplicativos da Salro
                </h3>
                <p className="text-[13.5px] leading-relaxed text-muted-foreground max-w-xl">
                  Configure os links e chaves das suas pontes para ler Salário, Recibos, Meu IR, Vendas e Wise em um só painel — ou explore com dados fictícios agora.
                </p>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5 shrink-0">
              <Button onClick={() => onOpenSheet('conexoes')}>
                <Settings2 className="h-4 w-4" />
                Conexões
              </Button>
              <Button variant="secondary" onClick={onToggleDemo}>
                Ver demonstração
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Atalhos OJO: Hoje curto, toque grande (zero função removida) */}
      <nav className="grid grid-cols-2 gap-3" aria-label="Atalhos">
        {([
          { icon: TrendingUp, title: 'Painel da Vida', sub: '¥ e R$ lado a lado', go: () => onGoTab('vida') },
          { icon: Plane, title: 'Remessas', sub: 'Japão → Brasil', go: () => onOpenSheet('remessas') },
          { icon: LayoutGrid, title: 'Apps Salro', sub: 'Salário, Recibos e mais', go: () => onGoTab('apps') },
          { icon: Settings2, title: 'Conexões', sub: 'Pontes e chaves', go: () => onOpenSheet('conexoes') }
        ] as const).map((a) => (
          <button
            key={a.title}
            type="button"
            onClick={a.go}
            className="flex min-h-[104px] flex-col items-start justify-center gap-1.5 rounded-[18px] border border-border bg-card p-4 text-left transition-colors hover:bg-muted/50 active:bg-[rgba(124,92,214,0.12)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C5CD6] cursor-pointer"
          >
            <a.icon className="h-6 w-6 text-[#7C5CD6]" aria-hidden="true" />
            <span className="text-[16.5px] font-bold text-foreground">{a.title}</span>
            <span className="text-[13.5px] text-muted-foreground">{a.sub}</span>
          </button>
        ))}
      </nav>

      {/* Attention rows (only when real items need action) */}
      {(overdueBills > 0 || urgentChecklist.length > 0) && (
        <section className="space-y-2.5" aria-label="Precisa de atenção">
          <h3 className="px-1 text-[13px] font-semibold text-muted-foreground">
            Precisa da sua atenção
          </h3>
          <Card className="divide-y divide-border overflow-hidden">
            {overdueBills > 0 && (
              <button
                type="button"
                onClick={() => onOpenSheet('rec')}
                className="flex w-full min-h-[68px] items-center gap-3 px-4 py-3 text-left hover:bg-muted/60 transition-colors cursor-pointer"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-destructive/12 text-destructive">
                  <AlertCircle className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[14.5px] font-semibold text-foreground truncate">
                    {overdueBills === 1 ? '1 conta vencida no Recibos JP' : `${overdueBills} contas vencidas no Recibos JP`}
                  </p>
                  <p className="text-[12.5px] text-muted-foreground truncate">
                    Confira os vencimentos no app de origem
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
              </button>
            )}
            {urgentChecklist.slice(0, 3).map((item) => {
              const d = daysUntil(item.due);
              const overdue = d != null && d < 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onOpenSheet('checklist')}
                  className="flex w-full min-h-[68px] items-center gap-3 px-4 py-3 text-left hover:bg-muted/60 transition-colors cursor-pointer"
                >
                  <div
                    className={cn(
                      'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
                      overdue ? 'bg-destructive/12 text-destructive' : 'bg-accent text-accent-foreground'
                    )}
                  >
                    <CalendarClock className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[14.5px] font-semibold text-foreground truncate">{item.text}</p>
                    <p className={cn('text-[12.5px] tabular-nums', overdue ? 'font-medium text-destructive' : 'text-muted-foreground')}>
                      {overdue
                        ? `Atrasado há ${Math.abs(d!)} ${Math.abs(d!) === 1 ? 'dia' : 'dias'}`
                        : d === 0
                          ? 'Vence hoje'
                          : `Vence em ${d} ${d === 1 ? 'dia' : 'dias'}`}
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                </button>
              );
            })}
          </Card>
        </section>
      )}

      {/* Dobras OJO: detalhe toque-abre, nada removido */}
      <details className="salro-dobra rounded-[18px] border border-border bg-card">
        <summary className="flex min-h-[60px] items-center justify-between gap-3 px-5 py-3 text-[16.5px] font-bold text-foreground">
          <span>Seus apps em detalhe <span className="block text-[13.5px] font-medium text-muted-foreground">Japão (¥) e Brasil (R$), sempre separados</span></span>
          <span className="salro-dobra-seta text-[20px]" aria-hidden="true">▾</span>
        </summary>
        <div className="px-4 pb-4 pt-1">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Column 1: Japão (¥) */}
        <section className="space-y-3" aria-label="Aplicativos em Iene">
          <div className="flex items-baseline justify-between px-1">
            <h3 className="text-[14px] font-bold tracking-[-0.01em] text-foreground">
              Japão · Iene (¥)
            </h3>
            <span className="text-[12px] text-muted-foreground">Saldos separados</span>
          </div>
          <div className="space-y-3">
            <AppDashboardCard
              icon={Wallet}
              title="Salário JP"
              subtitle="Líquido fechado no período"
              value={salSummary?.anySnap ? fmtJPY(salSummary.totalNet) : '—'}
              meta={
                salSummary
                  ? `${salSummary.employees.length} ${salSummary.employees.length === 1 ? 'perfil' : 'perfis'} · bruto ${fmtJPY(salSummary.totalGross)}`
                  : 'Sem leitura ainda'
              }
              stateLabel={salSummary ? (demo ? 'Demonstração' : 'Conectado') : 'Não conectado'}
              appHref={APP_URLS.sal}
              onInspect={() => onOpenSheet('sal')}
            />
            <AppDashboardCard
              icon={FileText}
              title="Recibos JP"
              subtitle="Gastos e contas em aberto"
              value={recSummary ? fmtJPY(recSummary.monthTotal) : '—'}
              valueClass={recSummary && recSummary.monthTotal > 0 ? 'text-money-neg' : undefined}
              meta={
                recSummary
                  ? `${recSummary.billsCount} ${recSummary.billsCount === 1 ? 'conta aberta' : 'contas abertas'} · ${fmtJPY(recSummary.billsTotal)}`
                  : 'Sem leitura ainda'
              }
              stateLabel={recSummary ? (demo ? 'Demonstração' : 'Conectado') : 'Não conectado'}
              appHref={APP_URLS.rec}
              onInspect={() => onOpenSheet('rec')}
            />
            <AppDashboardCard
              icon={CalendarClock}
              title="Anuais previstas"
              subtitle="Provisão mensal · ESTIMATIVA"
              value={anuaisCount > 0 ? `${fmtJPY(anuaisProvisao)}/mês` : '—'}
              meta={`${anuaisCount} ${anuaisCount === 1 ? 'despesa prevista' : 'despesas previstas'}`}
              stateLabel="Planejamento"
              onInspect={() => onOpenSheet('anuais')}
            />
          </div>
        </section>

        {/* Column 2: Brasil (R$) */}
        <section className="space-y-3" aria-label="Aplicativos em Real">
          <div className="flex items-baseline justify-between px-1">
            <h3 className="text-[14px] font-bold tracking-[-0.01em] text-foreground">
              Brasil · Real (R$)
            </h3>
            <span className="text-[12px] text-muted-foreground">Saldos separados</span>
          </div>
          <div className="space-y-3">
            <AppDashboardCard
              icon={TrendingUp}
              title="Meu IR"
              subtitle="Carteira a custo e proventos"
              value={irSummary ? fmtBRL(irSummary.totalCost) : '—'}
              meta={
                irSummary
                  ? `${irSummary.nAssets} ativos · proventos 12m ${fmtBRL(irSummary.total12)}`
                  : 'Sem leitura ainda'
              }
              stateLabel={irSummary ? (demo ? 'Demonstração' : 'Conectado') : 'Não conectado'}
              appHref={APP_URLS.ir}
              onInspect={() => onOpenSheet('ir')}
            />
            <AppDashboardCard
              icon={Coins}
              title="Salro Vendas"
              subtitle="Lucro líquido no período"
              value={venSummary?.mes ? fmtBRL(venSummary.mes.lucro) : '—'}
              valueClass={venSummary?.mes && venSummary.mes.lucro > 0 ? 'text-money-pos' : undefined}
              meta={
                venSummary?.mes
                  ? `${venSummary.mes.qtd} ${venSummary.mes.qtd === 1 ? 'venda' : 'vendas'} · bruto ${fmtBRL(venSummary.mes.bruto)}`
                  : 'Sem leitura ainda'
              }
              stateLabel={venSummary ? (demo ? 'Demonstração' : 'Conectado') : 'Não conectado'}
              appHref={APP_URLS.ven}
              onInspect={() => onOpenSheet('ven')}
            />
            {meta && (
              <div className="rounded-2xl border border-border bg-card p-4 space-y-2">
                <div className="flex items-center justify-between text-[13px]">
                  <span className="font-semibold text-foreground">Progresso Meta Liberdade (R$)</span>
                  <span className="font-bold tabular-nums text-foreground salro-sensitive">
                    {fmtPctPlain(meta.pct)}
                  </span>
                </div>
                <Progress value={meta.pct} indicatorClassName="bg-[#7C5CD6]" className="salro-sensitive-chart" />
                <p className="text-[12px] text-muted-foreground tabular-nums salro-sensitive">
                  {fmtBRL(meta.invested)} de {fmtBRL(meta.goal)}
                </p>
              </div>
            )}
          </div>
        </section>
      </div>

        </div>
      </details>

      <details className="salro-dobra rounded-[18px] border border-border bg-card">
        <summary className="flex min-h-[60px] items-center justify-between gap-3 px-5 py-3 text-[16.5px] font-bold text-foreground">
          <span>Remessas e checklist <span className="block text-[13.5px] font-medium text-muted-foreground">Ponte Japão → Brasil e organização</span></span>
          <span className="salro-dobra-seta text-[20px]" aria-hidden="true">▾</span>
        </summary>
        <div className="px-4 pb-4 pt-1">
      {/* Bridge row: Remessas (¥ e R$ lado a lado, nunca convertidos) + Checklist */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch" aria-label="Ponte e organização">
        <Card className="lg:col-span-7 overflow-hidden">
          <button
            type="button"
            onClick={() => onOpenSheet('remessas')}
            className="flex h-full w-full flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 sm:p-5 text-left hover:bg-muted/40 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
                <Plane className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-[15px] font-bold text-foreground truncate">Remessas Japão → Brasil</p>
                <p className="text-[12.5px] text-muted-foreground truncate">
                  {remessasTotal.count > 0
                    ? `${remessasTotal.count} envio(s) · Wise + diário manual`
                    : 'Sem envios registrados · toque para abrir'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-5 shrink-0 salro-sensitive">
              <div className="text-left sm:text-right">
                <p className="text-[11px] font-medium text-muted-foreground">Enviado (¥)</p>
                <p className="text-[15px] font-bold tabular-nums text-foreground">
                  {remessasTotal.count > 0 ? fmtJPY(remessasTotal.totalJpy) : '—'}
                </p>
              </div>
              <div className="h-8 w-px bg-border" aria-hidden="true" />
              <div className="text-left sm:text-right">
                <p className="text-[11px] font-medium text-muted-foreground">Recebido (R$)</p>
                <p className="text-[15px] font-bold tabular-nums text-money-pos">
                  {remessasTotal.count > 0 ? fmtBRL(remessasTotal.totalBrl) : '—'}
                </p>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground hidden sm:block" />
            </div>
          </button>
        </Card>

        <Card className="lg:col-span-5 overflow-hidden">
          <button
            type="button"
            onClick={() => onOpenSheet('checklist')}
            className="flex h-full w-full items-center justify-between gap-3 p-4 sm:p-5 text-left hover:bg-muted/40 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
                <CheckSquare className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-[15px] font-bold text-foreground truncate">Checklist — Japão</p>
                <p className="text-[12.5px] text-muted-foreground truncate">
                  {pendingCount} {pendingCount === 1 ? 'item pendente' : 'itens pendentes'}
                </p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
          </button>
        </Card>
      </section>
        </div>
      </details>
    </div>
  );
}

function AppDashboardCard({
  icon: Icon,
  title,
  subtitle,
  value,
  valueClass,
  meta,
  stateLabel,
  appHref,
  onInspect
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  subtitle: string;
  value: string;
  valueClass?: string;
  meta: string;
  stateLabel: string;
  appHref?: string;
  onInspect: () => void;
}) {
  return (
    <Card className="overflow-hidden transition-colors hover:bg-muted/30">
      <div className="flex items-stretch">
        <button
          type="button"
          onClick={onInspect}
          className="flex flex-1 min-w-0 items-center gap-3.5 p-5 min-h-[96px] text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
            <Icon className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-[17px] font-bold text-foreground truncate">{title}</p>
              <p className={cn('text-[20px] font-[800] tabular-nums tracking-[-0.02em] text-foreground shrink-0 salro-sensitive', valueClass)}>
                {value}
              </p>
            </div>
            <p className="text-[14px] text-muted-foreground truncate">
              {subtitle} · {stateLabel}
            </p>
            <p className="text-[13.5px] text-muted-foreground tabular-nums truncate salro-sensitive">
              {meta}
            </p>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/75" />
        </button>

        {appHref && (
          <a
            href={appHref}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Abrir aplicativo ${title}`}
            title={`Abrir ${title}`}
            className="flex w-14 shrink-0 items-center justify-center border-l border-border text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          >
            <ExternalLink className="h-4 w-4" />
          </a>
        )}
      </div>
    </Card>
  );
}
