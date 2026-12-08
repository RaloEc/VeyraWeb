import React, { useEffect } from 'react';
import { X, ArrowUpToLine, ArrowDownToLine, RotateCcw } from 'lucide-react';
import type { ImageFloatSide, ImagePosMode, ImageWrapMode } from '../extensions/ImageNode';

export interface ImageLayoutValues {
  wrap: ImageWrapMode;
  float: ImageFloatSide;
  posMode: ImagePosMode;
  offsetX: number;
  offsetY: number;
  distT: number;
  distB: number;
  distL: number;
  distR: number;
  zOrder: number;
}

interface ImageLayoutPopoverProps {
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  values: ImageLayoutValues;
  textAlign: 'left' | 'center' | 'right';
  onSelectWrap: (wrap: ImageWrapMode) => void;
  onChangeAlign: (align: 'left' | 'center' | 'right') => void;
  onChangePosMode: (posMode: ImagePosMode) => void;
  onUpdateAttrs: (attrs: Partial<ImageLayoutValues>) => void;
  onResetPosition: () => void;
}

const WrapIcon: React.FC<{ mode: ImageWrapMode; size?: number }> = ({ mode, size = 24 }) => {
  const lineColor = '#38bdf8';
  const archColor = 'currentColor';

  if (mode === 'behind') {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <path
          d="M11 21V15.5a5 5 0 0 1 10 0V21"
          stroke={archColor}
          strokeOpacity="0.42"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <line x1="4" y1="6.5" x2="28" y2="6.5" stroke={lineColor} strokeWidth="1.8" strokeLinecap="round" />
        <line x1="4" y1="11.5" x2="28" y2="11.5" stroke={lineColor} strokeWidth="1.8" strokeLinecap="round" />
        <line x1="4" y1="16" x2="28" y2="16" stroke={lineColor} strokeWidth="1.8" strokeLinecap="round" />
        <line x1="4" y1="20.5" x2="28" y2="20.5" stroke={lineColor} strokeWidth="1.8" strokeLinecap="round" />
        <line x1="4" y1="25.5" x2="28" y2="25.5" stroke={lineColor} strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }

  if (mode === 'front') {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <line x1="4" y1="6.5" x2="28" y2="6.5" stroke={lineColor} strokeWidth="1.8" strokeLinecap="round" />
        <line x1="4" y1="11.5" x2="10" y2="11.5" stroke={lineColor} strokeWidth="1.8" strokeLinecap="round" />
        <line x1="22" y1="11.5" x2="28" y2="11.5" stroke={lineColor} strokeWidth="1.8" strokeLinecap="round" />
        <line x1="4" y1="16" x2="9" y2="16" stroke={lineColor} strokeWidth="1.8" strokeLinecap="round" />
        <line x1="23" y1="16" x2="28" y2="16" stroke={lineColor} strokeWidth="1.8" strokeLinecap="round" />
        <line x1="4" y1="20.5" x2="9" y2="20.5" stroke={lineColor} strokeWidth="1.8" strokeLinecap="round" />
        <line x1="23" y1="20.5" x2="28" y2="20.5" stroke={lineColor} strokeWidth="1.8" strokeLinecap="round" />
        <line x1="4" y1="25.5" x2="28" y2="25.5" stroke={lineColor} strokeWidth="1.8" strokeLinecap="round" />
        <path
          d="M11 21V15.5a5 5 0 0 1 10 0V21"
          stroke={archColor}
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  // inline (y fallback para modos heredados)
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <path
        d="M6 19.5V15a6 6 0 0 1 12 0v4.5"
        stroke={archColor}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <line x1="20" y1="18.5" x2="27" y2="18.5" stroke={lineColor} strokeWidth="2" strokeLinecap="round" />
      <line x1="5" y1="23.5" x2="27" y2="23.5" stroke={lineColor} strokeWidth="2" strokeLinecap="round" />
      <line x1="5" y1="27.5" x2="22" y2="27.5" stroke={lineColor} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
};

const COMPACT_WRAP_OPTIONS: Array<{ mode: ImageWrapMode; shortLabel: string; label: string }> = [
  { mode: 'inline', shortLabel: 'En línea', label: 'En línea con el texto' },
  { mode: 'behind', shortLabel: 'Detrás', label: 'Detrás del texto' },
  { mode: 'front', shortLabel: 'Delante', label: 'Delante del texto' },
];

export const WRAP_LABELS: Record<ImageWrapMode, string> = {
  inline: 'En línea con el texto',
  square: 'Cuadrado',
  tight: 'Estrecho',
  through: 'Transparente',
  topBottom: 'Superior e inferior',
  behind: 'Detrás del texto',
  front: 'Delante del texto',
};

export const ImageLayoutPopover: React.FC<ImageLayoutPopoverProps> = ({
  isOpen,
  onToggle,
  onClose,
  values,
  textAlign,
  onSelectWrap,
  onChangeAlign,
  onChangePosMode,
  onUpdateAttrs,
  onResetPosition,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const stop = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  const isFreeWrap = values.wrap === 'behind' || values.wrap === 'front';
  const isFloatWrap =
    values.wrap === 'square' || values.wrap === 'tight' || values.wrap === 'through';
  const activeAlign = isFloatWrap ? values.float : textAlign;
  const hasMoved = values.offsetX !== 0 || values.offsetY !== 0;

  return (
    <div
      className="veyra-image-layout-anchor"
      contentEditable={false}
      onMouseDown={stop}
      onPointerDown={stop}
      onClick={stop}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggle();
        }}
        className={`veyra-image-layout-btn${isOpen ? ' is-active' : ''}`}
        title="Opciones de diseño"
        aria-label="Opciones de diseño"
      >
        <WrapIcon mode={values.wrap} size={20} />
      </button>

      {isOpen && (
        <div className="veyra-image-layout-popover" role="dialog" aria-label="Opciones de diseño">
          <div className="veyra-image-layout-header">
            <span className="veyra-image-layout-title">Opciones de diseño</span>
            <button
              type="button"
              onClick={onClose}
              className="veyra-image-layout-close"
              aria-label="Cerrar opciones de diseño"
            >
              <X size={14} />
            </button>
          </div>

          <div className="veyra-image-layout-section">
            <div className="veyra-image-wrap-grid veyra-image-wrap-grid-3">
              {COMPACT_WRAP_OPTIONS.map((opt) => (
                <button
                  key={opt.mode}
                  type="button"
                  onClick={() => onSelectWrap(opt.mode)}
                  className={`veyra-image-wrap-tile veyra-image-wrap-tile-labeled${
                    values.wrap === opt.mode ? ' is-selected' : ''
                  }`}
                  title={opt.label}
                  aria-label={opt.label}
                >
                  <WrapIcon mode={opt.mode} size={22} />
                  <span>{opt.shortLabel}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="veyra-image-layout-side-row">
            <span className="veyra-image-layout-side-label">Posición:</span>
            <div className="veyra-image-layout-side-pills">
              <button
                type="button"
                onClick={() => onChangeAlign('left')}
                className={`veyra-image-side-pill${activeAlign === 'left' ? ' is-selected' : ''}`}
                title="Alinear a la izquierda"
              >
                Izq.
              </button>
              <button
                type="button"
                onClick={() => onChangeAlign('center')}
                className={`veyra-image-side-pill${activeAlign === 'center' ? ' is-selected' : ''}`}
                title="Centrar imagen"
              >
                Centro
              </button>
              <button
                type="button"
                onClick={() => onChangeAlign('right')}
                className={`veyra-image-side-pill${activeAlign === 'right' ? ' is-selected' : ''}`}
                title="Alinear a la derecha"
              >
                Der.
              </button>
            </div>
          </div>

          {isFreeWrap && (
            <>
              <div className="veyra-image-layout-radios">
                <label className="veyra-image-radio-row">
                  <input
                    type="radio"
                    name="veyra-img-pos-mode"
                    checked={values.posMode === 'paragraph'}
                    onChange={() => onChangePosMode('paragraph')}
                  />
                  <span>Mover con el texto</span>
                </label>
                <label className="veyra-image-radio-row">
                  <input
                    type="radio"
                    name="veyra-img-pos-mode"
                    checked={values.posMode === 'page'}
                    onChange={() => onChangePosMode('page')}
                  />
                  <span>Ajustar posición en la página</span>
                </label>
              </div>

              <div className="veyra-image-layout-side-row">
                <span className="veyra-image-layout-side-label">Capa:</span>
                <div className="veyra-image-layout-side-pills">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateAttrs({ zOrder: Math.min(5, (values.zOrder || 0) + 1) })
                    }
                    className="veyra-image-side-pill"
                    title="Traer al frente"
                  >
                    <ArrowUpToLine size={11} />
                    <span>Al frente</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateAttrs({ zOrder: Math.max(-5, (values.zOrder || 0) - 1) })
                    }
                    className="veyra-image-side-pill"
                    title="Enviar atrás"
                  >
                    <ArrowDownToLine size={11} />
                    <span>Atrás</span>
                  </button>
                  {hasMoved && (
                    <button
                      type="button"
                      onClick={onResetPosition}
                      className="veyra-image-side-pill"
                      title="Restablecer posición"
                      aria-label="Restablecer posición"
                    >
                      <RotateCcw size={11} />
                    </button>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
