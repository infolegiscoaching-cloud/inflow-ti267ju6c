import React, { useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import {
  FileText,
  Download,
  ExternalLink,
  X,
  Maximize2,
  Minimize2,
  AlertCircle,
} from 'lucide-react'
import { formatFileSize } from '@/lib/formatters'

interface PdfPreviewModalProps {
  isOpen: boolean
  onClose: () => void
  url: string
  filename?: string
  fileSize?: number
}

export const PdfPreviewModal: React.FC<PdfPreviewModalProps> = ({
  isOpen,
  onClose,
  url,
  filename = 'documento.pdf',
  fileSize,
}) => {
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [loadError, setLoadError] = useState(false)

  if (!isOpen || !url) return null

  const handleDownload = () => {
    const a = document.createElement('a')
    a.href = url
    a.download = filename || 'documento.pdf'
    a.target = '_blank'
    a.rel = 'noopener noreferrer'
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className={`bg-[#0B0C11] border border-[#D4AF37]/40 text-[#F8FAFC] shadow-2xl p-0 flex flex-col transition-all duration-200 overflow-hidden ${
          isFullscreen
            ? 'w-[98vw] max-w-[98vw] h-[96vh] max-h-[96vh] rounded-xl'
            : 'w-[92vw] max-w-4xl h-[86vh] max-h-[86vh] rounded-2xl'
        }`}
      >
        {/* Header dark com detalhes dourados */}
        <div className="flex items-center justify-between px-4 py-3 bg-[#161922] border-b border-[#D4AF37]/30 shrink-0 select-none">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#D4AF37]/15 text-[#D4AF37] border border-[#D4AF37]/30">
              <FileText className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <DialogTitle className="text-sm font-semibold text-[#F8FAFC] truncate max-w-md">
                {filename}
              </DialogTitle>
              <DialogDescription className="text-[11px] text-[#94A3B8] flex items-center gap-1.5">
                <span className="text-[#D4AF37] font-medium">Visualizador PDF Inflow</span>
                {fileSize ? <span>• {formatFileSize(fileSize)}</span> : null}
              </DialogDescription>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Botão Secundário de Download */}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleDownload}
              className="h-8 px-2.5 text-xs border-white/10 hover:border-[#D4AF37]/40 bg-[#0B0C11] text-[#94A3B8] hover:text-[#D4AF37] hover:bg-[#1B1F2A] transition-colors"
              title="Baixar arquivo PDF"
            >
              <Download className="h-3.5 w-3.5 mr-1.5" />
              <span>Baixar</span>
            </Button>

            {/* Abrir em nova aba caso o usuário deseje */}
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/10 bg-[#0B0C11] text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1B1F2A] transition-colors"
              title="Abrir em nova aba"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </a>

            {/* Alternar tela cheia */}
            <button
              type="button"
              onClick={() => setIsFullscreen(!isFullscreen)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/10 bg-[#0B0C11] text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1B1F2A] transition-colors"
              title={isFullscreen ? 'Reduzir' : 'Expandir tela cheia'}
            >
              {isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </button>

            {/* Fechar modal */}
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#D4AF37]/30 bg-[#D4AF37]/10 text-[#D4AF37] hover:bg-[#D4AF37]/20 transition-colors ml-1"
              title="Fechar visualizador"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Visualizador de PDF embutido */}
        <div className="flex-1 w-full h-full bg-[#1A1D27] relative overflow-hidden flex items-center justify-center">
          {loadError ? (
            <div className="text-center p-8 space-y-3">
              <div className="w-12 h-12 rounded-full bg-rose-500/10 text-rose-400 border border-rose-500/20 flex items-center justify-center mx-auto">
                <AlertCircle className="w-6 h-6" />
              </div>
              <p className="text-sm font-semibold text-[#F8FAFC]">
                Não foi possível carregar a pré-visualização do PDF
              </p>
              <p className="text-xs text-[#94A3B8] max-w-sm">
                O arquivo pode estar protegido contra exibição embutida ou corrompido. Você ainda
                pode baixá-lo ou abrir em nova aba.
              </p>
              <div className="flex justify-center gap-2 pt-2">
                <Button
                  onClick={handleDownload}
                  className="bg-[#D4AF37] hover:bg-[#e0bc45] text-black font-semibold text-xs"
                >
                  <Download className="w-3.5 h-3.5 mr-1.5" />
                  Baixar PDF
                </Button>
              </div>
            </div>
          ) : (
            <object
              data={`${url}#toolbar=1&navpanes=0`}
              type="application/pdf"
              className="w-full h-full border-none"
              onError={() => setLoadError(true)}
            >
              {/* Fallback caso a tag object não suporte */}
              <iframe
                src={`${url}#toolbar=1`}
                className="w-full h-full border-none"
                title={filename}
              >
                <div className="p-6 text-center text-xs text-[#94A3B8]">
                  Seu navegador não suporta visualização inline de PDF.{' '}
                  <button
                    onClick={handleDownload}
                    className="text-[#D4AF37] underline font-medium ml-1"
                  >
                    Clique aqui para baixar.
                  </button>
                </div>
              </iframe>
            </object>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

export default PdfPreviewModal
