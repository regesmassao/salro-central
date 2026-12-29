# Salro Central

Mobile-first Apple-inspired React application for Salro Central, built with TypeScript, Vite, Tailwind CSS v4, shadcn-style UI components, and Lucide icons.

## Stack

- **React 19 + TypeScript + Vite**
- **Tailwind CSS v4** with light (Apple iOS) and dark (Salro Navy) semantic tokens
- **shadcn-style primitives** (`src/components/ui/`)
- **Lucide icons** (`lucide-react`)

## Features preserved

- Strict separation of **¥ (JPY)** and **R$ (BRL)** — never summed or auto-converted
- Cycle management (calendar or linked start/close day, including 16 → 15 migration)
- **Hoje**, **Vida** (12-month bar chart, Yucho per-person estimate, wealth level meter), **Apps**, and **Mais** views with bottom tab bar on mobile and sidebar on desktop
- Interactive bottom sheets for Salário JP, Recibos JP, Meu IR, Salro Vendas, Remessas (Wise + manual dedup), Checklist Japão, Anuais previstas (ESTIMATIVA), Comprovantes BR parser, Conexões/Pontes (+ Salro Link), Ciclo do mês, and Manual
- Privacy eye toggle (`salro-valores-ocultos`) that blurs only numbers and charts — never email/password fields
- Zero-dependency `.xlsx` export with separate sheets per currency
- Existing `localStorage` keys and Salro account auth gate (`AuthGate`) preserved
