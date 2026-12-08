import React, { useState, useRef, useEffect } from 'react';
import { NodeViewWrapper, NodeViewContent, type NodeViewProps } from '@tiptap/react';
import { ListChecks, Plus, X } from 'lucide-react';

export const TaskListNodeView: React.FC<NodeViewProps> = ({
  node,
  updateAttributes,
  editor,
  getPos,
}) => {
  const savedTitle = (node.attrs.title as string) || '';
  const [localTitle, setLocalTitle] = useState(savedTitle);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setLocalTitle(savedTitle);
  }, [savedTitle]);

  // Detectar si es una sublista anidada dentro de otro taskItem
  let isNested = false;
  if (typeof getPos === 'function') {
    const pos = getPos();
    if (typeof pos === 'number') {
      try {
        const resolved = editor.state.doc.resolve(pos);
        isNested = resolved.parent.type.name === 'taskItem';
      } catch {
        isNested = false;
      }
    }
  }

  // Calcular progreso de tareas directas en este bloque
  let totalTasks = 0;
  let checkedTasks = 0;
  node.forEach((child) => {
    if (child.type.name === 'taskItem') {
      totalTasks++;
      if (child.attrs.checked) {
        checkedTasks++;
      }
    }
  });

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

  const hasTitle = Boolean(localTitle.trim());
  const showTitleRow = !isNested && (hasTitle || isEditingTitle);

  return (
    <NodeViewWrapper
      as="div"
      className={`veyra-task-list-wrapper${isNested ? ' is-nested' : ''}${hasTitle ? ' has-title' : ''}`}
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
                placeholder="Título de la lista..."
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
      <NodeViewContent data-type="taskList" data-title={savedTitle || undefined} />
    </NodeViewWrapper>
  );
};
