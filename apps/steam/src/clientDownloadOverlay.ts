/**
 * Web-only 客户端下载悬浮入口
 * - 仅在普通浏览器访问 Web 版时显示（自动隐藏于 Electron、Capacitor 原生壳、独立 PWA、自动化测试）
 */

import { t } from '../../../packages/core/src/i18n';

const DOWNLOAD_BASE = 'https://iisliu.cloud/fm-downloads/';

interface DownloadItem {
  title: string;
  subtitleKey?: string;
  subtitleRaw?: string;
  badgeKey: string;
  filename: string;
  descKey: string;
}

const DOWNLOAD_ITEMS: DownloadItem[] = [
  {
    title: 'Android (.apk)',
    subtitleKey: 'dl.android_sub',
    badgeKey: 'dl.badge_lite',
    filename: '\u518d\u5f00\u4e00\u5c40-android-minimal-debug.apk',
    descKey: 'dl.android_desc',
  },
  {
    title: 'macOS (.zip)',
    subtitleRaw: 'Apple Silicon (M1 / M2 / M3 / M4)',
    badgeKey: 'dl.badge_lite',
    filename: '\u518d\u5f00\u4e00\u5c40 (\u6781\u901f\u6700\u5c0f\u5305)-0.1.0-arm64-mac.zip',
    descKey: 'dl.mac_desc',
  },
];

function isRunningInsideShellOrStandalone(): boolean {
  const g = globalThis as unknown as {
    electronBridge?: { isDesktop?: boolean };
    Capacitor?: { isNativePlatform?: () => boolean };
    AndroidOtaBridge?: unknown;
  };
  if (g.electronBridge?.isDesktop) return true;
  if (typeof navigator !== 'undefined') {
    if (navigator.userAgent.includes('Electron')) return true;
    if (navigator.webdriver === true) return true;
    if ((navigator as unknown as { standalone?: boolean }).standalone === true) return true;
  }
  if (g.Capacitor?.isNativePlatform?.()) return true;
  if (g.AndroidOtaBridge) return true;
  if (window.matchMedia?.('(display-mode: standalone)')?.matches) return true;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('e2e') === '1') return true;
  } catch {
    // ignore
  }
  return false;
}

