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

// ===== PARSER CSV ROBUSTO (soporta comas dentro de comillas) =====
function parseCSV(text) {
  const lines = [];
  let current = '';
  let inQuotes = false;
  let i = 0;

  while (i < text.length) {
    const char = text[i];
    if (char === '"') {
      if (i + 1 < text.length && text[i + 1] === '"') {
        current += '"';
        i += 2;
      } else {
        inQuotes = !inQuotes;
        i++;
      }
    } else if (char === '\r' || char === '\n') {
      if (!inQuotes) {
        lines.push(current);
        current = '';
        if (char === '\r' && text[i + 1] === '\n') i++;
      } else {
        current += char;
      }
      i++;
    } else if (char === ',' && !inQuotes) {
      current += '\0'; // separador temporal
      i++;
    } else {
      current += char;
      i++;
    }
  }
  if (current) lines.push(current);

  return lines.map(line => 
    line.split('\0').map(field =>
      field.trim().replace(/^"(.*)"$/, '$1').replace(/""/g, '"')
    )
  );
}

// ===== CARGAR Y PROCESAR UN CSV =====
async function loadCSV(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Error ${response.status} al cargar: ${url}`);
  const text = await response.text();
  const parsed = parseCSV(text);
  if (parsed.length < 2) return [];

  const nutrientStartIndex = Math.max(0, parsed[0].length - 12); // Últimas 12 columnas

  return parsed.slice(1).map(row => {
    if (!row || row.length < nutrientStartIndex + 12) return null;
    const nutrients = {};
    for (let i = 0; i < 12; i++) {
      const rawVal = row[nutrientStartIndex + i] || '0';
      nutrients[NUTRIENT_LABELS[i]] = rawVal;
    }
    return {
      nombre_plato: row[0] ? row[0].trim() : 'Sin nombre',
      ...nutrients
    };
  }).filter(Boolean);
}

// ===== CARGAR TODOS LOS ARCHIVOS AL INICIAR =====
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
    console.log('✅ Datos cargados correctamente', menuData);
  } catch (err) {
    console.error('❌ Error al cargar los CSV:', err);
    alert('No se pudieron cargar los menús. Revisa la consola (F12).');
  }
}

// ===== GENERAR CALENDARIO HORIZONTAL (tabla) =====
function generateCalendar(monthYear) {
  const [year, month] = monthYear.split('-').map(Number);
  const firstDay = new Date(year, month - 1, 1);
  const lastDay = new Date(year, month, 0);

  const workdays = [];
  let current = new Date(firstDay);
  while (current <= lastDay) {
    const day = current.getDay();
    if (day >= 1 && day <= 5) { // Lunes=1, Viernes=5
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
      <tr>
        <th>Semana</th>
        <th>Lunes</th>
        <th>Martes</th>
        <th>Miércoles</th>
        <th>Jueves</th>
        <th>Viernes</th>
      </tr>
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

        const categories = [
          { key: 'primeros', label: 'Primer' },
          { key: 'segundos', label: 'Segundo' },
          { key: 'acompanamientos', label: 'Acomp.' },
          { key: 'pan', label: 'Pan' },
          { key: 'postres', label: 'Postre' }
        ];

        categories.forEach(cat => {
          html += `<div style="font-size:0.75em">${cat.label}:</div>`;
          html += `<select data-date="${dateStr}" data-category="${cat.key}">`;
          html += '<option value="">—</option>';
          if (menuData[cat.key]) {
            menuData[cat.key].forEach(item => {
              html += `<option value="${item.nombre_plato}">${item.nombre_plato}</option>`;
            });
          }
          html += '</select><br>';
        });

        cell.innerHTML = html;

        // Añadir listeners a los selects (usamos event delegation más abajo)
      }
      row.appendChild(cell);
    });

    tbody.appendChild(row);
  });

  container.appendChild(table);

  // Event delegation para selects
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

// Cargar datos al iniciar
loadAllData();
