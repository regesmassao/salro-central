import * as React from 'react';
import { Mail, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input, Label, SecretInput } from '@/components/ui/input';
import { SalroIsotype } from '@/components/SalroLogo';
import { LS, getSavedAccount, hasExistingUserData, store } from '@/lib/storage';

const API = 'https://salro-auth.salro.workers.dev';
const PRODUTO = 'central';
const NOME = 'Central';

export function AuthGate({
  onAuthenticated
}: {
  onAuthenticated: (email: string | null) => void;
}) {
  const [status, setStatus] = React.useState<'checking' | 'open' | 'locked'>('checking');
  const [showBanner, setShowBanner] = React.useState(false);
  const [motivo, setMotivo] = React.useState('');
  const [msg, setMsg] = React.useState('');
  const [emailLink, setEmailLink] = React.useState(() => getSavedAccount()?.email || '');
  const [email, setEmail] = React.useState(() => getSavedAccount()?.email || '');
  const [senha, setSenha] = React.useState('');
  const [codigo, setCodigo] = React.useState('');
  const [senhaNova, setSenhaNova] = React.useState('');
  const [showReset, setShowReset] = React.useState(false);
  const openedAt = React.useRef(Date.now());

  /* Login só na primeira vez (2026-12-31): a sessão fica neste aparelho
     (localStorage, token revogável no servidor — nunca a senha) e os
     produtos já liberados ficam lembrados para abrir sem internet ou
     com erro transitório do servidor. 401 = sessão revogada/vencida:
     apaga só o token, mantém e-mail e liberados para entrar de novo. */
  const pedirPersistencia = () => {
    try { void navigator.storage?.persist?.(); } catch { /* opcional */ }
  };
  const saveAccount = (em: string, token: string) => {
    const atual = getSavedAccount();
    const liberados = atual && atual.email === em && Array.isArray(atual.liberados) ? atual.liberados : [];
    store.set(LS.conta, { email: em, token, liberados });
    pedirPersistencia();
    onAuthenticated(em);
  };
  const limparToken = () => {
    const atual = getSavedAccount();
    if (atual) store.set(LS.conta, { email: atual.email, liberados: atual.liberados || [] });
  };

  const confirmar = React.useCallback(async (token: string) => {
    let r: Response;
    try {
      r = await fetch(`${API}/conta/eu`, { headers: { Authorization: `Bearer ${token}` } });
    } catch {
      return { ok: false, tipo: 'rede' as const, motivo: 'Sem internet para conferir sua conta.' };
    }
    const d = await r.json().catch(() => ({}));
    if (r.status === 401) return { ok: false, tipo: 'sessao' as const, motivo: 'Sua sessão venceu. Entre de novo.' };
    if (r.status !== 200) return { ok: false, tipo: 'rede' as const, motivo: 'Não deu para conferir agora. Tente de novo.' };
    const liberados: string[] = Array.isArray(d.liberados) ? d.liberados : [];
    store.set(LS.conta, { email: d.email, token: d.tokenNovo || token, liberados });
    pedirPersistencia();
    if (liberados.includes(PRODUTO)) {
      return { ok: true, tipo: 'ok' as const, email: String(d.email || '') };
    }
    return {
      ok: false,
      tipo: 'sem-acesso' as const,
      motivo: `Esta conta ainda não tem o ${NOME} liberado. Entre com o e-mail da compra.`
    };
  }, []);

  const post = async (rota: string, body: Record<string, unknown>) => {
    const r = await fetch(`${API}${rota}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const d = await r.json();
    return { status: r.status, d };
  };

  React.useEffect(() => {
    const existente = hasExistingUserData();
    const conta = getSavedAccount();
    const hashMatch = /[#&]acesso=([A-Za-z0-9_-]{20,128})/.exec(window.location.hash || '');

    const run = async () => {
      if (hashMatch) {
        try {
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
        } catch {
          /* histórico indisponível: segue normalmente */
        }
        try {
          const x = await post('/conta/link-magico', { token: hashMatch[1] });
          if (x.status === 200 && x.d?.token) {
            saveAccount(x.d.email, x.d.token);
            const res = await confirmar(x.d.token);
            if (res.ok) { setStatus('open'); return; }
            if (existente) { setStatus('open'); setShowBanner(true); return; }
            setMotivo(res.motivo || '');
            setStatus('locked');
            return;
          }
          if (existente) { setStatus('open'); setShowBanner(true); return; }
          setMotivo(x.d?.erro || 'Este link já foi usado ou venceu.');
          setStatus('locked');
        } catch {
          if (existente) { setStatus('open'); return; }
          setMotivo('Sem internet para conferir sua conta.');
          setStatus('locked');
        }
        return;
      }

      // Dados locais do casal são sagrados: quem já tem dados entra direto!
      if (existente && !conta) {
        setStatus('open');
        try {
          if (!sessionStorage.getItem(`salro-aviso-conta-${PRODUTO}`)) setShowBanner(true);
        } catch {
          /* sessionStorage indisponível */
        }
        return;
      }

      if (!conta && !existente) {
        setStatus('locked');
        return;
      }

      const res = await confirmar(conta!.token);
      if (res.ok) {
        onAuthenticated(res.email || conta!.email);
        setStatus('open');
      } else if (res.tipo === 'rede' && Array.isArray(conta!.liberados) && conta!.liberados.includes(PRODUTO)) {
        /* Sessão já validada antes: sem internet/erro transitório não
           pede login de novo. O servidor reconfere na próxima abertura
           com internet (reembolso/revogação valem lá). */
        onAuthenticated(conta!.email);
        setStatus('open');
      } else if (existente) {
        if (res.tipo === 'sessao') limparToken();
        setStatus('open');
        setShowBanner(true);
      } else {
        if (res.tipo === 'sessao') limparToken();
        setMotivo(res.motivo || '');
        setStatus('locked');
      }
    };

    void run();
  }, [confirmar]);

  const handleRequestLink = async () => {
    const clean = emailLink.trim().toLowerCase();
    if (!clean || !clean.includes('@')) {
      setMsg('Digite seu e-mail da compra.');
      return;
    }
    setMsg('Enviando link…');
    try {
      const x = await post('/conta/link-magico/pedir', { email: clean, tempoMs: Date.now() - openedAt.current });
      setMsg(x.d?.aviso || 'Se este e-mail tiver conta, o link chegou nele.');
    } catch {
      setMsg('Sem internet agora. Tente novamente.');
    }
  };

  const handleLogin = async () => {
    setMsg('Entrando…');
    try {
      const x = await post('/conta/entrar', { email: email.trim().toLowerCase(), senha, tempoMs: Date.now() - openedAt.current });
      if (x.status !== 200) { setMsg(x.d?.erro || 'Confira e tente de novo.'); return; }
      saveAccount(x.d.email, x.d.token);
      const res = await confirmar(x.d.token);
      if (res.ok) setStatus('open');
      else setMsg(res.motivo || 'Sem acesso liberado.');
    } catch {
      setMsg('Sem internet agora. Tente novamente.');
    }
  };

  const handleSignup = async () => {
    setMsg('Criando conta…');
    try {
      const x = await post('/conta/criar', { email: email.trim().toLowerCase(), senha, tempoMs: Date.now() - openedAt.current });
      if (x.status !== 201) { setMsg(x.d?.erro || 'Confira e tente de novo.'); return; }
      saveAccount(x.d.email, x.d.token);
      const res = await confirmar(x.d.token);
      if (res.ok) setStatus('open');
      else setMsg(res.motivo || 'Conta criada. Compre com este e-mail para liberar.');
    } catch {
      setMsg('Sem internet agora. Tente novamente.');
    }
  };

  const handleForgot = async () => {
    if (!email.trim()) { setMsg('Digite seu e-mail primeiro.'); return; }
    try {
      const x = await post('/senha/esqueci', { email: email.trim().toLowerCase(), tempoMs: Date.now() - openedAt.current });
      setShowReset(true);
      setMsg(x.d?.aviso || 'Se este e-mail tiver conta, o código chegou nele.');
    } catch {
      setMsg('Sem internet agora.');
    }
  };

  const handleReset = async () => {
    try {
      const x = await post('/senha/redefinir', {
        email: email.trim().toLowerCase(),
        codigo: codigo.trim(),
        senha: senhaNova,
        tempoMs: Date.now() - openedAt.current
      });
      if (x.status !== 200) { setMsg(x.d?.erro || 'Código não confere.'); return; }
      saveAccount(x.d.email, x.d.token);
      const res = await confirmar(x.d.token);
      if (res.ok) setStatus('open');
      else setMsg(res.motivo || '');
    } catch {
      setMsg('Sem internet agora.');
    }
  };

  const handleExploreDemo = () => {
    store.setRaw(LS.demo, '1');
    setStatus('open');
    window.dispatchEvent(new Event('salro-demo-enabled'));
  };

  if (status === 'checking') return null;

  if (status === 'open') {
    if (!showBanner) return null;
    return (
      <div className="fixed left-3 right-3 bottom-[calc(76px+env(safe-area-inset-bottom))] lg:bottom-5 lg:left-auto lg:right-5 lg:max-w-sm z-40 rounded-2xl bg-card border border-border p-3.5 shadow-lg flex items-center gap-3">
        <p className="text-[12.5px] leading-snug text-foreground flex-1">
          Você já usa a Central neste aparelho. Conecte sua conta Salro quando quiser.
        </p>
        <Button size="sm" onClick={() => { setShowBanner(false); setStatus('locked'); }}>
          Entrar
        </Button>
        <button
          type="button"
          aria-label="Fechar aviso"
          onClick={() => {
            setShowBanner(false);
            try { sessionStorage.setItem(`salro-aviso-conta-${PRODUTO}`, '1'); } catch { /* opcional */ }
          }}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto bg-background/95 backdrop-blur-md p-4">
      <Card className="w-full max-w-[420px] my-auto shadow-xl">
        <CardContent className="p-6 space-y-5">
          <div className="space-y-2">
            <div className="flex items-center gap-3 mb-1">
              <SalroIsotype className="h-11 w-11 rounded-[12px]" />
              <div>
                <p className="text-[12px] font-semibold text-[#CD9264]">Conta Salro</p>
                <p className="text-[12.5px] text-muted-foreground">Valorizando cada momento.</p>
              </div>
            </div>
            <h2 className="text-[26px] font-bold tracking-[-0.025em] text-foreground">
              Salro <span className="text-[#CD9264]">Central</span>
            </h2>
            <p className="text-[14px] text-muted-foreground leading-relaxed">
              R$ 67,40 · liberado no e-mail da compra. Seus dados neste aparelho nunca são apagados.
            </p>
          </div>

          {motivo && (
            <p className="rounded-xl bg-accent px-3.5 py-2.5 text-[13px] text-accent-foreground">
              {motivo}
            </p>
          )}

          {/* 1. Magic link */}
          <div className="rounded-2xl border border-border p-4 space-y-2.5">
            <p className="text-[14px] font-semibold text-foreground flex items-center gap-2">
              <Mail className="h-4 w-4 text-primary" /> 1. Entrar sem senha
            </p>
            <Input
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="seu@email.com"
              value={emailLink}
              onChange={(e) => setEmailLink(e.target.value)}
            />
            <Button onClick={handleRequestLink} className="w-full">
              Receber link no e-mail
            </Button>
          </div>

          {/* 2. Password */}
          <div className="space-y-2.5">
            <p className="text-[14px] font-semibold text-foreground">2. Entrar com senha</p>
            <div>
              <Label htmlFor="authEmail">E-mail</Label>
              <Input
                id="authEmail"
                type="email"
                inputMode="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="authPass">Senha</Label>
              <SecretInput
                id="authPass"
                label="senha"
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
              />
            </div>
            {msg && <p className="text-[13px] font-medium text-primary" role="status">{msg}</p>}
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <Button onClick={handleLogin}>Entrar</Button>
              <Button variant="secondary" onClick={handleSignup}>Criar conta</Button>
            </div>
            <button
              type="button"
              onClick={handleForgot}
              className="w-full py-2 text-[13px] font-medium text-primary hover:underline cursor-pointer"
            >
              Esqueci minha senha
            </button>
            {showReset && (
              <div className="rounded-xl border border-border p-3 space-y-2">
                <Input placeholder="Código de 6 números" inputMode="numeric" autoComplete="off" aria-label="Código de 6 números" value={codigo} onChange={(e) => setCodigo(e.target.value)} />
                <div>
                  <Label htmlFor="authPassNova">Senha nova</Label>
                  <SecretInput id="authPassNova" label="senha nova" placeholder="Senha nova" value={senhaNova} onChange={(e) => setSenhaNova(e.target.value)} />
                </div>
                <Button size="sm" onClick={handleReset} className="w-full">Salvar senha nova</Button>
              </div>
            )}
          </div>

          <div className="space-y-2 border-t border-border pt-4">
            <a href="https://salro.com.br/central/" target="_blank" rel="noopener noreferrer" className="block">
              <Button variant="outline" className="w-full">Comprar a Central</Button>
            </a>
            <Button variant="ghost" onClick={handleExploreDemo} className="w-full text-muted-foreground">
              Explorar modo demonstração
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
