import * as React from 'react';
import {
  BookOpen,
  CalendarCog,
  CalendarDays,
  CheckSquare,
  ChevronRight,
  Download,
  KeyRound,
  LogOut,
  Moon,
  ReceiptText,
  Settings2,
  Sparkles,
  Sun
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Switch } from '@/components/ui/controls';
import { cn } from '@/lib/utils';
import type { SheetId } from './HojeTab';

interface MaisTabProps {
  checklistPending: number;
  anuaisCount: number;
  comprovantesCount: number;
  cycleText: string;
  demo: boolean;
  dark: boolean;
  accountEmail: string | null;
  onToggleDemo: () => void;
  onToggleDark: () => void;
  onExportExcel: () => void;
  onLogout: () => void;
  onOpenSheet: (id: SheetId) => void;
}

export function MaisTab({
  checklistPending,
  anuaisCount,
  comprovantesCount,
  cycleText,
  demo,
  dark,
  accountEmail,
  onToggleDemo,
  onToggleDark,
  onExportExcel,
  onLogout,
  onOpenSheet
}: MaisTabProps) {
  return (
    <div className="space-y-5">
      <div className="pt-1">
        <h2 className="text-[30px] font-bold tracking-[-0.025em] text-foreground">Mais</h2>
        <p className="mt-0.5 text-[13px] text-muted-foreground">
          Organização, conexões, ciclo e preferências do aparelho.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        <div className="space-y-5">
          <GroupSection title="Dia a dia">
            <SettingsRow
              icon={CheckSquare}
              tone="bg-accent text-accent-foreground"
              title="Checklist — Japão"
              subtitle={`${checklistPending} ${checklistPending === 1 ? 'item pendente' : 'itens pendentes'}`}
              onClick={() => onOpenSheet('checklist')}
            />
            <SettingsRow
              icon={ReceiptText}
              tone="bg-accent text-accent-foreground"
              title="Comprovantes do Brasil (R$)"
              subtitle={`${comprovantesCount} salvo(s) · cola o texto do boleto pago`}
              onClick={() => onOpenSheet('comprovantes')}
            />
            <SettingsRow
              icon={CalendarDays}
              tone="bg-accent text-accent-foreground"
              title="Anuais previstas (¥)"
              subtitle={`${anuaisCount} item(ns) · provisão mensal ESTIMATIVA`}
              onClick={() => onOpenSheet('anuais')}
            />
          </GroupSection>

          <GroupSection title="Integração e backup">
            <SettingsRow
              icon={Settings2}
              tone="bg-accent text-accent-foreground"
              title="Conexões e pontes"
              subtitle="Links e chaves do Google Drive + Salro Link"
              onClick={() => onOpenSheet('conexoes')}
            />
            <SettingsRow
              icon={CalendarCog}
              tone="bg-accent text-accent-foreground"
              title="Ciclo do mês"
              subtitle={cycleText}
              onClick={() => onOpenSheet('ciclo')}
            />
            <SettingsRow
              icon={Download}
              tone="bg-accent text-accent-foreground"
              title="Exportar Excel (.xlsx)"
              subtitle="Planilhas separadas para ¥ e R$"
              onClick={onExportExcel}
            />
          </GroupSection>
        </div>

        <div className="space-y-5">
          <GroupSection title="Preferências">
            <div className="flex min-h-[60px] items-center justify-between gap-3 px-4 py-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                  {dark ? <Moon className="h-[18px] w-[18px]" /> : <Sun className="h-[18px] w-[18px]" />}
                </span>
                <div className="min-w-0">
                  <p className="text-[15px] font-medium text-foreground">Modo escuro (Navy)</p>
                  <p className="text-[12px] text-muted-foreground">{dark ? 'Salro Navy ativado' : 'Salro Claro ativado'}</p>
                </div>
              </div>
              <Switch checked={dark} onCheckedChange={onToggleDark} label="Alternar modo escuro" />
            </div>
            <div className="flex min-h-[60px] items-center justify-between gap-3 px-4 py-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                  <Sparkles className="h-[18px] w-[18px]" />
                </span>
                <div className="min-w-0">
                  <p className="text-[15px] font-medium text-foreground">Modo demonstração</p>
                  <p className="text-[12px] text-muted-foreground">Dados fictícios sem apagar seus dados</p>
                </div>
              </div>
              <Switch checked={demo} onCheckedChange={onToggleDemo} label="Alternar modo demonstração" />
            </div>
          </GroupSection>

          <GroupSection title="Segurança e ajuda">
            <a
              href="shortcuts://run-shortcut?name=Abrir%20Senhas"
              className="flex min-h-[60px] items-center justify-between gap-3 px-4 py-3 hover:bg-muted/40 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                  <KeyRound className="h-[18px] w-[18px]" />
                </span>
                <div className="min-w-0">
                  <p className="text-[15px] font-medium text-foreground">Cofre de senhas</p>
                  <p className="text-[12px] text-muted-foreground">Abre o app Senhas do iPhone</p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
            </a>
            <SettingsRow
              icon={BookOpen}
              tone="bg-accent text-accent-foreground"
              title="Manual da Central"
              subtitle="Moedas, ciclo, privacidade e pontes"
              onClick={() => onOpenSheet('manual')}
            />
            {accountEmail && (
              <SettingsRow
                icon={LogOut}
                tone="bg-destructive/12 text-destructive"
                title="Sair da conta Salro"
                subtitle={accountEmail}
                onClick={onLogout}
              />
            )}
          </GroupSection>
        </div>
      </div>
    </div>
  );
}

function GroupSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="px-1 text-[13px] font-semibold text-muted-foreground">{title}</h3>
      <Card className="divide-y divide-border overflow-hidden">{children}</Card>
    </section>
  );
}

function SettingsRow({
  icon: Icon,
  tone,
  title,
  subtitle,
  onClick
}: {
  icon: React.ComponentType<{ className?: string }>;
  tone: string;
  title: string;
  subtitle: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full min-h-[60px] items-center justify-between gap-3 px-4 py-3 text-left hover:bg-muted/40 transition-colors cursor-pointer"
    >
      <div className="flex items-center gap-3 min-w-0">
        <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', tone)}>
          <Icon className="h-[18px] w-[18px]" />
        </span>
        <div className="min-w-0">
          <p className="text-[15px] font-medium text-foreground truncate">{title}</p>
          <p className="text-[12px] text-muted-foreground truncate">{subtitle}</p>
        </div>
      </div>
      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
    </button>
  );
}
