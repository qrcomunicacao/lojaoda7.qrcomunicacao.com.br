import React from 'react';
import { X, Download, ExternalLink, FileText } from 'lucide-react';
import { STORE_INFO } from '../data/categories';

interface PdfViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialPage?: number;
}

export const PdfViewerModal: React.FC<PdfViewerModalProps> = ({
  isOpen,
  onClose,
  initialPage = 1,
}) => {
  if (!isOpen) return null;

  const pdfUrlWithPage = `${STORE_INFO.pdfPath}#page=${initialPage}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/80 backdrop-blur-xs animate-in fade-in duration-200">
      <div 
        className="bg-white rounded-2xl w-full max-w-5xl h-[92vh] flex flex-col overflow-hidden shadow-2xl border border-slate-700"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <FileText className="w-5 h-5 text-amber-400" />
            <div>
              <h3 className="text-sm font-bold text-white brand-font leading-none">
                Catálogo Original • Lojão da 7 (PDF)
              </h3>
              <span className="text-[11px] text-slate-400">
                Versão para revisão • Região de Araraquara/SP
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <a
              href={STORE_INFO.pdfPath}
              download="catalogo-lojao-da-7.pdf"
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white text-xs font-medium rounded-lg transition-colors"
              title="Baixar arquivo PDF"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Baixar PDF</span>
            </a>

            <a
              href={STORE_INFO.pdfPath}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white text-xs font-medium rounded-lg transition-colors"
              title="Abrir em nova aba"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Nova Aba</span>
            </a>

            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors ml-2"
              title="Fechar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* PDF Frame */}
        <div className="flex-1 bg-slate-100 relative">
          <iframe
            src={pdfUrlWithPage}
            title="Catálogo Original Lojão da 7"
            className="w-full h-full border-0"
          />
        </div>

        {/* Footer info */}
        <div className="px-6 py-2.5 bg-slate-50 border-t border-slate-200 text-xs text-slate-500 flex items-center justify-between">
          <span>Dica: Você pode consultar as imagens originais das embalagens no PDF acima.</span>
          <button
            onClick={onClose}
            className="font-semibold text-emerald-700 hover:text-emerald-900"
          >
            Voltar para o Catálogo Interativo
          </button>
        </div>
      </div>
    </div>
  );
};
