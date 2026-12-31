import * as React from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Plus,
  RefreshCw,
  Trash2
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/controls';
import { Input, Label, SecretInput, Select, Textarea } from '@/components/ui/input';
import { Sheet } from '@/components/ui/sheet';
import {
  type AnualItem,
  type ChecklistItem,
  type ComprovanteItem,
  type LinkAppKey,
  type ManualRemessa,
  type MergedRemessa,
  MESES_FULL,
  anuaisSummary,
  cycleCloseDayForStart,
  cycleStartDayForClose,
  daysUntil,
  fmtBRL,
  fmtDateBR,
  fmtJPY,
  fmtPctPlain,
  isoDayOf,
  linkPrompt,
  matchComprovante,
  moneyTone,
  parseComprovanteText
} from '@/lib/salroCalc';
import { APP_URLS, CONN_KEYS, type ConnId, importarChaveBrapiDoAparelho, importarDoAparelho, lerChaveBrapi, store } from '@/lib/storage';
import { cn } from '@/lib/utils';
import type { SheetId } from './HojeTab';

interface SheetsProps {
  openSheet: SheetId;
  onClose: () => void;
  salSummary: {
    employees: Array<{ id: string; name: string; hasSnap: boolean; net: number | null; gross: number | null; days: number }>;
    totalNet: number;
    totalGross: number;
    anySnap: boolean;
  } | null;
  recSummary: {
    periodo: { label: string };
    monthTotal: number;
    monthCount: number;
    bills: Array<{ store: string; amount: number; due: string | null; overdue: boolean }>;
    billsTotal: number;
  } | null;
  irSummary: {
    totalCost: number;
    market: number | null;
    total12: number;
    allTime: number;
    nAssets: number;
    byClass: Array<{ key: string; label: string; value: number; pct: number }>;
    series: Array<{ ym: string; label: string; value: number }>;
  } | null;
  venSummary: {
    periodo: { rotulo: string | null } | null;
    mes: { qtd: number; bruto: number; liquido: number; reserva: number; lucro: number } | null;
    totais: { qtd: number; bruto: number; lucro: number } | null;
    empty: boolean;
  } | null;
  remessasMerged: { list: MergedRemessa[]; count: number; wiseCount: number; totalJpy: number; totalBrl: number };
  checklist: ChecklistItem[];
  anuais: AnualItem[];
  comprovantes: ComprovanteItem[];
  cycleCloseDay: number | null;
  syncMessage: string;
  syncing: boolean;
  onAddChecklist: (text: string, due: string | null) => void;
  onToggleChecklist: (id: string) => void;
  onDeleteChecklist: (id: string) => void;
  onAddRemessa: (r: Omit<ManualRemessa, 'id'>) => void;
  onDeleteRemessa: (id: string) => void;
  onAddAnual: (a: Omit<AnualItem, 'id'>) => void;
  onDeleteAnual: (id: string) => void;
  onAddComprovante: (c: Omit<ComprovanteItem, 'id'>) => void;
  onDeleteComprovante: (id: string) => void;
  onSaveCycle: (closeDay: number | null) => void;
  onSaveConnections: (values: Record<ConnId, { url: string; key: string }>, brapiKey: string) => void;
  onSyncNow: () => void;
}

