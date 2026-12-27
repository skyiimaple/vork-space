import type { ComputedRef, InjectionKey } from 'vue';
import { mergeAttributes, Node } from '@tiptap/vue-3';
import { VueNodeViewRenderer } from '@tiptap/vue-3';
import VorkPluginNodeView from '../VorkPluginNodeView.vue';

export interface IEditorSpacePlugin {
  id: string;
  name: string;
  description: string;
  icon: string;
  htmlContent: string;
  defaultHeight: number;
}

export const SPACE_PLUGINS_KEY: InjectionKey<ComputedRef<readonly IEditorSpacePlugin[]>> =
  Symbol('vork-space-plugins');

export interface IVorkPluginAttrs {
  pluginId: string;
  pluginName: string;
  height: number | null;
}

declare module '@tiptap/vue-3' {
  interface Commands<ReturnType> {
    vorkPlugin: {
      insertVorkPlugin: (options: {
        pluginId: string;
        pluginName?: string;
        height?: number | null;
      }) => ReturnType;
    };
  }
}

export const VorkPluginExtension = Node.create({
  name: 'vorkPlugin',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      pluginId: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-plugin-id') ?? '',
        renderHTML: (attrs) => ({ 'data-plugin-id': String(attrs.pluginId ?? '') }),
      },
      pluginName: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-plugin-name') ?? '',
        renderHTML: (attrs) => ({ 'data-plugin-name': String(attrs.pluginName ?? '') }),
      },
      height: {
        default: null,
        parseHTML: (el) => {
          const raw = el.getAttribute('data-plugin-height');
          if (!raw) return null;
          const num = Number(raw);
          return Number.isFinite(num) && num >= 100 ? num : null;
        },
        renderHTML: (attrs) => (attrs.height ? { 'data-plugin-height': String(attrs.height) } : {}),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="vork-plugin"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'vork-plugin' })];
  },

  addNodeView() {
    return VueNodeViewRenderer(VorkPluginNodeView);
  },

  addCommands() {
    return {
      insertVorkPlugin:
        (options) =>
        ({ commands }) => {
          return commands.insertContent([
            {
              type: this.name,
              attrs: {
                pluginId: options.pluginId,
                pluginName: options.pluginName ?? '',
                height: options.height ?? null,
              },
            },
            { type: 'paragraph' },
          ]);
        },
    };
  },
});
