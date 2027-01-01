import { css } from '@linaria/core'

/** @public Linaria needs a name to emit these styles */
export const tokens = css`
  :global() {
    :root {
      --page: #ffffff;
      --surround: #f3f4f2;
      --sidebar: #eceeeb;
      --block: #f4f5f3;
      --hover: #e8ebe7;
      --text: #1c1f1d;
      --muted: #555d58;
      --border: #e2e5e1;
      --border-strong: #c9cfc8;
      --accent: #1e7a4c;
      --accent-hover: #145c38;
      --accent-soft: #edf5f0;
      --on-accent: #ffffff;
      --danger: #b42318;
      --danger-hover: #8f1b12;
      --danger-soft: #fdeeec;
      --warning: #7a5a00;
      --warning-soft: #fff8e0;
      --code-block: rgb(72 88 55 / 0.06);
      --code-chip: rgb(25 55 15 / 0.1);
      --diff-added: rgb(30 160 80 / 0.16);
      --diff-removed: rgb(220 50 40 / 0.13);
      --choice-picked: rgb(30 122 76 / 0.08);
      --selection: #c3e3d1;
      --mark: rgb(255 215 58 / 0.3);
      --mark-edge: #e0b200;
      --mark-active: rgb(255 207 33 / 0.6);
      --mark-draft: rgb(75 155 105 / 0.1);
      --code-keyword: #8a3fa0;
      --code-string: #2f6f3e;
      --code-comment: #666e69;
      --code-value: #8a5300;
      --code-function: #2457b8;
      --code-type: #7a5a00;
      --code-variable: #b03a2e;
      --code-pattern: #0b6e8a;

      --font-text: 'Inter Variable', system-ui, sans-serif;
      --font-code: 'JetBrains Mono Variable', ui-monospace, monospace;
      --size-title: 2.5rem;
      --size-heading-1: 1.75rem;
      --size-heading-2: 1.5rem;
      --size-heading-3: 1.25rem;
      --size-heading-4: 1.15rem;
      --size-reading: 1.0625rem;
      --size-code: 0.90625rem;
      --size-table: 0.9375rem;
      --size-table-head: 0.8125rem;
      --size-input-phone: 1rem;
      --line-reading: 1.7;

      --radius-control: 8px;
      --radius-block: 10px;
      --radius-card: 12px;
    }
    :root[data-mantine-color-scheme='dark'] {
      --page: #181b19;
      --surround: #101211;
      --sidebar: #141715;
      --block: #202421;
      --hover: #262b28;
      --text: #e4e8e5;
      --muted: #a3aca6;
      --border: #2c312e;
      --border-strong: #454d48;
      --accent: #5cc48c;
      --accent-hover: #7ad3a2;
      --accent-soft: #1b2f25;
      --on-accent: #0f1210;
      --danger: #f59a90;
      --danger-hover: #f8b5ad;
      --danger-soft: #3a1f1c;
      --warning: #e8c65a;
      --warning-soft: #332c12;
      --code-block: rgb(157 177 158 / 0.06);
      --code-chip: rgb(164 187 175 / 0.1);
      --diff-added: rgb(60 190 110 / 0.2);
      --diff-removed: rgb(240 90 80 / 0.2);
      --choice-picked: rgb(92 196 140 / 0.12);
      --selection: #2c5a43;
      --mark: rgb(191 147 8 / 0.3);
      --mark-active: rgb(190 153 19 / 0.5);
      --mark-draft: rgb(44 160 105 / 0.15);
      --code-keyword: #d19ae8;
      --code-string: #8fcb8f;
      --code-comment: #98a19b;
      --code-value: #e0b070;
      --code-function: #8ab4ff;
      --code-type: #e8c65a;
      --code-variable: #f59a90;
      --code-pattern: #7cc7e0;
    }
    @media (max-width: 48em) {
      :root {
        --size-title: 1.875rem;
        --size-heading-1: 1.5625rem;
        --size-heading-2: 1.375rem;
        --size-heading-3: 1.1875rem;
      }
    }
  }
`
