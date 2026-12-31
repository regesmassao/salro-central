import * as React from 'react';
import { cn } from '@/lib/utils';

interface SalroIsotypeProps {
  className?: string;
  /** 'badge' shows the Navy rounded square from icon.svg; 'bare' renders only the luminous tree mark */
  variant?: 'badge' | 'bare';
  /** Decorative by default when paired with visible wordmark */
  title?: string;
}

/**
 * Official Salro tree-spark isotype matching /public/icon.svg:
 * Deep Navy (#091835), luminous Cream (#FFFCF5) branches/fruits, and Violeta Cósmico (#7C5CD6) crown spark (acento Central).
 */
export function SalroIsotype({ className, variant = 'badge', title }: SalroIsotypeProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      className={cn('shrink-0', className)}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      {variant === 'badge' && (
        <rect width="64" height="64" rx="14" fill="#091835" />
      )}
      <g
        stroke="#FFFCF5"
        strokeWidth="3.2"
        fill="none"
        strokeLinecap="round"
      >
        <path d="M32 52 V34" />
        <path d="M32 34 C32 26 26 24 20 22" />
        <path d="M32 34 C32 26 38 24 44 22" />
        <path d="M32 40 C28 36 22 35 17 36" />
        <path d="M32 40 C36 36 42 35 47 36" />
      </g>
      <circle cx="20" cy="21" r="3.2" fill="#FFFCF5" />
      <circle cx="44" cy="21" r="3.2" fill="#FFFCF5" />
      <circle cx="17" cy="35" r="2.7" fill="#FFFCF5" />
      <circle cx="47" cy="35" r="2.7" fill="#FFFCF5" />
      <path
        d="M32 8 l1.9 4.3 L38.2 14.2 l-4.3 1.9 L32 20.4 l-1.9 -4.3 L25.8 14.2 l4.3 -1.9 Z"
        fill="#7C5CD6"
      />
    </svg>
  );
}

export function SalroSpark({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      className={cn('shrink-0', className)}
      aria-hidden="true"
    >
      <path
        d="M12 2 l2.1 6.2 L20.3 10.3 l-6.2 2.1 L12 18.6 l-2.1 -6.2 L3.7 10.3 l6.2 -2.1 Z"
        fill="currentColor"
      />
    </svg>
  );
}

interface SalroFooterProps {
  onGoTab: (tab: 'hoje' | 'vida' | 'apps' | 'mais') => void;
  onOpenConnections: () => void;
}

export function SalroFooter({ onGoTab, onOpenConnections }: SalroFooterProps) {
  return (
    <footer className="mt-10 rounded-[24px] bg-[#091835] text-[#FFFCF5] border border-[#FFFCF5]/14 px-6 py-8 sm:px-8 text-center">
      <div className="flex flex-col items-center gap-3">
        {/* Isotipo oficial Salro sozinho e centrado, padrão do Manual —
            mesmo asset salro-mark-light.png; emitido no build a partir de
            icones/isotipo-rodape-v3315.b64 (sha256 conferido). */}
        <img
          src="/salro-central/salro-mark-light.png?v=3.3.16"
          alt="Salro"
          className="h-14 w-auto select-none object-contain"
          draggable={false}
        />
        <span aria-hidden="true" className="block h-[3px] w-10 rounded-full bg-[#7C5CD6]" />
        <p className="text-[15px] font-semibold tracking-tight text-[#FFFCF5]">
          Valorizando cada momento.
        </p>
        <p className="max-w-md text-[13px] leading-relaxed text-[#FFFCF5]/75">
          A Central reúne os resumos de todos os seus apps Salro em um único lugar, mantendo ¥ e R$ sempre separados. Cada registro continua salvo no seu app de origem.
        </p>
        <nav aria-label="Atalhos do rodapé" className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-sm font-medium text-[#FFFCF5]/90">
          <button
            type="button"
            onClick={() => onGoTab('hoje')}
            className="hover:text-white hover:underline underline-offset-4 transition-colors cursor-pointer min-h-[48px] px-1"
          >
            Hoje
          </button>
          <button
            type="button"
            onClick={() => onGoTab('vida')}
            className="hover:text-white hover:underline underline-offset-4 transition-colors cursor-pointer min-h-[48px] px-1"
          >
            Vida
          </button>
          <button
            type="button"
            onClick={() => onGoTab('apps')}
            className="hover:text-white hover:underline underline-offset-4 transition-colors cursor-pointer min-h-[48px] px-1"
          >
            Apps
          </button>
          <button
            type="button"
            onClick={onOpenConnections}
            className="hover:text-white hover:underline underline-offset-4 transition-colors cursor-pointer min-h-[48px] px-1"
          >
            Conexões
          </button>
        </nav>
        <p className="text-sm text-[#FFFCF5]/85 tabular-nums">
          Salro Central v3.3.16 · Dados locais preservados
        </p>
        <a
          href="https://salro.com.br/faq/"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[44px] items-center rounded-lg px-3 text-sm font-semibold text-[#FFFCF5] underline underline-offset-4 hover:bg-white/10 active:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C5CD6]"
        >
          Ajuda · dúvidas frequentes
        </a>
      </div>
    </footer>
  );
}
