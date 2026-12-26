import React, { useState, useRef, useEffect } from 'react';
import { NodeViewWrapper, NodeViewContent, type NodeViewProps } from '@tiptap/react';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { TextSelection } from '@tiptap/pm/state';
import { Check, ChevronRight, Image as ImageIcon, ListChecks, Plus, Trash2, X } from 'lucide-react';
import { useResolvedAttachmentSrc } from '../../../lib/storage';

interface CompletedTaskImage {
  src: string;
  alt: string;
}

interface CompletedTaskEntry {
  pos: number;
  text: string;
  images: CompletedTaskImage[];
}

const CompletedTaskThumbnail: React.FC<CompletedTaskImage> = ({ src, alt }) => {
  const { resolvedSrc } = useResolvedAttachmentSrc(src);
  if (!resolvedSrc) {
    return (
      <span className="veyra-task-list-completed-thumb-placeholder" aria-hidden="true">
        <ImageIcon size={14} />
      </span>
    );
  }
  return (
    <img
      src={resolvedSrc}
      alt={alt || 'Imagen de tarea'}
      className="veyra-task-list-completed-thumb"
      loading="lazy"
      draggable={false}
    />
  );
};

export const TaskListNodeView: React.FC<NodeViewProps> = ({
  node,
  updateAttributes,
  deleteNode,
  editor,
  getPos,
}) => {
  const savedTitle = (node.attrs.title as string) || '';
  const isCompletedCollapsed = node.attrs.completedCollapsed !== false;
  const [localTitle, setLocalTitle] = useState(savedTitle);
  const [_isEditingTitle, setIsEditingTitle] = useState(false);
  const [isHoveringCompleted, setIsHoveringCompleted] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const hoverCloseTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearHoverCloseTimeout = () => {
    if (hoverCloseTimeoutRef.current !== null) {
      clearTimeout(hoverCloseTimeoutRef.current);
      hoverCloseTimeoutRef.current = null;
    }
  };

  useEffect(() => {
    setLocalTitle(savedTitle);
  }, [savedTitle]);

  useEffect(() => {
    return () => {
      clearHoverCloseTimeout();
    };
  }, []);

  // Detectar si es una sublista anidada dentro de otro taskItem
  let isNested = false;
  let listPos: number | null = null;
  if (typeof getPos === 'function') {
    const pos = getPos();
    if (typeof pos === 'number') {
      listPos = pos;
      try {
        const resolved = editor.state.doc.resolve(pos);
        isNested = resolved.parent.type.name === 'taskItem';
      } catch {
        isNested = false;
      }
    }
  }

  // Calcular progreso y recopilar tareas completadas de este bloque
  let totalTasks = 0;
  let checkedTasks = 0;
  const completedItems: CompletedTaskEntry[] = [];

  node.forEach((child: ProseMirrorNode, offset: number) => {
    if (child.type.name === 'taskItem') {
      totalTasks++;
      if (child.attrs.checked) {
        checkedTasks++;
        if (!isNested && listPos !== null) {
          const images: CompletedTaskImage[] = [];
          child.descendants((desc) => {
            if (desc.type.name === 'image' && typeof desc.attrs.src === 'string' && desc.attrs.src) {
              images.push({
                src: desc.attrs.src,
                alt: typeof desc.attrs.alt === 'string' ? desc.attrs.alt : '',
              });
            }
          });
          completedItems.push({
            pos: listPos + 1 + offset,
            text: child.textBetween(0, child.content.size, ' ').trim(),
            images,
          });
        }
      }
    }
  });

  const pendingTasks = totalTasks - checkedTasks;

  const handleStartEdit = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsEditingTitle(true);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setLocalTitle(value);
    updateAttributes({ title: value });
  };

  const handleBlur = () => {
    setIsEditingTitle(false);
    const trimmed = localTitle.trim();
    if (trimmed !== localTitle) {
      setLocalTitle(trimmed);
      updateAttributes({ title: trimmed });
    }
  };

  const handleClearTitle = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setLocalTitle('');
    updateAttributes({ title: '' });
    setIsEditingTitle(false);
  };

  const handleDeleteList = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!editor.isEditable) return;
    deleteNode();
    editor.view.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    e.stopPropagation();
    if (e.key === 'Enter') {
      e.preventDefault();
      inputRef.current?.blur();
      // Mover el foco al primer elemento de la lista de tareas
      if (typeof getPos === 'function') {
        const pos = getPos();
        if (typeof pos === 'number') {
          editor.commands.focus(pos + 2);
        }
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      inputRef.current?.blur();
      editor.commands.focus();
    }
  };

  const handleToggleCompleted = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    clearHoverCloseTimeout();
    const nextCollapsed = !isCompletedCollapsed;
    if (nextCollapsed) {
      setIsHoveringCompleted(false);
    }
    updateAttributes({ completedCollapsed: nextCollapsed });
  };

  const handleCompletedMouseEnter = () => {
    clearHoverCloseTimeout();
    setIsHoveringCompleted(true);
  };

  const handleCompletedSectionMouseEnter = () => {
    if (isHoveringCompleted) {
      clearHoverCloseTimeout();
    }
  };

  const handleCompletedSectionMouseLeave = () => {
    clearHoverCloseTimeout();
    hoverCloseTimeoutRef.current = setTimeout(() => {
      setIsHoveringCompleted(false);
      hoverCloseTimeoutRef.current = null;
    }, 160);
  };

  const handleUncheckTask = (e: React.MouseEvent, item: CompletedTaskEntry) => {
    e.preventDefault();
    e.stopPropagation();
    if (!editor.isEditable) return;
    const currentNode = editor.state.doc.nodeAt(item.pos);
    if (!currentNode || currentNode.type.name !== 'taskItem') return;
    const tr = editor.state.tr.setNodeMarkup(item.pos, undefined, {
      ...currentNode.attrs,
      checked: false,
    });
    editor.view.dispatch(tr);
  };

  const handleDeleteCompletedTask = (e: React.MouseEvent, item: CompletedTaskEntry) => {
    e.preventDefault();
    e.stopPropagation();
    if (!editor.isEditable) return;
    const currentNode = editor.state.doc.nodeAt(item.pos);
    if (!currentNode || currentNode.type.name !== 'taskItem') return;

    const tr = editor.state.tr;
    if (node.childCount <= 1 && listPos !== null) {
      const paragraphType = editor.state.schema.nodes.paragraph;
      if (paragraphType) {
        tr.replaceWith(listPos, listPos + node.nodeSize, paragraphType.create());
      } else {
        tr.delete(listPos, listPos + node.nodeSize);
      }
    } else {
      tr.delete(item.pos, item.pos + currentNode.nodeSize);
    }
    editor.view.dispatch(tr);
  };

  const handleAddPendingTask = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!editor.isEditable || listPos === null) return;
    const taskItemType = editor.state.schema.nodes.taskItem;
    const paragraphType = editor.state.schema.nodes.paragraph;
    if (!taskItemType || !paragraphType) return;

    const newItem = taskItemType.create({ checked: false }, paragraphType.create());
    const tr = editor.state.tr.insert(listPos + 1, newItem);
    try {
      tr.setSelection(TextSelection.near(tr.doc.resolve(listPos + 3)));
    } catch {
      // Ignorar si no se puede resolver la selección
    }
    editor.view.dispatch(tr);
    editor.view.focus();
  };

  const hasTitle = Boolean(localTitle.trim());
  const showTitleRow = !isNested;
  const showCompletedSection = !isNested && checkedTasks > 0;
  const allCompleted = !isNested && pendingTasks === 0 && checkedTasks > 0;
  const isListCollapsed = !isNested && Boolean(node.attrs.collapsed);
  const isCompletedOpen = !isCompletedCollapsed || isHoveringCompleted;

  useEffect(() => {
    if (!showCompletedSection) {
      clearHoverCloseTimeout();
      setIsHoveringCompleted(false);
    }
  }, [showCompletedSection]);

  return (
    <NodeViewWrapper
      as="div"
      className={`veyra-task-list-wrapper${isNested ? ' is-nested' : ''}${hasTitle ? ' has-title' : ''}${showCompletedSection ? ' has-completed-tasks' : ''}${allCompleted ? ' all-tasks-completed' : ''}${isListCollapsed ? ' is-list-collapsed' : ''}`}
      data-type="taskList-wrapper"
    >
      {!isNested && (
        <div
          contentEditable={false}
          className={`veyra-task-list-header${showTitleRow ? ' is-visible' : ''}`}
          onMouseDown={(e) => {
            // Evitar que ProseMirror robe el foco al hacer clic en el header
            if ((e.target as HTMLElement).tagName !== 'INPUT') {
              e.stopPropagation();
            }
          }}
        >
          {showTitleRow ? (
            <div className="veyra-task-list-title-row">
              <button
                type="button"
                className="veyra-task-list-collapse-btn"
                onClick={() => updateAttributes({ collapsed: !isListCollapsed })}
                title={isListCollapsed ? 'Desplegar lista de tareas' : 'Contraer lista de tareas'}
                aria-label={isListCollapsed ? 'Desplegar lista de tareas' : 'Contraer lista de tareas'}
                aria-expanded={!isListCollapsed}
              >
                <ChevronRight
                  size={14}
                  className={`transition-transform duration-150 ${isListCollapsed ? '' : 'rotate-90'}`}
                />
              </button>
              <ListChecks className="veyra-task-list-icon" size={15} />
              <input
                ref={inputRef}
                type="text"
                className="veyra-task-list-title-input"
                value={localTitle}
                onChange={handleChange}
                onBlur={handleBlur}
                onKeyDown={handleKeyDown}
                onMouseDown={(e) => e.stopPropagation()}
                placeholder="Lista sin título"
                aria-label="Título de la lista de tareas"
              />
              {totalTasks > 0 && (
                <span
                  className={`veyra-task-list-counter${
                    checkedTasks === totalTasks ? ' is-complete' : ''
                  }`}
                >
                  {checkedTasks}/{totalTasks}
                </span>
              )}
              {hasTitle && (
                <button
                  type="button"
                  className="veyra-task-list-clear-btn"
                  onMouseDown={handleClearTitle}
                  title="Quitar título"
                  aria-label="Quitar título"
                >
                  <X size={13} />
                </button>
              )}
              {editor.isEditable && (
                <button
                  type="button"
                  className="veyra-task-list-delete-btn"
                  onMouseDown={handleDeleteList}
                  title="Eliminar lista de tareas"
                  aria-label="Eliminar lista de tareas"
                >
                  <Trash2 size={13} />
                </button>
              )}
            </div>
          ) : (
            <div className="veyra-task-list-compact-bar">
              <button
                type="button"
                className="veyra-task-list-add-title-btn"
                onMouseDown={handleStartEdit}
              >
                <Plus size={12} />
                <span>Añadir título</span>
              </button>
              {totalTasks > 0 && (
                <span
                  className={`veyra-task-list-counter${
                    checkedTasks === totalTasks ? ' is-complete' : ''
                  }`}
                >
                  {checkedTasks}/{totalTasks}
                </span>
              )}
            </div>
          )}
        </div>
      )}
      <div className="veyra-task-list-body-collapse">
        <div className="veyra-task-list-body-collapse-inner">
          <NodeViewContent data-type="taskList" data-title={savedTitle || undefined} />
        </div>
      </div>
      {allCompleted && editor.isEditable && (
        <div contentEditable={false} className="veyra-task-list-empty-pending">
          <button
            type="button"
            className="veyra-task-list-add-pending-btn"
            onMouseDown={handleAddPendingTask}
          >
            <Plus size={13} />
            <span>Añadir tarea pendiente</span>
          </button>
        </div>
      )}
      {showCompletedSection && (
        <div
          contentEditable={false}
          className={`veyra-task-list-completed-section${!isCompletedOpen ? ' is-collapsed' : ''}${!isCompletedCollapsed ? ' is-locked' : ''}`}
          onMouseDown={(e) => e.stopPropagation()}
          onMouseEnter={handleCompletedSectionMouseEnter}
          onMouseLeave={handleCompletedSectionMouseLeave}
        >
          <div
            className="veyra-task-list-completed-header"
            onMouseEnter={handleCompletedMouseEnter}
          >
            <button
              type="button"
              className={`veyra-task-list-completed-toggle${!isCompletedCollapsed ? ' is-locked' : ''}`}
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              onClick={handleToggleCompleted}
              aria-expanded={isCompletedOpen}
              title={!isCompletedCollapsed ? 'Desbloquear despliegue' : 'Bloquear despliegue abierto'}
            >
              <ChevronRight
                size={14}
                className={`veyra-task-list-completed-chevron${isCompletedOpen ? ' is-open' : ''}`}
              />
              <span>Completadas</span>
              <span className="veyra-task-list-completed-count">{checkedTasks}</span>
            </button>
          </div>
          <div
            className={`veyra-task-list-completed-collapse${isCompletedOpen ? ' is-open' : ''}`}
            aria-hidden={!isCompletedOpen}
          >
            <div className="veyra-task-list-completed-collapse-inner">
              <div className="veyra-task-list-completed-list">
                {completedItems.map((item) => (
                  <div key={item.pos} className="veyra-task-list-completed-item">
                    <button
                      type="button"
                      className="veyra-task-list-completed-checkbox"
                      onMouseDown={(e) => handleUncheckTask(e, item)}
                      title="Marcar como pendiente"
                      aria-label={`Marcar como pendiente: ${item.text || 'Tarea'}`}
                      disabled={!editor.isEditable}
                      tabIndex={!isCompletedOpen ? -1 : undefined}
                    >
                      <Check size={11} strokeWidth={3} />
                    </button>
                    <div className="veyra-task-list-completed-body">
                      {(item.text || item.images.length === 0) && (
                        <span
                          className={`veyra-task-list-completed-text${!item.text ? ' is-empty' : ''}`}
                        >
                          {item.text || 'Tarea sin texto'}
                        </span>
                      )}
                      {item.images.length > 0 && (
                        <div className="veyra-task-list-completed-thumbs">
                          {item.images.map((img, idx) => (
                            <CompletedTaskThumbnail key={`${item.pos}-img-${idx}`} src={img.src} alt={img.alt} />
                          ))}
                        </div>
                      )}
                    </div>
                    {editor.isEditable && (
                      <button
                        type="button"
                        className="veyra-task-list-completed-delete"
                        onMouseDown={(e) => handleDeleteCompletedTask(e, item)}
                        title="Eliminar tarea"
                        aria-label={`Eliminar tarea: ${item.text || 'Tarea'}`}
                        tabIndex={!isCompletedOpen ? -1 : undefined}
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                ))}
                <div className="veyra-task-list-completed-floating-lock">
                  <button
                    type="button"
                    className={`veyra-task-list-completed-lock-btn${!isCompletedCollapsed ? ' is-locked' : ''}`}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                    }}
                    onClick={handleToggleCompleted}
                    aria-pressed={!isCompletedCollapsed}
                    aria-label={!isCompletedCollapsed ? 'Desbloquear despliegue' : 'Bloquear despliegue abierto'}
                    title={!isCompletedCollapsed ? 'Desbloquear despliegue' : 'Bloquear despliegue abierto'}
                    tabIndex={!isCompletedOpen ? -1 : undefined}
                  >
                    <svg
                      width="13"
                      height="13"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.1"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className={`veyra-task-list-completed-lock${!isCompletedCollapsed ? ' is-locked' : ' is-unlocked'}`}
                      aria-hidden="true"
                    >
                      <path
                        className="veyra-lock-shackle"
                        d="M7 11V7a5 5 0 0 1 10 0v4"
                      />
                      <rect
                        className="veyra-lock-body"
                        x="3"
                        y="11"
                        width="18"
                        height="11"
                        rx="2.5"
                        ry="2.5"
                      />
                    </svg>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </NodeViewWrapper>
  );
};
