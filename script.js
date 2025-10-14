// Configuración: URLs de los CSV en GitHub (ya sin espacios ni tildes)
const BASE_URL = 'https://raw.githubusercontent.com/franciscodelgadogarcia/lmontoiro/main/';
const FILES = {
  primeros: 'PRIMEROS_COMPLETO.csv',
  segundos: 'SEGUNDOS_COMPLETO.csv',
  acompanamientos: 'ACOMPANAMIENTO.csv',
  pan: 'PAN.csv',
  postres: 'POSTRES.csv'
};

let menuData = {}; // Almacenará los datos de los CSV
let currentMenu = {}; // Menú seleccionado por día

// Función para cargar un CSV y convertirlo a array de objetos
async function loadCSV(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Error al cargar ${url}: ${response.status}`);
  const text = await response.text();
  const lines = text.split('\n').filter(line => line.trim() !== '');
  const headers = lines[0].split('","').map(h => h.replace(/^"|"$/g, ''));
  return lines.slice(1).map(line => {
    // Manejar líneas vacías o mal formateadas
    if (!line.trim()) return null;
    const values = line.split('","').map(v => v.replace(/^"|"$/g, ''));
    const obj = {};
    headers.forEach((h, i) => {
      obj[h] = values[i] || '';
    });
    return obj;
  }).filter(Boolean); // Elimina líneas nulas
}

// Cargar todos los CSV al iniciar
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
    console.log('✅ Datos cargados correctamente:', menuData);
  } catch (err) {
    console.error('❌ Error al cargar los CSV:', err);
    alert('No se pudieron cargar los datos de los menús. Revisa la consola.');
  }
}

// Generar calendario de lunes a viernes del mes seleccionado
function generateCalendar(monthYear) {
  const [year, month] = monthYear.split('-').map(Number);
  const firstDay = new Date(year, month - 1, 1);
  const lastDay = new Date(year, month, 0);
  const weeks = [];
  let current = new Date(firstDay);

  // Retroceder hasta el lunes de la semana que contiene el primer día
  while (current.getDay() !== 1) {
    current.setDate(current.getDate() - 1);
  }

  while (current <= lastDay || current.getMonth() === month - 1) {
    const week = [];
    for (let i = 0; i < 5; i++) { // Lunes (1) a Viernes (5)
      const date = new Date(current);
      if (date.getMonth() === month - 1) {
        week.push(new Date(date));
      } else {
        week.push(null);
      }
      current.setDate(current.getDate() + 1);
    }
    if (week.some(d => d)) weeks.push(week);
    if (current > lastDay && current.getDay() > 5) break;
  }

  renderCalendar(weeks);
}

function renderCalendar(weeks) {
  const container = document.getElementById('calendar');
  container.innerHTML = '';
  currentMenu = {};

  weeks.forEach((week, wIndex) => {
    const weekDiv = document.createElement('div');
    weekDiv.className = 'week';
    weekDiv.innerHTML = `<h3>Semana ${wIndex + 1}</h3>`;

    week.forEach(day => {
      if (!day) {
        weekDiv.innerHTML += '<div class="day"></div>';
        return;
      }

      const dateStr = formatDate(day);
      const dayDiv = document.createElement('div');
      dayDiv.className = 'day';
      dayDiv.innerHTML = `<strong>${dateStr}</strong><br>`;

      const categories = [
        { key: 'primeros', label: 'Primer plato' },
        { key: 'segundos', label: 'Segundo plato' },
        { key: 'acompanamientos', label: 'Acompañamiento' },
        { key: 'pan', label: 'Pan' },
        { key: 'postres', label: 'Postre' }
      ];

      categories.forEach(cat => {
        const label = document.createElement('div');
        label.textContent = cat.label + ':';
        label.style.fontSize = '0.8em';
        label.style.marginTop = '8px';
        dayDiv.appendChild(label);

        const select = document.createElement('select');
        select.dataset.date = dateStr;
        select.dataset.category = cat.key;
        select.innerHTML = '<option value="">—</option>';
        
        if (menuData[cat.key]) {
          menuData[cat.key].forEach(item => {
            if (item && item['nombre_plato']) {
              const opt = document.createElement('option');
              opt.value = item['nombre_plato'];
              opt.textContent = item['nombre_plato'];
              select.appendChild(opt);
            }
          });
        }
        select.addEventListener('change', handleSelection);
        dayDiv.appendChild(select);
      });

      weekDiv.appendChild(dayDiv);
    });
    container.appendChild(weekDiv);
  });

  document.getElementById('export-excel').style.display = 'block';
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

// Exportar a Excel
document.getElementById('export-excel').addEventListener('click', exportToExcel);

function exportToExcel() {
  const nutrientKeys = [
    'E (Kcal)', 'Lip (g)', 'AGS (g)', 'Prot (g)', 'HdeC (g)', 'Azucares',
    'Vit A (µg)', 'Vit C (mg)', 'Vit D (µg)', 'Ca (mg)', 'Fe (mg)', 'Sal'
  ];

  const rows = [];
  rows.push(['Fecha', ...nutrientKeys]);

  for (const [date, selections] of Object.entries(currentMenu)) {
    const dailyNutrients = nutrientKeys.reduce((acc, key) => {
      acc[key] = 0;
      return acc;
    }, {});

    for (const [cat, dishName] of Object.entries(selections)) {
      if (!dishName) continue;
      const dish = menuData[cat]?.find(d => d['nombre_plato'] === dishName);
      if (dish) {
        nutrientKeys.forEach(key => {
          const val = parseFloat(dish[key]) || 0;
          dailyNutrients[key] += val;
        });
      }
    }

    const row = [date, ...nutrientKeys.map(k => dailyNutrients[k].toFixed(2))];
    rows.push(row);
  }

  if (rows.length === 1) {
    alert('No hay menús seleccionados para exportar.');
    return;
  }

  const ws = XLSX.utils.aoa_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Menú Nutricional");
  XLSX.writeFile(wb, `menu_nutricional_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

// Inicialización
document.getElementById('load-calendar').addEventListener('click', () => {
  const monthYear = document.getElementById('month-year').value;
  if (!monthYear) {
    alert('Por favor, selecciona un mes y año.');
    return;
  }
  generateCalendar(monthYear);
});

// Cargar datos al iniciar
loadAllData();
