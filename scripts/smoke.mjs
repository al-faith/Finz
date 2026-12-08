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

async function openCatat(page) {
  const sidebar = page.locator('.fz-sidebar-catat');
  if (await sidebar.isVisible()) {
    await sidebar.click();
    return;
  }
  const nav = page.locator('.fz-mobile-nav-overlay');
  if ((await nav.getAttribute('data-state')) !== 'expanded') {
    await page.locator('.fz-nav-trigger').click();
    await page.waitForTimeout(150);
  }
  await page.locator('.fz-nav-catat').click();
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
  const nav = page.locator('.fz-mobile-nav');
  if ((await nav.getAttribute('data-state')) !== 'expanded') {
    await page.locator('.fz-nav-trigger').click();
  }
  await page.locator('.fz-nav-capsule').getByRole('button', { name: label, exact: true }).click();
}

async function navMetrics(page) {
  return page.evaluate(() => {
    const capsules = Array.from(document.querySelectorAll('.fz-nav-capsule'));
    const capsule = capsules.find((element) => {
      const style = getComputedStyle(element);
      return element.getClientRects().length > 0 && style.visibility !== 'hidden' && style.display !== 'none';
    }) ?? capsules[0];
    const slots = Array.from(capsule?.querySelectorAll('.fz-tab-item, .fz-tab-add') ?? []);
    const tabs = Array.from(capsule?.querySelectorAll('.fz-tab-item') ?? []);
    const active = capsule?.querySelector('.fz-tab-item[aria-current="page"]');
    const pill = capsule?.querySelector('.fz-nav-pill');
    const activeBox = active?.getBoundingClientRect();
    const pillBox = pill?.getBoundingClientRect();
    const label = active?.querySelector('.fz-tab-label');
    const labelBox = label?.getBoundingClientRect();
    const labelStyle = label ? getComputedStyle(label) : null;
    const inactiveVisible = tabs
      .filter((tab) => tab !== active)
      .some((tab) => {
        const item = tab.querySelector('.fz-tab-label');
        return item ? getComputedStyle(item).opacity !== '0' : true;
      });
    return {
      itemCount: slots.length,
      activeWidth: activeBox?.width ?? 0,
      activeLeft: activeBox?.left ?? 0,
      pillWidth: pillBox?.width ?? 0,
      pillLeft: pillBox?.left ?? 0,
      pillHeight: pillBox?.height ?? 0,
      labelWidth: labelBox?.width ?? 0,
      labelFontSize: labelStyle ? Number.parseFloat(labelStyle.fontSize) : 0,
      labelOpacity: labelStyle?.opacity ?? 'missing',
      labelText: label?.textContent?.trim() ?? '',
      inactiveVisible,
      capsuleHeight: capsule?.getBoundingClientRect().height ?? 0,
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

    if (width <= 430) {
      const tabRoutes = [
        ['/app', 'Beranda'],
        ['/app/transaksi', 'Transaksi'],
        ['/app/sen', 'Sen'],
        ['/app/tabungan', 'Tabungan'],
      ];
      for (const [route, tab] of tabRoutes) {
        await page.goto(`${BASE_URL}${route}`, { waitUntil: 'networkidle' });
        await page.waitForTimeout(350);
        const nav = page.locator(route === '/app/sen' ? '.fz-mobile-nav-sen' : '.fz-mobile-nav');
        if ((await nav.getAttribute('data-state')) !== 'expanded') {
          await nav.locator('.fz-nav-trigger').click();
          await page.waitForTimeout(200);
        }
        const state = await nav.getAttribute('data-state');
        const metrics = await navMetrics(page);
        record(
          label,
          `navigasi tab ${tab} terbuka dan pill mengikuti item`,
          state === 'expanded'
            && metrics.itemCount === 5
            && metrics.pillHeight >= 44
            && metrics.labelText === tab
            && Math.abs(metrics.pillWidth - metrics.activeWidth) <= 1
            && Math.abs(metrics.pillLeft - metrics.activeLeft) <= 1
            && metrics.labelWidth <= metrics.pillWidth - 12
            && metrics.labelFontSize <= 10.5,
          `state=${state}, tab=${metrics.labelText}, item=${metrics.activeWidth.toFixed(2)}px, pill=${metrics.pillWidth.toFixed(2)}px, left=${metrics.pillLeft.toFixed(2)}/${metrics.activeLeft.toFixed(2)}, height=${metrics.pillHeight.toFixed(2)}, label=${metrics.labelWidth.toFixed(2)}px/${metrics.labelFontSize}px`,
        );
      }
      await page.goto(`${BASE_URL}/app`, { waitUntil: 'networkidle' });
      await page.getByText(/Halo,/).first().waitFor({ timeout: 15_000 });
    }

    if (width < 900) {
      const metrics = await navMetrics(page);
      record(
        label,
        'navigasi lima slot dengan bantalan selebar item',
        metrics.itemCount === 5
          && Math.abs(metrics.pillWidth - metrics.activeWidth) <= 1
          && Math.abs(metrics.pillLeft - metrics.activeLeft) <= 1,
        `item=${metrics.activeWidth.toFixed(2)}px, pill=${metrics.pillWidth.toFixed(2)}px, left=${metrics.pillLeft.toFixed(2)}/${metrics.activeLeft.toFixed(2)}`,
      );
      record(
        label,
        'label hanya pada tab aktif dan muat',
        metrics.labelOpacity === '1'
          && !metrics.inactiveVisible
          && metrics.labelWidth <= metrics.pillWidth - 12
          && metrics.labelFontSize <= 10.5,
        `label=${metrics.labelWidth.toFixed(2)}px, font=${metrics.labelFontSize}px, opacity=${metrics.labelOpacity}, inactive=${metrics.inactiveVisible}`,
      );
      const scrollInfo = await page.evaluate(() => {
        const shell = document.querySelector('.fz-shell');
        const target = shell ?? document.scrollingElement ?? document.documentElement;
        target.scrollTop = target.scrollHeight;
        target.dispatchEvent(new Event('scroll', { bubbles: true }));
        return { scrollTop: target.scrollTop, scrollHeight: target.scrollHeight, clientHeight: target.clientHeight };
      });
      await page.waitForTimeout(400);
      if (scrollInfo.scrollTop === 0) {
        await page.mouse.move(width / 2, height / 2);
        await page.mouse.wheel(0, 1200);
        await page.waitForTimeout(400);
      }
      const collapsed = await page.locator('.fz-mobile-nav').getAttribute('data-state');
      record(
        label,
        'navigasi melipat saat scroll bawah',
        collapsed === 'collapsed',
        `state=${collapsed}, scrollTop=${scrollInfo.scrollTop}, scrollHeight=${scrollInfo.scrollHeight}, clientHeight=${scrollInfo.clientHeight}`,
      );
      const iconTransform = await page.locator('.fz-nav-trigger-icon').evaluate(
        (icon) => getComputedStyle(icon).transform,
      );
      record(
        label,
        'ikon lingkaran tegak setelah melipat',
        iconTransform === 'none' || iconTransform === 'matrix(1, 0, 0, 1, 0, 0)',
        `transform=${iconTransform}`,
      );
      await page.screenshot({ path: path.join(RELAY_LOGS, `smoke-${label}-nav-collapsed.png`) });
      if (collapsed === 'collapsed') {
        await page.locator('.fz-nav-trigger').click();
        await page.waitForTimeout(150);
      }
      const expanded = await page.locator('.fz-mobile-nav').getAttribute('data-state');
      record(label, 'navigasi terbuka lewat lingkaran', expanded === 'expanded', `state=${expanded}`);
    }

    for (const [route, screen] of [
      ['/app/transaksi', 'Transaksi'],
      ['/app/tabungan', 'Tabungan'],
      ['/app/pengaturan', 'Pengaturan'],
    ]) {
      await page.goto(`${BASE_URL}${route}`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(500);
      const visibleCatat = await countVisibleCatat(page);
      record(
        label,
        `tombol Catat tunggal di ${screen}`,
        visibleCatat === 1,
        `visible=${visibleCatat}`,
      );
    }
    await page.goto(`${BASE_URL}/app`, { waitUntil: 'networkidle' });
    await page.getByText(/Halo,/).first().waitFor({ timeout: 15_000 });

    await page.screenshot({ path: path.join(RELAY_LOGS, `smoke-${label}-beranda.png`) });

    await clickTab(page, 'Beranda');
    await page.waitForTimeout(250);

    await page.evaluate(() => {
      const shell = document.querySelector('.fz-shell');
      if (shell) shell.scrollTop = 240;
    });
    await clickTab(page, 'Transaksi');
    await page.locator('.fz-history-stats').waitFor({ timeout: 15_000 });
    const catatCount = await countVisibleCatat(page);
    record(
      label,
      'tombol Catat di header tidak berulang',
      catatCount === 1,
      `visible=${catatCount}`,
    );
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
        && routeMotion.duration === '0.25s'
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
    record(
      label,
      'Riwayat menampilkan empat kartu angka',
      historyLayout.cards === 4,
      `cards=${historyLayout.cards}`,
    );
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
    record(
      label,
      'jarak antar baris kategori 16px',
      historyLayout.categoryGap === '16px',
      `gap=${historyLayout.categoryGap}`,
    );
    const chartCount = await page.locator('.fz-history-chart svg').count();
    record(label, 'Transaksi menampilkan minimal satu grafik', chartCount >= 1, `svg=${chartCount}`);
    record(label, 'tanpa overflow horizontal Transaksi', await hasNoOverflow(page));

    if (width >= 1024) {
      const desktopLayout = await page.evaluate(() => {
        const rect = (selector) => document.querySelector(selector)?.getBoundingClientRect();
        const screen = document.querySelector('.fz-history-screen');
        const period = rect('.fz-period-control');
        const stats = rect('.fz-history-stats');
        const chart = rect('.fz-history-chart');
        const list = rect('.fz-history-list');
        const thrift = rect('.fz-history-thrift');
        const gap = screen ? Number.parseFloat(getComputedStyle(screen).rowGap) || 0 : 0;
        return {
          periodTop: period?.top ?? 0,
          statsTop: stats?.top ?? 0,
          chartTop: chart?.top ?? 0,
          statsLeft: stats?.left ?? 0,
          chartLeft: chart?.left ?? 0,
          listLeft: list?.left ?? 0,
          statsRight: stats?.right ?? 0,
          thriftRight: thrift?.right ?? 0,
          periodWidth: period?.width ?? 0,
          chartListGap: chart && list ? list.top - chart.bottom : 999,
          gridGap: gap,
        };
      });
      record(
        label,
        'Riwayat desktop bertumpuk periode-angka-grafik',
        desktopLayout.periodTop < desktopLayout.statsTop
          && desktopLayout.statsTop < desktopLayout.chartTop
          && Math.abs(desktopLayout.chartLeft - desktopLayout.statsLeft) <= 1
          && Math.abs(desktopLayout.listLeft - desktopLayout.statsLeft) <= 1
          && Math.abs(desktopLayout.thriftRight - desktopLayout.statsRight) <= 1
          && desktopLayout.periodWidth <= 420.5
          && desktopLayout.gridGap <= 32.5
          && desktopLayout.chartListGap <= 48.5,
        `top=${desktopLayout.periodTop.toFixed(1)}/${desktopLayout.statsTop.toFixed(1)}/${desktopLayout.chartTop.toFixed(1)}, left=${desktopLayout.chartLeft.toFixed(1)}/${desktopLayout.statsLeft.toFixed(1)}/${desktopLayout.listLeft.toFixed(1)}, right=${desktopLayout.thriftRight.toFixed(1)}/${desktopLayout.statsRight.toFixed(1)}, period=${desktopLayout.periodWidth.toFixed(1)}, gap=${desktopLayout.gridGap}/${desktopLayout.chartListGap.toFixed(1)}`,
      );
    }

    const sizeMetrics = await page.evaluate(() => {
      const visible = (element) => element && element.getClientRects().length > 0
        && getComputedStyle(element).display !== 'none'
        && getComputedStyle(element).visibility !== 'hidden';
      const title = document.querySelector('.fz-page-header .fz-display');
      const chips = Array.from(document.querySelectorAll('.fz-chip, .fz-filter-chip, .fz-status-chip')).filter(visible);
      const buttons = Array.from(document.querySelectorAll('button')).filter((button) => {
        const name = (button.getAttribute('aria-label') ?? button.textContent ?? '').trim();
        return visible(button) && (name === 'Catat' || name === 'Catat transaksi' || name === 'Simpan transaksi');
      }).map((button) => {
        const icon = button.classList.contains('fz-tab-add') ? button.querySelector('.fz-tab-add-icon') : null;
        return {
          name: (button.getAttribute('aria-label') ?? button.textContent ?? '').trim(),
          height: (icon ?? button).getBoundingClientRect().height,
        };
      });
      return {
        titleSize: title ? Number.parseFloat(getComputedStyle(title).fontSize) : 0,
        chipHeight: chips.length ? Math.max(...chips.map((chip) => chip.getBoundingClientRect().height)) : 0,
        buttons,
      };
    });
    record(
      label,
      'judul halaman HP maksimal 26px',
      width >= 768 || sizeMetrics.titleSize <= 26,
      `font=${sizeMetrics.titleSize}px`,
    );
    record(
      label,
      'tinggi chip maksimal 40px',
      sizeMetrics.chipHeight <= 40,
      `height=${sizeMetrics.chipHeight.toFixed(1)}`,
    );
    record(
      label,
      'tombol Catat dan Simpan 44-52px',
      sizeMetrics.buttons.length > 0
        && sizeMetrics.buttons.every((button) => button.height >= 44 && button.height <= 52),
      `buttons=${sizeMetrics.buttons.map((button) => `${button.name}:${button.height.toFixed(1)}`).join(',')}`,
    );

    const periodMainCount = await page.locator('.fz-period-main').count();
    const periodModesCount = await page.locator('.fz-period-modes').count();
    record(
      label,
      'satu kontrol periode',
      periodMainCount === 1 && periodModesCount === 0,
      `main=${periodMainCount}, chips=${periodModesCount}`,
    );

    await openPeriodSheet(page);
    const periodTabs = await page.locator('.fz-period-tab').allTextContents();
    await page.locator('.fz-period-tab').filter({ hasText: 'Rentang' }).click();
    const periodOptions = await page.locator('.fz-period-option').allTextContents();
    record(
      label,
      'sheet periode memiliki tab dan pilihan rentang',
      periodTabs.join('|') === 'Bulan|Rentang'
        && ['7 hari terakhir', '30 hari terakhir', 'Tahun ini', 'Pilih tanggal'].every((item) => periodOptions.includes(item)),
      `tabs=${periodTabs.join('|')}, options=${periodOptions.join('|')}`,
    );
    await page.locator('.fz-period-option').filter({ hasText: '7 hari terakhir' }).click();
    await page.waitForTimeout(450);
    await page.waitForFunction(
      () => document.querySelector('.fz-history-chart svg')?.getAttribute('aria-label')?.includes('per hari'),
      null,
      { timeout: 10_000 },
    );
    const sevenRows = await page.locator('.fz-history-chart table tbody tr').count();
    record(label, 'periode 7 hari memakai bucket harian', sevenRows === 7, `buckets=${sevenRows}`);
    await page.locator('.fz-history-chart .fz-chart-hit').first().click();
    const tooltipVisible = await page.locator('.fz-chart-tooltip').isVisible();
    record(label, 'batang periode non-bulan menampilkan rincian tanpa muat ulang', tooltipVisible);

    await choosePeriod(page, 'Rentang', '30 hari terakhir');
    await page.waitForFunction(
      () => document.querySelectorAll('.fz-history-chart table tbody tr').length === 30,
      null,
      { timeout: 10_000 },
    );
    const thirtyRows = await page.locator('.fz-history-chart table tbody tr').count();
    record(label, 'periode 30 hari memakai 30 bucket harian', thirtyRows === 30, `buckets=${thirtyRows}`);

    await choosePeriod(page, 'Rentang', 'Tahun ini');
    await page.waitForFunction(
      () => document.querySelector('.fz-history-chart svg')?.getAttribute('aria-label')?.includes('per bulan'),
      null,
      { timeout: 10_000 },
    );
    const yearRows = await page.locator('.fz-history-chart table tbody tr').count();
    record(label, 'periode tahun memakai bucket bulanan', yearRows === 11, `buckets=${yearRows}`);

    await openPeriodSheet(page);
    await page.locator('.fz-period-tab').filter({ hasText: 'Rentang' }).click();
    await page.locator('.fz-period-option').filter({ hasText: 'Pilih tanggal' }).click();
    const customRange = await page.locator('.fz-custom-range').innerText();
    record(
      label,
      'periode kustom menampilkan tanggal dari dan sampai',
      customRange.includes('Dari') && customRange.includes('Sampai'),
      customRange.replace(/\s+/g, ' ').slice(0, 80),
    );
    await page.getByRole('button', { name: 'Terapkan', exact: true }).click();
    await page.waitForTimeout(450);

    await openPeriodSheet(page);
    await page.locator('.fz-period-tab').filter({ hasText: 'Bulan' }).click();
    await page.locator('.fz-month-option[aria-pressed="true"]').click();
    await page.waitForTimeout(450);
    await page.waitForFunction(
      () => document.querySelector('.fz-history-chart svg')?.getAttribute('aria-label')?.includes('per hari'),
      null,
      { timeout: 10_000 },
    );

    const mobileNav = page.locator('.fz-mobile-nav-overlay');
    if (await mobileNav.isVisible() && (await mobileNav.getAttribute('data-state')) === 'expanded') {
      await page.locator('.fz-nav-dismiss').click({ position: { x: 8, y: 8 }, force: true });
      await page.waitForTimeout(400);
    }

    await openCatat(page);
    await page.locator('.fz-sheet-layer[data-state="open"] .fz-sheet').waitFor({ timeout: 5_000 });
    await page.waitForTimeout(380);
    const sheetMotion = await page.locator('.fz-sheet-layer[data-state="open"] .fz-sheet').evaluate((sheet) => {
      const style = getComputedStyle(sheet);
      return { duration: style.transitionDuration, transform: style.transform };
    });
    record(
      label,
      'lembar Catat memakai token gerak dan selesai di posisi akhir',
      sheetMotion.duration.includes('0.32s')
        && (sheetMotion.transform === 'none' || sheetMotion.transform === 'matrix(1, 0, 0, 1, 0, 0)'),
      `duration=${sheetMotion.duration}, transform=${sheetMotion.transform}`,
    );
    const catatFit = await page.locator('.fz-sheet-layer[data-state="open"] .fz-sheet').evaluate((sheet) => {
      const body = sheet.querySelector('.fz-sheet-body');
      const save = Array.from(sheet.querySelectorAll('.fz-sheet-footer button'))
        .find((button) => (button.textContent ?? '').trim().startsWith('Simpan'));
      const sheetRect = sheet.getBoundingClientRect();
      const saveRect = save?.getBoundingClientRect();
      return {
        sheetHeight: sheetRect.height,
        viewportHeight: window.innerHeight,
        saveVisible: Boolean(saveRect && saveRect.top >= sheetRect.top && saveRect.bottom <= sheetRect.bottom + 1),
        saveHeight: saveRect?.height ?? 0,
        bodyScroll: body ? body.scrollHeight - body.clientHeight : -1,
      };
    });
    record(
      label,
      'lembar Catat muat sampai Simpan tanpa scroll',
      catatFit.sheetHeight <= catatFit.viewportHeight * 0.88 + 1
        && catatFit.saveVisible
        && catatFit.saveHeight >= 44
        && catatFit.saveHeight <= 52,
      `sheet=${catatFit.sheetHeight.toFixed(1)}/${catatFit.viewportHeight}, save=${catatFit.saveVisible}, saveHeight=${catatFit.saveHeight.toFixed(1)}, bodyScroll=${catatFit.bodyScroll}`,
    );
    await page.screenshot({ path: path.join(RELAY_LOGS, `smoke-${label}-sheet-catat.png`) });

    await page.locator('.fz-sheet .fz-sen-shortcut').focus();
    await page.keyboard.press('Tab');
    const trappedFocus = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'));
    record(label, 'fokus terkunci di dalam lembar', trappedFocus === 'Tutup', `active=${trappedFocus}`);

    await page.locator('.fz-sheet').getByRole('button', { name: /Pilih tanggal/ }).click();
    await page.locator('.fz-sheet-layer-elevated[data-state="open"] .fz-sheet').waitFor({ timeout: 5_000 });
    await page.waitForTimeout(380);
    await page.locator('.fz-calendar-head-button').click();
    const calendarJump = await page.evaluate(() => {
      const grid = document.querySelector('.fz-calendar-month-grid');
      return {
        months: document.querySelectorAll('.fz-calendar-month').length,
        columns: grid ? getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length : 0,
        disabled: document.querySelectorAll('.fz-calendar-month:disabled').length,
        year: document.querySelector('.fz-calendar-head-button strong')?.textContent ?? '',
      };
    });
    record(
      label,
      'header kalender membuka grid 3 kolom bulan dan tahun',
      calendarJump.months === 12
        && calendarJump.columns === 3
        && calendarJump.disabled >= 1
        && calendarJump.year.length === 4,
      `months=${calendarJump.months}, columns=${calendarJump.columns}, disabled=${calendarJump.disabled}, year=${calendarJump.year}`,
    );
    await page.screenshot({ path: path.join(RELAY_LOGS, `smoke-${label}-calendar-jump.png`) });
    await page.locator('.fz-calendar-month', { hasText: 'Oktober' }).click();
    const jumpResult = await page.locator('.fz-calendar-head-button strong').innerText();
    record(label, 'memilih bulan dari loncat tahun kembali ke grid hari', jumpResult.includes('Oktober'), `header=${jumpResult}`);
    await page.screenshot({ path: path.join(RELAY_LOGS, `smoke-${label}-sheet-tanggal.png`) });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    const nestedClosed = await page.locator('.fz-sheet-layer-elevated').count();
    const outerStillOpen = await page.locator('.fz-sheet-layer[data-state="open"]').count();
    record(
      label,
      'Escape menutup lembar teratas saja',
      nestedClosed === 0 && outerStillOpen === 1,
      `nested=${nestedClosed}, outer=${outerStillOpen}`,
    );
    const restoredToDate = await page.evaluate(() => document.activeElement?.textContent?.includes('Pilih tanggal') ?? false);
    record(label, 'fokus kembali ke pemicu tanggal', restoredToDate);

    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    const allClosed = await page.locator('.fz-sheet-layer').count();
    record(label, 'Escape menutup lembar Catat', allClosed === 0, `sheets=${allClosed}`);
    const restoredToCatat = await page.evaluate(() => {
      const classes = document.activeElement?.classList;
      return Boolean(classes?.contains('fz-nav-catat') || classes?.contains('fz-sidebar-catat'));
    });
    record(label, 'fokus kembali ke pemicu Catat', restoredToCatat);

    await openPeriodSheet(page);
    await page.locator('.fz-period-tab').filter({ hasText: 'Bulan' }).click();
    await page.screenshot({ path: path.join(RELAY_LOGS, `smoke-${label}-sheet-bulan.png`) });
    const monthSheet = await page.evaluate(() => {
      const grid = document.querySelector('.fz-month-grid');
      const year = document.querySelector('.fz-month-year-nav strong')?.textContent ?? '';
      const disabled = document.querySelectorAll('.fz-month-option:disabled').length;
      return {
        columns: grid ? getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length : 0,
        year,
        disabled,
      };
    });
    record(
      label,
      'pemilih bulan bergrid 3 kolom dan menonaktifkan bulan depan',
      monthSheet.columns === 3 && monthSheet.year.length === 4 && monthSheet.disabled >= 1,
      `columns=${monthSheet.columns}, year=${monthSheet.year}, disabled=${monthSheet.disabled}`,
    );
    await page.locator('.fz-sheet-layer[data-state="open"] .fz-icon-button[aria-label="Tutup"]').click();
    await page.waitForTimeout(500);
    const monthClosed = await page.locator('.fz-sheet-layer').count();
    record(label, 'tombol tutup melepas lembar pilih bulan', monthClosed === 0, `sheets=${monthClosed}`);

    await page.screenshot({ path: path.join(RELAY_LOGS, `smoke-${label}-transaksi.png`) });

    await clickTab(page, 'Sen');
    await page.waitForTimeout(250);
    record(label, 'tanpa overflow horizontal Sen', await hasNoOverflow(page));
    if (width < 900) {
      const composerMetrics = await page.evaluate(() => {
        const trigger = document.querySelector('.fz-mobile-nav-sen .fz-nav-trigger');
        const box = document.querySelector('.fz-sen-composer .fz-composer-box');
        const triggerBox = trigger?.getBoundingClientRect();
        const boxBox = box?.getBoundingClientRect();
        const layer = trigger?.closest('.fz-nav-trigger-layer');
        return {
          triggerLeft: triggerBox?.left ?? 0,
          triggerHeight: triggerBox?.height ?? 0,
          boxHeight: boxBox?.height ?? 0,
          gap: boxBox && triggerBox ? boxBox.left - triggerBox.right : 0,
          centerDelta: boxBox && triggerBox
            ? Math.abs((boxBox.top + boxBox.height / 2) - (triggerBox.top + triggerBox.height / 2))
            : 999,
          clipped: layer ? getComputedStyle(layer).overflow === 'hidden' : true,
        };
      });
      record(
        label,
        'composer Sen sejajar dengan lingkaran 52px',
        composerMetrics.triggerLeft >= 16
          && Math.abs(composerMetrics.triggerHeight - 52) <= 1
          && Math.abs(composerMetrics.boxHeight - 52) <= 1
          && Math.abs(composerMetrics.gap - 12) <= 1
          && composerMetrics.centerDelta <= 1
          && !composerMetrics.clipped,
        `left=${composerMetrics.triggerLeft.toFixed(2)}, circle=${composerMetrics.triggerHeight.toFixed(2)}, input=${composerMetrics.boxHeight.toFixed(2)}, gap=${composerMetrics.gap.toFixed(2)}, center=${composerMetrics.centerDelta.toFixed(2)}`,
      );

      await page.locator('.fz-mobile-nav-sen .fz-nav-trigger').click();
      await page.waitForTimeout(450);
      const expandedMetrics = await page.evaluate(() => {
        const capsule = document.querySelector('.fz-mobile-nav-sen .fz-nav-capsule');
        const box = document.querySelector('.fz-sen-composer .fz-composer-box');
        const composer = document.querySelector('.fz-nav-composer-layer');
        const capsuleBox = capsule?.getBoundingClientRect();
        const boxBox = box?.getBoundingClientRect();
        return {
          capsuleBottom: capsuleBox?.bottom ?? 0,
          boxTop: boxBox?.top ?? 0,
          gap: capsuleBox && boxBox ? boxBox.top - capsuleBox.bottom : -999,
          composerOpacity: composer ? getComputedStyle(composer).opacity : '0',
        };
      });
      record(
        label,
        'navigasi Sen terbuka di atas composer',
        Math.abs(expandedMetrics.gap - 12) <= 1
          && expandedMetrics.capsuleBottom <= expandedMetrics.boxTop + 1
          && expandedMetrics.composerOpacity === '1',
        `gap=${expandedMetrics.gap.toFixed(2)}, capsuleBottom=${expandedMetrics.capsuleBottom.toFixed(2)}, composerTop=${expandedMetrics.boxTop.toFixed(2)}, opacity=${expandedMetrics.composerOpacity}`,
      );
    }
    const capabilityLayout = await page.evaluate(() => {
      const grid = document.querySelector('.fz-capability-grid');
      const cards = Array.from(document.querySelectorAll('.fz-capability-card'));
      const columns = grid ? getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length : 0;
      const descriptions = cards.map((card) => {
        const copy = card.querySelector('.fz-capability-copy');
        const small = card.querySelector('small');
        const icon = card.querySelector('.fz-capability-icon');
        if (!copy || !small || !icon) return null;
        const style = getComputedStyle(small);
        const lineHeight = Number.parseFloat(style.lineHeight) || 0;
        return {
          textOverflow: style.textOverflow,
          clipped: small.scrollHeight > small.clientHeight + 1 || small.scrollWidth > small.clientWidth + 1,
          lines: lineHeight > 0 ? Math.round(small.getBoundingClientRect().height / lineHeight) : 0,
          iconAbove: icon.getBoundingClientRect().bottom <= copy.getBoundingClientRect().top + 1,
        };
      });
      return { cards: cards.length, columns, descriptions };
    });
    const descriptionsClear = capabilityLayout.descriptions.every((item) => item
      && item.textOverflow !== 'ellipsis'
      && !item.clipped
      && item.lines <= 3
      && item.iconAbove);
    record(
      label,
      'kartu Sen tanpa teks terpotong dan ikon di atas',
      capabilityLayout.cards === 4
        && capabilityLayout.columns === (width < 900 ? 2 : 4)
        && descriptionsClear,
      `cards=${capabilityLayout.cards}, columns=${capabilityLayout.columns}, desc=${JSON.stringify(capabilityLayout.descriptions)}`,
    );
    await page.screenshot({ path: path.join(RELAY_LOGS, `smoke-${label}-sen.png`) });

    await clickTab(page, 'Tabungan');
    await page.waitForTimeout(250);
    const tabunganNav = page.locator('.fz-mobile-nav-overlay');
    if (await tabunganNav.isVisible() && (await tabunganNav.getAttribute('data-state')) === 'expanded') {
      await page.locator('.fz-nav-dismiss').click({ position: { x: 8, y: 8 }, force: true });
      await page.waitForTimeout(400);
    }
    record(label, 'tanpa overflow horizontal Tabungan', await hasNoOverflow(page));
    const savingsMetrics = await page.evaluate(() => {
      const list = document.querySelector('.fz-goal-list');
      const layout = document.querySelector('.fz-savings-layout');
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
        layoutGap: layout ? Number.parseFloat(getComputedStyle(layout).rowGap) || 0 : 0,
      };
    });
    record(
      label,
      'daftar target demo tampil tanpa teks terpotong',
      savingsMetrics.cards >= 1 && savingsMetrics.clipped.length === 0,
      `cards=${savingsMetrics.cards}, clipped=${JSON.stringify(savingsMetrics.clipped)}`,
    );
    record(
      label,
      'jarak antar kartu target minimal 16px',
      savingsMetrics.listGap >= 15.5,
      `gap=${savingsMetrics.listGap}`,
    );
    if (width >= 1024) {
      record(
        label,
        'celah kartu tabungan desktop tidak lebih dari 48px',
        savingsMetrics.layoutGap <= 48.5,
        `layoutGap=${savingsMetrics.layoutGap}`,
      );
    }
    await page.locator('.fz-goal-button').first().click();
    await page.locator('#fz-goal-detail-title').waitFor({ timeout: 5_000 });
    await page.waitForTimeout(350);
    record(label, 'ketuk kartu target membuka detail', await page.locator('#fz-goal-detail-title').isVisible());
    await page.screenshot({ path: path.join(RELAY_LOGS, `smoke-${label}-tabungan-detail.png`) });
    await page.locator('.fz-sheet-layer[data-state="open"] .fz-icon-button[aria-label="Tutup"]').click();
    await page.waitForTimeout(450);
    await page.locator('.fz-summary-action').click();
    await page.locator('#fz-goal-create-title').waitFor({ timeout: 5_000 });
    await page.waitForTimeout(350);
    record(label, 'tombol Buat target membuka lembar target', await page.locator('#fz-goal-create-title').isVisible());
    await page.screenshot({ path: path.join(RELAY_LOGS, `smoke-${label}-buat-target.png`) });
    await page.locator('.fz-sheet-layer[data-state="open"] .fz-icon-button[aria-label="Tutup"]').click();
    await page.waitForTimeout(450);
    await page.screenshot({ path: path.join(RELAY_LOGS, `smoke-${label}-tabungan.png`) });

    await page.goto(`${BASE_URL}/app/pengaturan`, { waitUntil: 'networkidle' });
    await page.locator('.fz-settings-screen').waitFor({ timeout: 15_000 });
    await page.waitForTimeout(250);
    const settingsNav = page.locator('.fz-mobile-nav-overlay');
    if (await settingsNav.isVisible() && (await settingsNav.getAttribute('data-state')) === 'expanded') {
      await page.locator('.fz-nav-dismiss').click({ position: { x: 8, y: 8 }, force: true });
      await page.waitForTimeout(400);
    }
    record(label, 'tanpa overflow horizontal Pengaturan', await hasNoOverflow(page));
    const settingsMetrics = await page.evaluate(() => {
      const sections = Array.from(document.querySelectorAll('.fz-settings-section'));
      const rows = Array.from(document.querySelectorAll('.fz-settings-row'));
      const rects = sections.map((section) => section.getBoundingClientRect());
      const gaps = rects.slice(1).map((rect, index) => rect.top - rects[index].bottom);
      return {
        sections: sections.length,
        labels: sections.map((section) => section.querySelector('.fz-eyebrow')?.textContent?.trim() ?? ''),
        rowHeights: rows.map((row) => row.getBoundingClientRect().height),
        minGap: gaps.length > 0 ? Math.min(...gaps) : 0,
        maxGap: gaps.length > 0 ? Math.max(...gaps) : 0,
      };
    });
    const expectedSections = ['Profil', 'Tampilan', 'Data', 'Sen', 'Tentang'];
    record(
      label,
      'semua bagian Pengaturan tampil',
      settingsMetrics.sections === expectedSections.length
        && expectedSections.every((name) => settingsMetrics.labels.includes(name)),
      `sections=${settingsMetrics.sections}, labels=${settingsMetrics.labels.join('|')}`,
    );
    record(
      label,
      'baris Pengaturan minimal 56px dan jarak kartu minimal 16px',
      settingsMetrics.rowHeights.length === 3
        && settingsMetrics.rowHeights.every((height) => height >= 55.5)
        && settingsMetrics.minGap >= 15.5,
      `rows=${settingsMetrics.rowHeights.map((height) => height.toFixed(1)).join('/')}, minGap=${settingsMetrics.minGap.toFixed(1)}`,
    );
    if (width >= 1024) {
      record(
        label,
        'celah kartu Pengaturan desktop tidak lebih dari 48px',
        settingsMetrics.maxGap <= 48.5,
        `maxGap=${settingsMetrics.maxGap.toFixed(1)}`,
      );
    }
    const demoNotices = [];
    for (const rowName of ['Hitung ulang saldo', 'Ekspor data', 'Hapus semua data']) {
      await page.locator('.fz-settings-row').filter({ hasText: rowName }).click();
      await page.waitForTimeout(150);
      const toast = page.locator('.fz-toast');
      await toast.waitFor({ timeout: 3_000 });
      demoNotices.push((await toast.innerText()).includes('Mode demo: data tidak disimpan.'));
    }
    record(
      label,
      'tombol aksi data demo menampilkan catatan demo',
      demoNotices.every(Boolean),
      demoNotices.join('/'),
    );
    await page.screenshot({ path: path.join(RELAY_LOGS, `smoke-${label}-pengaturan.png`) });

    const motionState = () => page.evaluate(() => {
      const app = document.querySelector('.fz-app');
      const active = document.querySelector('.fz-motion-segmented button[aria-pressed="true"]');
      const help = Array.from(document.querySelectorAll('.fz-settings-copy'))
        .find((element) => element.textContent?.includes('pengaturan animasi sistemmu'));
      return {
        preference: app?.getAttribute('data-motion') ?? '',
        mode: app?.getAttribute('data-motion-mode') ?? '',
        active: active?.textContent?.trim() ?? '',
        help: help?.textContent?.trim() ?? '',
        stored: window.localStorage.getItem('finz.motion'),
        animationDuration: getComputedStyle(document.querySelector('.fz-route')).animationDuration,
      };
    });

    const motionGroup = page.getByRole('group', { name: 'Animasi' });
    const motionDefault = await motionState();
    record(
      label,
      'pengaturan animasi default mengikuti perangkat',
      motionDefault.preference === 'system'
        && motionDefault.active === 'Ikuti perangkat'
        && motionDefault.help === 'Ikuti perangkat mengikuti pengaturan animasi sistemmu.',
      `preference=${motionDefault.preference}, active=${motionDefault.active}, help=${motionDefault.help}`,
    );

    await motionGroup.getByRole('button', { name: 'Nyala', exact: true }).click();
    await page.waitForTimeout(100);
    const motionOn = await motionState();
    record(
      label,
      'pilihan Nyala tersimpan dan tidak mengurangi animasi',
      motionOn.preference === 'on'
        && motionOn.mode === 'penuh'
        && motionOn.stored === 'on'
        && motionOn.animationDuration !== '0.01ms',
      `preference=${motionOn.preference}, mode=${motionOn.mode}, stored=${motionOn.stored}, duration=${motionOn.animationDuration}`,
    );

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await motionGroup.getByRole('button', { name: 'Ikuti perangkat', exact: true }).click();
    await page.waitForTimeout(100);
    const motionSystemReduced = await motionState();
    record(
      label,
      'mode perangkat mengurangi animasi saat sistem memintanya',
      motionSystemReduced.preference === 'system'
        && motionSystemReduced.mode === 'kurang'
        && motionSystemReduced.animationDuration !== '0.25s',
      `preference=${motionSystemReduced.preference}, mode=${motionSystemReduced.mode}, duration=${motionSystemReduced.animationDuration}`,
    );

    await motionGroup.getByRole('button', { name: 'Nyala', exact: true }).click();
    await page.waitForTimeout(100);
    const motionOnReducedSystem = await motionState();
    record(
      label,
      'pilihan Nyala menang atas prefers-reduced-motion',
      motionOnReducedSystem.preference === 'on'
        && motionOnReducedSystem.mode === 'penuh'
        && motionOnReducedSystem.animationDuration === '0.25s',
      `preference=${motionOnReducedSystem.preference}, mode=${motionOnReducedSystem.mode}, duration=${motionOnReducedSystem.animationDuration}`,
    );

    await motionGroup.getByRole('button', { name: 'Kurangi', exact: true }).click();
    await page.waitForTimeout(100);
    const motionReduced = await motionState();
    record(
      label,
      'pilihan Kurangi mengurangi animasi dan tersimpan',
      motionReduced.preference === 'reduce'
        && motionReduced.mode === 'kurang'
        && motionReduced.stored === 'reduce'
        && motionReduced.animationDuration !== '0.25s',
      `preference=${motionReduced.preference}, mode=${motionReduced.mode}, stored=${motionReduced.stored}, duration=${motionReduced.animationDuration}`,
    );

    await page.reload({ waitUntil: 'networkidle' });
    await page.locator('.fz-settings-screen').waitFor({ timeout: 15_000 });
    const motionReloaded = await motionState();
    record(
      label,
      'preferensi animasi bertahan setelah muat ulang',
      motionReloaded.preference === 'reduce' && motionReloaded.active === 'Kurangi',
      `preference=${motionReloaded.preference}, active=${motionReloaded.active}`,
    );
    await page.emulateMedia({ reducedMotion: 'no-preference' });

    record(label, 'tanpa pageerror setelah semua tab', pageErrors.length === 0, pageErrors.join(' | '));
    record(label, 'tanpa console.error setelah semua tab', consoleErrors.length === 0, consoleErrors.join(' | '));

    const external = requests.filter((url) => /googleapis\.com|firebaseio\.com/i.test(url));
    record(label, 'tanpa permintaan googleapis/firebaseio', external.length === 0, external.join(' | '));
  } finally {
    await writeFile(path.join(RELAY_LOGS, `smoke-network-${label}.txt`), `${requests.join('\n')}\n`, 'utf8');
    await page.close();
  }
}

async function buildContactSheet(browser, width, height, columns, fileName, entries) {
  const shotPage = await browser.newPage({ viewport: { width, height } });
  const shots = [];
  try {
    for (const entry of entries) {
      await shotPage.goto(`${BASE_URL}${entry.path}`, { waitUntil: 'networkidle' });
      await shotPage.locator('.fz-shell').waitFor({ timeout: 15_000 });
      await shotPage.waitForTimeout(450);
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
            background: #F5EFE4;
            color: #211A16;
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
            border: 1px solid #C9BDB0;
            border-radius: 8px;
            background: #FFFCF6;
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
    { label: 'Sen', path: '/app/sen' },
    { label: 'Tabungan', path: '/app/tabungan' },
    { label: 'Pengaturan', path: '/app/pengaturan' },
    { label: 'Catat terbuka', path: '/app', catat: true },
  ]);
  await buildContactSheet(browser, 1280, 800, 2, 'kontak-1280.png', [
    { label: 'Beranda', path: '/app' },
    { label: 'Transaksi', path: '/app/transaksi' },
    { label: 'Tabungan', path: '/app/tabungan' },
    { label: 'Pengaturan', path: '/app/pengaturan' },
  ]);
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



