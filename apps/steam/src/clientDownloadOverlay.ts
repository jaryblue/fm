/**
 * Web-only 客户端下载悬浮入口
 * - 仅在普通浏览器访问 Web 版时显示（自动隐藏于 Electron、Capacitor 原生壳、独立 PWA、自动化测试）
 */

const DOWNLOAD_BASE = 'https://iisliu.cloud/fm-downloads/';

interface DownloadItem {
  title: string;
  subtitle: string;
  badge: string;
  filename: string;
  desc: string;
}

const DOWNLOAD_ITEMS: DownloadItem[] = [
  {
    title: 'Android (.apk)',
    subtitle: '安卓手机 / 平板直接安装',
    badge: '完整离线包',
    filename: '再开一局-android-debug.apk',
    desc: '内置全量资源，安装后无需重复下载即可离线游玩',
  },
  {
    title: 'macOS (.dmg)',
    subtitle: 'Apple Silicon (M1 / M2 / M3 / M4)',
    badge: '桌面完整版',
    filename: '再开一局-0.1.0-arm64.dmg',
    desc: '打开后拖入「应用程序」即可运行，支持本地多槽位存档',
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
      border-radius: 999px;
      background: rgba(10, 26, 20, 0.88);
      border: 1px solid rgba(212, 175, 55, 0.55);
      color: #F4EFE6;
      font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 0.3px;
      box-shadow: 0 6px 20px rgba(0, 0, 0, 0.42);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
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
      color: #F6D878;
    }
    #fmClientDownloadPillClose {
      background: none;
      border: none;
      color: rgba(244, 239, 230, 0.65);
      font-size: 14px;
      line-height: 1;
      padding: 0 2px;
      cursor: pointer;
    }
    #fmClientDownloadPillClose:hover {
      color: #FFFFFF;
    }
    #fmClientDownloadBackdrop {
      position: fixed;
      inset: 0;
      z-index: 9600;
      display: none;
      align-items: center;
      justify-content: center;
      padding: 16px;
      background: rgba(4, 12, 9, 0.78);
      backdrop-filter: blur(6px);
      -webkit-backdrop-filter: blur(6px);
      font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
    }
    #fmClientDownloadBackdrop.open {
      display: flex;
    }
    #fmClientDownloadModal {
      width: min(580px, 100%);
      max-height: 88vh;
      overflow-y: auto;
      background: linear-gradient(160deg, #10261E 0%, #0A1812 100%);
      border: 1px solid rgba(212, 175, 55, 0.45);
      border-radius: 14px;
      color: #F4EFE6;
      padding: 20px 22px;
      box-shadow: 0 20px 56px rgba(0, 0, 0, 0.65);
    }
    .fm-dl-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 14px;
      padding-bottom: 12px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.1);
    }
    .fm-dl-title {
      margin: 0;
      font-size: 18px;
      font-weight: 700;
      color: #F6D878;
    }
    .fm-dl-sub {
      margin: 4px 0 0;
      font-size: 12px;
      color: rgba(244, 239, 230, 0.72);
    }
    .fm-dl-close {
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.16);
      color: #F4EFE6;
      border-radius: 8px;
      width: 30px;
      height: 30px;
      font-size: 16px;
      cursor: pointer;
      flex-shrink: 0;
    }
    .fm-dl-close:hover {
      background: rgba(255, 255, 255, 0.16);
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
      border-radius: 10px;
      background: rgba(16, 48, 36, 0.75);
      border: 1px solid rgba(212, 175, 55, 0.32);
      color: #F4EFE6;
      transition: border-color 0.15s, background 0.15s;
    }
    .fm-dl-link:hover {
      border-color: #F6D878;
      background: rgba(24, 68, 51, 0.92);
    }
    .fm-dl-link-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 14px;
      font-weight: 700;
      color: #FFFFFF;
    }
    .fm-dl-badge {
      font-size: 10px;
      padding: 2px 7px;
      border-radius: 999px;
      background: rgba(212, 175, 55, 0.22);
      color: #F6D878;
      border: 1px solid rgba(212, 175, 55, 0.45);
      white-space: nowrap;
    }
    .fm-dl-card-sub {
      margin-top: 4px;
      font-size: 11px;
      color: rgba(244, 239, 230, 0.72);
    }
    .fm-dl-link-desc {
      margin-top: 8px;
      font-size: 11px;
      line-height: 1.45;
      color: rgba(244, 239, 230, 0.85);
    }
    .fm-dl-ios {
      margin-top: 12px;
      padding: 12px 14px;
      border-radius: 10px;
      background: rgba(212, 175, 55, 0.08);
      border: 1px solid rgba(212, 175, 55, 0.28);
    }
    .fm-dl-ios h3 {
      margin: 0 0 6px;
      font-size: 13px;
      color: #F6D878;
    }
    .fm-dl-ios ol {
      margin: 0;
      padding-left: 18px;
      font-size: 12px;
      line-height: 1.6;
      color: rgba(244, 239, 230, 0.88);
    }
  `;

  const pill = document.createElement('div');
  pill.id = 'fmClientDownloadPill';
  pill.innerHTML = `
    <button id="fmClientDownloadPillBtn" type="button">⬇ 下载客户端</button>
    <button id="fmClientDownloadPillClose" type="button" aria-label="隐藏下载提示">×</button>
  `;

  const backdrop = document.createElement('div');
  backdrop.id = 'fmClientDownloadBackdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-label', '客户端下载');

  const cardsHtml = DOWNLOAD_ITEMS.map(item => {
    const href = `${DOWNLOAD_BASE}${encodeURIComponent(item.filename)}`;
    return `
      <a class="fm-dl-link" href="${href}" target="_blank" rel="noopener noreferrer" download="${item.filename}">
        <div class="fm-dl-link-top">
          <span>${item.title}</span>
          <span class="fm-dl-badge">${item.badge}</span>
        </div>
        <div class="fm-dl-card-sub">${item.subtitle}</div>
        <div class="fm-dl-link-desc">${item.desc}</div>
      </a>
    `;
  }).join('');

  backdrop.innerHTML = `
    <div id="fmClientDownloadModal">
      <div class="fm-dl-header">
        <div>
          <h2 class="fm-dl-title">下载《再开一局》客户端</h2>
          <p class="fm-dl-sub">支持桌面与移动端离线运行，存档可通过设置页同步密钥跨端迁移</p>
        </div>
        <button class="fm-dl-close" id="fmClientDownloadModalClose" type="button" aria-label="关闭">×</button>
      </div>
      <div class="fm-dl-grid">
        ${cardsHtml}
      </div>
      <div class="fm-dl-ios">
        <h3>iOS（iPhone / iPad 全屏免签版 · PWA）</h3>
        <ol>
          <li>使用 <strong>Safari</strong> 浏览器打开当前网页；</li>
          <li>点击底部或右上角<strong>分享按钮</strong>；</li>
          <li>选择<strong>「添加到主屏幕」</strong>，从桌面图标启动即可全屏横屏游玩。</li>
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
