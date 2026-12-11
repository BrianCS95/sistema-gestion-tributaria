# Sistema de Gestión Tributaria Inteligente

Plataforma web interactiva de demostración académica para presentar dos automatizaciones tributarias realizadas en **Make** junto con análisis mediante **Inteligencia Artificial**.

## Funcionalidades Principales

1. **Panel Principal de Indicadores**
   - Contadores en tiempo real de contribuyentes activos, obligaciones pendientes, índice de cumplimiento y casos de prioridad alta.
   - Gráficos visuales de estado por obligación (**RCV**, **Formulario 200 IVA**, **Formulario 400 IT**) y distribución de riesgo (`ALTA`, `MEDIA`, `BAJA`).

2. **Demostración de las 2 Automatizaciones en Make**
   - **Automatización 1:** Monitoreo preventivo de vencimientos y generación de alertas.
   - **Automatización 2:** Clasificación y análisis tributario mediante IA por Webhook.
   - Incluye soporte opcional para conectar URLs reales de Webhooks de Make desde el botón **"Modo Demo Make"** en la barra superior.

3. **Tabla Interactiva de Contribuyentes**
   - Búsqueda por NIT o Razón Social, y filtros por prioridad y estado.
   - Cambio de estado en vivo haciendo clic sobre las etiquetas de **RCV**, **Formulario 200 (IVA)** o **Formulario 400 (IT)**.
   - Botón **"+ Agregar Contribuyente"** y acción **"Analizar IA"** por fila.

4. **Sección de Análisis Tributario con IA**
   - Formulario para ingresar datos del contribuyente, montos de ventas/compras y notas.
   - Ejemplos rápidos (*Riesgo Alto*, *Riesgo Medio*, *Riesgo Bajo*) ideales para una exposición en vivo.
   - Diagnóstico con **Prioridad (`ALTA`, `MEDIA` o `BAJA`)**, índice de riesgo, observaciones detectadas, recomendaciones e historial de sesión.

## Cómo Ejecutar

Puede abrir directamente el archivo `index.html` en su navegador web o servir la carpeta localmente con cualquier servidor estático (por ejemplo, `npx serve .` o `python -m http.server`).
