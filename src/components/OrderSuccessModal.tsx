import React from 'react';
import { CheckCircle2, MessageCircle, Copy, Check, ArrowRight } from 'lucide-react';
import { STORE_INFO } from '../data/categories';
import { formatCurrency } from '../utils/whatsapp';

interface OrderSuccessModalProps {
  isOpen: boolean;
  onClose: () => void;
  orderTotal: number;
  itemCount: number;
  onReopenWhatsApp: () => void;
  onCopySummary: () => void;
  copied: boolean;
}

export const OrderSuccessModal: React.FC<OrderSuccessModalProps> = ({
  isOpen,
  onClose,
  orderTotal,
  itemCount,
  onReopenWhatsApp,
  onCopySummary,
  copied,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-200">
      <div 
        className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl border border-slate-200 p-6 text-center space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto shadow-inner">
          <CheckCircle2 className="w-10 h-10" />
        </div>

        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-md">
            Pedido Encaminhado
          </span>
          <h2 className="text-xl font-bold text-slate-900 mt-2">
            Mensagem Gerada com Sucesso!
          </h2>
          <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
            Seu pedido de <strong>{itemCount} itens</strong> no total de <strong>{formatCurrency(orderTotal)}</strong> foi preparado para o WhatsApp do Lojão da 7.
          </p>
        </div>

        <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 text-xs text-left space-y-2">
          <div className="flex justify-between text-slate-600">
            <span>Destinatário:</span>
            <strong className="text-slate-900">Lojão da 7 ({STORE_INFO.whatsappDisplay})</strong>
          </div>
          <div className="flex justify-between text-slate-600">
            <span>Região atendida:</span>
            <strong className="text-slate-900">{STORE_INFO.region}</strong>
          </div>
          <div className="flex justify-between text-slate-600">
            <span>Programação:</span>
            <strong className="text-emerald-700">Entrega semanal no condomínio</strong>
          </div>
        </div>

        <div className="space-y-2 pt-1">
          <button
            onClick={onReopenWhatsApp}
            className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Reabrir WhatsApp da Loja</span>
          </button>

          <button
            onClick={onCopySummary}
            className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl border border-slate-200 transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'Mensagem copiada!' : 'Copiar resumo da mensagem'}</span>
          </button>
        </div>

        <button
          onClick={onClose}
          className="text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors inline-flex items-center gap-1 cursor-pointer pt-2"
        >
          <span>Continuar navegando no catálogo</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
