import type { IEditorSpacePlugin } from './extensions/vork-plugin-extension';
import { getVorkWidgetDefinition } from './vork-widget-registry';

export interface ITiptapMark {
  type: string;
  attrs?: Record<string, unknown>;
}

export interface ITiptapNode {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: ITiptapMark[];
  content?: ITiptapNode[];
}

export interface IDocumentExportOptions {
  title: string;
  updatedAt?: string;
  contentJson: Record<string, unknown>;
  plugins?: readonly IEditorSpacePlugin[];
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeMarkdownTableCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n+/g, '<br>');
}

function formatPropValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'boolean') return value ? '是' : '否';
  if (typeof value === 'number' || typeof value === 'string') return String(value).trim();
  if (Array.isArray(value)) {
    if (value.length === 0) return '';
    return value
      .slice(0, 6)
      .map((item) => {
        if (item && typeof item === 'object') {
          const record = item as Record<string, unknown>;
          return String(record.label ?? record.title ?? record.name ?? record.value ?? '').trim();
        }
        return String(item).trim();
      })
      .filter(Boolean)
      .join('、');
  }
  try {
    return JSON.stringify(value);
  } catch {
    return '';
  }
}

function extractReadableWidgetEntries(
  widgetType: string,
  widgetProps: Record<string, unknown>,
  slotText: string,
): Array<{ label: string; value: string }> {
  const def = getVorkWidgetDefinition(widgetType);
  const entries: Array<{ label: string; value: string }> = [];

  if (def && def.fields.length > 0) {
    for (const field of def.fields) {
      const raw = widgetProps[field.key];
      const formatted = formatPropValue(raw);
      if (formatted) {
        entries.push({ label: field.label, value: formatted });
      }
    }
  } else {
    for (const [key, raw] of Object.entries(widgetProps)) {
      const formatted = formatPropValue(raw);
      if (formatted) {
        entries.push({ label: key, value: formatted });
      }
    }
  }

  if (slotText.trim()) {
    entries.push({ label: '内容', value: slotText.trim() });
  }

  return entries.slice(0, 8);
}

