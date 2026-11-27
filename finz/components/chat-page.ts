import { escapeHtml } from "./transaction-confirm-card.ts";

export interface ChatPageOptions {
  userName?: string;
  dateLabel?: string;
  greeting?: string;
  safeFund?: string;
  helperText?: string;
  quickPrompts?: string[];
}

export interface ChatPageHandlers {
  onSend?: (text: string) => void;
  onPrompt?: (text: string) => void;
}

const DEFAULT_PROMPTS = ["Cek saldo aku", "Ringkasan minggu ini", "Kasih saran keuangan"];

export function renderChatPage(options: ChatPageOptions = {}): string {
  const userName = escapeHtml(options.userName ?? "Fenty");
  const dateLabel = escapeHtml(options.dateLabel ?? "KAMIS, 26 NOVEMBER");
  const greeting = escapeHtml(options.greeting ?? `Halo, ${options.userName ?? "Fenty"}`);
  const safeFund = escapeHtml(options.safeFund ?? "Rp0");
  const helperText = escapeHtml(
    options.helperText ?? "Contoh: “Tadi beli kopi 25rb pakai QRIS, terus dapat gaji 5jt”",
  );
  const prompts = options.quickPrompts ?? DEFAULT_PROMPTS;

  const promptButtons = prompts
    .map(
      (prompt) =>
        `<button type="button" data-prompt="${escapeHtml(prompt)}">${escapeHtml(prompt)}</button>`,
    )
    .join("");

  return `<section class="page active" id="chat-page">
    <div class="page-heading chat-heading">
      <div>
        <p class="kicker">${dateLabel}</p>
        <h1>${greeting}</h1>
        <p class="subheading">Ada yang bisa Finz bantu untuk keuanganmu hari ini?</p>
      </div>
      <button class="notification" type="button" aria-label="Notifikasi">⌁<span></span></button>
    </div>

    <div class="chat-layout">
      <div class="conversation-card">
        <div class="conversation" id="conversation" aria-live="polite">
          <div class="message ai-message">
            <span class="bot-avatar">F</span>
            <div class="bubble">
              <p>Selamat datang, ${userName}! Aku siap membantu mencatat dan menganalisis keuanganmu.</p>
              <p>Kamu punya <strong id="safeFund">${safeFund}</strong> dana aman sampai akhir bulan. Mau catat transaksi atau cek sesuatu?</p>
              <span class="message-time">09.41</span>
            </div>
          </div>
        </div>
        <div class="composer-wrap">
          <div class="quick-prompts" id="quickPrompts">${promptButtons}</div>
          <form class="composer" id="chatForm">
            <button type="button" class="attach" aria-label="Tambahkan lampiran">＋</button>
            <input id="chatInput" autocomplete="off" placeholder="Tulis catatan atau tanya apa saja..." aria-label="Pesan untuk Finz" />
            <button class="send-button" aria-label="Kirim pesan" type="submit">↑</button>
          </form>
          <p class="helper-text">${helperText}</p>
        </div>
      </div>

      <aside class="chat-aside">
        <div class="aside-title"><h2>Ringkasan bulan ini</h2><button class="text-button" type="button" data-page-link="dashboard">Lihat semua</button></div>
        <div class="balance-card">
          <span>Saldo tersedia</span>
          <strong id="chatBalance">Rp0</strong>
          <div class="balance-trend"><span>↗</span> <b id="incomeGrowth">+0%</b> dari bulan lalu</div>
          <div class="mini-bars" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
        </div>
        <div class="budget-card">
          <div class="budget-top"><span class="budget-icon">▣</span><div><strong>Anggaran bulan ini</strong><small id="budgetLabel">Rp0 terpakai dari Rp0</small></div><span class="budget-percent" id="budgetPercent">0%</span></div>
          <div class="progress-track"><i id="budgetProgress"></i></div>
          <p id="budgetStatus">Memuat anggaran...</p>
        </div>
        <div class="aside-title spaced"><h2>Transaksi terbaru</h2><button class="text-button" type="button" data-page-link="transactions">Lihat semua</button></div>
        <div class="recent-list" id="recentList"></div>
      </aside>
    </div>
  </section>`;
}

export function mountChatPage(
  root: HTMLElement,
  options: ChatPageOptions = {},
  handlers: ChatPageHandlers = {},
): void {
  root.innerHTML = renderChatPage(options);

  const form = root.querySelector<HTMLFormElement>("#chatForm");
  const input = root.querySelector<HTMLInputElement>("#chatInput");

  form?.addEventListener("submit", (event) => {
    event.preventDefault();
    const text = input?.value.trim();
    if (!text) return;
    handlers.onSend?.(text);
    if (input) input.value = "";
  });

  root.querySelectorAll<HTMLButtonElement>("[data-prompt]").forEach((button) => {
    button.addEventListener("click", () => {
      const prompt = button.dataset.prompt;
      if (prompt) handlers.onPrompt?.(prompt);
    });
  });
}
