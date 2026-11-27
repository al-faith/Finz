const initialTransactions = [
  { id: 1, date: '2026-11-26', description: 'Kopi susu pagi', category: 'Makan & Minum', payment: 'QRIS', type: 'expense', amount: 25000, icon: '☕' },
  { id: 2, date: '2026-11-25', description: 'Makan siang', category: 'Makan & Minum', payment: 'Cash', type: 'expense', amount: 48000, icon: '🍜' },
  { id: 3, date: '2026-11-25', description: 'Gaji November', category: 'Gaji', payment: 'Transfer', type: 'income', amount: 8500000, icon: '✦' },
  { id: 4, date: '2026-11-24', description: 'Grab ke kantor', category: 'Transportasi', payment: 'OVO', type: 'expense', amount: 28000, icon: '◈' },
  { id: 5, date: '2026-11-23', description: 'Belanja bulanan', category: 'Belanja', payment: 'Debit', type: 'expense', amount: 475000, icon: '🛍' },
  { id: 6, date: '2026-11-22', description: 'Nonton akhir pekan', category: 'Hiburan', payment: 'QRIS', type: 'expense', amount: 65000, icon: '◉' },
  { id: 7, date: '2026-11-21', description: 'Freelance desain', category: 'Penghasilan lain', payment: 'Transfer', type: 'income', amount: 750000, icon: '✦' },
  { id: 8, date: '2026-11-20', description: 'Paket data', category: 'Tagihan', payment: 'QRIS', type: 'expense', amount: 100000, icon: '◌' },
];
const initialGoals = [
  { id: 1, title: 'Dana darurat', current: 7250000, target: 18000000, deadline: '2027-07-01', icon: '🛟', color: '#5145ed' },
  { id: 2, title: 'Liburan ke Jepang', current: 4200000, target: 15000000, deadline: '2027-10-01', icon: '✈️', color: '#31b982' },
  { id: 3, title: 'Laptop baru', current: 6800000, target: 12000000, deadline: '2027-04-01', icon: '💻', color: '#f2ad39' },
];
let transactions = JSON.parse(localStorage.getItem('finz-transactions') || 'null') || initialTransactions;
let goals = JSON.parse(localStorage.getItem('finz-goals') || 'null') || initialGoals;
const monthlyBudget = 4500000;
const monthNames = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const categoryColors = { 'Makan & Minum': '#5548ee', 'Transportasi': '#66d7ae', 'Belanja': '#febd60', 'Hiburan': '#ff8d8a', 'Tagihan': '#9a93e8', 'Lainnya': '#abb0b9' };

const currency = value => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(value).replace('Rp', 'Rp');
const shortCurrency = value => value >= 1000000 ? `Rp${(value / 1000000).toLocaleString('id-ID', { maximumFractionDigits: 1 })}jt` : value >= 1000 ? `Rp${Math.round(value / 1000)}rb` : currency(value);
const save = () => { localStorage.setItem('finz-transactions', JSON.stringify(transactions)); localStorage.setItem('finz-goals', JSON.stringify(goals)); };
const currentMonthTransactions = () => transactions.filter(t => t.date.startsWith('2026-11'));
const totals = () => { const month = currentMonthTransactions(); return { income: month.filter(t => t.type === 'income').reduce((a,t) => a + t.amount, 0), expense: month.filter(t => t.type === 'expense').reduce((a,t) => a + t.amount, 0) }; };
const balance = () => transactions.reduce((sum,t) => sum + (t.type === 'income' ? t.amount : -t.amount), 0);
const fmtDate = date => { const [y,m,d] = date.split('-'); return `${Number(d)} ${monthNames[Number(m)-1].slice(0,3)} ${y}`; };
const capitalize = s => s ? s[0].toUpperCase() + s.slice(1) : s;

function updateSummary() {
  const { income, expense } = totals(); const totalBalance = balance(); const safe = Math.max(0, totalBalance - 1500000);
  document.querySelectorAll('#sideBalance,#chatBalance,#dashboardBalance').forEach(el => el.textContent = currency(totalBalance));
  document.querySelector('#safeFund').textContent = currency(safe);
  document.querySelector('#dashboardIncome').textContent = currency(income);
  document.querySelector('#dashboardExpense').textContent = currency(expense);
  document.querySelector('#sideMonthChange').textContent = `↑ ${shortCurrency(income - expense)} surplus bulan ini`;
  document.querySelector('#incomeGrowth').textContent = income ? '+12,5%' : '+0%';
  const percent = Math.min(100, Math.round(expense / monthlyBudget * 100));
  document.querySelector('#budgetLabel').textContent = `${currency(expense)} terpakai dari ${currency(monthlyBudget)}`;
  document.querySelector('#budgetPercent').textContent = `${percent}%`;
  document.querySelector('#budgetProgress').style.width = `${percent}%`;
  document.querySelector('#budgetStatus').textContent = expense > monthlyBudget ? 'Kamu melewati batas anggaran bulan ini.' : `Sisa ${currency(monthlyBudget - expense)} untuk bulan ini`;
  document.querySelector('#donutTotal').textContent = currency(expense);
}

