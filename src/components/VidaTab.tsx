import * as React from 'react';
import { CalendarDays, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress, SegmentedTabs } from '@/components/ui/controls';
import { Input, Label } from '@/components/ui/input';
import {
  type AnualItem,
  type IrDataShape,
  type SaqueItem,
  type WiseActivity,
  type WiseTransfer,
  bancoEstimativa,
  fmtBRL,
  fmtDateBR,
  fmtJPY,
  fmtPctPlain,
  isoDayOf,
  moneyTone,
  msjMonthYm,
  nivelMedidor,
  painelVida,
  sinaisLiberdade,
  wiseDebitoMes
} from '@/lib/salroCalc';
import { LS, store } from '@/lib/storage';
import { cn } from '@/lib/utils';
import type { SheetId } from './HojeTab';

interface VidaTabProps {
  painel: ReturnType<typeof painelVida>;
  salInner: Record<string, unknown> | null;
  irData: IrDataShape | null;
  venData: Record<string, unknown> | null;
  anuais: AnualItem[];
  saques: SaqueItem[];
  wiseTransfers: WiseTransfer[];
  wiseActivities: WiseActivity[];
  cycleCloseDay: number | null;
  onAddSaque: (s: Omit<SaqueItem, 'id'>) => void;
  onDeleteSaque: (id: string) => void;
  onOpenSheet: (id: SheetId) => void;
}

