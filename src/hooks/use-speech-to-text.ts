import { useState, useEffect, useRef, useCallback } from 'react'

export interface UseSpeechToTextOptions {
  lang?: string
  continuous?: boolean
  interimResults?: boolean
  onResult?: (transcript: string, isFinal: boolean) => void
  onError?: (error: string) => void
}

export interface UseSpeechToTextReturn {
  isListening: boolean
  isSupported: boolean
  transcript: string
  interimTranscript: string
  startListening: () => void
  stopListening: () => void
  toggleListening: () => void
  resetTranscript: () => void
  error: string | null
}

// Check window support for Web Speech API
const getSpeechRecognition = (): any => {
  if (typeof window === 'undefined') return null
  const win = window as any
  return win.SpeechRecognition || win.webkitSpeechRecognition || null
}

export function useSpeechToText(options: UseSpeechToTextOptions = {}): UseSpeechToTextReturn {
  const { lang = 'pt-BR', continuous = true, interimResults = true, onResult, onError } = options

  const [isListening, setIsListening] = useState(false)
  const [isSupported, setIsSupported] = useState(false)
  const [transcript, setTranscript] = useState('')
  const [interimTranscript, setInterimTranscript] = useState('')
  const [error, setError] = useState<string | null>(null)

  const recognitionRef = useRef<any>(null)
  const isManuallyStoppedRef = useRef(false)

  // Test support on mount
  useEffect(() => {
    const SpeechRecognitionClass = getSpeechRecognition()
    setIsSupported(!!SpeechRecognitionClass)
  }, [])

  const stopListening = useCallback(() => {
    isManuallyStoppedRef.current = true
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop()
      } catch (err) {
        // ignore
      }
    }
    setIsListening(false)
    setInterimTranscript('')
  }, [])

  const startListening = useCallback(() => {
    setError(null)
    const SpeechRecognitionClass = getSpeechRecognition()
    if (!SpeechRecognitionClass) {
      const msg = 'Reconhecimento de voz não suportado neste navegador.'
      setError(msg)
      onError?.(msg)
      return
    }

    // Stop any existing instance
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort()
      } catch (e) {
        // ignore
      }
    }

    try {
      const recognition = new SpeechRecognitionClass()
      recognition.lang = lang
      recognition.continuous = continuous
      recognition.interimResults = interimResults
      recognition.maxAlternatives = 1

      recognition.onstart = () => {
        isManuallyStoppedRef.current = false
        setIsListening(true)
        setError(null)
      }

      recognition.onresult = (event: any) => {
        let currentInterim = ''
        let currentFinal = ''

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          const item = event.results[i]
          const text = item[0]?.transcript || ''
          if (item.isFinal) {
            currentFinal += text
          } else {
            currentInterim += text
          }
        }

        if (currentFinal) {
          setTranscript((prev) => {
            const separator =
              prev.length > 0 && !prev.endsWith(' ') && !currentFinal.startsWith(' ') ? ' ' : ''
            const updated = prev + separator + currentFinal
            onResult?.(updated, true)
            return updated
          })
          setInterimTranscript('')
        } else {
          setInterimTranscript(currentInterim)
          if (currentInterim) {
            onResult?.(currentInterim, false)
          }
        }
      }

      recognition.onerror = (event: any) => {
        let errorMsg = 'Erro no reconhecimento de voz.'
        if (event.error === 'not-allowed' || event.error === 'permission-denied') {
          errorMsg = 'Permissão de microfone negada. Permita o acesso ao microfone no navegador.'
        } else if (event.error === 'no-speech') {
          errorMsg = 'Nenhuma fala detectada. Tente falar mais próximo do microfone.'
        } else if (event.error === 'network') {
          errorMsg = 'Erro de conexão de rede ao processar voz.'
        } else if (event.error === 'aborted') {
          return // User aborted, not an error to show
        }

        setError(errorMsg)
        onError?.(errorMsg)
        setIsListening(false)
      }

      recognition.onend = () => {
        setIsListening(false)
        setInterimTranscript('')
        // Auto-restart if continuous was requested and wasn't manually stopped
        // (Chrome sometimes automatically closes speech recognition after a pause)
      }

      recognitionRef.current = recognition
      recognition.start()
    } catch (err: any) {
      console.error('Failed to start speech recognition:', err)
      const errText = err?.message || 'Falha ao iniciar reconhecimento de voz.'
      setError(errText)
      onError?.(errText)
      setIsListening(false)
    }
  }, [lang, continuous, interimResults, onResult, onError])

  const toggleListening = useCallback(() => {
    if (isListening) {
      stopListening()
    } else {
      startListening()
    }
  }, [isListening, startListening, stopListening])

  const resetTranscript = useCallback(() => {
    setTranscript('')
    setInterimTranscript('')
  }, [])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort()
        } catch (e) {
          // ignore
        }
      }
    }
  }, [])

  return {
    isListening,
    isSupported,
    transcript,
    interimTranscript,
    startListening,
    stopListening,
    toggleListening,
    resetTranscript,
    error,
  }
}
