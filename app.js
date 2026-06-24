const STORAGE_KEY = "shiftpay-tracker-shifts";
const RATE_KEY = "shiftpay-tracker-rate";

const form = document.querySelector("#shiftForm");
const dateInput = document.querySelector("#date");
const startInput = document.querySelector("#start");
const endInput = document.querySelector("#end");
const breakInput = document.querySelector("#breakMinutes");
const rateInput = document.querySelector("#rate");
const noteInput = document.querySelector("#note");
const monthFilter = document.querySelector("#monthFilter");
const shiftsBody = document.querySelector("#shiftsBody");
const emptyState = document.querySelector("#emptyState");
const exportBtn = document.querySelector("#exportBtn");
const clearBtn = document.querySelector("#clearBtn");
const chart = document.querySelector("#chart");

const totalMoney = document.querySelector("#totalMoney");
const totalHours = document.querySelector("#totalHours");
const shiftCount = document.querySelector("#shiftCount");
const hoursStat = document.querySelector("#hoursStat");
const avgShift = document.querySelector("#avgShift");

let shifts = loadShifts();

function init() {
  const today = new Date();
  dateInput.value = today.toISOString().slice(0, 10);
  monthFilter.value = today.toISOString().slice(0, 7);
  rateInput.value = localStorage.getItem(RATE_KEY) || "";
  render();
}

function loadShifts() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    return [];
  }
}

function saveShifts() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(shifts));
}

function parseDateTime(date, time) {
  return new Date(`${date}T${time}:00`);
}

function calculateHours(date, start, end, breakMinutes) {
  const startDate = parseDateTime(date, start);
  let endDate = parseDateTime(date, end);

  // Если смена закончилась после полуночи, переносим конец на следующий день.
  if (endDate <= startDate) {
    endDate.setDate(endDate.getDate() + 1);
  }

  const diffMs = endDate - startDate;
  const workedMs = diffMs - Number(breakMinutes || 0) * 60 * 1000;
  return Math.max(workedMs / 1000 / 60 / 60, 0);
}

function formatHours(hours) {
  return `${hours.toFixed(2)} ч`;
}

function formatMoney(value) {
  return new Intl.NumberFormat("ru-RU", {
    style: "currency",
    currency: "ILS",
    maximumFractionDigits: 2,
  }).format(value);
}

form.addEventListener("submit", (event) => {
  event.preventDefault();

  const hours = calculateHours(dateInput.value, startInput.value, endInput.value, breakInput.value);
  const rate = Number(rateInput.value);

  if (hours <= 0) {
    alert("Проверьте время смены: количество часов должно быть больше нуля.");
    return;
  }

  const shift = {
    id: crypto.randomUUID(),
    date: dateInput.value,
    start: startInput.value,
    end: endInput.value,
    breakMinutes: Number(breakInput.value || 0),
    rate,
    note: noteInput.value.trim(),
    hours,
    money: hours * rate,
  };

  shifts.push(shift);
  shifts.sort((a, b) => b.date.localeCompare(a.date));
  localStorage.setItem(RATE_KEY, String(rate));
  saveShifts();
  noteInput.value = "";
  render();
});

monthFilter.addEventListener("change", render);

clearBtn.addEventListener("click", () => {
  if (!shifts.length) return;
  const confirmed = confirm("Удалить все сохранённые смены?");
  if (!confirmed) return;
  shifts = [];
  saveShifts();
  render();
});

exportBtn.addEventListener("click", () => {
  const visibleShifts = getVisibleShifts();
  if (!visibleShifts.length) {
    alert("Нет данных для экспорта.");
    return;
  }

  const header = ["Дата", "Начало", "Конец", "Перерыв", "Часы", "Ставка", "Оплата", "Комментарий"];
  const rows = visibleShifts.map((shift) => [
    shift.date,
    shift.start,
    shift.end,
    shift.breakMinutes,
    shift.hours.toFixed(2),
    shift.rate.toFixed(2),
    shift.money.toFixed(2),
    shift.note.replaceAll('"', '""'),
  ]);

  const csv = [header, ...rows]
    .map((row) => row.map((cell) => `"${cell}"`).join(","))
    .join("\n");

  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `shifts-${monthFilter.value || "all"}.csv`;
  link.click();
  URL.revokeObjectURL(url);
});

shiftsBody.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-id]");
  if (!button) return;
  shifts = shifts.filter((shift) => shift.id !== button.dataset.id);
  saveShifts();
  render();
});

function getVisibleShifts() {
  const month = monthFilter.value;
  if (!month) return [...shifts];
  return shifts.filter((shift) => shift.date.startsWith(month));
}

function render() {
  const visibleShifts = getVisibleShifts();
  renderTable(visibleShifts);
  renderStats(visibleShifts);
  renderChart(visibleShifts);
}

function renderTable(items) {
  emptyState.style.display = items.length ? "none" : "block";
  shiftsBody.innerHTML = items.map((shift) => `
    <tr>
      <td>${shift.date}</td>
      <td>${shift.start}–${shift.end}</td>
      <td>${shift.breakMinutes} мин</td>
      <td>${formatHours(shift.hours)}</td>
      <td class="money">${formatMoney(shift.money)}</td>
      <td>${shift.note || "—"}</td>
      <td><button class="delete-row" data-id="${shift.id}">Удалить</button></td>
    </tr>
  `).join("");
}

function renderStats(items) {
  const hours = items.reduce((sum, shift) => sum + shift.hours, 0);
  const money = items.reduce((sum, shift) => sum + shift.money, 0);
  const average = items.length ? hours / items.length : 0;

  totalMoney.textContent = formatMoney(money);
  totalHours.textContent = formatHours(hours);
  shiftCount.textContent = items.length;
  hoursStat.textContent = formatHours(hours);
  avgShift.textContent = formatHours(average);
}

function renderChart(items) {
  if (!items.length) {
    chart.className = "chart-empty";
    chart.textContent = "Добавьте смены, чтобы увидеть диаграмму.";
    return;
  }

  chart.className = "";
  const grouped = items.reduce((acc, shift) => {
    acc[shift.date] = (acc[shift.date] || 0) + shift.hours;
    return acc;
  }, {});

  const entries = Object.entries(grouped).sort(([a], [b]) => a.localeCompare(b));
  const maxHours = Math.max(...entries.map(([, hours]) => hours));

  chart.innerHTML = entries.map(([date, hours]) => {
    const width = maxHours ? (hours / maxHours) * 100 : 0;
    return `
      <div class="chart-row">
        <span>${date.slice(5)}</span>
        <div class="chart-bar"><div class="chart-fill" style="width:${width}%"></div></div>
        <strong>${hours.toFixed(1)} ч</strong>
      </div>
    `;
  }).join("");
}

init();
