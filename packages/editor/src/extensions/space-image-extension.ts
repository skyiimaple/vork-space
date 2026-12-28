import { mergeAttributes, Node } from '@tiptap/vue-3';

export interface ISpaceImageAttrs {
  src: string;
  alt?: string;
  title?: string;
}

declare module '@tiptap/vue-3' {
  interface Commands<ReturnType> {
    spaceImage: {
      setSpaceImage: (options: ISpaceImageAttrs) => ReturnType;
    };
  }
}

export const SpaceImageExtension = Node.create({
  name: 'image',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      src: {
        default: null,
        parseHTML: (el) => el.getAttribute('src'),
        renderHTML: (attrs) => (attrs.src ? { src: String(attrs.src) } : {}),
      },
      alt: {
        default: '',
        parseHTML: (el) => el.getAttribute('alt') ?? '',
        renderHTML: (attrs) => ({ alt: String(attrs.alt ?? '') }),
      },
      title: {
        default: null,
        parseHTML: (el) => el.getAttribute('title'),
        renderHTML: (attrs) => (attrs.title ? { title: String(attrs.title) } : {}),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'img[src]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'img',
      mergeAttributes(HTMLAttributes, {
        class: 'vs-editor-image',
        loading: 'lazy',
      }),
    ];
  },

  addCommands() {
    return {
      setSpaceImage:
        (options) =>
        ({ commands }) => {
          if (!options.src?.trim()) return false;
          return commands.insertContent({
            type: this.name,
            attrs: {
              src: options.src.trim(),
              alt: options.alt ?? '',
              title: options.title ?? null,
            },
          });
        },
    };
  },
});
