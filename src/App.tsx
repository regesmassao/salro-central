import * as React from 'react';
import {
  Eye,
  EyeOff,
  Heart,
  Home,
  LayoutGrid,
  Moon,
  RefreshCw,
  SlidersHorizontal,
  Sun
} from 'lucide-react';
import { AppsTab } from '@/components/AppsTab';
import { AuthGate } from '@/components/AuthGate';
import { HojeTab, type SheetId } from '@/components/HojeTab';
import { MaisTab } from '@/components/MaisTab';
import { SalroFooter, SalroIsotype } from '@/components/SalroLogo';
import { AppSheets } from '@/components/Sheets';
import { VidaTab } from '@/components/VidaTab';
import {
  type AnualItem,
  type ChecklistItem,
  type ComprovanteItem,
  type IrDataShape,
  type ManualRemessa,
  type RecDataShape,
  type SaqueItem,
  type WiseActivity,
  type WiseTransfer,
  buildXlsx,
  cycleStartDayForClose,
  excelData,
  irSummary,
  isoDayOf,
  mergeRemessas,
  msjMonthYm,
  painelVida,
  periodOfDate,
  recibosSummary,
  validCycleDay,
  vendasSummary
} from '@/lib/salroCalc';
import {
  CONN_KEYS,
  type ConnId,
  LS,
  buscarCotacoesBrapi,
  compactarCachePonte,
  validarLeituraPonte,
  extractInnerData,
  fetchBridgeJson,
  importarChaveBrapiDoAparelho,
  salvarChaveBrapi,
  loadInitialAnuais,
  loadInitialChecklist,
  loadInitialComprovantes,
  loadInitialRemessas,
  loadInitialSaques,
  makeDemoData,
  runCycleMigration1615,
  store
} from '@/lib/storage';
import { cn } from '@/lib/utils';

type TabId = 'hoje' | 'vida' | 'apps' | 'mais';

const NAV_ITEMS: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'hoje', label: 'Hoje', icon: Home },
  { id: 'vida', label: 'Vida', icon: Heart },
  { id: 'apps', label: 'Apps', icon: LayoutGrid },
  { id: 'mais', label: 'Mais', icon: SlidersHorizontal }
];

