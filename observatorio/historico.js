"use strict";
(() => {
  const $ = id => document.getElementById(id);
  const fullMonth = id => {
    const [year, month] = id.split("-").map(Number);
    return new Date(year, month - 1, 15).toLocaleDateString("es-AR", { month: "long", year: "numeric" });
  };
  const number = new Intl.NumberFormat("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const money = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" });
  const fmt = value => number.format(value);
  const signed = value => (value > 0 ? "+" : "") + fmt(value) + "%";
  let data, mainChart;

  function calcularSerie(rows) {
    const base = rows[0];
    return rows.map(row => {
      const factorPrecios = row.ipc_nacional / base.ipc_nacional;
      const factorNominal = row.basico_nominal / base.basico_nominal;
      const real = 100 * factorNominal / factorPrecios;
      return {
        ...row,
        inflacion: 100 * (factorPrecios - 1),
        nominal: 100 * (factorNominal - 1),
        real,
        variacion: real - 100,
        recomposicion: Math.max(0, 100 * (100 / real - 1))
      };
    });
  }

  function renderSelection() {
    const selected = $("mes").value;
    const item = data.serie.find(row => row.periodo === selected);
    if (!item) return;
    $("kpi-perdida").textContent = signed(item.variacion);
    $("kpi-recomposicion").textContent = signed(item.recomposicion);
    $("kpi-indice").textContent = fmt(item.real);
    $("kpi-conservado").textContent = fmt(item.real) + "%";
    const opening = `En ${fullMonth(selected)}, el básico era de ${money.format(item.basico_nominal)} y equivalía al ${fmt(item.real)}% del poder de compra de noviembre de 2023.`;
    $("interpretacion").textContent = item.variacion < 0
      ? `${opening} Hace falta una recomposición del ${fmt(item.recomposicion)}% sobre el básico de ese mes para volver al nivel inicial.`
      : opening;
    if (mainChart) {
      mainChart.data.datasets[2].data = data.serie.map(row => row.periodo === selected ? row.real : null);
      mainChart.update();
    }
  }

  function createCharts() {
    const labels = data.serie.map(row => row.periodo.slice(2).replace("-", "/"));
    const end = data.serie.at(-1);
    mainChart = new window.Chart($("grafico-real"), {
      type: "line",
      data: {
        labels,
        datasets: [
          { label: "Nivel noviembre 2023 = 100", data: labels.map(() => 100), borderColor: "#d4a017", borderDash: [6, 5], pointRadius: 0, borderWidth: 2 },
          { label: "Salario real", data: data.serie.map(row => row.real), borderColor: "#7ec8f0", backgroundColor: "rgba(126,200,240,.1)", fill: true, tension: .2, pointRadius: 1.8, borderWidth: 2.6 },
          { label: "Mes seleccionado", data: [], borderColor: "#ff7979", backgroundColor: "#ff7979", pointRadius: 5, showLine: false }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: {
          legend: { labels: { color: "#a0aec0", font: { size: 11 }, boxWidth: 12 } },
          tooltip: { callbacks: { label: c => c.dataset.label + ": " + fmt(c.parsed.y) } }
        },
        scales: {
          x: { ticks: { color: "#a0aec0", autoSkip: true, maxTicksLimit: 10 }, grid: { display: false } },
          y: { suggestedMin: 50, suggestedMax: 105, ticks: { color: "#a0aec0" }, grid: { color: "#26394e" } }
        }
      }
    });
    new window.Chart($("grafico-acumulado"), {
      type: "bar",
      data: {
        labels: ["IPC acumulado", "Básico nominal"],
        datasets: [{ label: "Variación desde nov. 2023", data: [end.inflacion, end.nominal], backgroundColor: ["#ff7979", "#7ec8f0"], borderRadius: 8, barThickness: 65 }]
      },
      options: {
        responsive: true, maintainAspectRatio: false, indexAxis: "y",
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => fmt(c.parsed.x) + "%" } } },
        scales: {
          x: { min: 0, ticks: { color: "#a0aec0", callback: x => x + "%" }, grid: { color: "#26394e" } },
          y: { ticks: { color: "#f7f9fc", font: { size: 11 } }, grid: { display: false } }
        }
      }
    });
  }

  function table() {
    const target = $("filas");
    for (const record of data.serie) {
      const tr = target.insertRow();
      const values = [
        fullMonth(record.periodo), money.format(record.basico_nominal), signed(record.inflacion),
        fmt(record.real), signed(record.variacion), signed(record.recomposicion)
      ];
      values.forEach(value => { tr.insertCell().textContent = value; });
      const link = document.createElement("a");
      link.href = record.fuente_salarial;
      link.textContent = "Escala";
      link.setAttribute("aria-label", "Escala salarial de " + fullMonth(record.periodo));
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      tr.insertCell().append(link);
    }
  }

  function csv() {
    const headers = [
      "periodo", "basico_nominal_ars", "ipc_nacional_base_dic2016",
      "inflacion_acumulada_pct", "variacion_nominal_pct", "indice_real_base_nov2023",
      "variacion_real_pct", "recomposicion_necesaria_pct", "fuente_salarial",
      "fuente_vigencia", "nota", "fuente_ipc"
    ];
    const decimal = (value, decimals = 2) => value.toFixed(decimals).replace(".", ",");
    const lines = [headers, ...data.serie.map(row => [
      row.periodo, decimal(row.basico_nominal), decimal(row.ipc_nacional, 4), decimal(row.inflacion),
      decimal(row.nominal), decimal(row.real), decimal(row.variacion), decimal(row.recomposicion),
      row.fuente_salarial, row.fuente_vigencia || "", row.nota || "", data.fuente_ipc
    ])];
    const payload = "\uFEFF" + lines.map(row => row.map(value => '"' + String(value).replace(/"/g, '""') + '"').join(";")).join("\r\n");
    const url = URL.createObjectURL(new Blob([payload], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `GDU_auxiliar_primera_${data.base}_a_${data.ultima_actualizacion}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function init() {
    try {
      const response = await fetch("observatorio/auxiliar-primera-2023-2026.json?v=20261215", { cache: "no-store" });
      if (!response.ok) throw Error("No se pudo cargar la serie");
      data = await response.json();
      const expected = [];
      const [startYear, startMonth] = data.base.split("-").map(Number);
      const [endYear, endMonth] = data.ultima_actualizacion.split("-").map(Number);
      for (let month = startYear * 12 + startMonth - 1; month < endYear * 12 + endMonth; month++) {
        expected.push(`${Math.floor(month / 12)}-${String(month % 12 + 1).padStart(2, "0")}`);
      }
      if (!Array.isArray(data.serie) || data.serie.length !== expected.length ||
          data.serie.some((row, i) => row.periodo !== expected[i] || !(row.basico_nominal > 0) || !(row.ipc_nacional > 0))) {
        throw Error("Serie histórica incompleta");
      }
      data.serie = calcularSerie(data.serie);
      const select = $("mes");
      data.serie.forEach(row => select.add(new Option(fullMonth(row.periodo), row.periodo)));
      select.value = data.ultima_actualizacion;
      select.addEventListener("change", renderSelection);
      $("descargar").addEventListener("click", csv);
      table();
      if (window.Chart) {
        createCharts();
      } else {
        for (const id of ["grafico-real", "grafico-acumulado"]) {
          $(id).replaceWith(document.createTextNode("Los gráficos requieren conexión para cargar Chart.js. La tabla y los indicadores siguen disponibles."));
        }
      }
      renderSelection();
    } catch (error) {
      console.error("Pérdida histórica salarial GDU", error);
      $("interpretacion").textContent = "No pudimos cargar la serie histórica. Consultá las fuentes o intentá recargar la página.";
    }
  }

  init();
})();