function renderRecent() {
  document.querySelector('#recentList').innerHTML = transactions.slice().sort((a,b) => b.id-a.id).slice(0,4).map(t => `
    <div class="recent-item"><span class="transaction-icon">${t.icon || '●'}</span><div><strong>${t.description}</strong><small>${t.category} · ${t.payment}</small></div><span class="amount ${t.type}">${t.type === 'income' ? '+' : '−'}${shortCurrency(t.amount).replace('Rp','Rp ')}</span></div>`).join('');
}

function renderTable() {
  const search = document.querySelector('#transactionSearch').value.toLowerCase();
  const type = document.querySelector('#typeFilter').value; const category = document.querySelector('#categoryFilter').value;
  const filtered = transactions.filter(t => (type === 'all' || t.type === type) && (category === 'all' || t.category === category) && `${t.description} ${t.category} ${t.payment}`.toLowerCase().includes(search));
  document.querySelector('#transactionTable').innerHTML = filtered.sort((a,b) => b.id-a.id).map(t => `<tr><td>${fmtDate(t.date)}</td><td><span class="table-desc">${t.description}</span></td><td><span class="category-pill">${t.icon || '●'} ${t.category}</span></td><td>${t.payment}</td><td><span class="type-pill ${t.type}">${t.type === 'income' ? 'Pemasukan' : 'Pengeluaran'}</span></td><td class="right"><span class="amount ${t.type}">${t.type === 'income' ? '+' : '−'}${currency(t.amount)}</span></td><td><button class="kebab" data-delete="${t.id}" title="Hapus transaksi">•••</button></td></tr>`).join('') || `<tr><td colspan="7" style="text-align:center;padding:38px;color:#999">Belum ada transaksi yang cocok.</td></tr>`;
  document.querySelector('#transactionCount').textContent = `${filtered.length} transaksi`;
  document.querySelectorAll('[data-delete]').forEach(btn => btn.addEventListener('click', () => { if (confirm('Hapus transaksi ini?')) { transactions = transactions.filter(t => t.id !== Number(btn.dataset.delete)); save(); renderAll(); } }));
}

function renderCategoryData() {
  const data = {}; currentMonthTransactions().filter(t => t.type === 'expense').forEach(t => data[t.category] = (data[t.category] || 0) + t.amount);
  const entries = Object.entries(data).sort((a,b) => b[1]-a[1]).slice(0,4); const total = entries.reduce((s,[,v]) => s+v,0) || 1;
  document.querySelector('#categoryLegend').innerHTML = entries.map(([category,amount]) => `<div><i style="background:${categoryColors[category] || '#abb0b9'}"></i>${category}<strong> ${Math.round(amount/total*100)}%</strong></div>`).join('') || '<div>Belum ada pengeluaran</div>';
  const colors = entries.map(([category]) => categoryColors[category] || '#abb0b9'); let acc=0; const stops = entries.map(([_,v],i) => { const start=acc; acc += v/total*100; return `${colors[i]} ${start}% ${acc}%`; }).join(',');
  document.querySelector('#donut').style.background = stops ? `conic-gradient(${stops})` : '#eee';
  const budgetCategories = [['Makan & Minum', 1300000], ['Transportasi', 700000], ['Belanja', 1200000]];
  document.querySelector('#budgetRows').innerHTML = budgetCategories.map(([category,limit]) => { const spent = data[category] || 0; const percent = Math.min(100, Math.round(spent/limit*100)); return `<div class="budget-row"><div class="row-label"><span>${category}</span><span>${currency(spent)} / ${shortCurrency(limit)}</span></div><div class="row-progress"><i style="width:${percent}%"></i></div></div>`; }).join('');
}

