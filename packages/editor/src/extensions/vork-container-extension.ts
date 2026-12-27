import { mergeAttributes, Node, VueNodeViewRenderer } from '@tiptap/vue-3';
import VorkContainerNodeView from '../VorkContainerNodeView.vue';

export type VorkContainerType = 'card' | 'collapsible';

export interface IVorkContainerAttrs {
  containerType: VorkContainerType;
  title: string;
  subtitle: string;
  defaultOpen: boolean;
  padding: 'sm' | 'md' | 'lg';
}

declare module '@tiptap/vue-3' {
  interface Commands<ReturnType> {
    vorkContainer: {
      insertVorkContainer: (
        containerType: VorkContainerType,
        options?: Partial<Omit<IVorkContainerAttrs, 'containerType'>>,
      ) => ReturnType;
    };
  }
}

export const VorkContainerExtension = Node.create({
  name: 'vorkContainer',
  group: 'block',
  content: 'block+',
  defining: true,
  isolating: false,

  addAttributes() {
    return {
      containerType: {
        default: 'card',
        parseHTML: (el) =>
          el.getAttribute('data-container-type') === 'collapsible' ? 'collapsible' : 'card',
        renderHTML: (attrs) => ({
          'data-container-type': String(attrs.containerType ?? 'card'),
        }),
      },
      title: {
        default: '提示卡片',
        parseHTML: (el) => el.getAttribute('data-title') ?? '提示卡片',
        renderHTML: (attrs) => ({ 'data-title': String(attrs.title ?? '') }),
      },
      subtitle: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-subtitle') ?? '',
        renderHTML: (attrs) => ({ 'data-subtitle': String(attrs.subtitle ?? '') }),
      },
      defaultOpen: {
        default: true,
        parseHTML: (el) => el.getAttribute('data-default-open') !== 'false',
        renderHTML: (attrs) => ({
          'data-default-open': attrs.defaultOpen === false ? 'false' : 'true',
        }),
      },
      padding: {
        default: 'md',
        parseHTML: (el) => el.getAttribute('data-padding') ?? 'md',
        renderHTML: (attrs) => ({ 'data-padding': String(attrs.padding ?? 'md') }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="vork-container"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'vork-container' }), 0];
  },

  addNodeView() {
    return VueNodeViewRenderer(VorkContainerNodeView);
  },

  addCommands() {
    return {
      insertVorkContainer:
        (containerType, options) =>
        ({ commands }) => {
          const isCollapsible = containerType === 'collapsible';
          return commands.insertContent({
            type: this.name,
            attrs: {
              containerType,
              title: options?.title ?? (isCollapsible ? '点击展开详细说明' : '信息卡片'),
              subtitle: options?.subtitle ?? (isCollapsible ? '' : '可在卡片内继续输入协同富文本'),
              defaultOpen: options?.defaultOpen ?? true,
              padding: options?.padding ?? 'md',
            },
            content: [{ type: 'paragraph' }],
          });
        },
    };
  },
});
