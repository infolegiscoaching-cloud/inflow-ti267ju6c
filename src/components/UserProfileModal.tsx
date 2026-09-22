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
  const { currentUser, updateCurrentUserAvatar } = useAuth()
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
    } finally {
      setIsUploading(false)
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
    } finally {
      setIsUploading(false)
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
      <DialogContent className="sm:max-w-[460px] bg-white border-slate-200 p-0 overflow-hidden">
        <DialogHeader className="p-6 pb-4 bg-slate-50/80 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center text-white shadow-md shadow-indigo-600/20">
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="text-lg font-bold text-slate-900">
                Meu Perfil & Foto
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500 mt-0.5">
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
                className="w-24 h-24 ring-4 ring-indigo-50 shadow-md text-2xl"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
                title="Trocar foto"
                className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white flex items-center justify-center shadow-md border-2 border-white transition-transform active:scale-95"
              >
                <Camera className="w-4 h-4" />
              </button>
            </div>

            <div className="text-center space-y-1">
              <h3 className="font-bold text-slate-900 text-sm flex items-center justify-center gap-1.5">
                {currentUser.name}
              </h3>
              <p className="text-xs text-slate-500 flex items-center justify-center gap-1">
                <Mail className="w-3.5 h-3.5 text-slate-400" />
                {currentUser.email}
              </p>
              <div className="flex items-center justify-center gap-2 pt-1">
                <Badge
                  variant="outline"
                  className={`text-[10px] uppercase font-semibold px-2 py-0.5 ${
                    currentUser.role === 'gestor'
                      ? 'bg-amber-50 text-amber-700 border-amber-300'
                      : 'bg-indigo-50 text-indigo-700 border-indigo-200'
                  }`}
                >
                  <Shield className="w-3 h-3 mr-1 inline" />
                  {currentUser.role === 'gestor' ? 'Gestor' : 'Colaborador'}
                </Badge>
                <Badge
                  variant="outline"
                  className="bg-slate-50 text-slate-600 border-slate-200 text-[10px]"
                >
                  <Building2 className="w-3 h-3 mr-1 inline text-slate-400" />
                  {currentUser.sector || 'Geral'}
                </Badge>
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
                className="text-xs h-8 border-slate-200 text-slate-700 hover:bg-slate-50 gap-1.5"
              >
                <Upload className="w-3.5 h-3.5 text-indigo-600" />
                <span>Escolher Nova Foto</span>
              </Button>

              {(currentUser.avatar || previewUrl) && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={previewUrl ? handleCancelPreview : handleRemoveAvatar}
                  disabled={isUploading}
                  className="text-xs h-8 text-rose-600 hover:bg-rose-50 hover:text-rose-700 gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{previewUrl ? 'Cancelar Prévia' : 'Remover Foto'}</span>
                </Button>
              )}
            </div>

            <p className="text-[11px] text-slate-400 text-center max-w-xs leading-relaxed">
              Formatos aceitos: JPG, PNG, WEBP. A imagem é otimizada automaticamente no seu
              navegador (máx 512px) antes do envio.
            </p>
          </div>

          {/* Pending preview notification */}
          {previewUrl && (
            <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 flex items-center justify-between text-xs text-amber-900">
              <span className="font-medium flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0" />
                Nova foto selecionada. Clique em "Salvar Foto" para confirmar.
              </span>
            </div>
          )}
        </div>

        <DialogFooter className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between sm:justify-between gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            disabled={isUploading}
            className="text-xs border-slate-300 text-slate-700"
          >
            Fechar
          </Button>

          {previewUrl && (
            <Button
              type="button"
              size="sm"
              onClick={handleSaveAvatar}
              disabled={isUploading}
              className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold gap-1.5"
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
