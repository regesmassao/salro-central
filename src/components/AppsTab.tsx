import * as React from 'react';
import {
  ChevronRight,
  Coins,
  ExternalLink,
  FileText,
  Plane,
  Settings2,
  TrendingUp,
  Wallet
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { APP_URLS } from '@/lib/storage';
import { fmtBRL, fmtJPY } from '@/lib/salroCalc';
import type { SheetId } from './HojeTab';

interface AppsTabProps {
  demo: boolean;
  salSummary: { totalNet: number; anySnap: boolean; employees: Array<{ id: string }> } | null;
  recSummary: { monthTotal: number; billsCount: number; overdueCount: number } | null;
  irSummary: { totalCost: number; total12: number; nAssets: number } | null;
  venSummary: { mes: { lucro: number; qtd: number } | null; empty: boolean } | null;
  remessasTotal: { count: number; totalJpy: number; totalBrl: number };
  onOpenSheet: (id: SheetId) => void;
}

interface AppRowItem {
  id: 'sal' | 'rec' | 'ir' | 'ven';
  title: string;
  subtitle: string;
  value: string;
  detail: string;
  status: string;
  icon: React.ComponentType<{ className?: string }>;
  href: string;
}

export function AppsTab({
  demo,
  salSummary,
  recSummary,
  irSummary,
  venSummary,
  remessasTotal,
  onOpenSheet
}: AppsTabProps) {
  const statusText = (connected: boolean) =>
    connected ? (demo ? 'Demonstração' : 'Conectado') : 'Sem conexão';

  const japanApps: AppRowItem[] = [
    {
      id: 'sal',
      title: 'Salário JP',
      subtitle: 'Holerites e fechamentos',
      value: salSummary?.anySnap ? fmtJPY(salSummary.totalNet) : '—',
      detail: salSummary ? `${salSummary.employees.length} perfil(is)` : 'Configure a ponte',
      status: statusText(!!salSummary),
      icon: Wallet,
      href: APP_URLS.sal
    },
    {
      id: 'rec',
      title: 'Recibos JP',
      subtitle: 'Gastos e contas a vencer',
      value: recSummary ? fmtJPY(recSummary.monthTotal) : '—',
      detail: recSummary ? `${recSummary.billsCount} conta(s) abertas` : 'Configure a ponte',
      status: statusText(!!recSummary),
      icon: FileText,
      href: APP_URLS.rec
    }
  ];

  const brazilApps: AppRowItem[] = [
    {
      id: 'ir',
      title: 'Meu IR',
      subtitle: 'Carteira e proventos',
      value: irSummary ? fmtBRL(irSummary.totalCost) : '—',
      detail: irSummary ? `${irSummary.nAssets} ativo(s)` : 'Configure a ponte',
      status: statusText(!!irSummary),
      icon: TrendingUp,
      href: APP_URLS.ir
    },
    {
      id: 'ven',
      title: 'Salro Vendas',
      subtitle: 'Faturamento e lucro',
      value: venSummary?.mes ? fmtBRL(venSummary.mes.lucro) : '—',
      detail: venSummary?.mes ? `${venSummary.mes.qtd} venda(s) no período` : 'Configure a ponte',
      status: statusText(!!venSummary),
      icon: Coins,
      href: APP_URLS.ven
    }
  ];

  const renderGroup = (title: string, note: string, items: AppRowItem[]) => (
    <section className="space-y-2.5">
      <div className="flex items-baseline justify-between px-1">
        <h3 className="text-[13.5px] font-bold text-foreground">{title}</h3>
        <span className="text-[12px] text-muted-foreground">{note}</span>
      </div>
      <Card className="divide-y divide-border overflow-hidden">
        {items.map((app) => {
          const Icon = app.icon;
          return (
            <div key={app.id} className="flex items-stretch">
              <button
                type="button"
                onClick={() => onOpenSheet(app.id)}
                className="flex flex-1 min-w-0 items-center gap-3.5 p-4 text-left hover:bg-muted/35 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
                  <Icon className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[15.5px] font-bold text-foreground truncate">{app.title}</p>
                  <p className="text-[12.5px] text-muted-foreground truncate">
                    {app.subtitle} · {app.status}
                  </p>
                  <p className="text-[12px] text-muted-foreground truncate">{app.detail}</p>
                </div>
                <p className="text-[15px] font-bold tabular-nums text-foreground shrink-0 salro-sensitive pr-1">
                  {app.value}
                </p>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
              </button>
              <a
                href={app.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Abrir ${app.title}`}
                title={`Abrir ${app.title}`}
                className="flex w-12 shrink-0 items-center justify-center border-l border-border text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              >
                <ExternalLink className="h-4 w-4" />
              </a>
            </div>
          );
        })}
      </Card>
    </section>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3 pt-1">
        <div>
          <h2 className="text-[26px] font-bold tracking-[-0.025em] text-foreground">Apps Salro</h2>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            Cada app mantém seus próprios dados e moedas separados. Toque para ver o resumo ou no ícone à direita para abrir o app.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => onOpenSheet('conexoes')} className="min-h-[40px]">
          <Settings2 className="h-4 w-4" />
          Gerenciar pontes
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {renderGroup('Japão · Iene (¥)', 'Moeda ¥', japanApps)}
        {renderGroup('Brasil · Real (R$)', 'Moeda R$', brazilApps)}
      </div>

      <section className="space-y-2.5">
        <div className="flex items-baseline justify-between px-1">
          <h3 className="text-[13.5px] font-bold text-foreground">Ponte entre países</h3>
          <span className="text-[12px] text-muted-foreground">Sem conversão automática</span>
        </div>
        <Card className="overflow-hidden">
          <button
            type="button"
            onClick={() => onOpenSheet('remessas')}
            className="flex w-full min-h-[76px] items-center gap-3.5 p-4 text-left hover:bg-muted/40 transition-colors cursor-pointer"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
              <Plane className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[15.5px] font-bold text-foreground">Remessas Japão → Brasil</p>
              <p className="text-[12.5px] text-muted-foreground">
                {remessasTotal.count} envio(s) · Wise (leitura) + diário manual
              </p>
            </div>
            <div className="text-right shrink-0 salro-sensitive pr-1">
              <p className="text-[14px] font-bold tabular-nums text-foreground">{fmtJPY(remessasTotal.totalJpy)}</p>
              <p className="text-[12px] font-medium tabular-nums text-money-pos">{fmtBRL(remessasTotal.totalBrl)}</p>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
          </button>
        </Card>
      </section>
    </div>
  );
}