function renderGoals() { document.querySelector('#goalsGrid').innerHTML = goals.map(g => { const percent=Math.min(100,Math.round(g.current/g.target*100)); const date=g.deadline ? new Date(`${g.deadline}T00:00:00`) : null; const remaining=date ? Math.max(0,Math.round((date-new Date('2026-11-26'))/86400000/30)) : 0; return `<article class="goal-card"><span class="goal-symbol">${g.icon || '✦'}</span><h2>${g.title}</h2><p>${remaining ? `${remaining} bulan lagi` : 'Target aktif'}</p><div class="goal-money"><b>${currency(g.current)}</b><span>dari ${shortCurrency(g.target)}</span></div><div class="goal-bar"><i style="width:${percent}%;background:${g.color || '#5145ed'}"></i></div><div class="goal-meta"><span>${percent}% tercapai</span><span>${percent === 100 ? 'Selesai!' : `Sisa ${currency(g.target-g.current)}`}</span></div></article>`; }).join(''); }
function renderAll() { updateSummary(); renderRecent(); renderTable(); renderCategoryData(); renderGoals(); populateCategories(); }
function populateCategories() { const select=document.querySelector('#categoryFilter'); const selected=select.value; const cats=[...new Set(transactions.map(t=>t.category))].sort(); select.innerHTML='<option value="all">Semua kategori</option>'+cats.map(c=>`<option ${selected===c?'selected':''}>${c}</option>`).join(''); }