export function mountClientDownloadOverlay(): void {
  if (typeof document === 'undefined') return;
  if (isRunningInsideShellOrStandalone()) return;
  if (document.getElementById('fmClientDownloadRoot')) return;

  const root = document.createElement('div');
  root.id = 'fmClientDownloadRoot';

  const style = document.createElement('style');
  style.textContent = `
    #fmClientDownloadPill {
      position: fixed;
      left: 12px;
      bottom: 12px;
      z-index: 9500;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 7px 12px;
      border-radius: 4px;
      background: #0A1A14;
      border: 2px solid #D8A842;
      color: #F4EFE4;
      font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.3px;
      box-shadow: 3px 3px 0 #07100C;
      user-select: none;
    }
    #fmClientDownloadPillBtn {
      background: none;
      border: none;
      color: inherit;
      font: inherit;
      padding: 0;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    #fmClientDownloadPillBtn:hover {
      color: #E7C266;
    }
    #fmClientDownloadPillClose {
      background: none;
      border: none;
      color: #9AB0A3;
      font-size: 14px;
      line-height: 1;
      padding: 0 2px;
      cursor: pointer;
    }
    #fmClientDownloadPillClose:hover {
      color: #F4EFE4;
    }
    #fmClientDownloadBackdrop {
      position: fixed;
      inset: 0;
      z-index: 9600;
      display: none;
      align-items: center;
      justify-content: center;
      padding: 16px;
      background: rgba(7, 16, 12, 0.84);
      font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
    }
    #fmClientDownloadBackdrop.open {
      display: flex;
    }
    #fmClientDownloadModal {
      width: min(580px, 100%);
      max-height: 88vh;
      overflow-y: auto;
      background: #112920;
      border: 2.5px solid #111412;
      outline: 1.5px solid rgba(216, 168, 66, 0.55);
      border-radius: 6px;
      color: #F4EFE4;
      padding: 20px 22px;
      box-shadow: 6px 6px 0 #07100C;
    }
    .fm-dl-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 14px;
      padding-bottom: 12px;
      border-bottom: 1.5px solid rgba(244, 239, 228, 0.20);
    }
    .fm-dl-title {
      margin: 0;
      font-size: 18px;
      font-weight: 800;
      color: #E7C266;
    }
    .fm-dl-sub {
      margin: 4px 0 0;
      font-size: 12px;
      color: #9AB0A3;
    }
    .fm-dl-close {
      background: #16231D;
      border: 1.5px solid #111412;
      color: #F4EFE4;
      border-radius: 4px;
      width: 30px;
      height: 30px;
      font-size: 16px;
      cursor: pointer;
      flex-shrink: 0;
    }
    .fm-dl-close:hover {
      background: #1E3128;
    }
    .fm-dl-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
      gap: 12px;
    }
    .fm-dl-link {
      display: block;
      text-decoration: none;
      padding: 12px 14px;
      border-radius: 4px;
      background: #16231D;
      border: 2px solid #111412;
      box-shadow: 3px 3px 0 #07100C;
      color: #F4EFE4;
      transition: border-color 0.15s, background 0.15s;
    }
    .fm-dl-link:hover {
      border-color: #D8A842;
      background: #1E3128;
    }
    .fm-dl-link-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 14px;
      font-weight: 700;
      color: #F4EFE4;
    }
    .fm-dl-badge {
      font-size: 12px;
      font-weight: 700;
      padding: 2px 7px;
      border-radius: 3px;
      background: rgba(216, 168, 66, 0.20);
      color: #E7C266;
      border: 1px solid rgba(216, 168, 66, 0.55);
      white-space: nowrap;
    }
    .fm-dl-card-sub {
      margin-top: 4px;
      font-size: 12px;
      color: #9AB0A3;
    }
    .fm-dl-link-desc {
      margin-top: 8px;
      font-size: 12px;
      line-height: 1.45;
      color: #F4EFE4;
    }
    .fm-dl-ios {
      margin-top: 12px;
      padding: 12px 14px;
      border-radius: 4px;
      background: #0E231B;
      border: 1.5px solid rgba(216, 168, 66, 0.55);
    }
    .fm-dl-ios h3 {
      margin: 0 0 6px;
      font-size: 13px;
      color: #E7C266;
    }
    .fm-dl-ios ol {
      margin: 0;
      padding-left: 18px;
      font-size: 12px;
      line-height: 1.6;
      color: #F4EFE4;
    }
  `;

  const pill = document.createElement('div');
  pill.id = 'fmClientDownloadPill';
  pill.innerHTML = `
    <button id="fmClientDownloadPillBtn" type="button">${t('dl.pill_btn')}</button>
    <button id="fmClientDownloadPillClose" type="button" aria-label="${t('dl.pill_hide_aria')}">×</button>
  `;

  const backdrop = document.createElement('div');
  backdrop.id = 'fmClientDownloadBackdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-label', t('dl.modal_aria'));

  const cardsHtml = DOWNLOAD_ITEMS.map(item => {
    const href = `${DOWNLOAD_BASE}${encodeURIComponent(item.filename)}`;
    const sub = item.subtitleKey ? t(item.subtitleKey) : (item.subtitleRaw ?? '');
    return `
      <a class="fm-dl-link" href="${href}" target="_blank" rel="noopener noreferrer" download="${item.filename}">
        <div class="fm-dl-link-top">
          <span>${item.title}</span>
          <span class="fm-dl-badge">${t(item.badgeKey)}</span>
        </div>
        <div class="fm-dl-card-sub">${sub}</div>
        <div class="fm-dl-link-desc">${t(item.descKey)}</div>
      </a>
    `;
  }).join('');

  backdrop.innerHTML = `
    <div id="fmClientDownloadModal">
      <div class="fm-dl-header">
        <div>
          <h2 class="fm-dl-title">${t('dl.modal_title')}</h2>
          <p class="fm-dl-sub">${t('dl.modal_sub')}</p>
        </div>
        <button class="fm-dl-close" id="fmClientDownloadModalClose" type="button" aria-label="${t('dl.close_aria')}">×</button>
      </div>
      <div class="fm-dl-grid">
        ${cardsHtml}
      </div>
      <div class="fm-dl-ios">
        <h3>${t('dl.ios_title')}</h3>
        <ol>
          <li>${t('dl.ios_step1')}</li>
          <li>${t('dl.ios_step2')}</li>
          <li>${t('dl.ios_step3')}</li>
        </ol>
      </div>
    </div>
  `;

  root.appendChild(style);
  root.appendChild(pill);
  root.appendChild(backdrop);
  document.body.appendChild(root);

  const openModal = () => {
    backdrop.classList.add('open');
  };
  const closeModal = () => {
    backdrop.classList.remove('open');
  };

  pill.querySelector('#fmClientDownloadPillBtn')?.addEventListener('click', openModal);
  pill.querySelector('#fmClientDownloadPillClose')?.addEventListener('click', () => {
    pill.style.display = 'none';
  });
  backdrop.querySelector('#fmClientDownloadModalClose')?.addEventListener('click', closeModal);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) closeModal();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && backdrop.classList.contains('open')) {
      closeModal();
    }
  });
}
