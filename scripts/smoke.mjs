#!/usr/bin/env node
import { spawn, spawnSync } from 'node:child_process';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RELAY_LOGS = path.join(ROOT, 'relay', 'logs');
const DIST = path.join(ROOT, 'dist-smoke');
const PORT = 4173;
const HOST = '127.0.0.1';
const BASE_URL = `http://${HOST}:${PORT}`;
const VITE_BIN = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  path.join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Google', 'Chrome', 'Application', 'chrome.exe'),
  path.join(process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)', 'Google', 'Chrome', 'Application', 'chrome.exe'),
  path.join(process.env.LOCALAPPDATA ?? '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
].filter(Boolean);

const DEMO_ENV = {
  ...process.env,
  VITE_FIREBASE_API_KEY: '',
  VITE_FIREBASE_AUTH_DOMAIN: '',
  VITE_FIREBASE_PROJECT_ID: '',
  VITE_FIREBASE_APP_ID: '',
  VITE_FIREBASE_STORAGE_BUCKET: '',
  VITE_FIREBASE_MESSAGING_SENDER_ID: '',
  VITE_USE_FIREBASE_EMULATOR: 'false',
  NO_COLOR: '1',
  FORCE_COLOR: '0',
};

const results = [];
const networkLog = [];

function record(viewport, assertion, pass, detail = '') {
  results.push({ viewport, assertion, pass, detail });
  console.log(`${pass ? 'LULUS' : 'GAGAL'} | ${viewport} | ${assertion}${detail ? ` | ${detail}` : ''}`);
}

function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: ROOT, ...options, stdio: ['ignore', 'pipe', 'pipe'] });
    const chunks = [];
    child.stdout?.on('data', (chunk) => chunks.push(chunk));
    child.stderr?.on('data', (chunk) => chunks.push(chunk));
    child.on('error', reject);
    child.on('close', (code) => {
      const text = Buffer.concat(chunks).toString('utf8');
      if (code === 0) resolve(text);
      else reject(new Error(`${command} ${args.join(' ')} keluar ${code}\n${text}`));
    });
  });
}

function killTree(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  if (process.platform === 'win32' && child.pid) {
    spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
    return;
  }
  try {
    child.kill('SIGKILL');
  } catch {
    // Proses sudah berhenti.
  }
}

