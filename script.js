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

// ===== PARSER CSV ROBUSTO (soporta comas en campos, comillas, campos vacíos) =====
async function loadCSV(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Error ${response.status}: ${url}`);
  let text = await response.text();

  // Normalizar saltos de línea
  text = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  const lines = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"') {
      if (inQuotes && text[i + 1] === '"') {
        current += '"';
        i++; // saltar comilla escapada
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      current += '\0'; // separador temporal
    } else if (char === '\n' && !inQuotes) {
      lines.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  if (current) lines.push(current);

  if (lines.length < 2) return [];

  const parseLine = (line) => {
    return line.split('\0').map(field => {
      field = field.trim();
      if (field.startsWith('"') && field.endsWith('"')) {
        return field.slice(1, -1).replace(/""/g, '"');
      }
      return field;
    });
  };

  const headers = parseLine(lines[0]);
  const nutrientStartIndex = Math.max(0, headers.length - 12);

  return lines.slice(1).map(line => {
    if (!line.trim()) return null;
    const values = parseLine(line);
    if (values.length < nutrientStartIndex + 12) return null;

    const nutrients = {};
    for (let i = 0; i < 12; i++) {
      const raw = values[nutrientStartIndex + i];
      nutrients[NUTRIENT_LABELS[i]] = raw === '' ? '0' : raw;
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
    console.log('Cargando datos de platos...');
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
    alert('Error al cargar los menús. Revisa la consola (F12).');
  }
}

// ===== CALENDARIO HORIZONTAL =====
function generateCalendar(monthYear) {
  const [year, month] = monthYear.split('-').map(Number);
  const firstDay = new Date(year, month - 1, 1);
  const lastDay = new Date(year, month, 0);

  const workdays = [];
  let current = new Date(firstDay);
  while (current <= lastDay) {
    const day = current.getDay();
    if (day >= 1 && day <= 5) {
      workdays.push(new Date(current));
    }
    current.setDate(current.getDate() + 1);
  }

  const weeks = [];
  let week = [];
  workdays.forEach((day, i) => {
    week.push(day);
    if (day.getDay() === 5 || i === workdays.length - 1) {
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
  table.innerHTML = `
    <thead>
      <tr><th>Semana</th><th>Lunes</th><th>Martes</th><th>Miércoles</th><th>Jueves</th><th>Viernes</th></tr>
    </thead>
    <tbody></tbody>
  `;
  const tbody = table.querySelector('tbody');

  weeks.forEach((week, idx) => {
    const row = document.createElement('tr');
    row.innerHTML = `<td>Semana ${idx + 1}</td>`;
    week.forEach(day => {
      const cell = document.createElement('td');
      if (day) {
        const dateStr = formatDate(day);
        let html = `<strong>${dateStr}</strong><br>`;
        const cats = [
          { k: 'primeros', l: 'Primer' },
          { k: 'segundos', l: 'Segundo' },
          { k: 'acompanamientos', l: 'Acomp.' },
          { k: 'pan', l: 'Pan' },
          { k: 'postres', l: 'Postre' }
        ];
        cats.forEach(cat => {
          html += `<div style="font-size:0.75em">${cat.l}:</div>`;
          html += `<select data-date="${dateStr}" data-category="${cat.k}">`;
          html += '<option value="">—</option>';
          if (menuData[cat.k]) {
            menuData[cat.k].forEach(item => {
              html += `<option value="${item.nombre_plato}">${item.nombre_plato}</option>`;
            });
          }
          html += '</select><br>';
        });
        cell.innerHTML = html;
      }
      row.appendChild(cell);
    });
    tbody.appendChild(row);
  });

  container.appendChild(table);

  // Event delegation
  container.querySelectorAll('select').forEach(sel => {
    sel.addEventListener('change', handleSelection);
  });

  document.getElementById('export-excel').style.display = 'inline-block';
}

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

// ===== EXPORTAR A EXCEL =====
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

  if (rows.length <= 1) {
    alert('No has seleccionado ningún menú.');
    return;
  }

  const ws = XLSX.utils.aoa_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Menú Nutricional');
  XLSX.writeFile(wb, `menu_nutricional_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

// ===== INICIO =====
document.getElementById('load-calendar').addEventListener('click', () => {
  const val = document.getElementById('month-year').value;
  if (!val) return alert('Selecciona un mes y año.');
  generateCalendar(val);
});

document.getElementById('export-excel').addEventListener('click', exportToExcel);

loadAllData();
