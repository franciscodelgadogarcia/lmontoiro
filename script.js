// ===== CONFIGURACIÓN =====
const BASE_URL = 'https://raw.githubusercontent.com/franciscodelgadogarcia/lmontoiro/main/';
const FILES = {
  primeros: 'PRIMEROS_COMPLETO.csv',
  segundos: 'SEGUNDOS_COMPLETO.csv',
  acompanamientos: 'ACOMPANAMIENTO.csv',
  pan: 'PAN.csv',
  postres: 'POSTRES.csv'
};

const NUTRIENT_LABELS = [
  'E (Kcal)', 'Lip (g)', 'AGS (g)', 'Prot (g)', 'HdeC (g)', 'Azucares',
  'Vit A (µg)', 'Vit C (mg)', 'Vit D (µg)', 'Ca (mg)', 'Fe (mg)', 'Sal'
];

let menuData = {};
let currentMenu = {};

// ===== CARGA Y PARSING ROBUSTO DE CSV =====
async function loadCSV(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Error ${response.status} en ${url}`);
  const text = await response.text();
  const lines = text.split(/\r?\n/).filter(line => line.trim() !== '');
  if (lines.length < 2) return [];

  // Parsear línea respetando comillas
  const parseLine = (line) => {
    const values = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (c === '"') {
        inQuotes = !inQuotes;
      } else if (c === ',' && !inQuotes) {
        values.push(current);
        current = '';
      } else {
        current += c;
      }
    }
    values.push(current);
    return values.map(v => v.trim().replace(/^"|"$/g, ''));
  };

  const headers = parseLine(lines[0]);
  const nutrientStartIndex = Math.max(0, headers.length - NUTRIENT_LABELS.length);

  return lines.slice(1).map(line => {
    if (!line.trim()) return null;
    const values = parseLine(line);
    if (values.length < nutrientStartIndex + NUTRIENT_LABELS.length) return null;

    const nutrients = {};
    for (let i = 0; i < NUTRIENT_LABELS.length; i++) {
      const val = values[nutrientStartIndex + i];
      nutrients[NUTRIENT_LABELS[i]] = val;
    }

    return {
      nombre_plato: values[0] || 'Sin nombre',
      ...nutrients
    };
  }).filter(Boolean);
}

// ===== CARGAR TODOS LOS DATOS =====
async function loadAllData() {
  try {
    const promises = Object.entries(FILES).map(([key, file]) =>
      loadCSV(BASE_URL + file).then(data => ({ key, data }))
    );
    const results = await Promise.all(promises);
    results.forEach(({ key, data }) => {
      menuData[key] = data;
    });
    console.log('✅ Datos cargados:', menuData);
  } catch (err) {
    console.error('❌ Error al cargar CSVs:', err);
    alert('Error al cargar los menús. Revisa la consola.');
  }
}

// ===== GENERAR CALENDARIO HORIZONTAL =====
function generateCalendar(monthYear) {
  const [year, month] = monthYear.split('-').map(Number);
  const firstDay = new Date(year, month - 1, 1);
  const lastDay = new Date(year, month, 0);

  // Generar todas las fechas laborables del mes
  const workdays = [];
  let current = new Date(firstDay);
  while (current <= lastDay) {
    const day = current.getDay();
    if (day >= 1 && day <= 5) { // Lunes=1 ... Viernes=5
      workdays.push(new Date(current));
    }
    current.setDate(current.getDate() + 1);
  }

  // Agrupar por semanas (lun-vie)
  const weeks = [];
  let week = [];
  workdays.forEach((day, i) => {
    week.push(day);
    if (day.getDay() === 5 || i === workdays.length - 1) {
      // Rellenar con null si la semana no tiene 5 días
      while (week.length < 5) week.push(null);
      weeks.push([...week]);
      week = [];
    }
  });

  renderCalendarHorizontal(weeks);
}

function renderCalendarHorizontal(weeks) {
  const container = document.getElementById('calendar');
  container.innerHTML = '';
  currentMenu = {};

  const table = document.createElement('table');
  table.className = 'calendar-table';

  // Encabezado
  const thead = document.createElement('thead');
  thead.innerHTML = `
    <tr>
      <th>Semana</th>
      <th>Lunes</th>
      <th>Martes</th>
      <th>Miércoles</th>
      <th>Jueves</th>
      <th>Viernes</th>
    </tr>
  `;
  table.appendChild(thead);

  const tbody = document.createElement('tbody');

  weeks.forEach((week, idx) => {
    const row = document.createElement('tr');
    const weekCell = document.createElement('td');
    weekCell.textContent = `Semana ${idx + 1}`;
    row.appendChild(weekCell);

    week.forEach(day => {
      const cell = document.createElement('td');
      if (day) {
        const dateStr = formatDate(day);
        cell.innerHTML = `<strong>${dateStr}</strong><br>`;

        ['primeros', 'segundos', 'acompanamientos', 'pan', 'postres'].forEach(cat => {
          const label = document.createElement('div');
          label.style.fontSize = '0.75em';
          label.textContent = cat.slice(0, -1) + ':';
          cell.appendChild(label);

          const select = document.createElement('select');
          select.dataset.date = dateStr;
          select.dataset.category = cat;
          select.innerHTML = '<option value="">—</option>';
          menuData[cat]?.forEach(item => {
            const opt = document.createElement('option');
            opt.value = item.nombre_plato;
            opt.textContent = item.nombre_plato;
            select.appendChild(opt);
          });
          select.addEventListener('change', handleSelection);
          cell.appendChild(select);
        });
      }
      row.appendChild(cell);
    });

    tbody.appendChild(row);
  });

  table.appendChild(tbody);
  container.appendChild(table);
  document.getElementById('export-excel').style.display = 'inline-block';
}

// ===== MANEJO DE SELECCIÓN Y EXPORTACIÓN =====
function handleSelection(e) {
  const date = e.target.dataset.date;
  const category = e.target.dataset.category;
  const value = e.target.value;
  if (!currentMenu[date]) currentMenu[date] = {};
  currentMenu[date][category] = value;
}

function formatDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function exportToExcel() {
  const rows = [];
  rows.push(['Fecha', ...NUTRIENT_LABELS]);

  for (const [date, selections] of Object.entries(currentMenu)) {
    const daily = NUTRIENT_LABELS.reduce((acc, k) => ({ ...acc, [k]: 0 }), {});

    for (const [cat, dishName] of Object.entries(selections)) {
      if (!dishName) continue;
      const dish = menuData[cat]?.find(d => d.nombre_plato === dishName);
      if (dish) {
        NUTRIENT_LABELS.forEach(key => {
          const val = parseFloat(dish[key]) || 0;
          daily[key] += val;
        });
      }
    }

    rows.push([date, ...NUTRIENT_LABELS.map(k => daily[k].toFixed(2))]);
  }

  if (rows.length === 1) {
    alert('No hay menús seleccionados.');
    return;
  }

  const ws = XLSX.utils.aoa_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Menú Nutricional');
  XLSX.writeFile(wb, `menu_nutricional_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

// ===== INICIALIZACIÓN =====
document.getElementById('load-calendar').addEventListener('click', () => {
  const input = document.getElementById('month-year').value;
  if (!input) return alert('Selecciona un mes y año.');
  generateCalendar(input);
});

loadAllData();
