from flask import Flask, render_template, request, send_file
import pandas as pd
from io import BytesIO
from datetime import datetime
import calendar

app = Flask(__name__)

# --- Cargar datos al iniciar la app ---
DATA = {}
CATEGORIES = {
    'primeros': 'PRIMEROS_COMPLETO',
    'segundos': 'SEGUNDOS_COMPLETO',
    'acompanamientos': 'ACOMPAÑAMIENTO',
    'pan': 'PAN',
    'postres': 'POSTRES'
}

for key, filename in CATEGORIES.items():
    try:
        df = pd.read_csv(f'data/{filename}.csv', header=0, dtype=str)
        if df.empty:
            print(f"⚠️  {filename}.csv está vacío")
            DATA[key] = pd.DataFrame({'nombre_plato': [], 'nutrientes': []})
            continue

        # Asumimos que las últimas 12 columnas son nutrientes
        nutrient_cols = df.columns[-12:].tolist()
        df = df.copy()
        df['nombre_plato'] = df.iloc[:, 0].astype(str).str.strip()
        # Limpiar nombres vacíos o NaN
        df = df[df['nombre_plato'].notna() & (df['nombre_plato'] != '') & (df['nombre_plato'] != 'nan')]
        DATA[key] = df[['nombre_plato'] + nutrient_cols].fillna('0')
        print(f"✅ Cargado {filename}.csv con {len(DATA[key])} platos")
    except Exception as e:
        print(f"❌ Error al cargar {filename}.csv: {e}")
        DATA[key] = pd.DataFrame({'nombre_plato': []})

NUTRIENT_LABELS = [
    'E (Kcal)', 'Lip (g)', 'AGS (g)', 'Prot (g)', 'HdeC (g)', 'Azucares',
    'Vit A (µg)', 'Vit C (mg)', 'Vit D (µg)', 'Ca (mg)', 'Fe (mg)', 'Sal'
]

# --- Rutas ---
@app.route('/')
def index():
    return render_template('index.html')

@app.route('/generate', methods=['POST'])
def generate_menu():
    try:
        year = int(request.form['year'])
        month = int(request.form['month'])
        center = request.form['center']
    except:
        return "Año o mes inválido", 400

    # Generar días laborables del mes
    days = []
    cal = calendar.Calendar()
    for day in cal.itermonthdates(year, month):
        if day.month == month and day.weekday() < 5:  # Lunes=0 ... Viernes=4
            days.append(day)

    # Preparar listas para el template
    dish_lists = {cat: DATA[cat]['nombre_plato'].tolist() for cat in DATA}

    return render_template('menu.html',
                           days=days,
                           center=center,
                           year=year,
                           month=month,
                           **dish_lists)

@app.route('/export', methods=['POST'])
def export_excel():
    # Recoger selecciones
    form_data = request.form
    menu_by_day = {}

    for key, value in form_data.items():
        if key.startswith('menu_') and value:
            # Ej: menu_2025-10-06_primeros
            parts = key.split('_', 2)
            if len(parts) == 3:
                _, date_str, category = parts
                if date_str not in menu_by_day:
                    menu_by_day[date_str] = {}
                menu_by_day[date_str][category] = value

    if not menu_by_day:
        return "No se seleccionó ningún menú", 400

    # Sumar nutrientes
    output_rows = []
    for date_str, selections in menu_by_day.items():
        total_nutrients = {label: 0.0 for label in NUTRIENT_LABELS}
        for cat, dish_name in selections.items():
            if cat not in DATA:
                continue
            df = DATA[cat]
            match = df[df['nombre_plato'] == dish_name]
            if not match.empty:
                row = match.iloc[0]
                for label in NUTRIENT_LABELS:
                    try:
                        val = float(row[label]) if row[label] not in [None, '', 'nan'] else 0.0
                        total_nutrients[label] += val
                    except:
                        pass

        row = [date_str] + [round(total_nutrients[label], 2) for label in NUTRIENT_LABELS]
        output_rows.append(row)

    # Crear DataFrame y Excel
    columns = ['Fecha'] + NUTRIENT_LABELS
    df_out = pd.DataFrame(output_rows, columns=columns)
    buffer = BytesIO()
    df_out.to_excel(buffer, index=False, engine='openpyxl')
    buffer.seek(0)

    filename = f'menu_nutricional_{datetime.now().strftime("%Y%m%d")}.xlsx'
    return send_file(buffer, as_attachment=True, download_name=filename)

if __name__ == '__main__':
    app.run(debug=True)