export function App() {
  React.useEffect(() => {
    runCycleMigration1615();
  }, []);

  const [tab, setTab] = React.useState<TabId>('hoje');
  const [openSheet, setOpenSheet] = React.useState<SheetId>(null);
  const [demo, setDemo] = React.useState(() => store.getRaw(LS.demo, '') === '1');
  const [hideValues, setHideValues] = React.useState(() => store.getRaw(LS.valoresOcultos, '') === '1');
  const [dark, setDark] = React.useState(() => {
    const saved = store.getRaw(LS.theme, '');
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
    return false;
  });
  const [cycleCloseDay, setCycleCloseDay] = React.useState<number | null>(() =>
    validCycleDay(store.getRaw(LS.cycleCloseDay, ''))
  );
  const [checklist, setChecklist] = React.useState<ChecklistItem[]>(() => loadInitialChecklist());
  const [anuais, setAnuais] = React.useState<AnualItem[]>(() => loadInitialAnuais());
  const [remessas, setRemessas] = React.useState<ManualRemessa[]>(() => loadInitialRemessas());
  const [saques, setSaques] = React.useState<SaqueItem[]>(() => loadInitialSaques());
  const [comprovantes, setComprovantes] = React.useState<ComprovanteItem[]>(() => loadInitialComprovantes());
  const [accountEmail, setAccountEmail] = React.useState<string | null>(null);
  const [syncing, setSyncing] = React.useState(false);
  const [syncMessage, setSyncMessage] = React.useState('');
  const [cacheVersion, setCacheVersion] = React.useState(0);

  // Sync theme class on <html>
  React.useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    store.setRaw(LS.theme, dark ? 'dark' : 'light');
  }, [dark]);

  // Sync privacy eye class on <body> (never blurs email/password inputs)
  React.useEffect(() => {
    document.body.classList.toggle('salro-valores-ocultos', hideValues);
    store.setRaw(LS.valoresOcultos, hideValues ? '1' : '0');
  }, [hideValues]);

  // Listen to demo trigger from AuthGate
  React.useEffect(() => {
    const onDemo = () => setDemo(true);
    window.addEventListener('salro-demo-enabled', onDemo);
    return () => window.removeEventListener('salro-demo-enabled', onDemo);
  }, []);

  const hasAnyConn = React.useMemo(
    () => (['sal', 'rec', 'ir', 'ven', 'wise', 'cen'] as ConnId[]).some(
      (id) => store.getRaw(CONN_KEYS[id].url).trim() && store.getRaw(CONN_KEYS[id].key).trim()
    ),
    [cacheVersion]
  );

  const syncNow = React.useCallback(async (manual = false) => {
    if (syncing) return;
    setSyncing(true);
    if (manual) setSyncMessage('Sincronizando pontes…');
    const results: string[] = [];
    const readApp = async (id: 'sal' | 'rec' | 'ir' | 'ven', cacheKey: string) => {
      const url = store.getRaw(CONN_KEYS[id].url).trim();
      const key = store.getRaw(CONN_KEYS[id].key).trim();
      if (!url || !key) return;
      try {
        const data = await fetchBridgeJson(url, key, 'read');
        validarLeituraPonte(id, data);
        /* Cache leve (sem foto/OCR) e ✓ só depois de gravar de
           verdade — antes a cota estourava em silêncio (Recibos). */
        if (!store.set(cacheKey, compactarCachePonte(id, data))) {
          throw new Error('sem espaço neste aparelho para guardar a leitura');
        }
        results.push(`${CONN_KEYS[id].label} ✓`);
      } catch (e) {
        const motivo = e instanceof Error && e.message ? ` (${e.message})` : '';
        results.push(`${CONN_KEYS[id].label}: erro${motivo}`);
      }
    };

    await Promise.all([
      readApp('sal', LS.cacheSal),
      readApp('rec', LS.cacheRec),
      readApp('ir', LS.cacheIr),
      readApp('ven', LS.cacheVen)
    ]);

    const wiseUrl = store.getRaw(CONN_KEYS.wise.url).trim();
    const wiseKey = store.getRaw(CONN_KEYS.wise.key).trim();
    if (wiseUrl && wiseKey) {
      try {
        const rem = (await fetchBridgeJson(wiseUrl, wiseKey, 'remessas')) as { transfers?: WiseTransfer[]; updatedAt?: string };
        let activities: WiseActivity[] | null = null;
        try {
          const act = (await fetchBridgeJson(wiseUrl, wiseKey, 'atividades')) as { activities?: WiseActivity[] };
          if (Array.isArray(act.activities)) activities = act.activities;
        } catch {
          /* ponte Wise v1 sem extrato de atividades: segue só com transferências */
        }
        store.set(LS.cacheWise, {
          syncedAt: new Date().toISOString(),
          updatedAt: rem.updatedAt || null,
          transfers: Array.isArray(rem.transfers) ? rem.transfers : [],
          activities
        });
        results.push('Wise ✓');
      } catch {
        results.push('Wise: erro');
      }
    }

    /* Cotações brapi: usa a chave salva/importada do Meu IR neste
       aparelho e atualiza só as quotes do cache do Meu IR. Falha aqui
       nunca apaga cotação anterior nem trava as pontes. */
    try {
      const { chave } = importarChaveBrapiDoAparelho();
      const rawIr = store.get<unknown>(LS.cacheIr, null);
      const irData = extractInnerData<IrDataShape>(rawIr);
      if (chave && irData && rawIr && typeof rawIr === 'object') {
        const atualizadas = await buscarCotacoesBrapi(irData, chave);
        if (atualizadas) {
          irData.quotes = { ...(irData.quotes || {}), ...atualizadas.quotes };
          store.set(LS.cacheIr, rawIr);
          results.push(`brapi ✓ ${atualizadas.aplicadas} cotações`);
        }
      }
    } catch {
      results.push('brapi: erro (cotações anteriores mantidas)');
    }

    store.setRaw(LS.lastSyncOk, new Date().toISOString());
    setCacheVersion((v) => v + 1);
    setSyncMessage(results.length ? results.join(' · ') : 'Nenhuma ponte configurada.');
    setSyncing(false);
  }, [syncing]);

  // Load effective data (demo or cached real bridges)
  const effective = React.useMemo(() => {
    const now = new Date();
    if (demo) {
      const d = makeDemoData(now);
      return {
        salInner: d.salInner,
        recData: d.recData,
        irData: d.irData,
        venData: d.venData,
        wiseTransfers: d.wiseTransfers,
        wiseActivities: d.wiseActivities
      };
    }
    const wiseCache = store.get<{ transfers?: WiseTransfer[]; activities?: WiseActivity[] } | null>(LS.cacheWise, null);
    return {
      salInner: extractInnerData<Record<string, unknown>>(store.get<unknown>(LS.cacheSal, null)),
      recData: extractInnerData<RecDataShape>(store.get<unknown>(LS.cacheRec, null)),
      irData: extractInnerData<IrDataShape>(store.get<unknown>(LS.cacheIr, null)),
      venData: extractInnerData<Record<string, unknown>>(store.get<unknown>(LS.cacheVen, null)),
      wiseTransfers: Array.isArray(wiseCache?.transfers) ? wiseCache!.transfers! : [],
      wiseActivities: Array.isArray(wiseCache?.activities) ? wiseCache!.activities! : []
    };
  }, [demo, cacheVersion]);

  const now = React.useMemo(() => new Date(), []);
  const todayLabel = React.useMemo(() => {
    const s = now.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
    return s.charAt(0).toUpperCase() + s.slice(1);
  }, [now]);

  const remessasMerged = React.useMemo(
    () => mergeRemessas(remessas, effective.wiseTransfers, effective.wiseActivities),
    [remessas, effective.wiseTransfers, effective.wiseActivities]
  );

  const painel = React.useMemo(
    () =>
      painelVida({
        now,
        cycleCloseDay,
        salInner: effective.salInner,
        recData: effective.recData,
        irData: effective.irData,
        venData: effective.venData,
        remessas: remessasMerged.list,
        anuais
      }),
    [now, cycleCloseDay, effective, remessasMerged.list, anuais]
  );

  const salSummary = React.useMemo(
    () => (effective.salInner ? msjMonthYm(effective.salInner, painel.ym) : null),
    [effective.salInner, painel.ym]
  );
  const recSummary = React.useMemo(
    () => (effective.recData ? recibosSummary(effective.recData, now, cycleCloseDay) : null),
    [effective.recData, now, cycleCloseDay]
  );
  const irSum = React.useMemo(
    () => (effective.irData ? irSummary(effective.irData) : null),
    [effective.irData]
  );
  const venSum = React.useMemo(
    () => (effective.venData ? vendasSummary(effective.venData) : null),
    [effective.venData]
  );

  const hasAnySource = hasAnyConn || !!(effective.salInner || effective.recData || effective.irData || effective.venData);
  const periodoAtual = periodOfDate(isoDayOf(now), cycleCloseDay);
  const cycleText = cycleCloseDay
    ? `Dia ${cycleStartDayForClose(cycleCloseDay)} ao dia ${cycleCloseDay} (${periodoAtual.label})`
    : `Mês do calendário (${periodoAtual.label})`;

  // CRUD handlers (always persist to exact legacy keys)
  const toggleDemo = () => {
    setDemo((prev) => {
      const next = !prev;
      store.setRaw(LS.demo, next ? '1' : '0');
      return next;
    });
  };

  const addChecklist = (text: string, due: string | null) => {
    const next = [...checklist, { id: `chk-${Date.now()}`, text, due, done: false, updatedAt: Date.now() }];
    setChecklist(next);
    store.set(LS.checklist, next);
  };

  const toggleChecklist = (id: string) => {
    const next = checklist.map((i) => (i.id === id ? { ...i, done: !i.done, updatedAt: Date.now() } : i));
    setChecklist(next);
    store.set(LS.checklist, next);
  };

  const deleteChecklist = (id: string) => {
    const next = checklist.filter((i) => i.id !== id);
    setChecklist(next);
    store.set(LS.checklist, next);
  };

  const addRemessa = (r: Omit<ManualRemessa, 'id'>) => {
    const next = [{ id: `rem-${Date.now()}`, ...r, updatedAt: Date.now() }, ...remessas];
    setRemessas(next);
    store.set(LS.remessas, next);
  };

  const deleteRemessa = (id: string) => {
    const next = remessas.filter((r) => r.id !== id);
    setRemessas(next);
    store.set(LS.remessas, next);
  };

  const addAnual = (a: Omit<AnualItem, 'id'>) => {
    const next = [...anuais, { id: `anu-${Date.now()}`, ...a, updatedAt: Date.now() }];
    setAnuais(next);
    store.set(LS.anuais, next);
  };

  const deleteAnual = (id: string) => {
    const next = anuais.filter((a) => a.id !== id);
    setAnuais(next);
    store.set(LS.anuais, next);
  };

  const addSaque = (s: Omit<SaqueItem, 'id'>) => {
    const next = [{ id: `saq-${Date.now()}`, ...s, updatedAt: Date.now() }, ...saques];
    setSaques(next);
    store.set(LS.saques, next);
  };

  const deleteSaque = (id: string) => {
    const next = saques.filter((s) => s.id !== id);
    setSaques(next);
    store.set(LS.saques, next);
  };

  const addComprovante = (c: Omit<ComprovanteItem, 'id'>) => {
    const next = [{ id: `cmp-${Date.now()}`, ...c, updatedAt: Date.now() }, ...comprovantes];
    setComprovantes(next);
    store.set(LS.comprovantes, next);
  };

  const deleteComprovante = (id: string) => {
    const next = comprovantes.filter((c) => c.id !== id);
    setComprovantes(next);
    store.set(LS.comprovantes, next);
  };

  const saveCycle = (closeDay: number | null) => {
    setCycleCloseDay(closeDay);
    if (closeDay) {
      store.setRaw(LS.cycleCloseDay, String(closeDay));
      store.setRaw(LS.cycleStartDay, String(cycleStartDayForClose(closeDay)));
    } else {
      store.setRaw(LS.cycleCloseDay, '');
      store.setRaw(LS.cycleStartDay, '');
    }
  };

  const saveConnections = (values: Record<ConnId, { url: string; key: string }>, brapiKey: string) => {
    (['sal', 'rec', 'ir', 'ven', 'wise', 'cen'] as ConnId[]).forEach((id) => {
      store.setRaw(CONN_KEYS[id].url, values[id].url.trim());
      store.setRaw(CONN_KEYS[id].key, values[id].key.trim());
    });
    salvarChaveBrapi(brapiKey);
    setCacheVersion((v) => v + 1);
    setSyncMessage('Conexões salvas neste aparelho.');
    void syncNow(true);
  };

  const handleExportExcel = () => {
    const sheets = excelData({
      now,
      cycleCloseDay,
      salInner: effective.salInner,
      recData: effective.recData,
      irData: effective.irData,
      venData: effective.venData,
      remessas: remessasMerged.list,
      comprovantes,
      anuais
    });
    const bytes = buildXlsx(sheets);
    const blob = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `salro-central-${isoDayOf(now)}.xlsx`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleLogout = () => {
    try { localStorage.removeItem(LS.conta); } catch { /* armazenamento indisponível */ }
    window.location.reload();
  };

  return (
    <div className="min-h-[100dvh] bg-background text-foreground">
      <AuthGate onAuthenticated={setAccountEmail} />

      {/* Desktop macOS/iPadOS Sidebar */}
      <aside className="hidden lg:flex lg:fixed lg:inset-y-0 lg:left-0 lg:w-[248px] lg:flex-col lg:border-r lg:border-border lg:bg-card/85 lg:backdrop-blur-xl z-30">
        <div className="flex items-center gap-3 px-5 h-16 border-b border-border">
          <SalroIsotype className="h-8 w-8 rounded-[9px]" />
          <span className="text-[16px] font-bold tracking-[-0.02em] text-foreground whitespace-nowrap shrink-0">
            Salro <span className="text-[#7C5CD6]">Central</span>
          </span>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1" aria-label="Navegação principal">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={cn(
                  'flex w-full min-h-[52px] items-center gap-3 rounded-xl px-3.5 text-[16px] font-semibold transition-colors cursor-pointer',
                  active
                    ? 'bg-[rgba(124,92,214,0.12)] text-foreground ring-2 ring-[#7C5CD6]'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                )}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-border p-3 space-y-2">
          <button
            type="button"
            onClick={() => setHideValues((v) => !v)}
            className="flex w-full min-h-[52px] items-center justify-between rounded-xl px-3.5 text-[15px] font-semibold text-foreground hover:bg-muted transition-colors cursor-pointer"
          >
            <span>{hideValues ? 'Mostrar valores' : 'Ocultar valores'}</span>
            {hideValues ? <EyeOff className="h-4 w-4 text-primary" /> : <Eye className="h-4 w-4 text-muted-foreground" />}
          </button>
          <button
            type="button"
            onClick={() => setDark((d) => !d)}
            className="flex w-full min-h-[52px] items-center justify-between rounded-xl px-3.5 text-[15px] font-semibold text-foreground hover:bg-muted transition-colors cursor-pointer"
          >
            <span>{dark ? 'Modo claro' : 'Modo escuro'}</span>
            {dark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-muted-foreground" />}
          </button>
        </div>
      </aside>

      {/* Mobile Compact Translucent Top Bar (52px — well within 15% sticky cap) */}
      <header className="sticky top-0 z-30 flex h-[60px] items-center justify-between gap-3 border-b border-border bg-card/85 px-4 backdrop-blur-xl lg:hidden">
        <div className="flex items-center gap-2.5 min-w-0">
          <SalroIsotype className="h-7 w-7 rounded-[8px]" />
          <h1 className="text-[16px] font-bold tracking-[-0.02em] text-foreground truncate whitespace-nowrap">
            Salro <span className="text-[#7C5CD6]">Central</span>
          </h1>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {hasAnyConn && !demo && (
            <button
              type="button"
              onClick={() => void syncNow(true)}
              aria-label="Sincronizar"
              className="inline-flex h-12 w-12 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
            >
              <RefreshCw className={cn('h-[18px] w-[18px]', syncing && 'animate-spin')} />
            </button>
          )}
          <button
            type="button"
            onClick={() => setHideValues((v) => !v)}
            aria-label={hideValues ? 'Mostrar valores' : 'Ocultar valores'}
            className={cn(
              'inline-flex min-h-[48px] items-center gap-1.5 rounded-full px-3.5 text-[14px] font-semibold transition-colors cursor-pointer',
              hideValues
                ? 'bg-accent text-accent-foreground'
                : 'text-foreground hover:bg-muted'
            )}
          >
            {hideValues ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
            <span className="whitespace-nowrap">{hideValues ? 'Mostrar' : 'Ocultar'}</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="lg:pl-[248px]">
        <div className="mx-auto max-w-6xl px-4 py-4 pb-[calc(96px+env(safe-area-inset-bottom))] lg:px-8 lg:py-8 lg:pb-12">
          {tab === 'hoje' && (
            <HojeTab
              todayLabel={todayLabel}
              periodoLabel={periodoAtual.label}
              cycleActive={!!cycleCloseDay}
              demo={demo}
              hasAnySource={hasAnySource}
              syncing={syncing}
              salSummary={salSummary}
              recSummary={recSummary}
              irSummary={irSum}
              venSummary={venSum ? { mes: venSum.mes, empty: !((venSum.totais && venSum.totais.qtd) || (venSum.mes && venSum.mes.qtd) || venSum.qtdTotal) } : null}
              remessasTotal={{ count: remessasMerged.count, totalJpy: remessasMerged.totalJpy, totalBrl: remessasMerged.totalBrl }}
              anuaisProvisao={painel.yen.anuais.provisaoMes}
              anuaisCount={painel.yen.anuais.items.length}
              sobra={painel.yen.month.sobra}
              sobraPct={painel.yen.month.sobraPct}
              sobraLivre={painel.yen.anuais.sobraLivre}
              meta={painel.brl.meta}
              checklist={checklist}
              onOpenSheet={setOpenSheet}
              onGoTab={setTab}
              onToggleDemo={toggleDemo}
              onSync={() => void syncNow(true)}
            />
          )}

          {tab === 'vida' && (
            <VidaTab
              painel={painel}
              salInner={effective.salInner}
              irData={effective.irData}
              venData={effective.venData}
              anuais={anuais}
              saques={saques}
              wiseTransfers={effective.wiseTransfers}
              wiseActivities={effective.wiseActivities}
              cycleCloseDay={cycleCloseDay}
              onAddSaque={addSaque}
              onDeleteSaque={deleteSaque}
              onOpenSheet={setOpenSheet}
            />
          )}

          {tab === 'apps' && (
            <AppsTab
              demo={demo}
              salSummary={salSummary}
              recSummary={recSummary}
              irSummary={irSum}
              venSummary={venSum ? { mes: venSum.mes, empty: !((venSum.totais && venSum.totais.qtd) || (venSum.mes && venSum.mes.qtd) || venSum.qtdTotal) } : null}
              remessasTotal={{ count: remessasMerged.count, totalJpy: remessasMerged.totalJpy, totalBrl: remessasMerged.totalBrl }}
              onOpenSheet={setOpenSheet}
            />
          )}

          {tab === 'mais' && (
            <MaisTab
              checklistPending={checklist.filter((i) => !i.done).length}
              anuaisCount={anuais.length}
              comprovantesCount={comprovantes.length}
              cycleText={cycleText}
              demo={demo}
              dark={dark}
              accountEmail={accountEmail}
              onToggleDemo={toggleDemo}
              onToggleDark={() => setDark((d) => !d)}
              onExportExcel={handleExportExcel}
              onLogout={handleLogout}
              onOpenSheet={setOpenSheet}
            />
          )}

          <SalroFooter
            onGoTab={setTab}
            onOpenConnections={() => setOpenSheet('conexoes')}
          />
        </div>
      </main>

      {/* Mobile Bottom Tab Bar (60px + safe-area) */}
      <nav
        aria-label="Abas"
        className="fixed bottom-0 left-0 right-0 z-30 border-t border-border bg-card/90 backdrop-blur-xl pb-safe lg:hidden"
      >
        <div className="grid grid-cols-4 h-[68px]">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={cn(
                  'relative flex flex-col items-center justify-center gap-1 min-h-[52px] transition-colors cursor-pointer',
                  active ? 'bg-[rgba(124,92,214,0.12)] text-foreground shadow-[inset_0_3px_0_#7C5CD6]' : 'text-muted-foreground'
                )}
              >
                <Icon className={cn('h-6 w-6', active && 'stroke-[2.4] text-[#7C5CD6]')} />
                <span className="text-[12.5px] font-semibold tracking-tight">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Detail & CRUD Bottom Sheets */}
      <AppSheets
        openSheet={openSheet}
        onClose={() => setOpenSheet(null)}
        salSummary={salSummary}
        recSummary={recSummary}
        irSummary={irSum}
        venSummary={venSum ? {
          periodo: venSum.periodo,
          mes: venSum.mes,
          totais: venSum.totais,
          empty: !((venSum.totais && venSum.totais.qtd) || (venSum.mes && venSum.mes.qtd) || venSum.qtdTotal)
        } : null}
        remessasMerged={remessasMerged}
        checklist={checklist}
        anuais={anuais}
        comprovantes={comprovantes}
        cycleCloseDay={cycleCloseDay}
        syncMessage={syncMessage}
        syncing={syncing}
        onAddChecklist={addChecklist}
        onToggleChecklist={toggleChecklist}
        onDeleteChecklist={deleteChecklist}
        onAddRemessa={addRemessa}
        onDeleteRemessa={deleteRemessa}
        onAddAnual={addAnual}
        onDeleteAnual={deleteAnual}
        onAddComprovante={addComprovante}
        onDeleteComprovante={deleteComprovante}
        onSaveCycle={saveCycle}
        onSaveConnections={saveConnections}
        onSyncNow={() => void syncNow(true)}
      />
    </div>
  );
}

export default App;