export function VidaTab({
  painel,
  salInner,
  irData,
  venData,
  anuais,
  saques,
  wiseTransfers,
  wiseActivities,
  cycleCloseDay,
  onAddSaque,
  onDeleteSaque,
  onOpenSheet
}: VidaTabProps) {
  const [currencyTab, setCurrencyTab] = React.useState<'jpy' | 'brl'>('jpy');
  const [saquePerson, setSaquePerson] = React.useState('principal');
  const [saqueDate, setSaqueDate] = React.useState(() => isoDayOf(new Date()));
  const [saqueAmount, setSaqueAmount] = React.useState('');

  const { yen, brl, ym } = painel;
  const maxBar = Math.max(
    1,
    ...yen.serie.map((m) => Math.max(m.net || 0, m.saiu || 0, Math.abs(m.sobra || 0)))
  );

  const salMonth = salInner ? msjMonthYm(salInner, ym) : null;
  const wiseDebito = wiseDebitoMes(wiseTransfers, wiseActivities, ym, cycleCloseDay);
  /* Medidor de Liberdade (v3.3.13): manual persistido neste aparelho
     prevalece; sem manual, o automático lê os sinais dos apps já
     sincronizados (fonte de cada sinal aparece na tela). */
  const [nivelManual, setNivelManual] = React.useState<string | null>(() => {
    const salvo = store.get<{ id?: string } | null>(LS.nivelManual, null);
    return salvo && typeof salvo.id === 'string' ? salvo.id : null;
  });
  const escolherNivel = (id: string) => {
    setNivelManual(id);
    store.set(LS.nivelManual, { id, em: isoDayOf(new Date()) });
  };
  const usarAutomatico = () => {
    setNivelManual(null);
    try { localStorage.removeItem(LS.nivelManual); } catch { /* armazenamento indisponível: fica só nesta tela */ }
  };
  const sinais = sinaisLiberdade({
    serie: yen.serie,
    ymAtual: ym,
    venData,
    patrimonio: brl.invest?.cost ?? null,
    metaValor: brl.meta?.goal,
    prov12: brl.invest?.prov12 ?? null
  });
  const medidor = nivelMedidor({
    placar: irData?.placarLiberdade || null,
    manualId: nivelManual,
    automaticoId: sinais.automaticoId,
    transicaoId: sinais.transicaoId,
    metaValor: brl.meta?.goal,
    patrimonio: brl.invest?.cost ?? null
  });

  const handleSaqueSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const n = Number(saqueAmount);
    if (!saqueDate || !Number.isFinite(n) || n <= 0) return;
    onAddSaque({ personId: saquePerson, date: saqueDate, amount: Math.round(n) });
    setSaqueAmount('');
  };

  const yenBlock = (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-1">
          <p className="text-[12px] font-semibold text-muted-foreground">Bloco Iene (¥) · Nunca somado com R$</p>
          <CardTitle className="text-[18px]">Fluxo do período</CardTitle>
          <p className="text-[12.5px] text-muted-foreground">{painel.periodo.label}</p>
        </CardHeader>
        <CardContent className="space-y-4 pt-2">
          <div className="grid grid-cols-3 gap-3">
            <div>
              <p className="text-[12px] text-muted-foreground">Líquido</p>
              <p className="mt-0.5 text-[16px] sm:text-[18px] font-bold tabular-nums text-foreground salro-sensitive">
                {fmtJPY(yen.month.net)}
              </p>
            </div>
            <div>
              <p className="text-[12px] text-muted-foreground">Saiu</p>
              <p className={cn('mt-0.5 text-[16px] sm:text-[18px] font-bold tabular-nums salro-sensitive', yen.month.saiu ? 'text-money-neg' : 'text-foreground')}>
                {fmtJPY(yen.month.saiu)}
              </p>
            </div>
            <div>
              <p className="text-[12px] text-muted-foreground">Sobra</p>
              <p className={cn('mt-0.5 text-[16px] sm:text-[18px] font-bold tabular-nums salro-sensitive', moneyTone(yen.month.sobra, 'total'))}>
                {fmtJPY(yen.month.sobra)}
              </p>
            </div>
          </div>

          {yen.anuais.items.length > 0 && (
            <div className="rounded-xl bg-muted/70 px-3.5 py-2.5 space-y-1">
              <div className="flex items-center justify-between text-[13px]">
                <span className="text-muted-foreground">Provisão anual / mês · ESTIMATIVA</span>
                <span className="font-semibold tabular-nums text-money-neg salro-sensitive">
                  −{fmtJPY(yen.anuais.provisaoMes)}
                </span>
              </div>
              {yen.anuais.sobraLivre != null && (
                <div className="flex items-center justify-between text-[13.5px]">
                  <span className="font-semibold text-foreground">Sobra livre · ESTIMATIVA</span>
                  <span className={cn('font-bold tabular-nums salro-sensitive', moneyTone(yen.anuais.sobraLivre, 'total'))}>
                    {fmtJPY(yen.anuais.sobraLivre)}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* 12-month bars */}
          <div className="pt-2">
            <div className="flex items-center justify-between mb-2">
              <p className="text-[12px] font-semibold text-muted-foreground">Últimos 12 períodos (¥)</p>
              <p className="text-[11.5px] text-muted-foreground">Líquido vs. Saiu</p>
            </div>
            <div className="grid grid-cols-12 gap-1 items-end h-[112px] pt-2 salro-sensitive-chart">
              {yen.serie.map((m) => {
                const netH = m.net ? Math.max(4, Math.round((m.net / maxBar) * 90)) : 0;
                const outH = m.saiu ? Math.max(4, Math.round((m.saiu / maxBar) * 90)) : 0;
                return (
                  <div key={m.ym} className="flex flex-col items-center gap-1" title={`${m.label}: Líquido ${fmtJPY(m.net)} · Saiu ${fmtJPY(m.saiu)}`}>
                    <div className="flex items-end gap-[2px] h-[92px]">
                      <div
                        className="w-[6px] sm:w-[8px] rounded-t-sm bg-primary/85"
                        style={{ height: `${netH}px` }}
                      />
                      <div
                        className="w-[6px] sm:w-[8px] rounded-t-sm bg-rose-500/75"
                        style={{ height: `${outH}px` }}
                      />
                    </div>
                    <span className="text-[9.5px] text-muted-foreground tabular-nums leading-none">
                      {m.label.slice(0, 3)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 border-t border-border pt-3 text-[13px]">
            <div>
              <p className="text-[12px] text-muted-foreground">Acumulado {painel.year} (líquido)</p>
              <p className="font-semibold tabular-nums salro-sensitive">{fmtJPY(yen.year.net)}</p>
            </div>
            <div>
              <p className="text-[12px] text-muted-foreground">Sobra {painel.year}</p>
              <p className={cn('font-semibold tabular-nums salro-sensitive', moneyTone(yen.year.sobra, 'total'))}>
                {fmtJPY(yen.year.sobra)}
                {yen.year.sobraPct != null ? ` (${fmtPctPlain(yen.year.sobraPct)})` : ''}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Anuais Previstas trigger */}
      <button
        type="button"
        onClick={() => onOpenSheet('anuais')}
        className="flex w-full items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 text-left hover:bg-muted/40 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground">
            <CalendarDays className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-[15px] font-semibold text-foreground truncate">Anuais previstas</p>
            <p className="text-[12.5px] text-muted-foreground tabular-nums">
              {anuais.length} {anuais.length === 1 ? 'item' : 'itens'} · <span className="salro-sensitive">{fmtJPY(yen.anuais.provisaoMes)}/mês</span> · ESTIMATIVA
            </p>
          </div>
        </div>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
      </button>

      {/* Banco (Yucho) per person */}
      <Card>
        <CardHeader>
          <p className="text-[12px] font-semibold text-muted-foreground">ESTIMATIVA por pessoa · Contas separadas</p>
          <CardTitle className="text-[16px]">Banco (Yucho) no período</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {!salMonth || !salMonth.employees.length ? (
            <p className="text-[13px] text-muted-foreground">
              Conecte o Salário JP (ou ative o modo demonstração) para ver a estimativa por pessoa.
            </p>
          ) : (
            <div className="divide-y divide-border">
              {salMonth.employees.map((emp) => {
                const isMain = emp.id === 'principal';
                const est = bancoEstimativa(
                  emp.net,
                  saques.filter((s) => s.personId === emp.id),
                  ym,
                  isMain ? wiseDebito.total : 0,
                  cycleCloseDay
                );
                return (
                  <div key={emp.id} className="py-3 first:pt-0 last:pb-0 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[14.5px] font-semibold text-foreground">{emp.name}</p>
                      <p className={cn('text-[16px] font-bold tabular-nums salro-sensitive', moneyTone(est.estimativa, 'total'))}>
                        {fmtJPY(est.estimativa)}
                      </p>
                    </div>
                    <p className="text-[12px] text-muted-foreground tabular-nums salro-sensitive">
                      Líquido {fmtJPY(est.liquido)} − saques {fmtJPY(est.totalSaques)}
                      {isMain ? ` − Wise ${fmtJPY(est.wiseDebito)}` : ''}
                    </p>
                    {est.saques.length > 0 && (
                      <div className="pt-1 space-y-1">
                        {est.saques.map((s) => (
                          <div key={s.id} className="flex items-center justify-between text-[12px] text-muted-foreground">
                            <span className="tabular-nums">{fmtDateBR(s.date)} · <span className="salro-sensitive text-money-neg">−{fmtJPY(s.amount)}</span></span>
                            <button
                              type="button"
                              onClick={() => onDeleteSaque(s.id)}
                              aria-label="Apagar saque"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg hover:bg-muted text-muted-foreground hover:text-destructive cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Add saque form */}
          <form onSubmit={handleSaqueSubmit} className="border-t border-border pt-3 space-y-2.5">
            <p className="text-[12.5px] font-semibold text-foreground">Registrar saque em dinheiro (¥)</p>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <Label htmlFor="saqueData" className="text-[12px]">Data</Label>
                <Input id="saqueData" type="date" value={saqueDate} onChange={(e) => setSaqueDate(e.target.value)} required />
              </div>
              <div>
                <Label htmlFor="saqueValor" className="text-[12px]">Valor (¥)</Label>
                <Input
                  id="saqueValor"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  placeholder="20000"
                  value={saqueAmount}
                  onChange={(e) => setSaqueAmount(e.target.value)}
                  required
                />
              </div>
            </div>
            {salMonth && salMonth.employees.length > 1 && (
              <div className="flex gap-2">
                {salMonth.employees.map((emp) => (
                  <button
                    key={emp.id}
                    type="button"
                    onClick={() => setSaquePerson(emp.id)}
                    className={cn(
                      'flex-1 min-h-[38px] rounded-xl border text-[13px] font-medium cursor-pointer transition-colors',
                      saquePerson === emp.id
                        ? 'border-primary bg-accent text-accent-foreground'
                        : 'border-border bg-background text-muted-foreground'
                    )}
                  >
                    {emp.name}
                  </button>
                ))}
              </div>
            )}
            <Button type="submit" variant="secondary" size="sm" className="w-full min-h-[42px]">
              <Plus className="h-4 w-4" />
              Adicionar saque
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );

  const brlBlock = (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-1">
          <p className="text-[12px] font-semibold text-muted-foreground">Bloco Real (R$) · Nunca somado com ¥</p>
          <CardTitle className="text-[18px]">Investimentos e Meta</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 pt-2">
          {!brl.invest ? (
            <p className="text-[13.5px] text-muted-foreground">
              Conecte o Meu IR para acompanhar patrimônio, alocação e proventos.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-[12px] text-muted-foreground">Total a custo (R$)</p>
                  <p className="mt-0.5 text-[22px] font-bold tabular-nums text-foreground salro-sensitive">
                    {fmtBRL(brl.invest.cost)}
                  </p>
                </div>
                <div>
                  <p className="text-[12px] text-muted-foreground">Proventos 12 meses</p>
                  <p className="mt-0.5 text-[22px] font-bold tabular-nums text-money-pos salro-sensitive">
                    {fmtBRL(brl.invest.prov12)}
                  </p>
                </div>
              </div>

              {brl.meta && (
                <div className="rounded-xl bg-muted/70 p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="font-semibold text-foreground">Meta Liberdade Financeira</span>
                    <span className="font-bold tabular-nums text-primary salro-sensitive">
                      {fmtPctPlain(brl.meta.pct)}
                    </span>
                  </div>
                  <Progress value={brl.meta.pct} indicatorClassName="bg-[#7C5CD6]" className="salro-sensitive-chart" />
                  <p className="text-[12px] text-muted-foreground tabular-nums salro-sensitive">
                    {fmtBRL(brl.meta.invested)} de {fmtBRL(brl.meta.goal)}
                  </p>
                </div>
              )}

              {brl.invest.byClass.length > 0 && (
                <div className="space-y-2.5 pt-1">
                  <p className="text-[12px] font-semibold text-muted-foreground">Alocação por classe (%)</p>
                  {brl.invest.byClass.map((c) => (
                    <div key={c.key} className="space-y-1">
                      <div className="flex items-center justify-between text-[13px]">
                        <span className="font-medium text-foreground">{c.label}</span>
                        <span className="tabular-nums text-muted-foreground salro-sensitive">
                          <span className="font-semibold text-foreground">{fmtBRL(c.value)}</span> · {fmtPctPlain(c.pct)}
                        </span>
                      </div>
                      <Progress value={c.pct} className="h-1.5 salro-sensitive-chart" />
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Vendas R$ */}
      <Card>
        <CardHeader className="pb-1">
          <CardTitle className="text-[16px]">Salro Vendas (R$)</CardTitle>
        </CardHeader>
        <CardContent className="pt-2">
          {!brl.vendas || brl.vendas.empty ? (
            <p className="text-[13px] text-muted-foreground">Nenhuma venda registrada no período.</p>
          ) : brl.vendas.mes ? (
            <div className="grid grid-cols-3 gap-3">
              <div>
                <p className="text-[12px] text-muted-foreground">Bruto</p>
                <p className="mt-0.5 text-[16px] font-bold tabular-nums salro-sensitive">{fmtBRL(brl.vendas.mes.bruto)}</p>
              </div>
              <div>
                <p className="text-[12px] text-muted-foreground">Taxas</p>
                <p className="mt-0.5 text-[16px] font-bold tabular-nums text-money-neg salro-sensitive">{fmtBRL(brl.vendas.taxasMes)}</p>
              </div>
              <div>
                <p className="text-[12px] text-muted-foreground">Lucro</p>
                <p className={cn('mt-0.5 text-[16px] font-bold tabular-nums salro-sensitive', moneyTone(brl.vendas.mes.lucro, 'total'))}>
                  {fmtBRL(brl.vendas.mes.lucro)}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-[14px] font-semibold tabular-nums salro-sensitive">{fmtBRL(brl.vendas.brutoTotal)} em vendas</p>
          )}
        </CardContent>
      </Card>

      {/* Medidor de nível de riqueza (v3.3.13): toque escolhe o nível
          manual (fica salvo neste aparelho e prevalece, com selo);
          sem manual, o automático mostra os sinais de cada app. */}
      <Card>
        <CardHeader className="pb-1">
          <p className="text-[12px] font-semibold text-muted-foreground">Medidor de Liberdade</p>
          <CardTitle className="text-[20px]">
            {medidor.atual
              ? `Nível atual: ${medidor.atual.nome}${medidor.transicaoPara ? ` → ${medidor.transicaoPara.nome}` : ''}`
              : 'Nível ainda não definido'}
          </CardTitle>
          {medidor.atual && (
            <p className="text-[12.5px] text-muted-foreground">
              {medidor.origem === 'manual'
                ? 'Selo: manual — você escolheu tocando na escada. O automático continua calculado abaixo.'
                : medidor.origem === 'automatico'
                  ? 'Selo: automático — calculado dos apps sincronizados (sinais abaixo). Toque num nível para escolher manual.'
                  : 'Selo: placar do Meu IR. Toque num nível para escolher manual.'}
            </p>
          )}
          {!medidor.atual && (
            <p className="text-[12.5px] text-muted-foreground">
              Ainda sem evidência suficiente nos apps. Toque no seu nível na escada para definir agora — fica salvo neste aparelho.
            </p>
          )}
        </CardHeader>
        <CardContent className="space-y-3 pt-2">
          {medidor.atual && <p className="text-[13.5px] leading-relaxed text-foreground">{medidor.atual.def}</p>}
          {medidor.evidencia && (
            <p className="text-[13px] leading-relaxed text-muted-foreground">{medidor.evidencia}</p>
          )}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="group" aria-label="Escolher seu nível na escada da liberdade">
            {medidor.niveis.map((n, i) => (
              <button
                key={n.id}
                type="button"
                aria-pressed={n.estado === 'atual'}
                onClick={() => escolherNivel(n.id)}
                className={cn(
                  'min-h-[52px] rounded-xl border px-3 py-2 text-left text-[13px] transition-colors active:bg-[#7C5CD6]/25',
                  n.estado === 'atual'
                    ? 'border-[#7C5CD6] bg-[#7C5CD6]/15 font-bold text-foreground'
                    : n.estado === 'vencido'
                      ? 'border-border bg-muted/60 text-foreground'
                      : 'border-border bg-card text-muted-foreground'
                )}
              >
                <span className="tabular-nums opacity-70">{i + 1}.</span> {n.nome}
                {n.estado === 'vencido' ? ' ✓' : n.estado === 'atual' ? ' ●' : ''}
              </button>
            ))}
          </div>
          <p className="text-[12px] text-muted-foreground">
            Toque num nível para marcar como seu (manual). Toque marca em violeta e fica salvo neste aparelho.
          </p>
          {medidor.origem === 'manual' && (
            <button
              type="button"
              onClick={usarAutomatico}
              className="min-h-[48px] rounded-xl border border-[#7C5CD6] px-4 text-[13.5px] font-semibold text-foreground active:bg-[#7C5CD6]/25"
            >
              Usar o automático{medidor.automatico ? ` (${medidor.automatico.nome})` : ''}
            </button>
          )}
          {medidor.proximoPortao && (
            <p className="text-[13px] text-muted-foreground">
              Próximo portão: <span className="font-semibold text-foreground">{medidor.proximoPortao}</span>
            </p>
          )}
          {sinais.consolidadoJogador && (
            <p className="text-[13px] font-semibold text-foreground">
              Jogador consolidado pelos apps: vendas repetidas com lucro líquido positivo por 3 meses seguidos. Construtor (automatizar/equipe) só você marca no manual.
            </p>
          )}
          <div className="space-y-2 rounded-xl bg-muted/70 px-3.5 py-3">
            <p className="text-[12px] font-semibold text-muted-foreground">De onde vem cada sinal (automático)</p>
            {sinais.sinais.map((sinal) => (
              <p key={sinal.fonte} className="text-[12.5px] leading-relaxed text-muted-foreground">
                <span className="font-semibold text-foreground">{sinal.ok === true ? '✓ ' : sinal.ok === false ? '○ ' : '… '}{sinal.fonte}:</span>{' '}
                <span className="salro-sensitive">{sinal.texto}</span>
              </p>
            ))}
            <p className="text-[12px] text-muted-foreground">
              ¥ e R$ separados, sem conversão. Sem evidência nos apps, o automático não promove ninguém.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="pt-1">
        <h2 className="text-[30px] font-bold tracking-[-0.025em] text-foreground">Painel da Vida</h2>
        <p className="mt-0.5 text-[13px] text-muted-foreground">
          Iene (¥) e Real (R$) separados, sem conversão automática.
        </p>
      </div>

      {/* Mobile segmented switch */}
      <div className="lg:hidden">
        <SegmentedTabs
          value={currencyTab}
          onValueChange={setCurrencyTab}
          items={[
            { value: 'jpy', label: 'Bloco ¥ (Japão)' },
            { value: 'brl', label: 'Bloco R$ (Brasil)' }
          ]}
        />
      </div>

      {/* Mobile single block / Desktop side-by-side */}
      <div className="lg:hidden">
        {currencyTab === 'jpy' ? yenBlock : brlBlock}
      </div>
      <div className="hidden lg:grid lg:grid-cols-2 lg:gap-5 items-start">
        {yenBlock}
        {brlBlock}
      </div>
    </div>
  );
}
