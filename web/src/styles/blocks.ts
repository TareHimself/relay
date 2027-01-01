import { css } from '@linaria/core'

/** @public Linaria needs a name to emit these styles */
export const blocks = css`
  :global() {
    .cm-editor-host :is(.relay-choice, .relay-md-frame) {
      --gap-below: 6px;
      position: relative;
      z-index: 0;
    }
    .cm-editor-host .relay-choice {
      padding: 0 8px 0 32px;
    }
    .cm-editor-host .relay-choice[data-single='true'] {
      padding-left: 8px;
    }
    .cm-editor-host .relay-md-frame {
      padding: 0 14px;
    }
    .cm-editor-host :is(.relay-choice, .relay-md-frame)::before {
      content: '';
      position: absolute;
      z-index: -1;
      inset: 6px 0 var(--gap-below);
      border: 1px solid var(--border-strong);
      border-radius: var(--radius-card);
      pointer-events: none;
    }
    .cm-editor-host .relay-choice[data-picked='true']::before {
      border: 2px solid var(--accent);
      background: var(--choice-picked);
    }
    .cm-editor-host .relay-choice-title .cm-bullet-widget {
      display: none;
    }
    .cm-editor-host .cm-editor .relay-choice > .cm-line:not(.cm-fenced-code) {
      padding-right: 6px;
      padding-left: 6px;
    }
    .cm-editor-host .cm-editor .relay-choice-title {
      padding-top: 14px;
      font-weight: 600;
      text-indent: -28px;
    }
    .cm-editor-host .cm-editor .relay-choice[data-single='true'] > .relay-choice-title {
      display: flow-root;
      text-indent: 0;
    }
    .cm-editor-host .relay-choice > :is(.relay-choice, .relay-md-frame) {
      margin: 0 6px;
    }
    .cm-editor-host .relay-choice > :is(.relay-choice, .relay-md-frame):last-child {
      --gap-below: 18px;
    }
    .cm-editor-host .cm-editor .relay-choice > .relay-choice-line.cm-fenced-code {
      margin: 0 6px 0 -2px;
    }
    .cm-editor-host
      .cm-editor
      .relay-choice[data-single='true']
      > .relay-choice-line.cm-fenced-code {
      margin-left: 6px;
    }
    .cm-editor-host .cm-editor :is(.relay-choice, .relay-md-frame) > .cm-table-wrap {
      margin: 0 6px 0 -18px;
      padding-left: 24px;
    }
    .cm-editor-host .cm-editor .relay-choice > :is(.cm-line, .cm-table-wrap):last-child {
      padding-bottom: calc(var(--gap-below) + 10px);
    }
    .cm-editor-host .cm-editor .relay-choice > .cm-fenced-code:last-child {
      padding-bottom: calc(var(--gap-below) + 14px + 0.15em);
      clip-path: inset(
        0 0 calc(var(--gap-below) + 14px) 0 round 0 0 var(--radius-block) var(--radius-block)
      );
    }
    .cm-editor-host .cm-editor .relay-choice-line:has(+ .cm-table-wrap) {
      height: 0;
      overflow: hidden;
    }
    .cm-editor-host .relay-choice-radio {
      position: relative;
      box-sizing: border-box;
      width: 18px;
      height: 18px;
      margin: 0 10px 0 0;
      padding: 0;
      border: 2px solid var(--muted);
      border-radius: 50%;
      background: transparent;
      text-indent: 0;
      vertical-align: -3px;
      cursor: pointer;
    }
    .cm-editor-host .relay-choice-radio[aria-checked='true'] {
      border-color: var(--accent);
      background: radial-gradient(circle, var(--accent) 45%, transparent 50%);
    }
    .cm-editor-host .relay-choice-radio::before {
      content: '';
      position: absolute;
      inset: -15px -12px -15px -18px;
    }
    .cm-editor-host .relay-choice-agree {
      position: relative;
      float: right;
      height: 30px;
      margin-left: 12px;
      padding: 0 14px;
      border: 1px solid var(--accent);
      border-radius: var(--radius-control);
      background: transparent;
      color: var(--accent);
      font: 600 0.875rem var(--font-text);
      cursor: pointer;
    }
    .cm-editor-host .relay-choice-agree::before {
      content: '';
      position: absolute;
      inset: -8px 0;
    }
    .cm-editor-host .relay-choice-agree[aria-pressed='true'] {
      background: var(--accent);
      color: var(--on-accent);
    }
    .cm-editor-host .relay-choice-recommended {
      margin-left: 10px;
      color: var(--muted);
      font-size: 0.8125rem;
      font-weight: 500;
    }
    .cm-editor-host .cm-editor .relay-md-open {
      position: relative;
      margin: 0 -13px;
      padding: 10px 6px 4px;
      text-indent: 8px;
      border-bottom: 1px solid var(--border);
      color: var(--muted);
      font-family: var(--font-code);
      font-size: var(--size-table-head);
    }
    .cm-editor-host .cm-editor .relay-md-open + .cm-line:not(.cm-fenced-code, .relay-choice-title) {
      padding-top: 8px;
    }
    .cm-editor-host .relay-md-language {
      cursor: pointer;
    }
    .cm-editor-host .relay-md-open .relay-copy {
      top: 9px;
    }
    .cm-editor-host .cm-editor .relay-md-close.relay-md-close {
      height: calc(var(--gap-below) + 10px);
      padding: 0;
      overflow: hidden;
      font-size: 0;
      line-height: 0;
    }
  }
`
