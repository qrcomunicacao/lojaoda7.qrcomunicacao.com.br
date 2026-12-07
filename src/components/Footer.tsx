import React from 'react';
import { Phone, MapPin, Truck, FileText, Database } from 'lucide-react';
import { STORE_INFO, CATEGORIES } from '../data/categories';
import type { CategoryInfo } from '../types/catalog';

interface FooterProps {
  categories?: CategoryInfo[];
  onOpenPdf: () => void;
  onSelectCategory: (id: string | null) => void;
  onOpenAdmin: () => void;
}

export const Footer: React.FC<FooterProps> = ({
  categories = CATEGORIES,
  onOpenPdf,
  onSelectCategory,
  onOpenAdmin,
}) => {
  const splitIdx = Math.ceil(categories.length / 2);
  const firstCol = categories.slice(0, splitIdx);
  const secondCol = categories.slice(splitIdx);
  return (
    <footer className="bg-slate-900 text-slate-300 border-t border-slate-800 pt-12 pb-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-10">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
          {/* Brand Info */}
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <img
                src="/assets/aistudio/logo-lojao-da-7_f84b5433.jpg"
                alt="Logo Lojão da 7"
                className="w-9 h-9 rounded-lg object-cover shrink-0"
              />
              <span className="text-lg font-bold text-white brand-font tracking-tight">
                LOJÃO DA 7
              </span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              A loja vai até o seu condomínio. Linha completa de limpeza, lavanderia, mops e cuidados para facilitar a sua rotina sem sair de casa.
            </p>
            <div className="space-y-1.5 text-xs text-slate-400">
              <div className="flex items-center gap-2">
                <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Atendimento: Região de {STORE_INFO.region}</span>
              </div>
              <div className="flex items-center gap-2">
                <Truck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>{STORE_INFO.deliveryFrequency}</span>
              </div>
            </div>
          </div>

          {/* Quick Categories */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-3">
              Categorias do Catálogo
            </h4>
            <ul className="space-y-1.5 text-xs text-slate-400">
              {firstCol.map((cat) => (
                <li key={cat.id}>
                  <button
                    onClick={() => onSelectCategory(cat.id)}
                    className="hover:text-emerald-400 transition-colors cursor-pointer"
                  >
                    {cat.name} ({cat.pageRange})
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-3">
              Mais Seções
            </h4>
            <ul className="space-y-1.5 text-xs text-slate-400">
              {secondCol.map((cat) => (
                <li key={cat.id}>
                  <button
                    onClick={() => onSelectCategory(cat.id)}
                    className="hover:text-emerald-400 transition-colors cursor-pointer"
                  >
                    {cat.name} ({cat.pageRange})
                  </button>
                </li>
              ))}
              <li>
                <button
                  onClick={onOpenPdf}
                  className="flex items-center gap-1.5 text-amber-300 hover:text-amber-200 transition-colors pt-1 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Baixar Catálogo PDF (Original)</span>
                </button>
              </li>
            </ul>
          </div>

          {/* WhatsApp Direct Contact */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-white">
              Central WhatsApp
            </h4>
            <p className="text-xs text-slate-400 leading-relaxed">
              Tire dúvidas sobre prazos de entrega, disponibilidade de produtos e encomendas especiais.
            </p>
            <a
              href={`https://wa.me/${STORE_INFO.whatsappRaw}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl transition-all shadow-md"
            >
              <Phone className="w-4 h-4" />
              <span>Chamar no WhatsApp: {STORE_INFO.whatsappDisplay}</span>
            </a>
          </div>
        </div>

        {/* Disclaimer & Copyright */}
        <div className="pt-8 border-t border-slate-800 text-xs text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3">
            <p>
              © {new Date().getFullYear()} Lojão da 7 • Araraquara/SP. Todos os direitos reservados.
            </p>
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-800/80 hover:bg-slate-800 text-slate-300 hover:text-emerald-300 border border-slate-700/80 transition-colors cursor-pointer text-[11px]"
            >
              <Database className="w-3 h-3 text-emerald-400" />
              <span>Painel Admin</span>
            </button>
          </div>
          <p className="text-[11px] text-slate-500 text-center sm:text-right">
            Consulte pelo WhatsApp a disponibilidade dos produtos e a programação semanal do seu condomínio.
          </p>
        </div>
      </div>
    </footer>
  );
};