function addMessage(text, who='user') { const conv=document.querySelector('#conversation'); const now=new Date().toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit',hour12:false}); const el=document.createElement('div'); el.className=`message ${who === 'user' ? 'user-message' : 'ai-message'}`; el.innerHTML=who === 'user' ? `<div class="bubble"><p>${text}</p><span class="message-time">${now}</span></div>` : `<span class="bot-avatar">F</span><div class="bubble"><p>${text}</p><span class="message-time">${now}</span></div>`; conv.appendChild(el); conv.scrollTop=conv.scrollHeight; }
function addTransactionCard(items) { const conv=document.querySelector('#conversation'); const card=document.createElement('div'); card.className='transaction-card-widget'; card.innerHTML=`<div class="widget-title"><span>✓</span><strong>${items.length} transaksi berhasil dicatat</strong></div>${items.map(t=>`<div><span>${t.icon}</span><p>${t.description}<small>${t.category} · ${t.payment}</small></p><b class="${t.type}">${t.type==='income'?'+':'−'}${currency(t.amount)}</b></div>`).join('')}`; conv.appendChild(card); conv.scrollTop=conv.scrollHeight; }
function parseAmount(value) { const match=value.toLowerCase().match(/(\d+(?:[.,]\d+)?\s*(?:rb|ribu|jt|juta|k)?)/); if(!match)return null; const token=match[1].replace(/\s/g,''); const unit=(token.match(/(?:rb|ribu|jt|juta|k)$/)||[''])[0]; const numberText=token.replace(/(?:rb|ribu|jt|juta|k)$/,''); const decimal=/[.,]\d{1,2}$/.test(numberText) && unit; const amount=Number(decimal ? numberText.replace(',','.') : numberText.replace(/[.,]/g,'')); if(!Number.isFinite(amount))return null; return Math.round(amount * (/^(rb|ribu|k)$/.test(unit) ? 1000 : /^(jt|juta)$/.test(unit) ? 1000000 : 1)); }
function parseTransactions(text) { const chunks=text.toLowerCase().split(/(?:,|\bdan\b|\bterus\b|\blalu\b|\btrus\b)/).filter(Boolean); const found=[]; for(const chunk of chunks){ const amount=parseAmount(chunk); if(!amount)continue; const income=/gaji|dapat|masuk|transferan|bonus|freelance|dibayar|pemasukan/.test(chunk); let category='Lainnya', icon='●'; if(/kopi|makan|ayam|resto|jajan|minum|nasi/.test(chunk)){category='Makan & Minum';icon='☕'} else if(/grab|gojek|ojek|bensin|parkir|transport/.test(chunk)){category='Transportasi';icon='◈'} else if(/belanja|beli|market|shop/.test(chunk)){category='Belanja';icon='🛍'} else if(/film|nonton|game|hiburan/.test(chunk)){category='Hiburan';icon='◉'} else if(income){category=/gaji/.test(chunk)?'Gaji':'Penghasilan lain';icon='✦'}; const payment=/qris/.test(chunk)?'QRIS':/cash|tunai/.test(chunk)?'Cash':/transfer/.test(chunk)?'Transfer':/ovo/.test(chunk)?'OVO':/debit/.test(chunk)?'Debit':'QRIS'; let description=chunk.replace(/(tadi|barusan|pagi|siang|malam|beli|bayar|dapet|dapat|transferan|gaji|pakai|pake|dengan|qris|cash|tunai|transfer|sebesar|rp|\d|rb|ribu|juta|jt|k)/g,' ').replace(/\s+/g,' ').trim(); description=description || (income?'Pemasukan':'Pengeluaran baru'); description=capitalize(description); found.push({id:Date.now()+found.length,date:'2026-11-26',description,category,payment,type:income?'income':'expense',amount,icon}); } return found; }
function replyTo(text) { const lower=text.toLowerCase(); const items=parseTransactions(text); if(items.length && /(beli|bayar|dapat|dapet|gaji|transfer|keluar|masuk|jajan|makan|kopi|grab)/.test(lower)){ transactions.push(...items); save(); renderAll(); setTimeout(()=>{addMessage(`Siap, sudah aku catat. ${items.filter(x=>x.type==='expense').length ? 'Tetap jaga pengeluaranmu, ya.' : 'Kabar baik untuk arus kasmu hari ini!'} `,'ai');addTransactionCard(items);},350);return; }
  setTimeout(()=>{ if(/saldo/.test(lower)){addMessage(`Saldo totalmu saat ini <strong>${currency(balance())}</strong>. Untuk bulan November, kamu punya surplus <strong>${currency(totals().income-totals().expense)}</strong>.`,'ai');} else if(/ringkasan|minggu/.test(lower)){ const {income,expense}=totals(); addMessage(`Ringkasan November: pemasukan <strong>${currency(income)}</strong>, pengeluaran <strong>${currency(expense)}</strong>. Kategori terbesar saat ini adalah belanja kebutuhan sehari-hari.`,'ai');} else if(/saran|aman|cicil|nasihat/.test(lower)){ addMessage(`Menurut data Finz, kondisi kamu cukup sehat. Coba pertahankan dana aman minimal <strong>${currency(1500000)}</strong> dan sisihkan 15–20% pemasukan sebelum menambah cicilan baru. Mau aku bantu buatkan target?`,'ai');} else if(/tabel|diagram|grafik/.test(lower)){addMessage('Siap! Aku sudah menyiapkan tampilan datamu. Kamu bisa melihat grafik lengkap di Dashboard dan riwayatnya di halaman Transaksi.','ai'); showPage(lower.includes('tabel')?'transactions':'dashboard');} else {addMessage('Aku siap bantu. Kamu bisa catat transaksi dengan bahasa santai, cek saldo, minta ringkasan, atau tanya saran tentang rencana keuanganmu.','ai');} },350); }

function showPage(page) { document.querySelectorAll('.page').forEach(p=>p.classList.toggle('active',p.id===`${page}-page`)); document.querySelectorAll('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.page===page)); document.querySelector('.sidebar').classList.remove('open'); window.scrollTo({top:0,behavior:'smooth'}); }
document.querySelectorAll('[data-page]').forEach(btn=>btn.addEventListener('click',()=>showPage(btn.dataset.page)));
document.querySelectorAll('[data-page-link]').forEach(btn=>btn.addEventListener('click',()=>showPage(btn.dataset.pageLink)));
document.querySelector('#mobileMenu').addEventListener('click',()=>document.querySelector('.sidebar').classList.toggle('open'));
document.querySelector('#chatForm').addEventListener('submit',e=>{e.preventDefault(); const input=document.querySelector('#chatInput'); const text=input.value.trim(); if(!text)return; addMessage(text); input.value=''; replyTo(text);});
document.querySelectorAll('[data-prompt]').forEach(btn=>btn.addEventListener('click',()=>{const text=btn.dataset.prompt; addMessage(text);replyTo(text);showPage('chat')}));
document.querySelector('.dismiss-insight').addEventListener('click',e=>e.currentTarget.parentElement.remove());
document.querySelector('#transactionSearch').addEventListener('input',renderTable);document.querySelector('#typeFilter').addEventListener('change',renderTable);document.querySelector('#categoryFilter').addEventListener('change',renderTable);
document.querySelector('#addTransaction').addEventListener('click',()=>document.querySelector('#transactionDialog').showModal());
document.querySelector('#addGoal').addEventListener('click',()=>document.querySelector('#goalDialog').showModal());
document.querySelectorAll('[data-close-dialog]').forEach(button => button.addEventListener('click', () => button.closest('dialog').close()));
document.querySelector('#manualTransactionForm').addEventListener('submit',e=>{e.preventDefault(); const d=new FormData(e.currentTarget);const type=d.get('type');transactions.push({id:Date.now(),date:'2026-11-26',description:d.get('description'),category:d.get('category'),payment:d.get('payment'),type,amount:Number(d.get('amount')),icon:type==='income'?'✦':'●'});save();renderAll();document.querySelector('#transactionDialog').close();e.currentTarget.reset();});
document.querySelector('#manualGoalForm').addEventListener('submit',e=>{e.preventDefault();const d=new FormData(e.currentTarget);goals.push({id:Date.now(),title:d.get('title'),target:Number(d.get('target')),current:Number(d.get('current')),deadline:d.get('deadline'),icon:'✦',color:'#5145ed'});save();renderGoals();document.querySelector('#goalDialog').close();e.currentTarget.reset();});
renderAll();