function serializeInlineMarkdown(nodes?: ITiptapNode[]): string {
  if (!nodes || nodes.length === 0) return '';
  return nodes
    .map((node) => {
      if (node.type === 'hardBreak') return '  \n';
      if (node.type === 'image') {
        const src = String(node.attrs?.src ?? '').trim();
        const alt = String(node.attrs?.alt ?? '').trim();
        return src ? `![${alt}](${src})` : '';
      }
      if (node.type === 'text') {
        let text = node.text ?? '';
        const marks = node.marks ?? [];
        const hasCode = marks.some((m) => m.type === 'code');
        if (hasCode) {
          const safeCode = text.replace(/`/g, '\\`');
          text = `\`${safeCode}\``;
        }
        for (const mark of marks) {
          if (mark.type === 'bold') {
            text = `**${text}**`;
          } else if (mark.type === 'italic') {
            text = `*${text}*`;
          } else if (mark.type === 'strike') {
            text = `~~${text}~~`;
          } else if (mark.type === 'link') {
            const href = String(mark.attrs?.href ?? '').trim();
            if (href) {
              text = `[${text}](${href})`;
            }
          }
        }
        return text;
      }
      if (node.content) {
        return serializeInlineMarkdown(node.content);
      }
      return '';
    })
    .join('');
}

function serializeTableMarkdown(node: ITiptapNode): string {
  const rows = (node.content ?? []).filter((r) => r.type === 'tableRow');
  if (rows.length === 0) return '';

  const matrix = rows.map((row) =>
    (row.content ?? []).map((cell) => {
      const cellText = (cell.content ?? [])
        .map((child) => serializeInlineMarkdown(child.content))
        .filter(Boolean)
        .join(' ');
      return escapeMarkdownTableCell(cellText.trim());
    }),
  );

  const colCount = Math.max(...matrix.map((r) => r.length), 1);
  const normalizeRow = (cells: string[]): string => {
    const padded = Array.from({ length: colCount }, (_, idx) => cells[idx] ?? '');
    return `| ${padded.join(' | ')} |`;
  };

  const headerRow = normalizeRow(matrix[0] ?? []);
  const dividerRow = `| ${Array.from({ length: colCount }, () => '---').join(' | ')} |`;
  const bodyRows = matrix.slice(1).map(normalizeRow);
  return [headerRow, dividerRow, ...bodyRows].join('\n');
}

function serializeBlocksMarkdown(
  nodes: ITiptapNode[] | undefined,
  plugins: readonly IEditorSpacePlugin[],
  indent = '',
): string {
  if (!nodes || nodes.length === 0) return '';
  const blocks: string[] = [];

  for (const node of nodes) {
    switch (node.type) {
      case 'heading': {
        const level = Math.min(6, Math.max(1, Number(node.attrs?.level ?? 1)));
        const text = serializeInlineMarkdown(node.content).trim();
        if (text) {
          blocks.push(`${indent}${'#'.repeat(level)} ${text}`);
        }
        break;
      }

      case 'paragraph': {
        const text = serializeInlineMarkdown(node.content);
        if (text.trim()) {
          blocks.push(`${indent}${text}`);
        }
        break;
      }

      case 'bulletList': {
        const lines: string[] = [];
        for (const item of node.content ?? []) {
          const itemLines = serializeListItemMarkdown(item, plugins, indent, '- ');
          if (itemLines) lines.push(itemLines);
        }
        if (lines.length > 0) blocks.push(lines.join('\n'));
        break;
      }

      case 'orderedList': {
        const start = Number(node.attrs?.start ?? 1);
        const lines: string[] = [];
        (node.content ?? []).forEach((item, index) => {
          const itemLines = serializeListItemMarkdown(item, plugins, indent, `${start + index}. `);
          if (itemLines) lines.push(itemLines);
        });
        if (lines.length > 0) blocks.push(lines.join('\n'));
        break;
      }

      case 'taskList': {
        const lines: string[] = [];
        for (const item of node.content ?? []) {
          const checked = Boolean(item.attrs?.checked);
          const itemLines = serializeListItemMarkdown(
            item,
            plugins,
            indent,
            checked ? '- [x] ' : '- [ ] ',
          );
          if (itemLines) lines.push(itemLines);
        }
        if (lines.length > 0) blocks.push(lines.join('\n'));
        break;
      }

      case 'blockquote': {
        const inner = serializeBlocksMarkdown(node.content, plugins, '');
        if (inner) {
          const quoted = inner
            .split('\n')
            .map((line) => `${indent}> ${line}`)
            .join('\n');
          blocks.push(quoted);
        }
        break;
      }

      case 'codeBlock': {
        const language = String(node.attrs?.language ?? '').trim();
        const code = (node.content ?? []).map((n) => n.text ?? '').join('');
        blocks.push(`${indent}\`\`\`${language}\n${code}\n${indent}\`\`\``);
        break;
      }

      case 'horizontalRule': {
        blocks.push(`${indent}---`);
        break;
      }

      case 'image': {
        const src = String(node.attrs?.src ?? '').trim();
        const alt = String(node.attrs?.alt ?? '').trim();
        if (src) {
          blocks.push(`${indent}![${alt}](${src})`);
        }
        break;
      }

      case 'table': {
        const tableMd = serializeTableMarkdown(node);
        if (tableMd) blocks.push(tableMd);
        break;
      }

      case 'vorkContainer': {
        const containerType = String(node.attrs?.containerType ?? 'card');
        const title = String(node.attrs?.title ?? '信息卡片').trim();
        const subtitle = String(node.attrs?.subtitle ?? '').trim();
        const inner = serializeBlocksMarkdown(node.content, plugins, '');
        if (containerType === 'collapsible') {
          const summary = title || '点击展开详情';
          blocks.push(
            `<details>\n<summary>${escapeHtml(summary)}</summary>\n\n${inner}\n\n</details>`,
          );
        } else {
          const headLines = [`> **${title}**`];
          if (subtitle) headLines.push(`> *${subtitle}*`);
          if (inner) {
            headLines.push('>');
            headLines.push(...inner.split('\n').map((line) => (line ? `> ${line}` : '>')));
          }
          blocks.push(headLines.join('\n'));
        }
        break;
      }

      case 'vorkWidget': {
        const widgetType = String(node.attrs?.widgetType ?? 'widget');
        const def = getVorkWidgetDefinition(widgetType);
        const widgetProps =
          node.attrs?.widgetProps && typeof node.attrs.widgetProps === 'object'
            ? (node.attrs.widgetProps as Record<string, unknown>)
            : {};
        const slotText = String(node.attrs?.slotText ?? '');
        const title = def ? `${def.label} (${def.componentName})` : widgetType;
        const entries = extractReadableWidgetEntries(widgetType, widgetProps, slotText);
        const lines = [`> **[组件 · ${title}]**`];
        for (const entry of entries) {
          lines.push(`> - ${entry.label}：${entry.value}`);
        }
        blocks.push(lines.join('\n'));
        break;
      }

      case 'vorkPlugin': {
        const pluginId = String(node.attrs?.pluginId ?? '');
        const fallbackName = String(node.attrs?.pluginName ?? 'VorkHub 插件');
        const plugin = plugins.find((p) => p.id === pluginId);
        const name = plugin?.name || fallbackName;
        const lines = [`> **[VorkHub 插件 · ${name}]**`];
        if (plugin?.description) {
          lines.push(`> ${plugin.description}`);
        }
        if (plugin?.htmlContent) {
          lines.push('');
          lines.push('<details>');
          lines.push(`<summary>查看「${escapeHtml(name)}」HTML 源码</summary>`);
          lines.push('');
          lines.push('```html');
          lines.push(plugin.htmlContent.trim());
          lines.push('```');
          lines.push('</details>');
        }
        blocks.push(lines.join('\n'));
        break;
      }

      default: {
        if (node.content) {
          const nested = serializeBlocksMarkdown(node.content, plugins, indent);
          if (nested) blocks.push(nested);
        }
        break;
      }
    }
  }

  return blocks.join('\n\n');
}

function serializeListItemMarkdown(
  item: ITiptapNode,
  plugins: readonly IEditorSpacePlugin[],
  indent: string,
  prefix: string,
): string {
  const children = item.content ?? [];
  if (children.length === 0) return '';

  const parts: string[] = [];
  const nextIndent = `${indent}  `;

  children.forEach((child, idx) => {
    if (idx === 0 && child.type === 'paragraph') {
      parts.push(`${indent}${prefix}${serializeInlineMarkdown(child.content)}`);
    } else if (
      child.type === 'bulletList' ||
      child.type === 'orderedList' ||
      child.type === 'taskList'
    ) {
      const nested = serializeBlocksMarkdown([child], plugins, nextIndent);
      if (nested) parts.push(nested);
    } else {
      const block = serializeBlocksMarkdown([child], plugins, nextIndent);
      if (block) {
        parts.push(idx === 0 ? `${indent}${prefix}${block.trimStart()}` : block);
      }
    }
  });

  return parts.join('\n');
}

export function exportDocumentToMarkdown(options: IDocumentExportOptions): string {
  const doc = options.contentJson as ITiptapNode;
  const plugins = options.plugins ?? [];
  const title = options.title.trim() || '未命名文档';
  const body = serializeBlocksMarkdown(doc.content, plugins).trim();
  return body ? `# ${title}\n\n${body}\n` : `# ${title}\n`;
}

function serializeInlineHtml(nodes?: ITiptapNode[]): string {
  if (!nodes || nodes.length === 0) return '';
  return nodes
    .map((node) => {
      if (node.type === 'hardBreak') return '<br>';
      if (node.type === 'image') {
        const src = escapeHtml(String(node.attrs?.src ?? '').trim());
        const alt = escapeHtml(String(node.attrs?.alt ?? '').trim());
        return src ? `<img class="vs-exp-image" src="${src}" alt="${alt}" />` : '';
      }
      if (node.type === 'text') {
        let html = escapeHtml(node.text ?? '');
        const marks = node.marks ?? [];
        for (const mark of marks) {
          if (mark.type === 'code') {
            html = `<code>${html}</code>`;
          } else if (mark.type === 'bold') {
            html = `<strong>${html}</strong>`;
          } else if (mark.type === 'italic') {
            html = `<em>${html}</em>`;
          } else if (mark.type === 'strike') {
            html = `<s>${html}</s>`;
          } else if (mark.type === 'link') {
            const href = escapeHtml(String(mark.attrs?.href ?? ''));
            if (href) {
              html = `<a href="${href}" target="_blank" rel="noopener noreferrer">${html}</a>`;
            }
          }
        }
        return html;
      }
      if (node.content) {
        return serializeInlineHtml(node.content);
      }
      return '';
    })
    .join('');
}

function serializeBlocksHtml(
  nodes: ITiptapNode[] | undefined,
  plugins: readonly IEditorSpacePlugin[],
): string {
  if (!nodes || nodes.length === 0) return '';
  return nodes
    .map((node) => {
      switch (node.type) {
        case 'heading': {
          const level = Math.min(6, Math.max(1, Number(node.attrs?.level ?? 1)));
          return `<h${level}>${serializeInlineHtml(node.content)}</h${level}>`;
        }
        case 'paragraph': {
          const inner = serializeInlineHtml(node.content);
          return inner ? `<p>${inner}</p>` : '<p><br></p>';
        }
        case 'bulletList': {
          const items = (node.content ?? [])
            .map((li) => `<li>${serializeBlocksHtml(li.content, plugins)}</li>`)
            .join('');
          return `<ul>${items}</ul>`;
        }
        case 'orderedList': {
          const start = Number(node.attrs?.start ?? 1);
          const startAttr = start !== 1 ? ` start="${start}"` : '';
          const items = (node.content ?? [])
            .map((li) => `<li>${serializeBlocksHtml(li.content, plugins)}</li>`)
            .join('');
          return `<ol${startAttr}>${items}</ol>`;
        }
        case 'taskList': {
          const items = (node.content ?? [])
            .map((li) => {
              const checked = Boolean(li.attrs?.checked);
              return `<li class="vs-exp-task${checked ? ' is-checked' : ''}"><input type="checkbox" disabled${checked ? ' checked' : ''} /><div>${serializeBlocksHtml(li.content, plugins)}</div></li>`;
            })
            .join('');
          return `<ul class="vs-exp-task-list">${items}</ul>`;
        }
        case 'blockquote': {
          return `<blockquote>${serializeBlocksHtml(node.content, plugins)}</blockquote>`;
        }
        case 'codeBlock': {
          const language = escapeHtml(String(node.attrs?.language ?? '').trim());
          const code = escapeHtml((node.content ?? []).map((n) => n.text ?? '').join(''));
          const classAttr = language ? ` class="language-${language}"` : '';
          return `<pre><code${classAttr}>${code}</code></pre>`;
        }
        case 'horizontalRule': {
          return '<hr />';
        }
        case 'image': {
          const src = escapeHtml(String(node.attrs?.src ?? '').trim());
          const alt = escapeHtml(String(node.attrs?.alt ?? '').trim());
          return src
            ? `<figure class="vs-exp-figure"><img class="vs-exp-image" src="${src}" alt="${alt}" /></figure>`
            : '';
        }
        case 'table': {
          const rows = (node.content ?? [])
            .filter((r) => r.type === 'tableRow')
            .map((row) => {
              const cells = (row.content ?? [])
                .map((cell) => {
                  const tag = cell.type === 'tableHeader' ? 'th' : 'td';
                  return `<${tag}>${serializeBlocksHtml(cell.content, plugins)}</${tag}>`;
                })
                .join('');
              return `<tr>${cells}</tr>`;
            })
            .join('');
          return `<div class="vs-exp-table-wrap"><table>${rows}</table></div>`;
        }
        case 'vorkContainer': {
          const containerType = String(node.attrs?.containerType ?? 'card');
          const title = escapeHtml(String(node.attrs?.title ?? '信息卡片'));
          const subtitle = escapeHtml(String(node.attrs?.subtitle ?? ''));
          const defaultOpen = node.attrs?.defaultOpen !== false;
          const inner = serializeBlocksHtml(node.content, plugins);
          if (containerType === 'collapsible') {
            return `<details class="vs-exp-collapsible"${defaultOpen ? ' open' : ''}><summary>${title}</summary><div class="vs-exp-collapsible__body">${inner}</div></details>`;
          }
          return `<section class="vs-exp-card"><div class="vs-exp-card__head"><strong>${title}</strong>${subtitle ? `<span>${subtitle}</span>` : ''}</div><div class="vs-exp-card__body">${inner}</div></section>`;
        }
        case 'vorkWidget': {
          const widgetType = String(node.attrs?.widgetType ?? 'widget');
          const def = getVorkWidgetDefinition(widgetType);
          const widgetProps =
            node.attrs?.widgetProps && typeof node.attrs.widgetProps === 'object'
              ? (node.attrs.widgetProps as Record<string, unknown>)
              : {};
          const slotText = String(node.attrs?.slotText ?? '');
          const label = escapeHtml(def?.label ?? widgetType);
          const compName = escapeHtml(def?.componentName ?? widgetType);
          const entries = extractReadableWidgetEntries(widgetType, widgetProps, slotText);
          const rows = entries
            .map(
              (entry) =>
                `<div class="vs-exp-widget__row"><span class="vs-exp-widget__key">${escapeHtml(entry.label)}</span><span class="vs-exp-widget__val">${escapeHtml(entry.value)}</span></div>`,
            )
            .join('');
          return `<section class="vs-exp-widget"><div class="vs-exp-widget__head"><span class="vs-exp-widget__badge">${compName}</span><strong>${label}</strong></div>${rows ? `<div class="vs-exp-widget__grid">${rows}</div>` : ''}</section>`;
        }
        case 'vorkPlugin': {
          const pluginId = String(node.attrs?.pluginId ?? '');
          const fallbackName = String(node.attrs?.pluginName ?? 'VorkHub 插件');
          const plugin = plugins.find((p) => p.id === pluginId);
          const name = escapeHtml(plugin?.name || fallbackName);
          const height = Number(node.attrs?.height ?? plugin?.defaultHeight ?? 320);
          if (plugin?.htmlContent) {
            return `<section class="vs-exp-plugin"><div class="vs-exp-plugin__head"><span>VorkHub 插件</span><strong>${name}</strong></div><iframe class="vs-exp-plugin__frame" sandbox="allow-scripts" style="height:${Math.max(120, height)}px" srcdoc="${escapeHtml(plugin.htmlContent)}"></iframe></section>`;
          }
          return `<section class="vs-exp-plugin vs-exp-plugin--missing"><div class="vs-exp-plugin__head"><span>VorkHub 插件</span><strong>${name}</strong></div><p class="vs-exp-plugin__note">该插件已被移除或未包含源码内容。</p></section>`;
        }
        default: {
          return node.content ? serializeBlocksHtml(node.content, plugins) : '';
        }
      }
    })
    .join('\n');
}

export function exportDocumentToHtml(options: IDocumentExportOptions): string {
  const doc = options.contentJson as ITiptapNode;
  const plugins = options.plugins ?? [];
  const title = options.title.trim() || '未命名文档';
  const safeTitle = escapeHtml(title);
  const updatedLabel = options.updatedAt ? escapeHtml(options.updatedAt) : '';
  const bodyHtml = serializeBlocksHtml(doc.content, plugins);

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle} - Vork Space</title>
  <style>
    :root {
      --bg: #faf8f5;
      --surface: #ffffff;
      --elevated: #f3efe9;
      --border: #e5dfd6;
      --text: #1c1917;
      --muted: #78716c;
      --accent: #f97316;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 40px 20px 72px;
      background: var(--bg);
      color: var(--text);
      font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
      font-size: 15px;
      line-height: 1.75;
    }
    .vs-exp-page {
      max-width: 820px;
      margin: 0 auto;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 40px 44px 56px;
      box-shadow: 0 6px 24px rgba(28, 25, 23, 0.04);
    }
    .vs-exp-header {
      padding-bottom: 16px;
      margin-bottom: 24px;
      border-bottom: 1px solid var(--border);
    }
    .vs-exp-title {
      margin: 0 0 8px;
      font-size: 30px;
      font-weight: 700;
      line-height: 1.25;
    }
    .vs-exp-meta {
      font-size: 12.5px;
      color: var(--muted);
    }
    h1 { font-size: 24px; margin: 22px 0 10px; line-height: 1.3; }
    h2 { font-size: 20px; margin: 20px 0 8px; line-height: 1.35; }
    h3 { font-size: 16px; margin: 16px 0 6px; }
    p { margin: 0 0 10px; }
    a { color: var(--accent); text-decoration: none; }
    a:hover { text-decoration: underline; }
    ul, ol { padding-left: 22px; margin: 6px 0 12px; }
    li { margin: 3px 0; }
    li > p { margin: 0; }
    blockquote {
      margin: 12px 0;
      padding: 8px 14px;
      border-left: 3px solid var(--accent);
      background: var(--elevated);
      border-radius: 0 6px 6px 0;
      color: #44403c;
    }
    blockquote p:last-child { margin-bottom: 0; }
    pre {
      margin: 12px 0;
      padding: 12px 14px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: #f5f2ed;
      overflow-x: auto;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 13px;
    }
    code {
      padding: 1px 5px;
      border-radius: 4px;
      background: var(--elevated);
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 0.9em;
    }
    pre code { padding: 0; background: transparent; }
    hr { border: none; border-top: 1px solid var(--border); margin: 16px 0; }
    .vs-exp-figure { margin: 14px 0; }
    .vs-exp-image { display: block; max-width: 100%; height: auto; border-radius: 8px; border: 1px solid var(--border); }
    .vs-exp-task-list { list-style: none; padding-left: 2px; }
    .vs-exp-task { display: flex; align-items: flex-start; gap: 8px; margin: 4px 0; }
    .vs-exp-task input { margin-top: 6px; accent-color: var(--accent); }
    .vs-exp-task.is-checked > div { color: var(--muted); text-decoration: line-through; }
    .vs-exp-table-wrap { overflow-x: auto; margin: 14px 0; }
    table { width: 100%; border-collapse: collapse; }
    th, td { border: 1px solid var(--border); padding: 8px 10px; text-align: left; vertical-align: top; }
    th { background: var(--elevated); font-weight: 600; }
    .vs-exp-card, .vs-exp-collapsible, .vs-exp-widget, .vs-exp-plugin {
      margin: 14px 0;
      border: 1px solid var(--border);
      border-radius: 10px;
      background: var(--surface);
      overflow: hidden;
      break-inside: avoid;
    }
    .vs-exp-card__head, .vs-exp-widget__head, .vs-exp-plugin__head {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 10px 14px;
      background: var(--elevated);
      border-bottom: 1px solid var(--border);
      font-size: 13.5px;
    }
    .vs-exp-card__head span { font-size: 12px; color: var(--muted); }
    .vs-exp-card__body { padding: 12px 14px; }
    .vs-exp-collapsible > summary {
      cursor: pointer;
      padding: 10px 14px;
      background: var(--elevated);
      font-weight: 600;
      font-size: 13.5px;
    }
    .vs-exp-collapsible__body { padding: 12px 14px; border-top: 1px solid var(--border); }
    .vs-exp-widget__badge {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11px;
      padding: 2px 6px;
      border-radius: 4px;
      background: rgba(249, 115, 22, 0.12);
      color: var(--accent);
      font-weight: 600;
    }
    .vs-exp-widget__grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 8px 16px;
      padding: 12px 14px;
    }
    .vs-exp-widget__row { display: flex; flex-direction: column; gap: 2px; font-size: 13px; }
    .vs-exp-widget__key { font-size: 11.5px; color: var(--muted); }
    .vs-exp-plugin__head span {
      font-size: 11px;
      padding: 1px 6px;
      border-radius: 999px;
      background: rgba(249, 115, 22, 0.12);
      color: var(--accent);
      font-weight: 600;
    }
    .vs-exp-plugin__frame { width: 100%; border: 0; display: block; background: #fff; }
    .vs-exp-plugin__note { margin: 0; padding: 12px 14px; font-size: 13px; color: var(--muted); }
    @media print {
      body { background: #ffffff; padding: 0; }
      .vs-exp-page {
        max-width: none;
        border: none;
        border-radius: 0;
        padding: 0;
        box-shadow: none;
      }
      @page { margin: 16mm; }
    }
  </style>
</head>
<body>
  <article class="vs-exp-page">
    <header class="vs-exp-header">
      <h1 class="vs-exp-title">${safeTitle}</h1>
      <div class="vs-exp-meta">导出自 Vork Space${updatedLabel ? ` · 更新于 ${updatedLabel}` : ''}</div>
    </header>
    <main class="vs-exp-content">
      ${bodyHtml}
    </main>
  </article>
</body>
</html>`;
}

export function sanitizeExportFilename(title: string, extension: string): string {
  const cleaned = title
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '_')
    .replace(/\s+/g, ' ')
    .slice(0, 80);
  const base = cleaned || '未命名文档';
  const ext = extension.startsWith('.') ? extension : `.${extension}`;
  return `${base}${ext}`;
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function printHtmlDocument(html: string): void {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const cleanup = (): void => {
    setTimeout(() => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    }, 300);
  };

  iframe.onload = () => {
    const win = iframe.contentWindow;
    if (!win) {
      cleanup();
      return;
    }
    win.addEventListener('afterprint', cleanup, { once: true });
    setTimeout(() => {
      win.focus();
      win.print();
    }, 150);
  };

  iframe.srcdoc = html;
}
