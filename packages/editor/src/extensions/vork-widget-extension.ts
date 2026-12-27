import { mergeAttributes, Node } from '@tiptap/vue-3';
import { VueNodeViewRenderer } from '@tiptap/vue-3';
import VorkWidgetNodeView from '../VorkWidgetNodeView.vue';
import { cloneWidgetProps, getVorkWidgetDefinition } from '../vork-widget-registry';

export interface IVorkWidgetAttrs {
  widgetType: string;
  widgetProps: Record<string, unknown>;
  slotText: string;
  demoMode: boolean;
}

declare module '@tiptap/vue-3' {
  interface Commands<ReturnType> {
    vorkWidget: {
      insertVorkWidget: (
        widgetType: string,
        options?: { demoMode?: boolean; props?: Record<string, unknown>; slotText?: string },
      ) => ReturnType;
    };
  }
}

export const VorkWidgetExtension = Node.create({
  name: 'vorkWidget',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      widgetType: {
        default: 'stat-card',
        parseHTML: (el) => el.getAttribute('data-widget-type') ?? 'stat-card',
        renderHTML: (attrs) => ({ 'data-widget-type': String(attrs.widgetType ?? 'stat-card') }),
      },
      widgetProps: {
        default: {},
        parseHTML: (el) => {
          const raw = el.getAttribute('data-widget-props');
          if (!raw) return {};
          try {
            const parsed = JSON.parse(raw) as unknown;
            return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
              ? (parsed as Record<string, unknown>)
              : {};
          } catch {
            return {};
          }
        },
        renderHTML: (attrs) => ({
          'data-widget-props': JSON.stringify(attrs.widgetProps ?? {}),
        }),
      },
      slotText: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-slot-text') ?? '',
        renderHTML: (attrs) => ({ 'data-slot-text': String(attrs.slotText ?? '') }),
      },
      demoMode: {
        default: false,
        parseHTML: (el) => el.getAttribute('data-demo-mode') === 'true',
        renderHTML: (attrs) => ({ 'data-demo-mode': attrs.demoMode ? 'true' : 'false' }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="vork-widget"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'vork-widget' })];
  },

  addNodeView() {
    return VueNodeViewRenderer(VorkWidgetNodeView);
  },

  addCommands() {
    return {
      insertVorkWidget:
        (widgetType, options) =>
        ({ commands }) => {
          const def = getVorkWidgetDefinition(widgetType);
          const widgetProps = options?.props
            ? cloneWidgetProps(options.props)
            : def
              ? cloneWidgetProps(def.defaultProps)
              : {};
          const slotText = options?.slotText ?? def?.defaultSlotText ?? '';
          const demoMode = options?.demoMode ?? def?.category === 'interactive';
          return commands.insertContent([
            {
              type: this.name,
              attrs: {
                widgetType,
                widgetProps,
                slotText,
                demoMode,
              },
            },
            { type: 'paragraph' },
          ]);
        },
    };
  },
});
