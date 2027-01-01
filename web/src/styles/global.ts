import { css } from '@linaria/core'

/** @public Linaria needs a name to emit these styles */
export const globals = css`
  :global() {
    @keyframes relay-fade-in {
      from {
        opacity: 0;
      }
      to {
        opacity: 1;
      }
    }
    :root {
      --relay-block-gap: 12px;
      --cds-body-01-font-family: var(--font-text);
      --cds-code-01-font-family: var(--font-code);
      --md-code-keyword: var(--code-keyword);
      --md-code-string: var(--code-string);
      --md-code-comment: var(--code-comment);
      --md-code-literal: var(--code-value);
      --md-code-attribute: var(--code-value);
      --md-code-function: var(--code-function);
      --md-code-property: var(--code-function);
      --md-code-type: var(--code-type);
      --md-code-variable: var(--code-variable);
      --md-code-tag: var(--code-variable);
      --md-code-regexp: var(--code-pattern);
      --md-code-invalid: var(--danger);
      --cds-background: var(--page);
      --cds-text-primary: var(--text);
      --cds-text-secondary: var(--muted);
      --cds-text-error: var(--danger);
      --cds-link-primary: var(--accent);
      --cds-icon-primary: var(--text);
      --cds-icon-secondary: var(--muted);
      --cds-border-subtle-01: var(--border);
      --cds-border-subtle-02: var(--border);
      --cds-border-interactive: var(--accent);
      --cds-focus: var(--accent);
      --cds-highlight: var(--selection);
      --cds-layer-01: var(--block);
      --cds-layer-hover-01: var(--hover);
      --cds-layer-accent-01: var(--block);
      --cds-layer-accent-hover-01: var(--hover);
      --cds-support-error: var(--danger);
      --cds-support-success: var(--accent);
    }
    .mantine-Spotlight-action[data-selected],
    .mantine-Spotlight-action:hover {
      background: var(--hover);
      color: var(--text);
    }
    :root[data-mantine-color-scheme='dark'] .cm-mermaid-block > svg {
      filter: invert(0.92) hue-rotate(180deg);
    }
    body {
      margin: 0;
    }
    @media (max-width: 48em) {
      .mantine-Input-input.mantine-Input-input {
        font-size: var(--size-input-phone);
      }
    }
    .cm-editor-host {
      display: block;
      overflow: visible;
    }
    .cm-editor-host__scroll,
    .cm-editor-host .cm-scroller {
      overflow: visible;
    }
    .cm-editor-host .cm-editor {
      height: auto;
      outline: none;
    }
    .cm-editor-host .cm-editor .cm-scroller {
      padding: 0;
    }
    .cm-editor-host .cm-editor .cm-content {
      max-width: none;
      margin: 0;
    }
    .cm-editor-host .cm-editor .cm-line {
      font-size: var(--size-reading);
      line-height: var(--line-reading);
    }
    .cm-editor-host .cm-editor .cm-heading--1 {
      font-size: var(--size-heading-1);
    }
    .cm-editor-host .cm-editor .cm-heading--2 {
      font-size: var(--size-heading-2);
    }
    .cm-editor-host .cm-editor .cm-heading--3 {
      font-size: var(--size-heading-3);
    }
    .cm-editor-host .cm-editor .cm-heading--4 {
      font-size: var(--size-heading-4);
    }
    .cm-editor-host .cm-editor .cm-footnote-def {
      font-size: calc(var(--size-reading) * 0.875);
    }
    .cm-editor-host .cm-editor.cm-editor:not(.cm-focused) .cm-scroller .cm-selectionBackground {
      background: var(--border-strong);
    }
    .cm-editor-host .cm-editor .cm-fenced-code {
      background: var(--code-block);
      font-size: var(--size-code);
      line-height: 1.5625rem;
      font-variant-ligatures: none;
    }
    .cm-editor-host .cm-editor .cm-fenced-code.relay-diff-added {
      background: var(--diff-added);
    }
    .cm-editor-host .cm-editor .cm-fenced-code.relay-diff-removed {
      background: var(--diff-removed);
    }
    .cm-editor-host .relay-diff-hunk {
      color: var(--code-function);
    }
    .cm-editor-host .relay-diff-header {
      color: var(--muted);
      font-weight: 600;
    }
    .cm-editor-host .cm-fenced-code:not(.cm-fenced-code + .cm-fenced-code) {
      padding-top: calc(var(--relay-block-gap) + 0.7em);
      clip-path: inset(
        var(--relay-block-gap) 0 0 0 round var(--radius-block) var(--radius-block) 0 0
      );
    }
    .cm-editor-host .cm-fenced-code:not(:has(+ .cm-fenced-code)) {
      padding-bottom: calc(var(--relay-block-gap) + 0.15em);
      clip-path: inset(
        0 0 var(--relay-block-gap) 0 round 0 0 var(--radius-block) var(--radius-block)
      );
    }
    .cm-editor-host .cm-fenced-code {
      position: relative;
    }
    .cm-editor-host .relay-copy {
      position: absolute;
      top: calc(var(--relay-block-gap) + 1.42em - 12px);
      right: 0.75em;
      display: grid;
      place-items: center;
      width: 24px;
      height: 24px;
      padding: 0;
      border: 0;
      border-radius: var(--radius-control);
      background: transparent;
      color: var(--muted);
      font-size: inherit;
      line-height: 1;
      cursor: pointer;
      opacity: 0.7;
    }
    .cm-editor-host .relay-copy:hover {
      background: var(--hover);
      color: var(--text);
      opacity: 1;
    }
    .cm-editor-host .relay-copy[data-state='copied'] {
      color: var(--accent);
      opacity: 1;
    }
    .cm-editor-host .relay-done {
      position: absolute;
      top: calc(var(--relay-block-gap) + 1.42em - 12px);
      right: calc(0.75em + 32px);
      display: inline-flex;
      align-items: center;
      gap: 4px;
      height: 24px;
      padding: 0 10px 0 8px;
      border: 1px solid var(--border);
      border-radius: 999px;
      background: var(--page);
      color: var(--text);
      font: inherit;
      font-size: 0.75rem;
      font-weight: 500;
      line-height: 1;
      cursor: pointer;
    }
    .cm-editor-host .relay-done:hover {
      background: var(--hover);
    }
    .cm-editor-host .relay-zoom {
      position: absolute;
      inset-block-start: 0.375rem;
      inset-inline-end: 3.125rem;
      display: grid;
      place-items: center;
      width: 1.55rem;
      height: 1.45rem;
      padding: 0;
      color: var(--cds-text-secondary);
      background: var(--cds-layer-01);
      border: 0.0625rem solid var(--cds-border-subtle-01);
      border-radius: 999rem;
      cursor: pointer;
      opacity: 0;
      transition: opacity 80ms ease;
    }
    .cm-editor-host .cm-mermaid-block:hover .relay-zoom,
    .cm-editor-host .relay-zoom:focus-visible {
      opacity: 1;
    }
    .cm-editor-host .relay-zoom:hover {
      color: var(--text);
    }
    .relay-lightbox {
      position: relative;
      width: 100%;
      height: 100%;
      overflow: hidden;
      overscroll-behavior: contain;
      touch-action: none;
      cursor: grab;
      display: grid;
      place-items: center;
      background: var(--page);
    }
    .relay-lightbox[data-dragging] {
      cursor: grabbing;
    }
    .relay-lightbox__diagram {
      display: flex;
      justify-content: center;
      width: 100%;
      line-height: 0;
      user-select: none;
    }
    .relay-lightbox__diagram > svg {
      flex: none;
      pointer-events: none;
    }
    :root[data-mantine-color-scheme='dark'] .relay-lightbox__diagram > svg {
      filter: invert(0.92) hue-rotate(180deg);
    }
    .cm-editor-host .cm-editor .cm-inline-code {
      background: var(--code-chip);
      font-variant-ligatures: none;
    }
    .cm-editor-host .cm-inline-code,
    .cm-editor-host .cm-highlight {
      border-radius: var(--radius-control);
    }
    .cm-editor-host .cm-editor .cm-mermaid-block {
      margin: 0;
      padding: 1.25em 0.75em;
    }
    .cm-editor-host .cm-image-widget,
    .cm-editor-host .cm-mermaid-block,
    .cm-editor-host .cm-image-menu {
      border-radius: var(--radius-block);
    }
    .cm-editor-host .cm-editor .cm-table-wrap {
      contain: inline-size;
      margin: 0 0 0 calc(6px - 2em);
      padding-right: 6px;
      padding-top: 1.5em;
      padding-bottom: 0.75em;
      overflow: auto hidden;
    }
    @media (max-width: 48em) {
      .cm-editor-host .cm-editor .cm-table-wrap {
        margin-left: -18px;
        padding-left: 24px;
      }
    }
    .cm-editor-host .cm-editor .cm-table-widget {
      table-layout: auto;
      border-collapse: separate;
      border-spacing: 0;
    }
    .cm-editor-host .cm-editor .cm-table-widget :is(th, td) {
      min-width: 5em;
      height: 2.6em;
      padding: 8px 16px;
      border: solid var(--border);
      border-width: 0 1px 1px 0;
      font-size: var(--size-table);
      line-height: 1.55;
      word-break: normal;
      overflow-wrap: break-word;
    }
    .cm-editor-host .cm-editor .cm-table-widget th {
      border-bottom-color: var(--border-strong);
      background: none;
      color: var(--muted);
      font-size: var(--size-table-head);
      font-weight: 600;
    }
    .cm-editor-host .cm-editor .cm-table-widget tr > :first-child {
      padding-left: 0;
    }
    .cm-editor-host .cm-editor .cm-table-widget tr > :last-child {
      padding-right: 0;
      border-right: 0;
    }
    .cm-editor-host .cm-editor .cm-table-widget tbody tr:last-child td {
      border-bottom: 0;
    }
    .cm-editor-host .cm-table-inserter::before {
      content: '';
      position: absolute;
    }
    .cm-editor-host .cm-table-inserter--row::before {
      inset: -4px -14px -4px -4px;
    }
    .cm-editor-host .cm-table-inserter--column::before {
      inset: -4px -4px -14px -4px;
    }
    .cm-editor-host .relay-svg-block {
      display: flex;
      justify-content: center;
      padding: 12px;
      border-radius: var(--radius-block);
      cursor: pointer;
    }
    .cm-editor-host .relay-svg-block img {
      max-width: 100%;
      height: auto;
    }
    .cm-editor-host .relay-svg-block[data-error] {
      color: var(--danger);
    }
    .cm-editor-host .cm-link {
      cursor: pointer;
    }
    .cm-editor-host .relay-link-kind::before {
      content: '';
      display: inline-block;
      width: 1em;
      height: 1em;
      margin-right: 0.3em;
      vertical-align: -0.15em;
      background: currentColor;
      -webkit-mask: var(--relay-link-icon) center / contain no-repeat;
      mask: var(--relay-link-icon) center / contain no-repeat;
    }
    .cm-editor-host .relay-link-kind--doc {
      --relay-link-icon: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M14 3v4a1 1 0 0 0 1 1h4'/%3E%3Cpath d='M17 21h-10a2 2 0 0 1-2-2v-14a2 2 0 0 1 2-2h7l5 5v11a2 2 0 0 1-2 2z'/%3E%3Cpath d='M9 13h6M9 17h6'/%3E%3C/svg%3E");
    }
    .cm-editor-host .relay-link-kind--gdoc {
      --relay-link-icon: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M14 3v4a1 1 0 0 0 1 1h4'/%3E%3Cpath d='M17 21h-10a2 2 0 0 1-2-2v-14a2 2 0 0 1 2-2h7l5 5v11a2 2 0 0 1-2 2z'/%3E%3Cpath d='M9 13h6M9 17h6'/%3E%3C/svg%3E");
    }
    .cm-editor-host .relay-link-kind--github {
      --relay-link-icon: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M9 19c-4.3 1.4-4.3-2.5-6-3m12 5v-3.5c0-1 .1-1.4-.5-2c2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2a4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12.3 12.3 0 0 0-6.2 0c-2.4-1.6-3.5-1.3-3.5-1.3a4.2 4.2 0 0 0-.1 3.2a4.6 4.6 0 0 0-1.3 3.2c0 4.6 2.7 5.7 5.5 6c-.6.6-.6 1.2-.5 2v3.5'/%3E%3C/svg%3E");
    }
    .relay-heading-placeholder {
      color: var(--muted);
      opacity: 0.55;
      pointer-events: none;
      user-select: none;
    }
    .relay-task-done {
      text-decoration: line-through;
    }
    .relay-comment {
      background: var(--mark);
      border-bottom: 2px solid var(--mark-edge);
      border-radius: 2px;
    }
    .relay-comment--active {
      background: var(--mark-active);
    }
    .cm-editor-host .cm-editor .cm-table-widget .relay-comment-cell {
      background: var(--mark);
      box-shadow: inset 0 -2px var(--mark-edge);
    }
    .cm-editor-host .cm-editor .cm-table-widget .relay-comment-cell--active {
      background: var(--mark-active);
    }
    .cm-editor-host
      .cm-editor
      .cm-table-widget
      :is(.cm-table-cell--selected, .cm-table-cell--hover, .cm-table-cell--commenting) {
      background: var(--selection);
    }
    .relay-comment--draft {
      background: var(--mark-draft);
      border-bottom-color: var(--accent);
    }
  }
`
