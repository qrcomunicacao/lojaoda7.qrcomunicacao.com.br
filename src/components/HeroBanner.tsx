import React from 'react';
import { Truck, CheckCircle2, Sparkles, FileText, ArrowRight } from 'lucide-react';
import { STORE_INFO } from '../data/categories';

interface HeroBannerProps {
  onOpenPdf: () => void;
  onExploreClick: () => void;
}

export const HeroBanner: React.FC<HeroBannerProps> = ({ onOpenPdf, onExploreClick }) => {
  return (
    <div className="relative overflow-hidden bg-gradient-to-br from-emerald-800 via-teal-800 to-slate-900 text-white py-12 md:py-16 px-4 sm:px-6 lg:px-8 border-b border-emerald-950">
      {/* Subtle background ambient circles matching the PDF teal design */}
      <div className="absolute top-0 right-0 -mr-20 -mt-20 w-96 h-96 rounded-full bg-emerald-500/10 pointer-events-none blur-2xl" />
      <div className="absolute bottom-0 left-1/3 -mb-24 w-80 h-80 rounded-full bg-teal-400/10 pointer-events-none blur-3xl" />

      <div className="max-w-7xl mx-auto relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Main Copy */}
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-amber-400/20 border border-amber-300/30 rounded-lg text-amber-300 text-xs font-semibold tracking-wide uppercase">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>ARARAQUARA E REGIÃO</span>
            </div>

            <h1 className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight text-white leading-tight">
              A LOJA VAI ATÉ O SEU CONDOMÍNIO.
            </h1>

            <p className="text-base sm:text-lg text-emerald-100/90 leading-relaxed max-w-2xl">
              Produtos de limpeza de alta performance, lavanderia profissional, mops e utilidades com a comodidade de entrega semanal direto no seu endereço.
            </p>

            {/* Value Props Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              <div className="bg-white/10 backdrop-blur-xs rounded-xl p-3.5 border border-white/10 flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-amber-400 text-slate-900 flex items-center justify-center font-bold text-sm shrink-0">
                  1
                </div>
                <div>
                  <h4 className="text-xs font-bold text-white uppercase tracking-wider">Escolha</h4>
                  <p className="text-[12px] text-emerald-200/85 leading-snug mt-0.5">Selecione os produtos, tamanhos e aromas</p>
                </div>
              </div>

              <div className="bg-white/10 backdrop-blur-xs rounded-xl p-3.5 border border-white/10 flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-teal-400 text-slate-900 flex items-center justify-center font-bold text-sm shrink-0">
                  2
                </div>
                <div>
                  <h4 className="text-xs font-bold text-white uppercase tracking-wider">Confirme</h4>
                  <p className="text-[12px] text-emerald-200/85 leading-snug mt-0.5">Envie seu pedido. Vamos separar seus produtos</p>
                </div>
              </div>

              <div className="bg-white/10 backdrop-blur-xs rounded-xl p-3.5 border border-white/10 flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-emerald-400 text-slate-900 flex items-center justify-center font-bold text-sm shrink-0">
                  3
                </div>
                <div>
                  <h4 className="text-xs font-bold text-white uppercase tracking-wider">Receba</h4>
                  <p className="text-[12px] text-emerald-200/85 leading-snug mt-0.5">Frete único de R$ 10 e receba no conforto da sua casa</p>
                </div>
              </div>
            </div>

            {/* CTAs */}
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                onClick={onExploreClick}
                className="px-6 py-3 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold rounded-xl shadow-lg hover:shadow-xl transition-all flex items-center gap-2 group cursor-pointer text-sm"
              >
                <span>Montar Pedido Agora</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </button>

              <button
                onClick={onOpenPdf}
                className="px-5 py-3 bg-white/15 hover:bg-white/25 text-white font-medium rounded-xl border border-white/20 transition-all flex items-center gap-2 text-sm cursor-pointer"
              >
                <FileText className="w-4 h-4 text-emerald-300" />
                <span>Ver Catálogo em PDF</span>
              </button>

              <a
                href={`https://wa.me/${STORE_INFO.whatsappRaw}?text=${encodeURIComponent('Olá! Gostaria de consultar dias de entrega e produtos para o meu condomínio em Araraquara.')}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2.5 text-sm sm:text-base font-semibold text-white bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 transition-all py-3 px-5 rounded-xl shadow-sm"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                  className="w-5 h-5 text-[#25D366] shrink-0"
                >
                  <path d="M12.031 2c-5.516 0-9.969 4.453-9.969 9.969 0 1.766.469 3.484 1.344 5l-1.406 5.156 5.281-1.375c1.469.797 3.109 1.219 4.75 1.219 5.516 0 9.969-4.453 9.969-9.969S17.547 2 12.031 2zm5.813 14.125c-.25.703-1.438 1.344-2 1.438-.516.078-1.188.109-1.922-.125-.453-.141-1.031-.328-1.766-.656-3.078-1.328-5.078-4.453-5.234-4.656-.156-.203-1.25-1.656-1.25-3.156s.797-2.234 1.078-2.547c.281-.313.609-.391.813-.391.203 0 .406.016.578.016.188 0 .438-.078.688.516.25.609.859 2.094.938 2.25.078.156.125.344.031.547-.109.203-.156.344-.313.516-.156.188-.328.406-.469.547-.156.156-.313.328-.141.641.188.313.813 1.344 1.75 2.172 1.203 1.078 2.219 1.406 2.531 1.563.313.156.5.125.688-.078.188-.219.797-.922 1.016-1.234.203-.313.422-.266.703-.156.281.109 1.797.844 2.109 1s.516.234.594.359c.078.125.078.734-.172 1.438z" />
                </svg>
                <span>Ficou com dúvida? Fale Conosco pelo WhatsApp.</span>
              </a>
            </div>
          </div>

          {/* Right Showcase Card */}
          <div className="lg:col-span-5 space-y-3">
            <div className="bg-white rounded-2xl p-6 sm:p-8 text-slate-800 shadow-2xl border border-slate-100 relative">
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <Truck className="w-5 h-5 text-emerald-700" />
                  <span className="text-sm font-bold uppercase tracking-wider text-slate-900">
                    Como funciona a entrega
                  </span>
                </div>
              </div>

              <div className="space-y-5 pt-6 text-base">
                <div className="flex items-start gap-3.5">
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-slate-900 text-base">Frete Fixo por R$ 10,00:</span>
                    <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                      Entrega semanal no seu condomínio com taxa fixa de R$ 10,00 para facilitar sua rotina.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3.5">
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-slate-900 text-base">Embalagens econômicas:</span>
                    <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                      Galões de 2L e 5L de linha profissional, sabão querosene, desinfetantes e limpadores de porcelanato.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3.5">
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-slate-900 text-base">Pagamento facilitado:</span>
                    <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                      Pague no Pix ou no cartão direto na entrega com a maquininha sem complicações.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
