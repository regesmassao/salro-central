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
 * Deep Navy (#091835), luminous Cream (#FBE5BF) branches/fruits, and Violeta Cósmico (#7C5CD6) crown spark (acento Central).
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
        stroke="#FBE5BF"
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
      <circle cx="20" cy="21" r="3.2" fill="#FBE5BF" />
      <circle cx="44" cy="21" r="3.2" fill="#FBE5BF" />
      <circle cx="17" cy="35" r="2.7" fill="#FBE5BF" />
      <circle cx="47" cy="35" r="2.7" fill="#FBE5BF" />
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
    <footer className="mt-10 rounded-[24px] bg-[#091835] text-[#F7F3EA] border border-[#FBE5BF]/14 px-6 py-7 sm:px-8 sm:py-8">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <SalroIsotype variant="bare" className="h-9 w-9" />
            <div className="leading-tight">
              <p className="text-[17px] font-bold tracking-[-0.02em] text-[#F7F3EA]">
                Salro <span className="text-[#A78BFA]">Central</span>
              </p>
              <p className="text-[13.5px] font-medium text-[#FBE5BF]">
                Valorizando cada momento.
              </p>
            </div>
          </div>
          <p className="max-w-md text-[12.5px] leading-relaxed text-[#F7F3EA]/70">
            A Central reúne os resumos de todos os seus apps Salro em um único lugar, mantendo ¥ e R$ sempre separados. Cada registro continua salvo no seu app de origem.
          </p>
        </div>

        <div className="flex flex-col items-start sm:items-end gap-3">
          <nav aria-label="Atalhos do rodapé" className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] font-medium text-[#FBE5BF]/90">
            <button
              type="button"
              onClick={() => onGoTab('hoje')}
              className="hover:text-white hover:underline underline-offset-4 transition-colors cursor-pointer min-h-[48px]"
            >
              Hoje
            </button>
            <button
              type="button"
              onClick={() => onGoTab('vida')}
              className="hover:text-white hover:underline underline-offset-4 transition-colors cursor-pointer min-h-[48px]"
            >
              Vida
            </button>
            <button
              type="button"
              onClick={() => onGoTab('apps')}
              className="hover:text-white hover:underline underline-offset-4 transition-colors cursor-pointer min-h-[48px]"
            >
              Apps
            </button>
            <button
              type="button"
              onClick={onOpenConnections}
              className="hover:text-white hover:underline underline-offset-4 transition-colors cursor-pointer min-h-[48px]"
            >
              Conexões
            </button>
          </nav>
          <p className="text-[11.5px] text-[#F7F3EA]/55 tabular-nums">
            Salro Central v3.3.10 · Dados locais preservados
          </p>
        </div>
      </div>
    </footer>
  );
}
