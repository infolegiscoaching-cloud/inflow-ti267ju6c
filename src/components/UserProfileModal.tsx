import React, { useState, useRef } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { UserAvatar } from '@/components/UserAvatar'
import { useAuth } from '@/context/AuthContext'
import { resizeAndCompressImage } from '@/lib/imageCompressor'
import { toast } from '@/hooks/use-toast'
import {
  Camera,
  Trash2,
  Upload,
  RefreshCw,
  CheckCircle2,
  Shield,
  Building2,
  Mail,
} from 'lucide-react'

interface UserProfileModalProps {
  isOpen: boolean
  onClose: () => void
}

export const UserProfileModal: React.FC<UserProfileModalProps> = ({ isOpen, onClose }) => {
  const { currentUser, updateCurrentUserAvatar, getUserSectors } = useAuth()
  const [isUploading, setIsUploading] = useState(false)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  if (!currentUser) return null

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (!file.type.startsWith('image/')) {
      toast({
        title: 'Formato inválido',
        description: 'Selecione um arquivo de imagem válido (JPEG, PNG, WEBP).',
        variant: 'destructive',
      })
      return
    }

    try {
      // Redimensiona e comprime no cliente (máx 512px, JPEG)
      const compressed = await resizeAndCompressImage(file, 512, 0.85)
      setSelectedFile(compressed)
      const objUrl = URL.createObjectURL(compressed)
      setPreviewUrl(objUrl)
    } catch (err: any) {
      toast({
        title: 'Erro ao processar imagem',
        description: err?.message || 'Não foi possível carregar a imagem.',
        variant: 'destructive',
      })
    }
  }

  const handleSaveAvatar = async () => {
    if (!selectedFile) return
    setIsUploading(true)
    try {
      await updateCurrentUserAvatar(selectedFile)
      toast({
        title: 'Foto atualizada!',
        description: 'Sua foto de perfil foi salva e agora está visível em todo o sistema.',
      })
      setSelectedFile(null)
      setPreviewUrl(null)
      onClose()
    } catch (err: any) {
      console.error('Error saving avatar:', err)
      toast({
        title: 'Erro ao salvar foto',
        description: err?.message || 'Falha ao fazer upload da imagem.',
        variant: 'destructive',
      })
    }
  }

  const handleRemoveAvatar = async () => {
    setIsUploading(true)
    try {
      await updateCurrentUserAvatar(null)
      toast({
        title: 'Foto removida',
        description: 'Sua foto foi removida. Suas iniciais coloridas voltam a ser exibidas.',
      })
      setSelectedFile(null)
      setPreviewUrl(null)
      onClose()
    } catch (err: any) {
      console.error('Error removing avatar:', err)
      toast({
        title: 'Erro ao remover foto',
        description: err?.message || 'Falha ao remover a foto.',
        variant: 'destructive',
      })
    }
  }

  const handleCancelPreview = () => {
    setSelectedFile(null)
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl)
      setPreviewUrl(null)
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[460px] bg-[#161922] border border-white/10 p-0 overflow-hidden">
        <DialogHeader className="p-6 pb-4 bg-[#1B1F2A]/80 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/30 flex items-center justify-center text-[#D4AF37] shadow-xs">
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="text-lg font-bold text-[#F8FAFC]">
                Meu Perfil & Foto
              </DialogTitle>
              <DialogDescription className="text-xs text-[#94A3B8] mt-0.5">
                Personalize sua foto de perfil ou utilize suas iniciais coloridas.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="p-6 space-y-6">
          {/* Avatar Preview & Actions */}
          <div className="flex flex-col items-center justify-center gap-4 py-2">
            <div className="relative group">
              <UserAvatar
                user={currentUser}
                avatarUrl={previewUrl || undefined}
                className="w-24 h-24 ring-4 ring-[#D4AF37]/10 shadow-md text-2xl"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
                title="Trocar foto"
                className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] flex items-center justify-center shadow-md border-2 border-[#161922] transition-transform active:scale-95"
              >
                <Camera className="w-4 h-4" />
              </button>
            </div>

            <div className="text-center space-y-1">
              <h3 className="font-bold text-[#F8FAFC] text-sm flex items-center justify-center gap-1.5">
                {currentUser.name}
              </h3>
              <p className="text-xs text-[#94A3B8] flex items-center justify-center gap-1">
                <Mail className="w-3.5 h-3.5 text-[#64748B]" />
                {currentUser.email}
              </p>
              <div className="flex items-center justify-center gap-2 pt-1">
                <Badge
                  variant="outline"
                  className={`text-[10px] uppercase font-semibold px-2 py-0.5 ${
                    currentUser.role === 'gestor'
                      ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                      : 'bg-[#D4AF37]/10 text-[#D4AF37] border-[#D4AF37]/30'
                  }`}
                >
                  <Shield className="w-3 h-3 mr-1 inline" />
                  {currentUser.role === 'gestor' ? 'Gestor' : 'Colaborador'}
                </Badge>
                {(() => {
                  const sectors = getUserSectors(currentUser)
                  if (sectors.length > 0) {
                    return sectors.map((sec) => (
                      <Badge
                        key={sec}
                        variant="outline"
                        className="bg-[#1B1F2A] text-[#94A3B8] border-white/10 text-[10px]"
                      >
                        <Building2 className="w-3 h-3 mr-1 inline text-[#64748B]" />
                        {sec}
                      </Badge>
                    ))
                  }
                  return (
                    <Badge
                      variant="outline"
                      className="bg-[#1B1F2A] text-[#94A3B8] border-white/10 text-[10px]"
                    >
                      <Building2 className="w-3 h-3 mr-1 inline text-[#64748B]" />
                      {currentUser.sector || 'Geral'}
                    </Badge>
                  )
                })()}
              </div>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={handleFileChange}
            />

            {/* Action buttons for avatar */}
            <div className="flex items-center gap-2 flex-wrap justify-center pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
                className="text-xs h-8 border-white/10 text-[#94A3B8] hover:bg-[#1B1F2A] hover:text-[#F8FAFC] gap-1.5"
              >
                <Upload className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>Escolher Nova Foto</span>
              </Button>

              {(currentUser.avatar || previewUrl) && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={previewUrl ? handleCancelPreview : handleRemoveAvatar}
                  disabled={isUploading}
                  className="text-xs h-8 text-rose-400 hover:bg-rose-500/10 hover:text-rose-400 gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{previewUrl ? 'Cancelar Prévia' : 'Remover Foto'}</span>
                </Button>
              )}
            </div>

            <p className="text-[11px] text-[#64748B] text-center max-w-xs leading-relaxed">
              Formatos aceitos: JPG, PNG, WEBP. A imagem é otimizada automaticamente no seu
              navegador (máx 512px) antes do envio.
            </p>
          </div>

          {/* Pending preview notification */}
          {previewUrl && (
            <div className="p-3 bg-amber-500/10 rounded-xl border border-amber-500/20 flex items-center justify-between text-xs text-amber-400">
              <span className="font-medium flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-amber-400 shrink-0" />
                Nova foto selecionada. Clique em "Salvar Foto" para confirmar.
              </span>
            </div>
          )}
        </div>

        <DialogFooter className="p-4 bg-[#1B1F2A] border-t border-white/10 flex items-center justify-between sm:justify-between gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            disabled={isUploading}
            className="text-xs border-white/10 text-[#94A3B8] hover:bg-[#0B0C11] hover:text-[#F8FAFC]"
          >
            Fechar
          </Button>

          {previewUrl && (
            <Button
              type="button"
              size="sm"
              onClick={handleSaveAvatar}
              disabled={isUploading}
              className="bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] text-xs font-semibold gap-1.5"
            >
              {isUploading ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              Salvar Foto
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
