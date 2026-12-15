import { Extension } from '@tiptap/core';

export type DocParagraphStyleValue = 'title' | 'subtitle';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    docParagraphStyle: {
      setDocStyle: (style: DocParagraphStyleValue) => ReturnType;
      unsetDocStyle: () => ReturnType;
      toggleDocStyle: (style: DocParagraphStyleValue) => ReturnType;
    };
  }
}

/**
 * Extensión compatible con Yjs y documentos existentes que añade los estilos
 * semánticos de documento `Title` y `Subtitle` como atributo en `paragraph`
 * (`data-doc-style="title" | "subtitle"`).
 *
 * Al reutilizar el nodo `paragraph`, no modifica la jerarquía H1/H2/H3 ni
 * requiere migraciones de esquema.
 */
export const DocParagraphStyle = Extension.create({
  name: 'docParagraphStyle',

  addGlobalAttributes() {
    return [
      {
        types: ['paragraph'],
        attributes: {
          docStyle: {
            default: null,
            parseHTML: (element) => {
              const raw = element.getAttribute('data-doc-style');
              return raw === 'title' || raw === 'subtitle' ? raw : null;
            },
            renderHTML: (attributes) => {
              if (attributes.docStyle !== 'title' && attributes.docStyle !== 'subtitle') {
                return {};
              }
              return {
                'data-doc-style': attributes.docStyle,
              };
            },
          },
        },
      },
    ];
  },

  addCommands() {
    return {
      setDocStyle:
        (style: DocParagraphStyleValue) =>
        ({ chain }) => {
          return chain().setNode('paragraph', { docStyle: style }).run();
        },
      unsetDocStyle:
        () =>
        ({ commands }) => {
          return commands.updateAttributes('paragraph', { docStyle: null });
        },
      toggleDocStyle:
        (style: DocParagraphStyleValue) =>
        ({ editor, chain }) => {
          if (editor.isActive('paragraph', { docStyle: style })) {
            return chain().updateAttributes('paragraph', { docStyle: null }).run();
          }
          return chain().setNode('paragraph', { docStyle: style }).run();
        },
    };
  },

  addKeyboardShortcuts() {
    return {
      Enter: ({ editor }) => {
        const { state } = editor;
        const { selection } = state;
        if (!selection.empty) return false;

        const { $from } = selection;
        const parent = $from.parent;
        if (
          parent.type.name !== 'paragraph' ||
          (parent.attrs.docStyle !== 'title' && parent.attrs.docStyle !== 'subtitle')
        ) {
          return false;
        }

        // Al presionar Enter al final de un Title/Subtitle, el siguiente párrafo inicia como Normal
        if ($from.parentOffset === parent.content.size) {
          return editor
            .chain()
            .splitBlock()
            .updateAttributes('paragraph', { docStyle: null })
            .run();
        }

        return false;
      },
    };
  },
});
