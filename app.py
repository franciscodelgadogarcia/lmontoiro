from flask import Flask, render_template, request, send_file
import pandas as pd
from io import BytesIO
from datetime import datetime, timedelta
import calendar

app = Flask(__name__)

# Cargar datos al iniciar
DATA = {}
for name in ['PRIMEROS_COMPLETO', 'SEGUNDOS_COMPLETO', 'ACOMPAÑAMIENTO', 'PAN', 'POSTRES']:
    df = pd.read_csv(f'data/{name}.csv', header=0, dtype=str)
    # Asegurar que los nutrientes están en las últimas 12 columnas
    nutrient_cols = df.columns[-12:].tolist()
    df['nombre_plato'] = df.iloc[:, 0]
    DATA[name] = df[['nombre_plato'] + nutrient_cols].fillna('0')

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/generate', methods=['POST'])
def generate_menu():
    year = int(request.form['year'])
    month = int(request.form['month'])
    center = request.form['center']

    # Generar días laborables
    days = []
    cal = calendar.Calendar()
    for day in cal.itermonthdates(year, month):
        if day.month == month and day.weekday() < 5:  # L-V
            days.append(day)

    # Pasar listas de platos al template
    return render_template('menu.html',
                           days=days,
                           primeros=DATA['PRIMEROS_COMPLETO']['nombre_plato'].tolist(),
                           segundos=DATA['SEGUNDOS_COMPLETO']['nombre_plato'].tolist(),
                           acompanamientos=DATA['ACOMPAÑAMIENTO']['nombre_plato'].tolist(),
                           pan=DATA['PAN']['nombre_plato'].tolist(),
                           postres=DATA['POSTRES']['nombre_plato'].tolist())

@app.route('/export', methods=['POST'])
def export_excel():
    # Recibir selecciones (ej: day_2025-10-06_primeros=Arroz...)
    selections = request.form.to_dict()

    # Agrupar por fecha
    menu_by_day = {}
    for key, value in selections.items():
        if key.startswith('day_') and value:
            parts = key.replace('day_', '').split('_', 1)
            if len(parts) == 2:
                date_str, category = parts
                if date_str not in menu_by_day:
                    menu_by_day[date_str] = {}
                menu_by_day[date_str][category] = value

    # Sumar nutrientes
    nutrient_cols = DATA['PRIMEROS_COMPLETO'].columns[1:].tolist()
    output = []

    for date_str, dishes in menu_by_day.items():
        total = {col: 0.0 for col in nutrient_cols}
        for cat, dish_name in dishes.items():
            if cat == 'primeros': df = DATA['PRIMEROS_COMPLETO']
            elif cat == 'segundos': df = DATA['SEGUNDOS_COMPLETO']
            elif cat == 'acompanamientos': df = DATA['ACOMPAÑAMIENTO']
            elif cat == 'pan': df = DATA['PAN']
            elif cat == 'postres': df = DATA['POSTRES']
            else: continue

            row = df[df['nombre_plato'] == dish_name]
            if not row.empty:
                for col in nutrient_cols:
                    total[col] += pd.to_numeric(row.iloc[0][col], errors='coerce') or 0

        output.append([date_str] + [round(total[col], 2) for col in nutrient_cols])

    # Crear Excel
    df_out = pd.DataFrame(output, columns=['Fecha'] + nutrient_cols)
    buffer = BytesIO()
    df_out.to_excel(buffer, index=False, engine='openpyxl')
    buffer.seek(0)

    return send_file(buffer, as_attachment=True, download_name=f'menu_{datetime.now().strftime("%Y%m%d")}.xlsx')

if __name__ == '__main__':
    app.run(debug=True)
