import * as React from 'react';
import { Check, ClipboardPaste, Copy, Eye, EyeOff } from 'lucide-react';
import { cn } from '@/lib/utils';

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type = 'text', ...props }, ref) => (
    <input
      ref={ref}
      type={type}
      className={cn(
        'flex min-h-[52px] w-full rounded-xl border border-input bg-background px-4 py-3 text-[16px] text-foreground placeholder:text-muted-foreground/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:border-ring disabled:cursor-not-allowed disabled:opacity-50',
        className
      )}
      {...props}
    />
  )
);
Input.displayName = 'Input';

/* Campo de segredo (chave/token/senha): nasce mascarado (type=password),
   autocomplete desligado e olho rotulado mostrar/ocultar. O valor nunca é
   logado; ao sair do app (visibilitychange) volta a mascarar sozinho. */
export function SecretInput({
  id,
  label,
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const [show, setShow] = React.useState(false);
  React.useEffect(() => {
    const remask = () => {
      if (document.hidden) setShow(false);
    };
    document.addEventListener('visibilitychange', remask);
    return () => document.removeEventListener('visibilitychange', remask);
  }, []);
  return (
    <div className="flex gap-2">
      <Input
        {...props}
        id={id}
        type={show ? 'text' : 'password'}
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        className={cn('flex-1 min-w-0', className)}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-controls={id}
        aria-pressed={show}
        aria-label={`${show ? 'Ocultar' : 'Mostrar'} ${label}`}
        className="inline-flex min-h-[52px] shrink-0 items-center gap-1.5 rounded-xl border border-input bg-background px-3 text-sm font-semibold text-foreground cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {show ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
        <span>{show ? 'Ocultar' : 'Mostrar'}</span>
      </button>
    </div>
  );
}

/* Quadradinhos copiar/colar (v3.3.11, #20): dois botoes pequenos ao lado
   de cada campo — o primeiro copia SO aquele campo, o segundo cola SO
   nele. Icone simples (dois quadradinhos / prancheta), rotulo acessivel
   por campo; segredo avisa tratar como senha. Valor nunca exibido/logado.
   Se o aparelho negar ler a area de transferencia, orienta o manual. */
export function QuadradinhosCopiarColar({
  rotulo,
  valor,
  aoColar,
  aoAvisar,
  secreto = false,
  mensagemColado
}: {
  rotulo: string;
  valor: string;
  aoColar: (texto: string) => void;
  aoAvisar: (mensagem: string) => void;
  secreto?: boolean;
  mensagemColado?: string;
}) {
  const [copiou, setCopiou] = React.useState(false);
  const avisoSenha = secreto ? ' (trate como senha: cole só onde confiar)' : '';
  const classe =
    'inline-flex h-[38px] w-[38px] shrink-0 items-center justify-center self-center rounded-lg border border-input bg-background text-foreground cursor-pointer transition-colors duration-150 active:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
  const copiar = async () => {
    const t = valor.trim();
    if (!t) { aoAvisar(`Nada para copiar: o campo ${rotulo} está vazio.`); return; }
    try {
      await navigator.clipboard.writeText(t);
      setCopiou(true);
      setTimeout(() => setCopiou(false), 2000);
      aoAvisar(secreto
        ? `${rotulo} copiado. Trate como senha: cole só onde confiar.`
        : `${rotulo} copiado.`);
    } catch {
      /* area de transferencia indisponivel: orienta o caminho manual */
      aoAvisar('Não consegui copiar neste aparelho. Toque em Mostrar e copie com cuidado.');
    }
  };
  const colar = async () => {
    let t: string;
    try {
      t = (await navigator.clipboard.readText()).trim();
    } catch {
      /* leitura negada/indisponivel (iOS pede permissao): manual */
      aoAvisar(`O aparelho não deixou ler a área de transferência. Toque e segure no campo ${rotulo} e escolha Colar.`);
      return;
    }
    if (!t) { aoAvisar('A área de transferência está vazia: copie primeiro, depois cole aqui.'); return; }
    aoColar(t);
    aoAvisar(mensagemColado || `Colado no campo ${rotulo}. Toque em Salvar.`);
  };
  return (
    <span className="flex shrink-0 items-center gap-1.5">
      <button type="button" className={classe} onClick={() => void copiar()}
        aria-label={`Copiar ${rotulo}${avisoSenha}`}
        title={`Copiar ${rotulo}${avisoSenha}`}>
        {copiou
          ? <Check className="h-4 w-4" aria-hidden="true" />
          : <Copy className="h-4 w-4" aria-hidden="true" />}
      </button>
      <button type="button" className={classe} onClick={() => void colar()}
        aria-label={`Colar no campo ${rotulo}`}
        title={`Colar no campo ${rotulo}`}>
        <ClipboardPaste className="h-4 w-4" aria-hidden="true" />
      </button>
    </span>
  );
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => (
    <textarea
      ref={ref}
      className={cn(
        'flex min-h-[92px] w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-[15px] leading-relaxed text-foreground placeholder:text-muted-foreground/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:border-ring disabled:cursor-not-allowed disabled:opacity-50',
        className
      )}
      {...props}
    />
  )
);
Textarea.displayName = 'Textarea';

export const Label = React.forwardRef<HTMLLabelElement, React.LabelHTMLAttributes<HTMLLabelElement>>(
  ({ className, ...props }, ref) => (
    <label
      ref={ref}
      className={cn('text-[14.5px] font-semibold text-foreground block mb-2', className)}
      {...props}
    />
  )
);
Label.displayName = 'Label';

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, children, ...props }, ref) => (
    <select
      ref={ref}
      className={cn(
        'flex min-h-[52px] w-full rounded-xl border border-input bg-background px-4 py-3 text-[16px] text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:border-ring',
        className
      )}
      {...props}
    >
      {children}
    </select>
  )
);
Select.displayName = 'Select';
