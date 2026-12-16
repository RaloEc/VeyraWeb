import { useState, useRef, useEffect, useCallback } from 'react';
import type React from 'react';
import { toast } from '../lib/toast';
import { compressImage } from '../lib/image-pipeline';
import {
  fileToBase64Attachment,
  type QuickAddAttachment,
} from '../lib/ai/ai-quick-add-service';

export interface AttachedFileState {
  name: string;
  kind: 'image' | 'audio' | 'file';
  attachment: QuickAddAttachment;
}

export interface UseVoiceAndAttachmentsOptions {
  isBusy: boolean;
  onTranscriptChange: (text: string) => void;
  onTranscriptFocus?: () => void;
  onRecordedAudioReady: (audio: AttachedFileState) => Promise<void> | void;
  onError?: (msg: string | null) => void;
}

export function useVoiceAndAttachments({
  isBusy,
  onTranscriptChange,
  onTranscriptFocus,
  onRecordedAudioReady,
  onError,
}: UseVoiceAndAttachmentsOptions) {
  const [attachedFile, setAttachedFile] = useState<AttachedFileState | null>(null);
  const [isRecording, setIsRecording] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const manualStopRef = useRef(false);

  useEffect(() => {
    return () => {
      manualStopRef.current = true;
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      try {
        if (mediaRecorderRef.current?.state === 'recording') {
          mediaRecorderRef.current.stop();
        }
      } catch {
        // ignore
      }
    };
  }, []);

  const attachFile = useCallback(
    async (file: File) => {
      try {
        let processedBlob: Blob = file;
        const isImage = file.type.startsWith('image/');
        const isAudio = file.type.startsWith('audio/');
        if (isImage) {
          try {
            processedBlob = await compressImage(file);
          } catch (compressErr) {
            console.warn('[Attachments] Falló compresión, usando original:', compressErr);
          }
        }
        const attachment = await fileToBase64Attachment(processedBlob);
        const displayName =
          file.name && file.name !== 'image.png'
            ? file.name
            : `Imagen pegada (${new Date().toLocaleTimeString('es-ES', {
                hour: '2-digit',
                minute: '2-digit',
              })}).png`;
        setAttachedFile({
          name: displayName,
          kind: isImage ? 'image' : isAudio ? 'audio' : 'file',
          attachment,
        });
        onError?.(null);
      } catch (err: any) {
        toast.error(err?.message || 'No se pudo adjuntar el archivo.');
      }
    },
    [onError]
  );

  const handleFileChange = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      await attachFile(file);
    },
    [attachFile]
  );

  const handlePaste = useCallback(
    async (e: React.ClipboardEvent<HTMLDivElement>) => {
      if (isBusy) return;
      const items = Array.from(e.clipboardData?.items || []);
      const imageItem = items.find((item) => item.kind === 'file' && item.type.startsWith('image/'));
      const file =
        imageItem?.getAsFile() ||
        Array.from(e.clipboardData?.files || []).find((f) => f.type.startsWith('image/'));

      if (!file) return;
      e.preventDefault();
      await attachFile(file);
    },
    [isBusy, attachFile]
  );

  const startMediaRecorderFallback = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setIsRecording(false);
      toast.error('Tu navegador no soporta grabación de voz.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (manualStopRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        setIsRecording(false);
        return;
      }

      const preferredMimeTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
      ];
      const supportedMimeType = preferredMimeTypes.find(
        (type) => typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(type)
      );

      const recorder = supportedMimeType
        ? new MediaRecorder(stream, { mimeType: supportedMimeType })
        : new MediaRecorder(stream);
      audioChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onerror = () => {
        stream.getTracks().forEach((t) => t.stop());
        mediaRecorderRef.current = null;
        setIsRecording(false);
        toast.error('Error al grabar audio con el micrófono.');
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        mediaRecorderRef.current = null;
        setIsRecording(false);

        if (audioChunksRef.current.length === 0) return;
        const rawMime = recorder.mimeType || supportedMimeType || 'audio/webm';
        const cleanMime = rawMime.split(';')[0] || 'audio/webm';
        const ext = cleanMime.includes('mp4') ? 'mp4' : cleanMime.includes('ogg') ? 'ogg' : 'webm';
        const blob = new Blob(audioChunksRef.current, { type: cleanMime });
        if (blob.size < 1200) {
          toast('No se detectó audio del micrófono. Revisa que no esté silenciado.');
          return;
        }

        const file = new File([blob], `voice.${ext}`, { type: cleanMime });
        try {
          const audioAtt = await fileToBase64Attachment(file);
          await onRecordedAudioReady({
            name: 'Audio de voz',
            kind: 'audio',
            attachment: audioAtt,
          });
        } catch (err: any) {
          onError?.(err?.message || 'No se pudo procesar el audio.');
        }
      };

      mediaRecorderRef.current = recorder;
      onError?.(null);
      setIsRecording(true);
      recorder.start();
    } catch (err: any) {
      setIsRecording(false);
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        toast.error('Permiso de micrófono denegado.');
      } else if (err?.name === 'NotFoundError') {
        toast.error('No se encontró ningún micrófono conectado.');
      } else {
        toast.error('No se pudo acceder al micrófono.');
      }
    }
  }, [onError, onRecordedAudioReady]);

  const handleToggleVoice = useCallback(async () => {
    if (isRecording) {
      manualStopRef.current = true;
      setIsRecording(false);
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      try {
        if (mediaRecorderRef.current?.state === 'recording') {
          mediaRecorderRef.current.stop();
        }
      } catch {
        // ignore
      }
      return;
    }

    manualStopRef.current = false;
    const SpeechRec =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (SpeechRec) {
      try {
        const rec = new SpeechRec();
        rec.lang = navigator.language?.startsWith('es') ? navigator.language : 'es-ES';
        rec.interimResults = true;
        rec.continuous = true;
        let finalTranscript = '';
        let latestTranscript = '';
        let speechError: string | null = null;
        let shouldFallbackToMediaRecorder = false;

        rec.onresult = (event: any) => {
          let finalized = '';
          let interim = '';
          for (let i = 0; i < event.results.length; i++) {
            const chunk = event.results[i][0]?.transcript || '';
            if (event.results[i].isFinal) finalized += chunk + ' ';
            else interim += chunk;
          }
          finalTranscript = finalized;
          latestTranscript = (finalized + interim).trim();
          onTranscriptChange(latestTranscript);
        };

        rec.onerror = (event: any) => {
          speechError = event?.error || 'unknown';
          if (speechError === 'not-allowed' || speechError === 'service-not-allowed') {
            if (speechError === 'service-not-allowed' && !manualStopRef.current && !latestTranscript) {
              shouldFallbackToMediaRecorder = true;
              return;
            }
            toast.error('Permiso de micrófono denegado.');
            return;
          }
          if (
            !manualStopRef.current &&
            !latestTranscript &&
            (speechError === 'network' ||
              speechError === 'language-not-supported' ||
              speechError === 'audio-capture' ||
              speechError === 'aborted')
          ) {
            shouldFallbackToMediaRecorder = true;
          }
        };

        rec.onend = () => {
          recognitionRef.current = null;
          if (shouldFallbackToMediaRecorder && !manualStopRef.current) {
            void startMediaRecorderFallback();
            return;
          }

          setIsRecording(false);
          const finalText = finalTranscript.trim() || latestTranscript.trim();
          if (finalText) {
            onTranscriptChange(finalText);
            onTranscriptFocus?.();
          } else if (!manualStopRef.current && speechError === 'no-speech') {
            toast('No se detectó voz. Intenta hablar más cerca del micrófono.');
          } else if (!manualStopRef.current && speechError && speechError !== 'not-allowed') {
            toast.error('No se pudo completar el dictado por voz.');
          }
        };

        recognitionRef.current = rec;
        onError?.(null);
        setIsRecording(true);
        rec.start();
        return;
      } catch {
        // fallback to MediaRecorder
      }
    }

    await startMediaRecorderFallback();
  }, [isRecording, onError, onTranscriptChange, onTranscriptFocus, startMediaRecorderFallback]);

  return {
    attachedFile,
    setAttachedFile,
    isRecording,
    fileInputRef,
    attachFile,
    handleFileChange,
    handlePaste,
    handleToggleVoice,
  };
}
