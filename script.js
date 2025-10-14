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

// ===== CARGAR CSV CON PAPA PARSE (robusto y probado) =====
async function loadCSV(url) {
  return new Promise((resolve, reject) => {
    Papa.parse(url, {
      download: true,
      header: false,
      skipEmptyLines: 'greedy',
      encoding: 'UTF-8',
      error: (err) => {
        console.error('❌ Error al parsear CSV:', err);
        reject(err);
      },
      complete: (results) => {
        if (!results.data || results.data.length < 2) {
          resolve([]);
          return;
        }

        const nutrientStartIndex = Math.max(0, results.data[0].length - 12);
        const dishes = results.data.slice(1)
          .filter(row => Array.isArray(row) && row.length >= nutrientStartIndex + 12)
          .map(row => {
            const nutrients = {};
            for (let i = 0; i < 12; i++) {
              const val = row[nutrientStartIndex + i];
              nutrients[NUTRIENT_LABELS[i]] = (val == null || val === '') ? '0' : String(val).trim();
            }
            return {
              nombre_plato: (row[0] || 'Sin nombre').toString().trim(),
              ...nutrients
            };
          })
          .filter(dish => dish.nombre_plato !== 'Sin nombre' && dish.nombre_plato !== '');

        resolve(dishes);
      }
    });
  });
}

// ===== CARGAR TODOS LOS DATOS AL INICIAR =====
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
    console.error('❌ Error al cargar los CSV:', err);
    alert('No se pudieron cargar los menús. Revisa la consola (F12).');
  }
}

// ===== GENERAR CALENDARIO HORIZONTAL =====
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
          if (menuData[cat.key] && menuData[cat.key].length > 0) {
            menuData[cat.key].forEach(item => {
              const name = item.nombre_plato.replace(/"/g, '&quot;');
              html += `<option value="${name}">${name}</option>`;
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

  // Añadir listeners a todos los selects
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

// ===== INICIALIZACIÓN =====
document.getElementById('load-calendar').addEventListener('click', () => {
  const val = document.getElementById('month-year').value;
  if (!val) return alert('Selecciona un mes y año.');
  generateCalendar(val);
});

document.getElementById('export-excel').addEventListener('click', exportToExcel);

// Cargar datos al iniciar
loadAllData();