export function AppSheets(props: SheetsProps) {
  const { openSheet, onClose } = props;

  return (
    <>
      <Sheet
        open={openSheet === 'sal'}
        onClose={onClose}
        title="Salário JP"
        subtitle="Resumo somente leitura do app Salário"
        footer={
          <a href={APP_URLS.sal} target="_blank" rel="noopener noreferrer" className="block">
            <Button variant="default" className="w-full">
              Abrir Salário JP <ExternalLink className="h-4 w-4" />
            </Button>
          </a>
        }
      >
        {!props.salSummary || !props.salSummary.anySnap ? (
          <p className="text-[14px] text-muted-foreground">
            Nenhum mês fechado encontrado. Conecte a ponte em Mais → Conexões ou ative o modo demonstração.
          </p>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-2xl bg-muted/70 p-4">
              <div>
                <p className="text-[12px] text-muted-foreground">Bruto total (¥)</p>
                <p className="mt-0.5 text-[20px] font-bold tabular-nums salro-sensitive">{fmtJPY(props.salSummary.totalGross)}</p>
              </div>
              <div>
                <p className="text-[12px] text-muted-foreground">Líquido total (¥)</p>
                <p className="mt-0.5 text-[20px] font-bold tabular-nums text-money-pos salro-sensitive">{fmtJPY(props.salSummary.totalNet)}</p>
              </div>
            </div>
            <div className="divide-y divide-border rounded-2xl border border-border overflow-hidden">
              {props.salSummary.employees.map((e) => (
                <div key={e.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div>
                    <p className="text-[14.5px] font-semibold text-foreground">{e.name}</p>
                    <p className="text-[12px] text-muted-foreground tabular-nums">
                      {e.days} dia(s) lançados · bruto <span className="salro-sensitive">{fmtJPY(e.gross)}</span>
                    </p>
                  </div>
                  <p className="text-[15.5px] font-bold tabular-nums salro-sensitive">{fmtJPY(e.net)}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </Sheet>

      <Sheet
        open={openSheet === 'rec'}
        onClose={onClose}
        title="Recibos JP"
        subtitle={props.recSummary ? `Período ${props.recSummary.periodo.label}` : 'Resumo somente leitura'}
        footer={
          <a href={APP_URLS.rec} target="_blank" rel="noopener noreferrer" className="block">
            <Button variant="default" className="w-full">
              Abrir Recibos JP <ExternalLink className="h-4 w-4" />
            </Button>
          </a>
        }
      >
        {!props.recSummary ? (
          <p className="text-[14px] text-muted-foreground">
            Nenhuma leitura do app Recibos JP ainda. Conecte em Mais → Conexões.
          </p>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-2xl bg-muted/70 p-4">
              <div>
                <p className="text-[12px] text-muted-foreground">Recibos no período (¥)</p>
                <p className="mt-0.5 text-[20px] font-bold tabular-nums text-money-neg salro-sensitive">{fmtJPY(props.recSummary.monthTotal)}</p>
                <p className="text-[11.5px] text-muted-foreground">{props.recSummary.monthCount} recibo(s)</p>
              </div>
              <div>
                <p className="text-[12px] text-muted-foreground">Contas em aberto (¥)</p>
                <p className="mt-0.5 text-[20px] font-bold tabular-nums salro-sensitive">{fmtJPY(props.recSummary.billsTotal)}</p>
                <p className="text-[11.5px] text-muted-foreground">{props.recSummary.bills.length} aberta(s)</p>
              </div>
            </div>
            {props.recSummary.bills.length > 0 && (
              <div className="space-y-2">
                <p className="text-[12.5px] font-semibold text-muted-foreground">Contas a vencer</p>
                <div className="divide-y divide-border rounded-2xl border border-border overflow-hidden">
                  {props.recSummary.bills.map((b, i) => (
                    <div key={`${b.store}-${i}`} className="flex items-center justify-between gap-3 px-4 py-3">
                      <div className="min-w-0">
                        <p className={cn('text-[14px] font-medium truncate', b.overdue ? 'text-destructive font-semibold' : 'text-foreground')}>
                          {b.store}
                        </p>
                        <p className={cn('text-[12px] tabular-nums', b.overdue ? 'text-destructive' : 'text-muted-foreground')}>
                          {b.due ? `Vence ${fmtDateBR(b.due)}${b.overdue ? ' · atrasada' : ''}` : 'Sem data'}
                        </p>
                      </div>
                      <p className={cn('text-[14.5px] font-bold tabular-nums shrink-0 salro-sensitive', b.overdue ? 'text-destructive' : 'text-foreground')}>
                        {fmtJPY(b.amount)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Sheet>

      <Sheet
        open={openSheet === 'ir'}
        onClose={onClose}
        title="Meu IR (R$)"
        subtitle="Carteira e proventos — somente leitura"
        footer={
          <a href={APP_URLS.ir} target="_blank" rel="noopener noreferrer" className="block">
            <Button variant="default" className="w-full">
              Abrir Meu IR <ExternalLink className="h-4 w-4" />
            </Button>
          </a>
        }
      >
        {!props.irSummary ? (
          <p className="text-[14px] text-muted-foreground">
            Nenhuma leitura do app Meu IR ainda. Conecte em Mais → Conexões.
          </p>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-2xl bg-muted/70 p-4">
              <div>
                <p className="text-[12px] text-muted-foreground">Total a custo (R$)</p>
                <p className="mt-0.5 text-[20px] font-bold tabular-nums salro-sensitive">{fmtBRL(props.irSummary.totalCost)}</p>
              </div>
              <div>
                <p className="text-[12px] text-muted-foreground">Proventos 12m (R$)</p>
                <p className="mt-0.5 text-[20px] font-bold tabular-nums text-money-pos salro-sensitive">{fmtBRL(props.irSummary.total12)}</p>
              </div>
            </div>
            {props.irSummary.byClass.length > 0 && (
              <div className="space-y-2.5">
                <p className="text-[12.5px] font-semibold text-muted-foreground">Distribuição por classe (%)</p>
                {props.irSummary.byClass.map((c) => (
                  <div key={c.key} className="space-y-1">
                    <div className="flex items-center justify-between text-[13px]">
                      <span className="font-medium text-foreground">{c.label}</span>
                      <span className="tabular-nums text-muted-foreground salro-sensitive">
                        <span className="font-semibold text-foreground">{fmtBRL(c.value)}</span> · {fmtPctPlain(c.pct)}
                      </span>
                    </div>
                    <Progress value={c.pct} className="h-2 salro-sensitive-chart" />
                  </div>
                ))}
              </div>
            )}
            {props.irSummary.series.length > 0 && (
              <div className="pt-2">
                <p className="text-[12.5px] font-semibold text-muted-foreground mb-2">Proventos por mês (R$)</p>
                <div className="grid grid-cols-12 gap-1 items-end h-[88px] salro-sensitive-chart">
                  {(() => {
                    const maxP = Math.max(1, ...props.irSummary.series.map((s) => s.value));
                    return props.irSummary.series.map((s) => (
                      <div key={s.ym} className="flex flex-col items-center gap-1" title={`${s.label}: ${fmtBRL(s.value)}`}>
                        <div
                          className="w-full max-w-[14px] rounded-t-sm bg-emerald-500/80"
                          style={{ height: `${Math.max(3, Math.round((s.value / maxP) * 70))}px` }}
                        />
                        <span className="text-[9px] text-muted-foreground leading-none">{s.label.slice(0, 1)}</span>
                      </div>
                    ));
                  })()}
                </div>
              </div>
            )}
          </div>
        )}
      </Sheet>

      <Sheet
        open={openSheet === 'ven'}
        onClose={onClose}
        title="Salro Vendas (R$)"
        subtitle={props.venSummary?.periodo?.rotulo ? `Período ${props.venSummary.periodo.rotulo}` : 'Resumo do app Vendas'}
        footer={
          <a href={APP_URLS.ven} target="_blank" rel="noopener noreferrer" className="block">
            <Button variant="default" className="w-full">
              Abrir Salro Vendas <ExternalLink className="h-4 w-4" />
            </Button>
          </a>
        }
      >
        {!props.venSummary || props.venSummary.empty || !props.venSummary.mes ? (
          <p className="text-[14px] text-muted-foreground">Sem vendas registradas no período atual.</p>
        ) : (
          <div className="grid grid-cols-2 gap-3 rounded-2xl bg-muted/70 p-4">
            <div>
              <p className="text-[12px] text-muted-foreground">Vendas no período</p>
              <p className="mt-0.5 text-[22px] font-bold tabular-nums">{props.venSummary.mes.qtd}</p>
            </div>
            <div>
              <p className="text-[12px] text-muted-foreground">Bruto (R$)</p>
              <p className="mt-0.5 text-[20px] font-bold tabular-nums salro-sensitive">{fmtBRL(props.venSummary.mes.bruto)}</p>
            </div>
            <div>
              <p className="text-[12px] text-muted-foreground">Líquido plataforma</p>
              <p className="mt-0.5 text-[20px] font-bold tabular-nums salro-sensitive">{fmtBRL(props.venSummary.mes.liquido)}</p>
            </div>
            <div>
              <p className="text-[12px] text-muted-foreground">Lucro (R$)</p>
              <p className={cn('mt-0.5 text-[20px] font-bold tabular-nums salro-sensitive', moneyTone(props.venSummary.mes.lucro, 'total'))}>
                {fmtBRL(props.venSummary.mes.lucro)}
              </p>
            </div>
          </div>
        )}
      </Sheet>

      <RemessasSheet
        open={openSheet === 'remessas'}
        onClose={onClose}
        merged={props.remessasMerged}
        onAdd={props.onAddRemessa}
        onDelete={props.onDeleteRemessa}
      />

      <ChecklistSheet
        open={openSheet === 'checklist'}
        onClose={onClose}
        items={props.checklist}
        onAdd={props.onAddChecklist}
        onToggle={props.onToggleChecklist}
        onDelete={props.onDeleteChecklist}
      />

      <AnuaisSheet
        open={openSheet === 'anuais'}
        onClose={onClose}
        items={props.anuais}
        onAdd={props.onAddAnual}
        onDelete={props.onDeleteAnual}
      />

      <ComprovantesSheet
        open={openSheet === 'comprovantes'}
        onClose={onClose}
        items={props.comprovantes}
        checklist={props.checklist}
        onAdd={props.onAddComprovante}
        onDelete={props.onDeleteComprovante}
      />

      <ConexoesSheet
        open={openSheet === 'conexoes'}
        onClose={onClose}
        syncMessage={props.syncMessage}
        syncing={props.syncing}
        onSave={props.onSaveConnections}
        onSyncNow={props.onSyncNow}
      />

      <CicloSheet
        open={openSheet === 'ciclo'}
        onClose={onClose}
        cycleCloseDay={props.cycleCloseDay}
        onSave={props.onSaveCycle}
      />

      <Sheet open={openSheet === 'manual'} onClose={onClose} title="Manual da Central" subtitle="Salro Central v3.3.10">
        <div className="space-y-4 text-[14px] leading-relaxed text-muted-foreground">
          <p><strong className="text-foreground">Moedas separadas:</strong> iene (¥) e real (R$) nunca são somados nem convertidos automaticamente.</p>
          <p><strong className="text-foreground">Estimativas rotuladas:</strong> despesas anuais previstas, sobra livre e saldo estimado do banco (Yucho) sempre trazem a marca ESTIMATIVA.</p>
          <p><strong className="text-foreground">Olho “Ocultar valores”:</strong> borra apenas números, valores monetários e gráficos — nunca campos de e-mail ou senha.</p>
          <p><strong className="text-foreground">Dados locais preservados:</strong> todos os seus registros usam as mesmas chaves locais da Central no navegador.</p>
          <p><strong className="text-foreground">Pontes seguras:</strong> links e chaves das suas pontes Google Drive ficam apenas neste aparelho. A chave nasce mascarada (bolinhas), com botão Mostrar/Ocultar ao lado; o botão “Copiar acesso” copia link + chave juntos — cole só onde confiar. Em Conexões e pontes, a Central importa sozinha a chave já salva em outro app Salro neste aparelho (botão “Importar deste aparelho”), sem mostrar o valor: a confirmação é o selo ✓ na ponte.</p>
        </div>
      </Sheet>
    </>
  );
}

function RemessasSheet({
  open,
  onClose,
  merged,
  onAdd,
  onDelete
}: {
  open: boolean;
  onClose: () => void;
  merged: { list: MergedRemessa[]; count: number; wiseCount: number; totalJpy: number; totalBrl: number };
  onAdd: (r: Omit<ManualRemessa, 'id'>) => void;
  onDelete: (id: string) => void;
}) {
  const [date, setDate] = React.useState(() => isoDayOf(new Date()));
  const [jpy, setJpy] = React.useState('');
  const [brl, setBrl] = React.useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const j = Number(jpy);
    const b = Number(brl.replace(',', '.'));
    if (!date || !Number.isFinite(j) || j <= 0 || !Number.isFinite(b) || b <= 0) return;
    onAdd({ date, jpy: Math.round(j), brl: Math.round(b * 100) / 100 });
    setJpy('');
    setBrl('');
  };

  return (
    <Sheet open={open} onClose={onClose} title="Remessas Japão → Brasil" subtitle="Wise (leitura) + diário manual sem duplicar">
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 rounded-2xl bg-muted/70 p-4">
          <div>
            <p className="text-[12px] text-muted-foreground">Total enviado (¥)</p>
            <p className="mt-0.5 text-[18px] font-bold tabular-nums salro-sensitive">{fmtJPY(merged.totalJpy)}</p>
          </div>
          <div>
            <p className="text-[12px] text-muted-foreground">Total recebido (R$)</p>
            <p className="mt-0.5 text-[18px] font-bold tabular-nums text-money-pos salro-sensitive">{fmtBRL(merged.totalBrl)}</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="rounded-2xl border border-border p-4 space-y-3">
          <p className="text-[13px] font-semibold text-foreground">Registrar remessa manual</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <Label htmlFor="remDate">Data</Label>
              <Input id="remDate" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
            </div>
            <div>
              <Label htmlFor="remJpy">Enviado (¥)</Label>
              <Input id="remJpy" type="number" inputMode="numeric" placeholder="50000" value={jpy} onChange={(e) => setJpy(e.target.value)} required />
            </div>
            <div>
              <Label htmlFor="remBrl">Recebido (R$)</Label>
              <Input id="remBrl" type="text" inputMode="decimal" placeholder="1850,00" value={brl} onChange={(e) => setBrl(e.target.value)} required />
            </div>
          </div>
          <Button type="submit" size="sm" className="w-full min-h-[42px]">
            <Plus className="h-4 w-4" /> Salvar no diário
          </Button>
        </form>

        <div className="divide-y divide-border rounded-2xl border border-border overflow-hidden">
          {!merged.list.length ? (
            <p className="p-4 text-[13px] text-muted-foreground">Nenhuma remessa ainda.</p>
          ) : (
            merged.list.map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold tabular-nums salro-sensitive">
                    {fmtJPY(r.jpy)} → {fmtBRL(r.brl)}
                  </p>
                  <p className="text-[12px] text-muted-foreground tabular-nums">
                    {fmtDateBR(r.date)} · {r.source === 'wise' ? 'Wise' : 'Manual'}
                  </p>
                </div>
                {r.source === 'manual' && (
                  <button
                    type="button"
                    onClick={() => onDelete(r.id)}
                    aria-label="Apagar remessa"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-muted-foreground hover:bg-muted hover:text-destructive cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </Sheet>
  );
}

function ChecklistSheet({
  open,
  onClose,
  items,
  onAdd,
  onToggle,
  onDelete
}: {
  open: boolean;
  onClose: () => void;
  items: ChecklistItem[];
  onAdd: (text: string, due: string | null) => void;
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const [text, setText] = React.useState('');
  const [due, setDue] = React.useState('');

  const sorted = [...items].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    if (a.due && b.due) return a.due.localeCompare(b.due);
    if (a.due) return -1;
    if (b.due) return 1;
    return 0;
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    onAdd(text.trim(), due || null);
    setText('');
    setDue('');
  };

  return (
    <Sheet open={open} onClose={onClose} title="Checklist — Japão" subtitle="Pendências, vencimentos e lembretes">
      <div className="space-y-4">
        <form onSubmit={handleSubmit} className="rounded-2xl border border-border p-4 space-y-2.5">
          <Label htmlFor="chkText">Novo item</Label>
          <Input id="chkText" placeholder="Ex.: Pagar juminzei parcela 2" value={text} onChange={(e) => setText(e.target.value)} required />
          <div className="flex gap-2">
            <Input type="date" aria-label="Vencimento opcional" value={due} onChange={(e) => setDue(e.target.value)} className="flex-1" />
            <Button type="submit" className="shrink-0">
              <Plus className="h-4 w-4" /> Adicionar
            </Button>
          </div>
        </form>

        <div className="divide-y divide-border rounded-2xl border border-border overflow-hidden">
          {!sorted.length ? (
            <p className="p-4 text-[13px] text-muted-foreground">Tudo em dia por aqui.</p>
          ) : (
            sorted.map((it) => {
              const d = daysUntil(it.due);
              const overdue = !it.done && d != null && d < 0;
              return (
                <div key={it.id} className="flex items-start gap-3 px-4 py-3">
                  <button
                    type="button"
                    onClick={() => onToggle(it.id)}
                    aria-label={it.done ? 'Desmarcar' : 'Marcar como feito'}
                    className={cn(
                      'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition-colors cursor-pointer',
                      it.done ? 'border-primary bg-primary text-primary-foreground' : 'border-input bg-background'
                    )}
                  >
                    {it.done && <Check className="h-3.5 w-3.5" />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className={cn('text-[14.5px] leading-snug', it.done ? 'line-through text-muted-foreground' : 'text-foreground')}>
                      {it.text}
                    </p>
                    {it.due && (
                      <p className={cn('mt-0.5 text-[12px] tabular-nums', overdue ? 'font-medium text-destructive' : 'text-muted-foreground')}>
                        Vence {fmtDateBR(it.due)}{overdue ? ' · atrasado' : ''}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onDelete(it.id)}
                    aria-label="Apagar item"
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-destructive cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </Sheet>
  );
}

function AnuaisSheet({
  open,
  onClose,
  items,
  onAdd,
  onDelete
}: {
  open: boolean;
  onClose: () => void;
  items: AnualItem[];
  onAdd: (a: Omit<AnualItem, 'id'>) => void;
  onDelete: (id: string) => void;
}) {
  const [name, setName] = React.useState('');
  const [amountYear, setAmountYear] = React.useState('');
  const [dueMonth, setDueMonth] = React.useState('6');
  const sum = anuaisSummary(items);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(amountYear);
    if (!name.trim() || !Number.isFinite(val) || val <= 0) return;
    onAdd({
      name: name.trim(),
      amountYear: Math.round(val),
      dueMonth: dueMonth ? Number(dueMonth) : null,
      note: 'ESTIMATIVA'
    });
    setName('');
    setAmountYear('');
  };

  return (
    <Sheet open={open} onClose={onClose} title="Anuais previstas (¥)" subtitle="Valores são sempre ESTIMATIVA de planejamento">
      <div className="space-y-4">
        <div className="rounded-2xl bg-muted/70 p-4 flex items-center justify-between">
          <div>
            <p className="text-[12px] text-muted-foreground">Provisão mensal total · ESTIMATIVA</p>
            <p className="mt-0.5 text-[22px] font-bold tabular-nums salro-sensitive">{fmtJPY(sum.provisaoMes)}/mês</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="rounded-2xl border border-border p-4 space-y-2.5">
          <div>
            <Label htmlFor="anuName">Despesa anual</Label>
            <Input id="anuName" placeholder="Ex.: Juminzei 2027" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <Label htmlFor="anuVal">Valor no ano (¥)</Label>
              <Input id="anuVal" type="number" inputMode="numeric" placeholder="360000" value={amountYear} onChange={(e) => setAmountYear(e.target.value)} required />
            </div>
            <div>
              <Label htmlFor="anuMes">Mês da cobrança</Label>
              <Select id="anuMes" value={dueMonth} onChange={(e) => setDueMonth(e.target.value)}>
                {MESES_FULL.map((m, idx) => (
                  <option key={m} value={idx + 1}>{m}</option>
                ))}
              </Select>
            </div>
          </div>
          <Button type="submit" size="sm" className="w-full min-h-[42px]">
            <Plus className="h-4 w-4" /> Adicionar anual
          </Button>
        </form>

        <div className="divide-y divide-border rounded-2xl border border-border overflow-hidden">
          {sum.items.map((a) => (
            <div key={a.id} className="flex items-start justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="text-[14px] font-semibold text-foreground">{a.name}</p>
                <p className="text-[12px] text-muted-foreground tabular-nums salro-sensitive">
                  {fmtJPY(a.amountYear)}/ano · {fmtJPY(a.provisao)}/mês
                  {a.dueMonth ? ` · ${MESES_FULL[a.dueMonth - 1]}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onDelete(a.id)}
                aria-label="Apagar anual"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-destructive cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </Sheet>
  );
}

function ComprovantesSheet({
  open,
  onClose,
  items,
  checklist,
  onAdd,
  onDelete
}: {
  open: boolean;
  onClose: () => void;
  items: ComprovanteItem[];
  checklist: ChecklistItem[];
  onAdd: (c: Omit<ComprovanteItem, 'id'>) => void;
  onDelete: (id: string) => void;
}) {
  const [raw, setRaw] = React.useState('');
  const parsed = React.useMemo(() => parseComprovanteText(raw), [raw]);
  const matched = React.useMemo(() => (raw.trim() ? matchComprovante(parsed, checklist) : null), [raw, parsed, checklist]);

  const handleSave = () => {
    if (!parsed.favorecido && !parsed.emissor && parsed.valorBrl == null) return;
    onAdd(parsed);
    setRaw('');
  };

  return (
    <Sheet open={open} onClose={onClose} title="Comprovantes do Brasil (R$)" subtitle="Cole o texto do comprovante bancário">
      <div className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="compText">Texto do comprovante</Label>
          <Textarea
            id="compText"
            placeholder="Cole aqui o texto do boleto pago (Favorecido, Emissor, R$, Vencimento...)"
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
          />
          {raw.trim() && (
            <div className="rounded-xl bg-muted/70 p-3 space-y-1 text-[13px]">
              <p><strong>Favorecido:</strong> {parsed.favorecido || '—'}</p>
              <p><strong>Emissor:</strong> {parsed.emissor || '—'}</p>
              <p className="tabular-nums"><strong>Valor:</strong> <span className="salro-sensitive">{parsed.valorBrl != null ? fmtBRL(parsed.valorBrl) : '—'}</span></p>
              <p className="tabular-nums"><strong>Vencimento:</strong> {parsed.vencimento ? fmtDateBR(parsed.vencimento) : '—'}</p>
              {matched && (
                <p className="pt-1 text-primary font-medium">
                  Possível par no checklist: {matched.text}
                </p>
              )}
              <Button size="sm" onClick={handleSave} className="w-full mt-2 min-h-[40px]">
                Salvar comprovante
              </Button>
            </div>
          )}
        </div>

        <div className="divide-y divide-border rounded-2xl border border-border overflow-hidden">
          {!items.length ? (
            <p className="p-4 text-[13px] text-muted-foreground">Nenhum comprovante salvo ainda.</p>
          ) : (
            items.map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold truncate">{c.favorecido || c.emissor || 'Comprovante'}</p>
                  <p className="text-[12px] text-muted-foreground tabular-nums">
                    <span className="salro-sensitive">{c.valorBrl != null ? fmtBRL(c.valorBrl) : '—'}</span>
                    {c.pagoEm ? ` · pago ${fmtDateBR(c.pagoEm)}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onDelete(c.id)}
                  aria-label="Apagar comprovante"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-destructive cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </Sheet>
  );
}

function ConexoesSheet({
  open,
  onClose,
  syncMessage,
  syncing,
  onSave,
  onSyncNow
}: {
  open: boolean;
  onClose: () => void;
  syncMessage: string;
  syncing: boolean;
  onSave: (values: Record<ConnId, { url: string; key: string }>, brapiKey: string) => void;
  onSyncNow: () => void;
}) {
  const [values, setValues] = React.useState<Record<ConnId, { url: string; key: string }>>(() => ({
    sal: { url: '', key: '' },
    rec: { url: '', key: '' },
    ir: { url: '', key: '' },
    ven: { url: '', key: '' },
    wise: { url: '', key: '' },
    cen: { url: '', key: '' }
  }));
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const [importados, setImportados] = React.useState<ConnId[]>([]);
  const [importMsg, setImportMsg] = React.useState('');
  const [brapiKey, setBrapiKey] = React.useState('');
  const [brapiImportada, setBrapiImportada] = React.useState(false);

  const aplicarImportacao = React.useCallback((base: Record<ConnId, { url: string; key: string }>, avisar: boolean) => {
    const { valores, importados: novos } = importarDoAparelho(base);
    if (novos.length) {
      novos.forEach((id) => {
        store.setRaw(CONN_KEYS[id].url, valores[id].url);
        store.setRaw(CONN_KEYS[id].key, valores[id].key);
      });
      setValues(valores);
      setImportados((prev) => Array.from(new Set([...prev, ...novos])));
    }
    const brapi = importarChaveBrapiDoAparelho();
    if (brapi.importada) { setBrapiKey(brapi.chave); setBrapiImportada(true); }
    if (avisar) {
      setImportMsg(novos.length || brapi.importada
        ? `Importado deste aparelho: ${[...novos.map((id) => `${CONN_KEYS[id].label} ✓`), ...(brapi.importada ? ['brapi ✓'] : [])].join(' · ')}`
        : 'Nada novo neste aparelho: abra o outro app Salro aqui, salve a chave lá e tente de novo.');
    }
    return valores;
  }, []);

  React.useEffect(() => {
    if (!open) return;
    const base = {
      sal: { url: store.getRaw(CONN_KEYS.sal.url), key: store.getRaw(CONN_KEYS.sal.key) },
      rec: { url: store.getRaw(CONN_KEYS.rec.url), key: store.getRaw(CONN_KEYS.rec.key) },
      ir: { url: store.getRaw(CONN_KEYS.ir.url), key: store.getRaw(CONN_KEYS.ir.key) },
      ven: { url: store.getRaw(CONN_KEYS.ven.url), key: store.getRaw(CONN_KEYS.ven.key) },
      wise: { url: store.getRaw(CONN_KEYS.wise.url), key: store.getRaw(CONN_KEYS.wise.key) },
      cen: { url: store.getRaw(CONN_KEYS.cen.url), key: store.getRaw(CONN_KEYS.cen.key) }
    };
    setValues(base);
    setBrapiKey(lerChaveBrapi());
    setBrapiImportada(false);
    setImportMsg('');
    /* Automatico: chave Salro ja salva neste aparelho entra sozinha,
       sem mostrar o valor; a confirmacao e so o selo na ponte. */
    aplicarImportacao(base, false);
  }, [open, aplicarImportacao]);

  const handleCopyLink = async (id: ConnId) => {
    const prompt = id === 'cen'
      ? (values.cen.url.trim() && values.cen.key.trim()
          ? ['Acesso da Ponte da Central (Salro) — inclui a chave secreta, trate como senha:',
             `- Link da ponte: ${values.cen.url.trim()}`, `- Chave secreta: ${values.cen.key.trim()}`,
             'Cole só onde confiar.'].join('\n')
          : '')
      : linkPrompt(id as LinkAppKey, values[id].url.trim(), values[id].key.trim());
    if (!prompt) return;
    try {
      await navigator.clipboard.writeText(prompt);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      /* área de transferência indisponível no contexto */
    }
  };

  const handleCopyBrapi = async () => {
    if (!brapiKey.trim()) return;
    try {
      await navigator.clipboard.writeText(brapiKey.trim());
      setCopiedId('brapi');
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      /* área de transferência indisponível no contexto */
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Conexões e pontes"
      subtitle="Links e chaves ficam só neste aparelho"
      footer={
        <div className="flex gap-2.5">
          <Button variant="secondary" onClick={onSyncNow} disabled={syncing} className="flex-1">
            <RefreshCw className={cn('h-4 w-4', syncing && 'animate-spin')} /> Sincronizar
          </Button>
          <Button onClick={() => onSave(values, brapiKey)} className="flex-1">Salvar</Button>
        </div>
      }
    >
      <div className="space-y-4">
        {syncMessage && (
          <p className="rounded-xl bg-muted px-3.5 py-2.5 text-[12.5px] text-foreground">{syncMessage}</p>
        )}
        <div className="rounded-2xl border border-border p-3.5 space-y-2">
          <p className="text-[13px] text-muted-foreground">
            Já salvou a chave em outro app Salro neste aparelho (Vendas, Salário, Recibos ou Meu IR)?
            A Central importa sozinha ao abrir esta tela, sem mostrar a chave.
          </p>
          <Button variant="secondary" className="w-full min-h-[44px]" onClick={() => aplicarImportacao(values, true)}>
            Importar deste aparelho
          </Button>
          {importMsg && <p className="text-[12.5px] font-semibold text-foreground">{importMsg}</p>}
        </div>
        {(['sal', 'rec', 'ir', 'ven', 'wise', 'cen'] as ConnId[]).map((id) => (
          <div key={id} className="rounded-2xl border border-border p-3.5 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[14px] font-semibold text-foreground">
                  {CONN_KEYS[id].label}
                  {importados.includes(id) && <span className="ml-1.5 text-[12px] font-semibold">✓ deste aparelho</span>}
                </p>
                <p className="text-[12px] text-muted-foreground">{CONN_KEYS[id].desc}</p>
              </div>
              {values[id].url && values[id].key && (
                <button
                  type="button"
                  onClick={() => handleCopyLink(id)}
                  aria-label={`Copiar acesso ${CONN_KEYS[id].label} (inclui a chave secreta: cole só onde confiar)`}
                  title="Inclui a chave secreta: cole só onde confiar"
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-secondary px-2.5 text-[11.5px] font-semibold text-secondary-foreground cursor-pointer"
                >
                  {copiedId === id ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedId === id ? 'Copiado' : 'Copiar acesso'}
                </button>
              )}
            </div>
            <Input
              type="url"
              placeholder="https://script.google.com/macros/s/..."
              value={values[id].url}
              onChange={(e) => setValues((v) => ({ ...v, [id]: { ...v[id], url: e.target.value } }))}
              aria-label={`URL ${CONN_KEYS[id].label}`}
            />
            <SecretInput
              id={`conn-chave-${id}`}
              label={`chave secreta ${CONN_KEYS[id].label}`}
              placeholder="Chave secreta da ponte"
              value={values[id].key}
              onChange={(e) => setValues((v) => ({ ...v, [id]: { ...v[id], key: e.target.value } }))}
              aria-label={`Chave ${CONN_KEYS[id].label}`}
            />
          </div>
        ))}
        <div className="rounded-2xl border border-border p-3.5 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[14px] font-semibold text-foreground">
                Cotações automáticas (brapi.dev)
                {brapiImportada && <span className="ml-1.5 text-[12px] font-semibold">✓ deste aparelho</span>}
              </p>
              <p className="text-[12px] text-muted-foreground">
                Atualiza ações, FIIs e ETFs da carteira lida do Meu IR ao sincronizar. Tesouro continua manual.
              </p>
            </div>
            {brapiKey.trim() && (
              <button
                type="button"
                onClick={handleCopyBrapi}
                aria-label="Copiar chave brapi (cole só onde confiar, por exemplo no app Senhas)"
                title="Inclui a chave secreta: cole só onde confiar"
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-secondary px-2.5 text-[11.5px] font-semibold text-secondary-foreground cursor-pointer"
              >
                {copiedId === 'brapi' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedId === 'brapi' ? 'Copiada' : 'Copiar chave'}
              </button>
            )}
          </div>
          <SecretInput
            id="conn-chave-brapi"
            label="chave brapi"
            placeholder="Cole sua chave da brapi.dev"
            value={brapiKey}
            onChange={(e) => setBrapiKey(e.target.value)}
            aria-label="Chave brapi"
          />
          <p className="text-[12px] text-muted-foreground">
            Sem chave ainda? Crie uma conta grátis em brapi.dev, gere a chave e cole aqui.
            Ela fica só neste aparelho, fora de backup, e é a mesma do Meu IR: se já salvou lá
            neste aparelho, a Central importa sozinha sem mostrar o valor.
          </p>
        </div>
      </div>
    </Sheet>
  );
}

function CicloSheet({
  open,
  onClose,
  cycleCloseDay,
  onSave
}: {
  open: boolean;
  onClose: () => void;
  cycleCloseDay: number | null;
  onSave: (closeDay: number | null) => void;
}) {
  const [closeDay, setCloseDay] = React.useState<string>(cycleCloseDay ? String(cycleCloseDay) : '');

  React.useEffect(() => {
    if (open) setCloseDay(cycleCloseDay ? String(cycleCloseDay) : '');
  }, [open, cycleCloseDay]);

  const startDay = closeDay ? cycleStartDayForClose(Number(closeDay)) : null;

  return (
    <Sheet open={open} onClose={onClose} title="Ciclo do mês" subtitle="Início e fechamento ficam sempre ligados">
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2.5">
          <Button variant={!closeDay ? 'default' : 'secondary'} onClick={() => setCloseDay('')}>
            Calendário (1 → fim)
          </Button>
          <Button variant={closeDay === '15' ? 'default' : 'secondary'} onClick={() => setCloseDay('15')}>
            Holerite (16 → 15)
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="cycStart">Dia que começa</Label>
            <Select
              id="cycStart"
              value={startDay ? String(startDay) : ''}
              onChange={(e) => {
                const v = Number(e.target.value);
                setCloseDay(v ? String(cycleCloseDayForStart(v)) : '');
              }}
            >
              <option value="">Padrão (1)</option>
              {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                <option key={d} value={d}>Dia {d}</option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="cycClose">Dia que fecha</Label>
            <Select
              id="cycClose"
              value={closeDay}
              onChange={(e) => setCloseDay(e.target.value)}
            >
              <option value="">Último dia</option>
              {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                <option key={d} value={d}>Dia {d}</option>
              ))}
            </Select>
          </div>
        </div>
        <Button onClick={() => { onSave(closeDay ? Number(closeDay) : null); onClose(); }} className="w-full">
          Salvar ciclo
        </Button>
      </div>
    </Sheet>
  );
}
