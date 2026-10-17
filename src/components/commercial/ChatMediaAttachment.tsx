import React, { useState, useRef, useEffect } from 'react'
import {
  Play,
  Pause,
  Volume2,
  FileText,
  Download,
  ExternalLink,
  FileCode,
  FileSpreadsheet,
  FileArchive,
  Image as ImageIcon,
  AlertCircle,
  Eye,
} from 'lucide-react'
import { formatFileSize, getPocketBaseFileUrl } from '@/lib/formatters'
import { MessageMediaType } from '@/types'
import { PdfPreviewModal } from '@/components/commercial/PdfPreviewModal'

interface ChatMediaAttachmentProps {
  mediaType?: MessageMediaType | string
  mediaFile?: string
  mediaFilename?: string
  mediaMime?: string
  mediaSize?: number
  mediaUrl?: string
  record: { id: string; collectionId?: string; collectionName?: string }
  isOutbound?: boolean
}

export const ChatMediaAttachment: React.FC<ChatMediaAttachmentProps> = ({
  mediaType,
  mediaFile,
  mediaFilename,
  mediaMime,
  mediaSize,
  mediaUrl,
  record,
  isOutbound = false,
}) => {
  const [isPdfModalOpen, setIsPdfModalOpen] = useState(false)
  const [imgLoadError, setImgLoadError] = useState(false)

  // Obter a URL real para tocar, visualizar ou baixar
  const fileUrl = mediaFile ? getPocketBaseFileUrl(record, mediaFile) : mediaUrl || ''

  // Detecção de link expirado do WhatsApp (.enc ou mmg.whatsapp.net sem arquivo permanente baixado no PB)
  const isExpired =
    Boolean(
      (!mediaFile || mediaFile === '') &&
      (fileUrl.includes('.enc') || fileUrl.includes('mmg.whatsapp.net')),
    ) || imgLoadError

  const filename = mediaFilename || (mediaType === 'audio' ? 'Mensagem de voz.ogg' : 'Arquivo')
  const mime = mediaMime || ''

  // Renderizador do balão âmbar para mídia expirada
  const renderExpiredBadge = () => (
    <div className="my-1.5 flex items-center gap-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs text-amber-300 max-w-[280px]">
      <AlertCircle className="h-4 w-4 shrink-0 text-amber-400" />
      <div className="min-w-0">
        <p className="font-semibold text-amber-200">Mídia expirada no WhatsApp</p>
        <p className="text-[10px] text-amber-300/70 truncate">{filename}</p>
      </div>
    </div>
  )

  if (isExpired && !mediaFile) {
    return renderExpiredBadge()
  }

  // 1. ÁUDIO
  if (mediaType === 'audio') {
    return (
      <AudioPlayer url={fileUrl} filename={filename} size={mediaSize} isOutbound={isOutbound} />
    )
  }

  // 2. IMAGEM
  if (mediaType === 'image') {
    if (imgLoadError) {
      return renderExpiredBadge()
    }
    return (
      <div className="my-1.5 space-y-1">
        {fileUrl ? (
          <a
            href={fileUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="group relative block overflow-hidden rounded-lg border border-slate-700/60 bg-black/40 max-w-[280px]"
          >
            <img
              src={fileUrl}
              alt={filename}
              onError={() => setImgLoadError(true)}
              className="max-h-[240px] w-full object-cover transition-transform duration-200 group-hover:scale-105"
              loading="lazy"
            />
            <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
              <span className="rounded-full bg-slate-900/80 px-2.5 py-1 text-xs text-white backdrop-blur flex items-center gap-1.5">
                <ExternalLink className="h-3 w-3" />
                Ver imagem
              </span>
            </div>
          </a>
        ) : (
          <div className="flex items-center gap-2 rounded-md bg-slate-800/60 p-2 text-xs text-slate-400">
            <ImageIcon className="h-4 w-4 text-slate-400" />
            <span>Foto recebida ({filename})</span>
          </div>
        )}
      </div>
    )
  }

  // 3. DOCUMENTO / ARQUIVO
  if (mediaType === 'document' || mediaType === 'other') {
    const isPdf = mime.includes('pdf') || filename.toLowerCase().endsWith('.pdf')
    const isSpreadsheet =
      mime.includes('sheet') ||
      mime.includes('excel') ||
      filename.toLowerCase().endsWith('.xlsx') ||
      filename.toLowerCase().endsWith('.csv')
    const isZip =
      mime.includes('zip') ||
      mime.includes('rar') ||
      filename.toLowerCase().endsWith('.zip') ||
      filename.toLowerCase().endsWith('.rar')

    const Icon = isPdf ? FileText : isSpreadsheet ? FileSpreadsheet : isZip ? FileArchive : FileCode

    const handleDocClick = (e: React.MouseEvent) => {
      if (isPdf && fileUrl) {
        e.preventDefault()
        setIsPdfModalOpen(true)
      }
    }

    return (
      <>
        <div
          className={`my-1.5 flex items-center justify-between gap-3 rounded-lg border p-2.5 transition-colors max-w-[320px] ${
            isPdf ? 'cursor-pointer' : ''
          } ${
            isOutbound
              ? 'border-emerald-700/50 bg-emerald-950/40 hover:bg-emerald-950/60'
              : 'border-slate-700/70 bg-[#161922] hover:bg-[#1a1e2a]'
          }`}
          onClick={handleDocClick}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md border ${
                isPdf
                  ? 'bg-[#D4AF37]/15 text-[#D4AF37] border-[#D4AF37]/30'
                  : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
              }`}
            >
              <Icon className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p
                className={`truncate text-xs font-medium ${isPdf ? 'text-[#F8FAFC] group-hover:text-[#D4AF37]' : 'text-slate-100'}`}
                title={filename}
              >
                {filename}
              </p>
              <p className="text-[10px] text-slate-400 flex items-center gap-1.5">
                <span className={isPdf ? 'text-[#D4AF37] font-semibold' : ''}>
                  {isPdf ? 'Visualizar PDF' : isSpreadsheet ? 'Planilha' : 'Documento'}
                </span>
                {mediaSize ? <span>• {formatFileSize(mediaSize)}</span> : null}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
            {isPdf && fileUrl && (
              <button
                type="button"
                onClick={() => setIsPdfModalOpen(true)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#D4AF37]/10 text-[#D4AF37] hover:bg-[#D4AF37] hover:text-black transition-colors"
                title="Visualizar PDF no Inflow"
              >
                <Eye className="h-4 w-4" />
              </button>
            )}

            {fileUrl ? (
              <a
                href={fileUrl}
                download={filename}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-slate-800 text-slate-300 hover:bg-[#D4AF37] hover:text-black transition-colors"
                title="Baixar arquivo"
              >
                <Download className="h-4 w-4" />
              </a>
            ) : (
              <span className="text-[10px] text-slate-500 shrink-0 italic">Sem link</span>
            )}
          </div>
        </div>

        {/* Modal de Visualização de PDF embutido */}
        {isPdf && fileUrl && (
          <PdfPreviewModal
            isOpen={isPdfModalOpen}
            onClose={() => setIsPdfModalOpen(false)}
            url={fileUrl}
            filename={filename}
            fileSize={mediaSize}
          />
        )}
      </>
    )
  }

  // 4. VÍDEO
  if (mediaType === 'video') {
    return (
      <div className="my-1.5 max-w-[300px]">
        {fileUrl ? (
          <video
            src={fileUrl}
            controls
            className="max-h-[240px] w-full rounded-lg border border-slate-700/60 bg-black"
          />
        ) : (
          <div className="flex items-center gap-2 rounded-md bg-slate-800/60 p-2 text-xs text-slate-400">
            <span>Vídeo recebido ({filename})</span>
          </div>
        )}
      </div>
    )
  }

  return null
}

/**
 * Player de Áudio compacto e responsivo com onda visual e controle de tempo
 */
interface AudioPlayerProps {
  url: string
  filename?: string
  size?: number
  isOutbound?: boolean
}

const AudioPlayer: React.FC<AudioPlayerProps> = ({ url, filename, size, isOutbound = false }) => {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [playbackRate, setPlaybackRate] = useState<1 | 1.5 | 2>(1)
  const [hasError, setHasError] = useState(false)

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return

    const onTimeUpdate = () => setCurrentTime(audio.currentTime)
    const onLoadedMetadata = () => {
      if (audio.duration && !isNaN(audio.duration) && isFinite(audio.duration)) {
        setDuration(audio.duration)
      }
    }
    const onEnded = () => {
      setIsPlaying(false)
      setCurrentTime(0)
    }
    const onError = () => {
      setHasError(true)
      setIsPlaying(false)
    }

    audio.addEventListener('timeupdate', onTimeUpdate)
    audio.addEventListener('loadedmetadata', onLoadedMetadata)
    audio.addEventListener('ended', onEnded)
    audio.addEventListener('error', onError)

    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate)
      audio.removeEventListener('loadedmetadata', onLoadedMetadata)
      audio.removeEventListener('ended', onEnded)
      audio.removeEventListener('error', onError)
    }
  }, [url])

  const togglePlay = () => {
    const audio = audioRef.current
    if (!audio || !url) return

    if (isPlaying) {
      audio.pause()
      setIsPlaying(false)
    } else {
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch((err) => {
          console.warn('Erro ao reproduzir áudio:', err)
          setIsPlaying(false)
        })
    }
  }

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const audio = audioRef.current
    if (!audio) return
    const newTime = Number(e.target.value)
    audio.currentTime = newTime
    setCurrentTime(newTime)
  }

  const cycleSpeed = () => {
    const audio = audioRef.current
    if (!audio) return
    const nextRate: 1 | 1.5 | 2 = playbackRate === 1 ? 1.5 : playbackRate === 1.5 ? 2 : 1
    audio.playbackRate = nextRate
    setPlaybackRate(nextRate)
  }

  const formatTime = (secs: number) => {
    if (isNaN(secs) || !isFinite(secs) || secs < 0) return '0:00'
    const minutes = Math.floor(secs / 60)
    const remainingSeconds = Math.floor(secs % 60)
    return `${minutes}:${remainingSeconds < 10 ? '0' : ''}${remainingSeconds}`
  }

  // Se não houver URL disponível (ex: áudio não pôde ser baixado ou expirou)
  const isAudioExpired = Boolean(
    !url || hasError || url.includes('.enc') || url.includes('mmg.whatsapp.net'),
  )

  if (isAudioExpired) {
    return (
      <div className="my-1.5 flex items-center gap-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs text-amber-300 max-w-[280px]">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-500/20 text-amber-400">
          <AlertCircle className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-amber-200">Mídia expirada no WhatsApp</p>
          <p className="text-[10px] text-amber-300/70 truncate">
            {filename || 'Áudio não disponível'}
          </p>
        </div>
      </div>
    )
  }

  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0

  return (
    <div
      className={`my-1.5 flex flex-col gap-1.5 rounded-xl border p-2.5 max-w-[320px] transition-colors ${
        isOutbound
          ? 'border-emerald-700/40 bg-emerald-950/40 text-emerald-100'
          : 'border-slate-800/80 bg-[#161922] text-slate-200'
      }`}
    >
      <audio ref={audioRef} src={url} preload="metadata" />

      <div className="flex items-center gap-2.5">
        {/* Botão Play / Pause */}
        <button
          type="button"
          onClick={togglePlay}
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-all shadow-sm ${
            isPlaying
              ? 'bg-[#D4AF37] text-black hover:bg-[#e0bc45]'
              : 'bg-emerald-600 text-white hover:bg-emerald-500'
          }`}
          title={isPlaying ? 'Pausar' : 'Reproduzir áudio'}
        >
          {isPlaying ? (
            <Pause className="h-4 w-4 fill-current" />
          ) : (
            <Play className="h-4 w-4 fill-current ml-0.5" />
          )}
        </button>

        {/* Barra de Progresso / Onda sonora */}
        <div className="flex-1 min-w-0 flex flex-col justify-center">
          <div className="relative flex items-center h-4 group">
            <input
              type="range"
              min={0}
              max={duration || 100}
              step={0.1}
              value={currentTime}
              onChange={handleSeek}
              className="w-full h-1.5 bg-slate-700/80 rounded-lg appearance-none cursor-pointer accent-[#D4AF37] focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono mt-0.5">
            <span>{formatTime(currentTime)}</span>
            <span>{duration > 0 ? formatTime(duration) : formatTime(currentTime)}</span>
          </div>
        </div>

        {/* Botão de Velocidade (1x / 1.5x / 2x) */}
        <button
          type="button"
          onClick={cycleSpeed}
          className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold tracking-tight bg-slate-800/90 text-[#D4AF37] hover:bg-slate-700 border border-slate-700"
          title="Velocidade de reprodução"
        >
          {playbackRate}x
        </button>

        {/* Link direto para download / ouvir se necessário */}
        <a
          href={url}
          download={filename || 'audio.ogg'}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 text-slate-500 hover:text-slate-300 p-1"
          title="Baixar áudio"
        >
          <Download className="h-3.5 w-3.5" />
        </a>
      </div>
    </div>
  )
}
export default ChatMediaAttachment