async function removeGoogleFonts() {
  const indexFile = path.join(DIST, 'index.html');
  const html = await readFile(indexFile, 'utf8');
  const withoutFonts = html
    .replace(/<link[^>]*fonts\.googleapis\.com[^>]*>\s*/gi, '')
    .replace(/<link[^>]*fonts\.gstatic\.com[^>]*>\s*/gi, '');
  await writeFile(indexFile, withoutFonts, 'utf8');

  const assetsDir = path.join(DIST, 'assets');
  const files = await readdir(assetsDir);
  for (const file of files.filter((name) => name.endsWith('.css'))) {
    const filePath = path.join(assetsDir, file);
    const css = await readFile(filePath, 'utf8');
    const cleaned = css.replace(/@import\s+(?:url\(\s*)?(["'])https:\/\/fonts\.googleapis\.com[^"']*\1\s*\)?\s*;?/gi, '');
    if (cleaned !== css) await writeFile(filePath, cleaned, 'utf8');
  }
}

async function waitForServer(deadlineMs = 60_000) {
  const start = Date.now();
  while (Date.now() - start < deadlineMs) {
    try {
      const response = await fetch(`${BASE_URL}/app`, { signal: AbortSignal.timeout(2000) });
      if (response.ok || response.status === 404) return;
    } catch {
      // server belum siap
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error('server pratinjau tidak siap dalam 60 detik');
}

function chromePath() {
  const found = CHROME_CANDIDATES.find((candidate) => {
    try {
      return spawnSync(candidate, ['--version'], { stdio: 'ignore' }).status === 0;
    } catch {
      return false;
    }
  });
  if (!found) throw new Error('Chrome sistem tidak ditemukan');
  return found;
}

async function hasNoOverflow(page) {
  return page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
}

async function countVisibleCatat(page) {
  return page.evaluate(() => Array.from(document.querySelectorAll('button')).filter((button) => {
    const name = (button.getAttribute('aria-label') ?? button.textContent ?? '').trim();
    const style = getComputedStyle(button);
    return (name === 'Catat' || name === 'Catat transaksi')
      && button.getClientRects().length > 0
      && style.display !== 'none'
      && style.visibility !== 'hidden';
  }).length);
}

async function countVisibleSettingsButtons(page) {
  return page.evaluate(() => Array.from(document.querySelectorAll('button[aria-label="Pengaturan"]')).filter((button) => {
    const style = getComputedStyle(button);
    const rect = button.getBoundingClientRect();
    return rect.width >= 40 && rect.height >= 40 && style.display !== 'none' && style.visibility !== 'hidden';
  }).length);
}

async function hasLargeFixedOverlay(page) {
  return page.evaluate(() => {
    const area = window.innerWidth * window.innerHeight;
    return Array.from(document.querySelectorAll('*'))
      .filter((element) => {
        if (element.closest('.fz-sheet-layer')) return false;
        const style = getComputedStyle(element);
        if (style.position !== 'fixed' || style.display === 'none' || style.visibility === 'hidden') return false;
        if (style.pointerEvents === 'none') return false;
        const rect = element.getBoundingClientRect();
        return rect.width * rect.height > area * 0.4;
      })
      .map((element) => `${element.tagName.toLowerCase()}.${element.className}`);
  });
}

async function auditDarkContrast(page) {
  return page.evaluate(() => {
    function parseRgba(value) {
      const match = value.match(/rgba?\(([^)]+)\)/i);
      if (!match) return null;
      const parts = match[1].replace(/\//g, ' ').trim().split(/[\s,]+/).filter(Boolean).map(Number);
      if (parts.length < 3 || parts.some((n) => Number.isNaN(n))) return null;
      return { r: parts[0], g: parts[1], b: parts[2], a: parts[3] ?? 1 };
    }
    function blend(fg, bg) {
      const a = fg.a + bg.a * (1 - fg.a);
      if (a === 0) return { r: 0, g: 0, b: 0, a: 0 };
      return {
        r: (fg.r * fg.a + bg.r * bg.a * (1 - fg.a)) / a,
        g: (fg.g * fg.a + bg.g * bg.a * (1 - fg.a)) / a,
        b: (fg.b * fg.a + bg.b * bg.a * (1 - fg.a)) / a,
        a,
      };
    }
    function effectiveBg(node) {
      const layers = [];
      let cur = node;
      while (cur && cur.nodeType === 1) {
        const bg = parseRgba(getComputedStyle(cur).backgroundColor);
        if (bg && bg.a > 0) layers.push(bg);
        if (cur.matches && cur.matches('.fz-segmented.has-slider button[aria-pressed="true"]')) {
          const slider = cur.parentElement?.querySelector('.fz-segmented-slider');
          const sliderBg = slider ? parseRgba(getComputedStyle(slider).backgroundColor) : null;
          if (sliderBg && sliderBg.a > 0) layers.push(sliderBg);
        }
        cur = cur.parentElement;
      }
      layers.push({ r: 11, g: 9, b: 8, a: 1 });
      let acc = layers.pop();
      while (layers.length) acc = blend(layers.pop(), acc);
      return acc;
    }
    function luminance(c) {
      const toLin = (v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * toLin(c.r) + 0.7152 * toLin(c.g) + 0.0722 * toLin(c.b);
    }
    function contrast(a, b) {
      const l1 = luminance(a);
      const l2 = luminance(b);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    }

    const failures = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let textNode;
    while ((textNode = walker.nextNode())) {
      const text = (textNode.textContent ?? '').trim();
      if (!text) continue;
      const el = textNode.parentElement;
      if (!el || el.closest('.fz-visually-hidden')) continue;
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || Number.parseFloat(style.opacity) === 0) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) continue;
      const fg = parseRgba(style.color);
      if (!fg) continue;
      const bg = effectiveBg(el);
      const ratio = contrast(blend(fg, bg), bg);
      if (ratio < 4.5) {
        failures.push({
          ratio: Number(ratio.toFixed(2)),
          text: text.slice(0, 40),
          className: el.className,
        });
      }
    }
    return failures;
  });
}

async function openCatat(page) {
  const sidebar = page.locator('.fz-sidebar-catat');
  if (await sidebar.isVisible()) {
    await sidebar.click();
    return;
  }
  const dock = page.locator('.fz-dock');
  if (await dock.count() > 0) {
    if ((await dock.getAttribute('data-mode')) !== 'expanded') {
      await dock.locator('.fz-orb-left').click();
      await page.waitForTimeout(380);
    }
    await dock.locator('.fz-dock-catat').click();
    return;
  }
  const senWrap = page.locator('.fz-sen-dock-wrap');
  const senCatat = senWrap.locator('.fz-dock-catat');
  if (await senCatat.count() > 0) {
    if ((await senWrap.getAttribute('data-dock')) !== 'nav') {
      await senWrap.locator('.fz-sen-nav-orb').click();
      await page.waitForTimeout(380);
    }
    await senCatat.click();
    return;
  }
  await page.getByRole('button', { name: /Catat transaksi|Catat manual/i }).first().click();
}

async function openPeriodSheet(page) {
  await page.locator('.fz-period-main').click();
  await page.locator('.fz-sheet-layer[data-state="open"] .fz-period-sheet').waitFor({ timeout: 5_000 });
  await page.waitForTimeout(380);
}

async function choosePeriod(page, tab, option) {
  await openPeriodSheet(page);
  await page.locator('.fz-period-tab').filter({ hasText: tab }).click();
  await page.locator('.fz-period-option').filter({ hasText: option }).click();
  await page.waitForTimeout(450);
}

async function clickTab(page, label) {
  const sidebar = page.locator('.fz-sidebar-nav');
  if (await sidebar.isVisible()) {
    await sidebar.getByRole('button', { name: label, exact: true }).click();
    return;
  }
  const dock = page.locator('.fz-dock');
  if (await dock.count() > 0) {
    if ((await dock.getAttribute('data-mode')) !== 'expanded') {
      await dock.locator('.fz-orb-left').click();
      await page.waitForTimeout(380);
    }
    await dock.locator('.fz-dock-tabs').getByRole('button', { name: label, exact: true }).click();
    return;
  }
  const senWrap = page.locator('.fz-sen-dock-wrap');
  if ((await senWrap.getAttribute('data-dock')) !== 'nav') {
    await senWrap.locator('.fz-sen-nav-orb').click();
    await page.waitForTimeout(380);
  }
  await senWrap.locator('.fz-dock-tabs').getByRole('button', { name: label, exact: true }).click();
}

async function dockMetrics(page) {
  return page.evaluate(() => {
    const dock = document.querySelector('.fz-dock');
    const bg = dock?.querySelector('.fz-roll-bg');
    const tabs = dock?.querySelector('.fz-dock-tabs');
    const slots = Array.from(tabs?.querySelectorAll('.fz-dock-tab, .fz-dock-catat') ?? []);
    const active = tabs?.querySelector('.fz-dock-tab[aria-current="page"]');
    const pill = tabs?.querySelector('.fz-dock-pill');
    const dockBox = dock?.getBoundingClientRect();
    const bgStyle = bg ? getComputedStyle(bg) : null;
    const activeBox = active?.getBoundingClientRect();
    const pillBox = pill?.getBoundingClientRect();
    return {
      itemCount: slots.length,
      height: dockBox?.height ?? 0,
      left: dockBox?.left ?? 0,
      rightGap: dockBox ? window.innerWidth - dockBox.right : 0,
      bottomGap: dockBox ? window.innerHeight - dockBox.bottom : 0,
      borderRadius: bgStyle ? Number.parseFloat(bgStyle.borderRadius) : 0,
      activeWidth: activeBox?.width ?? 0,
      activeLeft: activeBox?.left ?? 0,
      pillWidth: pillBox?.width ?? 0,
      pillLeft: pillBox?.left ?? 0,
    };
  });
}

async function runViewport(browser, width, height) {
  const label = `${width}x${height}`;
  const page = await browser.newPage({ viewport: { width, height } });
  const pageErrors = [];
  const consoleErrors = [];
  const requests = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('request', (request) => {
    requests.push(request.url());
    networkLog.push(`${label} ${request.url()}`);
  });

  try {
    await page.goto(`${BASE_URL}/app`, { waitUntil: 'networkidle' });
    await page.getByText(/Halo,/).first().waitFor({ timeout: 15_000 });
    record(label, 'sapaan terlihat', true);
    record(label, 'tanpa pageerror', pageErrors.length === 0, pageErrors.join(' | '));
    record(label, 'tanpa console.error', consoleErrors.length === 0, consoleErrors.join(' | '));
    record(label, 'tanpa overflow horizontal Beranda', await hasNoOverflow(page));

    const largeOverlays = await hasLargeFixedOverlay(page);
    record(
      label,
      'tidak ada overlay fixed menutup >40% layar',
      largeOverlays.length === 0,
      largeOverlays.join(', '),
    );

    const wheelBefore = await page.evaluate(() => document.querySelector('.fz-shell')?.scrollTop ?? 0);
    await page.mouse.move(width / 2, height / 2);
    await page.mouse.wheel(0, 320);
    await page.waitForTimeout(420);
    const wheelAfter = await page.evaluate(() => {
      const shell = document.querySelector('.fz-shell');
      return {
        scrollTop: shell?.scrollTop ?? 0,
        canScroll: shell ? shell.scrollHeight > shell.clientHeight : false,
      };
    });
    record(
      label,
      'gulir roda bekerja langsung tanpa ketuk dulu',
      !wheelAfter.canScroll || wheelAfter.scrollTop > wheelBefore,
      `before=${wheelBefore}, after=${wheelAfter.scrollTop}, canScroll=${wheelAfter.canScroll}`,
    );

    if (width < 1024) {
      await page.evaluate(() => {
        const shell = document.querySelector('.fz-shell');
        if (shell) shell.scrollTop = 0;
      });
      await page.waitForTimeout(450);

      const metrics = await dockMetrics(page);
      record(
        label,
        'kapsul navigasi 52px bulat terpusat dengan bantalan sejajar',
        metrics.itemCount === 5
          && Math.abs(metrics.height - 52) <= 1
          && metrics.borderRadius >= 26
          && Math.abs(metrics.left - metrics.rightGap) <= 2
          && Math.abs(metrics.bottomGap - 16) <= 1.5
          && Math.abs(metrics.pillWidth - metrics.activeWidth) <= 1.5
          && Math.abs(metrics.pillLeft - metrics.activeLeft) <= 1.5,
        `h=${metrics.height.toFixed(1)}, r=${metrics.borderRadius}, L/R=${metrics.left.toFixed(1)}/${metrics.rightGap.toFixed(1)}, bot=${metrics.bottomGap.toFixed(1)}, pill=${metrics.pillLeft.toFixed(1)}/${metrics.activeLeft.toFixed(1)}`,
      );

      await page.evaluate(() => {
        const shell = document.querySelector('.fz-shell');
        if (!shell) return;
        shell.scrollTop = 260;
        shell.dispatchEvent(new Event('scroll', { bubbles: true }));
      });
      await page.waitForTimeout(520);

      const collapsedState = await page.evaluate(() => {
        const dock = document.querySelector('.fz-dock');
        const orb = dock?.querySelector('.fz-orb-left');
        const box = orb?.getBoundingClientRect();
        const style = orb ? getComputedStyle(orb) : null;
        return {
          mode: dock?.getAttribute('data-mode') ?? '',
          orbShow: orb?.getAttribute('data-show') ?? '',
          w: box?.width ?? 0,
          h: box?.height ?? 0,
          transform: style?.transform ?? '',
        };
      });
      record(
        label,
        'kapsul menggulung ke kiri menjadi orb 52x52 tegak saat scroll turun',
        collapsedState.mode === 'collapsed'
          && collapsedState.orbShow === 'true'
          && Math.abs(collapsedState.w - 52) <= 1.5
          && Math.abs(collapsedState.h - 52) <= 1.5
          && (collapsedState.transform === 'none' || collapsedState.transform === 'matrix(1, 0, 0, 1, 0, 0)'),
        `mode=${collapsedState.mode}, orb=${collapsedState.w.toFixed(1)}x${collapsedState.h.toFixed(1)}, transform=${collapsedState.transform}`,
      );
      await page.screenshot({ path: path.join(RELAY_LOGS, `smoke-${label}-nav-collapsed.png`) });

      await page.locator('.fz-dock .fz-orb-left').click();
      await page.waitForTimeout(420);
      const expandedMode = await page.locator('.fz-dock').getAttribute('data-mode');
      record(label, 'ketuk orb membuka kembali kapsul', expandedMode === 'expanded', `mode=${expandedMode}`);

      await page.evaluate(() => {
        const shell = document.querySelector('.fz-shell');
        if (shell) shell.scrollTop = 0;
      });
      await page.waitForTimeout(350);
    }

    for (const [route, screen] of [
      ['/app', 'Beranda'],
      ['/app/transaksi', 'Transaksi'],
      ['/app/sen', 'Sen'],
      ['/app/tabungan', 'Tabungan'],
      ['/app/pengaturan', 'Pengaturan'],
    ]) {
      await page.goto(`${BASE_URL}${route}`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(350);
      const settingsButtons = await countVisibleSettingsButtons(page);
      record(
        label,
        `tombol Pengaturan tunggal di ${screen}`,
        settingsButtons === 1,
        `visible=${settingsButtons}`,
      );
      if (route !== '/app/sen') {
        const visibleCatat = await countVisibleCatat(page);
        record(
          label,
          `tombol Catat tunggal di ${screen}`,
          visibleCatat === 1,
          `visible=${visibleCatat}`,
        );
      }
    }

    await page.goto(`${BASE_URL}/app`, { waitUntil: 'networkidle' });
    await page.getByText(/Halo,/).first().waitFor({ timeout: 15_000 });
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(RELAY_LOGS, `smoke-${label}-beranda.png`) });

    await page.evaluate(() => {
      const shell = document.querySelector('.fz-shell');
      if (shell) shell.scrollTop = 240;
    });
    await page.waitForTimeout(150);
    await clickTab(page, 'Transaksi');
    await page.locator('.fz-history-stats').waitFor({ timeout: 15_000 });
    const routeMotion = await page.locator('.fz-route').evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        name: style.animationName,
        duration: style.animationDuration,
        className: element.className,
      };
    });
    record(
      label,
      'animasi rute memakai token dan arah kanan',
      routeMotion.name === 'fz-route-enter'
        && routeMotion.duration === '0.3s'
        && routeMotion.className.includes('fz-route-from-right'),
      `name=${routeMotion.name}, duration=${routeMotion.duration}, class=${routeMotion.className}`,
    );
    const routeScrollTop = await page.evaluate(() => document.querySelector('.fz-shell')?.scrollTop ?? -1);
    record(label, 'scroll kembali ke atas saat pindah tab', routeScrollTop === 0, `scrollTop=${routeScrollTop}`);

    const historyLayout = await page.evaluate(() => {
      const stats = document.querySelector('.fz-history-stats');
      const cards = stats ? Array.from(stats.children) : [];
      const chart = document.querySelector('.fz-history-chart svg');
      const statusLine = document.querySelector('.fz-history-status-line');
      const thrift = document.querySelector('.fz-history-thrift');
      const category = document.querySelector('.fz-category-chart');
      return {
        cards: cards.length,
        columns: stats ? getComputedStyle(stats).gridTemplateColumns.split(' ').filter(Boolean).length : 0,
        chartHeight: chart ? Math.round(chart.getBoundingClientRect().height) : 0,
        statusDisplay: statusLine ? getComputedStyle(statusLine).display : 'missing',
        thriftDisplay: thrift ? getComputedStyle(thrift).display : 'missing',
        categoryGap: category ? getComputedStyle(category).rowGap : 'missing',
      };
    });
    record(label, 'Riwayat menampilkan empat kartu angka', historyLayout.cards === 4, `cards=${historyLayout.cards}`);
    record(
      label,
      'kartu angka 2 kolom di HP dan 4 kolom di desktop',
      width >= 640 ? historyLayout.columns === 4 : historyLayout.columns === 2,
      `columns=${historyLayout.columns}`,
    );
    record(
      label,
      'grafik utama tinggi 160px di HP dan 200px di desktop',
      historyLayout.chartHeight === (width >= 1024 ? 200 : 160),
      `height=${historyLayout.chartHeight}`,
    );
    record(
      label,
      'status tampil sekali dan Keborosan hanya desktop',
      (width >= 1024 && historyLayout.statusDisplay === 'none' && historyLayout.thriftDisplay !== 'none')
        || (width < 1024 && historyLayout.statusDisplay !== 'none' && historyLayout.thriftDisplay === 'none'),
      `status=${historyLayout.statusDisplay}, thrift=${historyLayout.thriftDisplay}`,
    );
    record(label, 'jarak antar baris kategori 16px', historyLayout.categoryGap === '16px', `gap=${historyLayout.categoryGap}`);
    record(label, 'tanpa overflow horizontal Transaksi', await hasNoOverflow(page));

    await openPeriodSheet(page);
    await page.locator('.fz-period-tab').filter({ hasText: 'Rentang' }).click();
    await page.locator('.fz-period-option').filter({ hasText: '7 hari terakhir' }).click();
    await page.waitForTimeout(450);
    await page.waitForFunction(
      () => document.querySelectorAll('.fz-history-chart table tbody tr').length === 7,
      null,
      { timeout: 10_000 },
    );
    record(label, 'periode 7 hari memakai bucket harian', true, 'buckets=7');

    await choosePeriod(page, 'Rentang', 'Tahun ini');
    await page.waitForFunction(
      () => document.querySelector('.fz-history-chart svg')?.getAttribute('aria-label')?.includes('per bulan'),
      null,
      { timeout: 10_000 },
    );
    const yearRows = await page.locator('.fz-history-chart table tbody tr').count();
    record(label, 'periode tahun memakai bucket bulanan', yearRows === 11, `buckets=${yearRows}`);

    await openPeriodSheet(page);
    await page.locator('.fz-period-tab').filter({ hasText: 'Bulan' }).click();
    await page.locator('.fz-month-option[aria-pressed="true"]').click();
    await page.waitForTimeout(450);

    await openCatat(page);
    await page.locator('.fz-sheet-layer[data-state="open"] .fz-sheet').waitFor({ timeout: 5_000 });
    await page.waitForTimeout(380);
    const catatFit = await page.locator('.fz-sheet-layer[data-state="open"] .fz-sheet').evaluate((sheet) => {
      const save = Array.from(sheet.querySelectorAll('.fz-sheet-footer button'))
        .find((button) => (button.textContent ?? '').trim().startsWith('Simpan'));
      const sheetRect = sheet.getBoundingClientRect();
      const saveRect = save?.getBoundingClientRect();
      return {
        sheetHeight: sheetRect.height,
        viewportHeight: window.innerHeight,
        saveVisible: Boolean(saveRect && saveRect.top >= sheetRect.top && saveRect.bottom <= sheetRect.bottom + 1),
        saveHeight: saveRect?.height ?? 0,
      };
    });
    record(
      label,
      'lembar Catat muat sampai Simpan tanpa scroll',
      catatFit.sheetHeight <= catatFit.viewportHeight * 0.88 + 1
        && catatFit.saveVisible
        && catatFit.saveHeight >= 44
        && catatFit.saveHeight <= 52,
      `sheet=${catatFit.sheetHeight.toFixed(1)}/${catatFit.viewportHeight}, save=${catatFit.saveVisible}, saveHeight=${catatFit.saveHeight.toFixed(1)}`,
    );
    await page.screenshot({ path: path.join(RELAY_LOGS, `smoke-${label}-sheet-catat.png`) });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(480);
    record(label, 'Escape menutup lembar Catat', (await page.locator('.fz-sheet-layer').count()) === 0);
    await page.screenshot({ path: path.join(RELAY_LOGS, `smoke-${label}-transaksi.png`) });

    await clickTab(page, 'Sen');
    await page.waitForTimeout(350);
    record(label, 'tanpa overflow horizontal Sen', await hasNoOverflow(page));
    if (width < 1024) {
      const senChatMetrics = await page.evaluate(() => {
        const wrap = document.querySelector('.fz-sen-dock-wrap');
        const orb = wrap?.querySelector('.fz-sen-nav-orb');
        const chat = wrap?.querySelector('.fz-sen-chat-roll');
        const orbBox = orb?.getBoundingClientRect();
        const chatBox = chat?.getBoundingClientRect();
        return {
          dock: wrap?.getAttribute('data-dock') ?? '',
          orbW: orbBox?.width ?? 0,
          orbH: orbBox?.height ?? 0,
          chatH: chatBox?.height ?? 0,
          bottomGap: orbBox ? window.innerHeight - orbBox.bottom : 999,
          centerDelta: orbBox && chatBox
            ? Math.abs((orbBox.top + orbBox.height / 2) - (chatBox.top + chatBox.height / 2))
            : 999,
          gap: orbBox && chatBox ? chatBox.left - orbBox.right : 0,
        };
      });
      record(
        label,
        'Sen awal: orb navigasi kiri 52px sejajar bawah 16px dengan kapsul chat',
        senChatMetrics.dock === 'chat'
          && Math.abs(senChatMetrics.orbW - 52) <= 1.5
          && Math.abs(senChatMetrics.orbH - 52) <= 1.5
          && Math.abs(senChatMetrics.chatH - 52) <= 1.5
          && Math.abs(senChatMetrics.bottomGap - 16) <= 1.5
          && senChatMetrics.centerDelta <= 1.5
          && Math.abs(senChatMetrics.gap - 10) <= 1.5,
        `dock=${senChatMetrics.dock}, orb=${senChatMetrics.orbW.toFixed(1)}x${senChatMetrics.orbH.toFixed(1)}, chatH=${senChatMetrics.chatH.toFixed(1)}, bot=${senChatMetrics.bottomGap.toFixed(1)}, centerDelta=${senChatMetrics.centerDelta.toFixed(1)}, gap=${senChatMetrics.gap.toFixed(1)}`,
      );

      await page.locator('.fz-sen-nav-orb').click();
      await page.waitForTimeout(480);
      const senNavMetrics = await page.evaluate(() => {
        const wrap = document.querySelector('.fz-sen-dock-wrap');
        const navRoll = wrap?.querySelector('.fz-sen-nav-roll');
        const chatRoll = wrap?.querySelector('.fz-sen-chat-roll');
        const chatOrb = wrap?.querySelector('.fz-sen-chat-orb');
        const navBox = navRoll?.getBoundingClientRect();
        const chatOrbBox = chatOrb?.getBoundingClientRect();
        return {
          dock: wrap?.getAttribute('data-dock') ?? '',
          navOpen: navRoll?.getAttribute('data-open') ?? '',
          chatOpen: chatRoll?.getAttribute('data-open') ?? '',
          chatOrbShow: chatOrb?.getAttribute('data-show') ?? '',
          navH: navBox?.height ?? 0,
          chatOrbH: chatOrbBox?.height ?? 0,
          centerDelta: navBox && chatOrbBox
            ? Math.abs((navBox.top + navBox.height / 2) - (chatOrbBox.top + chatOrbBox.height / 2))
            : 999,
          gap: navBox && chatOrbBox ? chatOrbBox.left - navBox.right : 0,
        };
      });
      record(
        label,
        'Sen nav terbuka horizontal ke kanan dan chat menggulung ke orb kanan',
        senNavMetrics.dock === 'nav'
          && senNavMetrics.navOpen === 'true'
          && senNavMetrics.chatOpen === 'false'
          && senNavMetrics.chatOrbShow === 'true'
          && Math.abs(senNavMetrics.navH - 52) <= 1.5
          && Math.abs(senNavMetrics.chatOrbH - 52) <= 1.5
          && senNavMetrics.centerDelta <= 1.5
          && Math.abs(senNavMetrics.gap - 10) <= 1.5,
        `dock=${senNavMetrics.dock}, navOpen=${senNavMetrics.navOpen}, chatOpen=${senNavMetrics.chatOpen}, centerDelta=${senNavMetrics.centerDelta.toFixed(1)}, gap=${senNavMetrics.gap.toFixed(1)}`,
      );
      await page.screenshot({ path: path.join(RELAY_LOGS, `smoke-${label}-sen-nav.png`) });

      await page.locator('.fz-sen-chat-orb').click();
      await page.waitForTimeout(450);
      const backToChat = await page.locator('.fz-sen-dock-wrap').getAttribute('data-dock');
      record(label, 'ketuk orb chat membuka kembali kolom pesan', backToChat === 'chat', `dock=${backToChat}`);
    }
    await page.screenshot({ path: path.join(RELAY_LOGS, `smoke-${label}-sen.png`) });

    await clickTab(page, 'Tabungan');
    await page.waitForTimeout(350);
    record(label, 'tanpa overflow horizontal Tabungan', await hasNoOverflow(page));
    const savingsMetrics = await page.evaluate(() => {
      const list = document.querySelector('.fz-goal-list');
      const cards = Array.from(document.querySelectorAll('.fz-goal-card'));
      const nodes = cards.flatMap((card) => Array.from(card.querySelectorAll('h2, p, strong, small, span')));
      const clipped = nodes.filter((node) => {
        const style = getComputedStyle(node);
        return style.textOverflow === 'ellipsis'
          || node.scrollWidth > node.clientWidth + 1
          || node.scrollHeight > node.clientHeight + 1;
      });
      return {
        cards: cards.length,
        clipped: clipped.map((node) => (node.textContent ?? '').trim()).filter(Boolean).slice(0, 3),
        listGap: list ? Number.parseFloat(getComputedStyle(list).rowGap) || 0 : 0,
      };
    });
    record(
      label,
      'daftar target demo tampil tanpa teks terpotong',
      savingsMetrics.cards >= 1 && savingsMetrics.clipped.length === 0,
      `cards=${savingsMetrics.cards}, clipped=${JSON.stringify(savingsMetrics.clipped)}`,
    );
    record(label, 'jarak antar kartu target minimal 16px', savingsMetrics.listGap >= 15.5, `gap=${savingsMetrics.listGap}`);

    await page.locator('.fz-goal-button').first().click();
    await page.locator('#fz-goal-detail-title').waitFor({ timeout: 5_000 });
    await page.waitForTimeout(380);
    record(label, 'ketuk kartu target membuka detail', await page.locator('#fz-goal-detail-title').isVisible());
    await page.screenshot({ path: path.join(RELAY_LOGS, `smoke-${label}-tabungan-detail.png`) });
    await page.locator('.fz-sheet-layer[data-state="open"] .fz-icon-button[aria-label="Tutup"]').click();
    await page.waitForTimeout(450);

    await page.locator('.fz-summary-action').click();
    await page.locator('#fz-goal-create-title').waitFor({ timeout: 5_000 });
    await page.waitForTimeout(380);
    record(label, 'tombol Buat target membuka lembar target', await page.locator('#fz-goal-create-title').isVisible());
    await page.screenshot({ path: path.join(RELAY_LOGS, `smoke-${label}-buat-target.png`) });
    await page.locator('.fz-sheet-layer[data-state="open"] .fz-icon-button[aria-label="Tutup"]').click();
    await page.waitForTimeout(450);
    await page.screenshot({ path: path.join(RELAY_LOGS, `smoke-${label}-tabungan.png`) });

    await page.goto(`${BASE_URL}/app/pengaturan`, { waitUntil: 'networkidle' });
    await page.locator('.fz-settings-screen').waitFor({ timeout: 15_000 });
    await page.waitForTimeout(350);
    record(label, 'tanpa overflow horizontal Pengaturan', await hasNoOverflow(page));

    const motionControls = await page.getByRole('group', { name: 'Animasi' }).count();
    record(label, 'opsi Animasi sudah dihapus dari Pengaturan', motionControls === 0, `count=${motionControls}`);

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForTimeout(100);
    const reducedDuration = await page.locator('.fz-route').evaluate((el) => getComputedStyle(el).animationDuration);
    record(label, 'prefers-reduced-motion OS tetap dihormati', reducedDuration !== '0.3s', `duration=${reducedDuration}`);
    await page.emulateMedia({ reducedMotion: 'no-preference' });

    await page.screenshot({ path: path.join(RELAY_LOGS, `smoke-${label}-pengaturan.png`) });

    if (width === 390 || width === 1280) {
      await page.evaluate(() => {
        window.localStorage.setItem('finz.theme', 'dark');
      });
      for (const [route, name] of [
        ['/app', 'Beranda'],
        ['/app/transaksi', 'Transaksi'],
        ['/app/sen', 'Sen'],
        ['/app/tabungan', 'Tabungan'],
        ['/app/pengaturan', 'Pengaturan'],
      ]) {
        await page.goto(`${BASE_URL}${route}`, { waitUntil: 'networkidle' });
        await page.waitForTimeout(380);
        const failures = await auditDarkContrast(page);
        record(
          label,
          `kontras mode gelap >=4.5 di ${name}`,
          failures.length === 0,
          failures.length ? JSON.stringify(failures.slice(0, 3)) : 'ok',
        );
      }
      await page.evaluate(() => {
        window.localStorage.removeItem('finz.theme');
      });
    }

    record(label, 'tanpa pageerror setelah semua tab', pageErrors.length === 0, pageErrors.join(' | '));
    record(label, 'tanpa console.error setelah semua tab', consoleErrors.length === 0, consoleErrors.join(' | '));

    const external = requests.filter((url) => /googleapis\.com|firebaseio\.com/i.test(url));
    record(label, 'tanpa permintaan googleapis/firebaseio', external.length === 0, external.join(' | '));
  } finally {
    await writeFile(path.join(RELAY_LOGS, `smoke-network-${label}.txt`), `${requests.join('\n')}\n`, 'utf8');
    await page.close();
  }
}

async function buildContactSheet(browser, width, height, columns, fileName, entries, dark = false) {
  const shotPage = await browser.newPage({ viewport: { width, height } });
  const shots = [];
  try {
    if (dark) {
      await shotPage.addInitScript(() => {
        window.localStorage.setItem('finz.theme', 'dark');
      });
    }
    for (const entry of entries) {
      await shotPage.goto(`${BASE_URL}${entry.path}`, { waitUntil: 'networkidle' });
      await shotPage.locator('.fz-shell').waitFor({ timeout: 15_000 });
      await shotPage.waitForTimeout(450);
      if (entry.senNav) {
        await shotPage.locator('.fz-sen-nav-orb').click();
        await shotPage.waitForTimeout(450);
      }
      if (entry.catat) {
        await openCatat(shotPage);
        await shotPage.locator('.fz-sheet-layer[data-state="open"] .fz-sheet').waitFor({ timeout: 5_000 });
        await shotPage.waitForTimeout(400);
      }
      if (entry.goalDetail) {
        await shotPage.locator('.fz-goal-button').first().waitFor({ timeout: 5_000 });
        await shotPage.locator('.fz-goal-button').first().click();
        await shotPage.locator('#fz-goal-detail-title').waitFor({ timeout: 5_000 });
        await shotPage.waitForTimeout(400);
      }
      if (entry.createGoal) {
        await shotPage.locator('.fz-summary-action').waitFor({ timeout: 5_000 });
        await shotPage.locator('.fz-summary-action').click();
        await shotPage.locator('#fz-goal-create-title').waitFor({ timeout: 5_000 });
        await shotPage.waitForTimeout(400);
      }
      const image = await shotPage.screenshot();
      shots.push({ label: entry.label, src: `data:image/png;base64,${image.toString('base64')}` });
    }
  } finally {
    await shotPage.close();
  }

  const imageWidth = Math.round(width * 0.5);
  const sheetPage = await browser.newPage({
    viewport: { width: columns * imageWidth + (columns - 1) * 16 + 32, height: 900 },
  });
  const figures = shots.map((shot) => `
    <figure>
      <figcaption>${shot.label}</figcaption>
      <img src="${shot.src}" alt="${shot.label}">
    </figure>`).join('');
  await sheetPage.setContent(`
    <!doctype html>
    <html lang="id">
      <head>
        <meta charset="utf-8">
        <style>
          * { box-sizing: border-box; }
          body {
            margin: 0;
            padding: 16px;
            background: ${dark ? '#16110E' : '#F5EFE4'};
            color: ${dark ? '#F5EFE4' : '#211A16'};
            font-family: "Segoe UI", Arial, sans-serif;
          }
          .contact {
            display: grid;
            grid-template-columns: repeat(${columns}, ${imageWidth}px);
            gap: 16px;
            align-items: start;
          }
          figure { margin: 0; }
          figcaption {
            margin-bottom: 6px;
            font-size: 14px;
            font-weight: 700;
          }
          img {
            display: block;
            width: ${imageWidth}px;
            height: auto;
            border: 1px solid ${dark ? '#5A463A' : '#C9BDB0'};
            border-radius: 8px;
            background: ${dark ? '#211A16' : '#FFFCF6'};
          }
        </style>
      </head>
      <body><div class="contact">${figures}</div></body>
    </html>
  `, { waitUntil: 'load' });
  await sheetPage.screenshot({ path: path.join(RELAY_LOGS, fileName), fullPage: true });
  await sheetPage.close();
}

await mkdir(RELAY_LOGS, { recursive: true });
console.log('build mode demo (dist-smoke) ...');
await run(process.execPath, [VITE_BIN, 'build', '--outDir', 'dist-smoke'], { env: DEMO_ENV });
await removeGoogleFonts();

const preview = spawn(process.execPath, [VITE_BIN, 'preview', '--outDir', 'dist-smoke', '--host', HOST, '--port', String(PORT), '--strictPort'], {
  cwd: ROOT,
  env: DEMO_ENV,
  stdio: ['ignore', 'pipe', 'pipe'],
  windowsHide: true,
});

let browser;
try {
  await waitForServer();
  browser = await chromium.launch({ executablePath: chromePath(), headless: true });
  await runViewport(browser, 360, 800);
  await runViewport(browser, 390, 844);
  await runViewport(browser, 430, 932);
  await runViewport(browser, 768, 1024);
  await runViewport(browser, 1280, 800);
  await buildContactSheet(browser, 390, 844, 6, 'kontak-390.png', [
    { label: 'Beranda', path: '/app' },
    { label: 'Transaksi', path: '/app/transaksi' },
    { label: 'Sen (chat)', path: '/app/sen' },
    { label: 'Sen (nav horizontal)', path: '/app/sen', senNav: true },
    { label: 'Tabungan', path: '/app/tabungan' },
    { label: 'Pengaturan', path: '/app/pengaturan' },
  ]);
  await buildContactSheet(browser, 390, 844, 5, 'kontak-390-dark.png', [
    { label: 'Beranda (Gelap)', path: '/app' },
    { label: 'Transaksi (Gelap)', path: '/app/transaksi' },
    { label: 'Sen (Gelap)', path: '/app/sen' },
    { label: 'Tabungan (Gelap)', path: '/app/tabungan' },
    { label: 'Pengaturan (Gelap)', path: '/app/pengaturan' },
  ], true);
  await buildContactSheet(browser, 1280, 800, 2, 'kontak-1280.png', [
    { label: 'Beranda', path: '/app' },
    { label: 'Transaksi', path: '/app/transaksi' },
    { label: 'Tabungan', path: '/app/tabungan' },
    { label: 'Pengaturan', path: '/app/pengaturan' },
  ]);
  await buildContactSheet(browser, 1280, 800, 2, 'kontak-1280-dark.png', [
    { label: 'Beranda (Gelap)', path: '/app' },
    { label: 'Transaksi (Gelap)', path: '/app/transaksi' },
    { label: 'Tabungan (Gelap)', path: '/app/tabungan' },
    { label: 'Pengaturan (Gelap)', path: '/app/pengaturan' },
  ], true);
  await buildContactSheet(browser, 390, 844, 4, 'kontak-C1-390.png', [
    { label: 'Tabungan daftar', path: '/app/tabungan' },
    { label: 'Detail target', path: '/app/tabungan', goalDetail: true },
    { label: 'Buat target', path: '/app/tabungan', createGoal: true },
    { label: 'Pengaturan', path: '/app/pengaturan' },
  ]);
  await buildContactSheet(browser, 1280, 800, 2, 'kontak-C1-1280.png', [
    { label: 'Tabungan', path: '/app/tabungan' },
    { label: 'Pengaturan', path: '/app/pengaturan' },
  ]);
} finally {
  if (browser) await browser.close();
  killTree(preview);
  await new Promise((resolve) => setTimeout(resolve, 500));
  await writeFile(path.join(RELAY_LOGS, 'smoke-network-all.txt'), `${networkLog.join('\n')}\n`, 'utf8');
}

const passed = results.filter((result) => result.pass).length;
console.log('\n| Viewport | Asersi | Status | Detail |');
console.log('|---|---|---|---|');
for (const result of results) {
  console.log(`| ${result.viewport} | ${result.assertion} | ${result.pass ? 'LULUS' : 'GAGAL'} | ${result.detail.replace(/\|/g, '\\|')} |`);
}
console.log(`\n${passed}/${results.length} asersi lulus`);

if (passed !== results.length) {
  process.exitCode = 1;
}
