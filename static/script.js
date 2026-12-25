(() => {
  const $ = (id) => document.getElementById(id);
  const countrySelect = $("country-select");
  const metricSelect = $("metric-select");
  const canvas = $("climateChart");
  const ctx = canvas.getContext("2d");
  const pieCanvas = $("climatePieChart");
  const pieCtx = pieCanvas.getContext("2d");
  const tooltip = $("chart-tooltip");
  const state = { history: null, points: [], metric: "temps" };

  const metrics = {
    temps: { title: "Temperature Anomaly", subtitle: "Annual temperature anomaly · °C", legend: "Temperature anomaly", unit: "°C", color: "#38bdf8" },
    co2: { title: "CO₂ Level", subtitle: "Atmospheric carbon emissions · ", legend: "CO₂ level", unit: "", color: "#2dd4bf" },
    sea_level: { title: "Sea Level Rise", subtitle: "Cumulative sea level rise · mm", legend: "Sea level rise", unit: "mm", color: "#a78bfa" },
  };

  async function loadHistory() {
    const response = await fetch(`/api/historical?country=${encodeURIComponent(countrySelect.value)}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Unable to load historical data.");
    state.history = data;
    renderHistory();
  }

  function renderHistory() {
    const data = state.history;
    if (!data) return;
    const k = data.kpis;
    $("kpi-temp").textContent = Number(k.max_temp).toFixed(2);
    $("kpi-temp-caption").textContent = `Peak recorded in ${k.max_temp_year} · average ${Number(k.avg_temp).toFixed(2)}°C`;
    $("kpi-co2").textContent = Number(k.latest_co2).toLocaleString(undefined, { maximumFractionDigits: 1 });
    $("co2-unit").textContent = data.co2_unit;
    $("kpi-co2-caption").textContent = `+${Number(k.co2_increase).toLocaleString()} ${data.co2_unit} since 1980`;
    $("kpi-sea").textContent = Number(k.total_sea_rise).toFixed(0);
    $("kpi-sea-caption").textContent = `Long-term rate ${Number(k.sea_rate).toFixed(2)} mm/year`;
    const milestones = $("milestone-grid");
    milestones.replaceChildren();
    $("milestone-count").textContent = `${data.years.length} observations`;
    data.years.forEach((year, i) => {
      const card = document.createElement("article");
      card.className = "milestone-card";
      card.setAttribute("aria-label", `${year}: temperature anomaly ${Number(data.temps[i]).toFixed(2)} degrees Celsius, CO2 ${Number(data.co2[i]).toLocaleString(undefined, { maximumFractionDigits: 1 })} ${data.co2_unit}, sea level rise ${Number(data.sea_level[i]).toFixed(0)} millimeters`);
      const badge = document.createElement("div");
      badge.className = "year-badge";
      badge.textContent = year;
      const metrics = document.createElement("div");
      metrics.className = "milestone-metrics";
      [
        ["TEMP ANOMALY", `${Number(data.temps[i]).toFixed(2)} °C`],
        ["CO₂ LEVEL", `${Number(data.co2[i]).toLocaleString(undefined, { maximumFractionDigits: 1 })} ${data.co2_unit}`],
        ["SEA LEVEL RISE", `${Number(data.sea_level[i]).toFixed(0)} mm`],
      ].forEach(([label, value]) => {
        const metric = document.createElement("div");
        metric.className = "milestone-metric";
        const metricLabel = document.createElement("span");
        metricLabel.className = "milestone-label";
        metricLabel.textContent = label;
        const metricValue = document.createElement("span");
        metricValue.className = "milestone-value";
        metricValue.textContent = value;
        metric.append(metricLabel, metricValue);
        metrics.append(metric);
      });
      card.append(badge, metrics);
      milestones.append(card);
    });
    drawChart();
    drawPieChart(state.metric);
  }

  function drawChart() {
    const data = state.history;
    if (!data) return;
    const metric = metrics[state.metric];
    const values = data[state.metric];
    $("chart-title").textContent = metric.title;
    $("chart-subtitle").textContent = metric.subtitle + (state.metric === "co2" ? data.co2_unit : "");
    $("legend-label").textContent = metric.legend;

    const rect = canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(rect.width * ratio));
    canvas.height = Math.max(1, Math.round(rect.height * ratio));
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const width = rect.width;
    const height = rect.height;
    const pad = { top: 16, right: 16, bottom: 30, left: 47 };
    const plotWidth = width - pad.left - pad.right;
    const plotHeight = height - pad.top - pad.bottom;
    const min = Math.min(0, ...values);
    const max = Math.max(...values);
    const range = (max - min) || 1;
    const low = min - range * .12;
    const high = max + range * .16;
    const x = (i) => pad.left + (values.length < 2 ? plotWidth / 2 : (i / (values.length - 1)) * plotWidth);
    const y = (v) => pad.top + ((high - v) / (high - low)) * plotHeight;
    ctx.clearRect(0, 0, width, height);
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.textBaseline = "middle";
    for (let i = 0; i <= 4; i++) {
      const value = high - ((high - low) * i / 4);
      const lineY = pad.top + plotHeight * i / 4;
      ctx.strokeStyle = "rgba(148,163,184,.13)";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(pad.left, lineY); ctx.lineTo(width - pad.right, lineY); ctx.stroke();
      ctx.fillStyle = "#8190a4";
      ctx.textAlign = "right";
      ctx.fillText(value.toLocaleString(undefined, { maximumFractionDigits: state.metric === "temps" ? 2 : 0 }), pad.left - 9, lineY);
    }

    const gradient = ctx.createLinearGradient(0, pad.top, 0, height - pad.bottom);
    gradient.addColorStop(0, metric.color + "35");
    gradient.addColorStop(1, metric.color + "00");
    ctx.beginPath();
    values.forEach((value, i) => i ? ctx.lineTo(x(i), y(value)) : ctx.moveTo(x(i), y(value)));
    ctx.lineTo(x(values.length - 1), height - pad.bottom);
    ctx.lineTo(x(0), height - pad.bottom);
    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.fill();

    ctx.beginPath();
    values.forEach((value, i) => i ? ctx.lineTo(x(i), y(value)) : ctx.moveTo(x(i), y(value)));
    ctx.strokeStyle = metric.color;
    ctx.lineWidth = 2.5;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.stroke();
    state.points = values.map((value, i) => ({ x: x(i), y: y(value), value, year: data.years[i] }));
    state.points.forEach((point) => {
      ctx.beginPath(); ctx.arc(point.x, point.y, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = metric.color; ctx.fill();
      ctx.strokeStyle = "#1e293b"; ctx.lineWidth = 2; ctx.stroke();
    });
    data.years.forEach((year, i) => {
      ctx.fillStyle = "#8190a4";
      ctx.textAlign = i === 0 ? "left" : i === data.years.length - 1 ? "right" : "center";
      ctx.fillText(year, x(i), height - 11);
    });
    canvas.setAttribute("aria-label", `${metric.title} for ${countrySelect.value}: ${values.map((v, i) => `${data.years[i]} ${v}`).join(", ")}`);
  }

  function drawPieChart(metric) {
    const data = state.history;
    if (!data) return;

    const metricInfo = metrics[metric];
    const groups = new Map();
    data.years.forEach((year, index) => {
      const decade = `${Math.floor(year / 10) * 10}s`;
      groups.set(decade, (groups.get(decade) || 0) + Math.max(0, Number(data[metric][index]) || 0));
    });
    const total = Array.from(groups.values()).reduce((sum, value) => sum + value, 0);
    const entries = Array.from(groups, ([period, value]) => ({ period, value }))
      .filter((entry) => entry.value > 0);
    const rect = pieCanvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    pieCanvas.width = Math.max(1, Math.round(rect.width * ratio));
    pieCanvas.height = Math.max(1, Math.round(rect.height * ratio));
    pieCtx.setTransform(ratio, 0, 0, ratio, 0, 0);

    const width = rect.width;
    const height = rect.height;
    pieCtx.clearRect(0, 0, width, height);
    $("pie-chart-subtitle").textContent = `Share of ${metricInfo.title.toLowerCase()} · ${countrySelect.value}`;
    $("pie-chart-legend").replaceChildren();

    if (!total || !entries.length) {
      pieCtx.fillStyle = "#8796aa";
      pieCtx.font = '11px "Poppins", sans-serif';
      pieCtx.textAlign = "center";
      pieCtx.textBaseline = "middle";
      pieCtx.fillText("No contribution data", width / 2, height / 2);
      pieCanvas.setAttribute("aria-label", `No ${metricInfo.title.toLowerCase()} contribution data for ${countrySelect.value}`);
      const empty = document.createElement("span");
      empty.className = "pie-empty-state";
      empty.textContent = "No contribution data available";
      $("pie-chart-legend").append(empty);
      return;
    }

    const colors = ["#38bdf8", "#2dd4bf", "#a78bfa", "#fbbf24", "#fb7185", "#818cf8"];
    const centerX = width / 2;
    const centerY = height / 2;
    const radius = Math.max(25, Math.min(width, height) * 0.39);
    const innerRadius = radius * 0.57;
    let startAngle = -Math.PI / 2;

    entries.forEach((entry, index) => {
      const percentage = entry.value / total * 100;
      const endAngle = startAngle + (entry.value / total) * Math.PI * 2;
      const color = colors[index % colors.length];

      pieCtx.beginPath();
      pieCtx.moveTo(centerX, centerY);
      pieCtx.arc(centerX, centerY, radius, startAngle, endAngle);
      pieCtx.closePath();
      pieCtx.fillStyle = color;
      pieCtx.fill();
      pieCtx.strokeStyle = "#1e293b";
      pieCtx.lineWidth = 2;
      pieCtx.stroke();

      if (percentage >= 5) {
        const labelAngle = startAngle + (endAngle - startAngle) / 2;
        const labelRadius = (radius + innerRadius) / 2;
        pieCtx.fillStyle = "#0f172a";
        pieCtx.font = '600 9px "JetBrains Mono", monospace';
        pieCtx.textAlign = "center";
        pieCtx.textBaseline = "middle";
        pieCtx.fillText(`${percentage.toFixed(0)}%`, centerX + Math.cos(labelAngle) * labelRadius, centerY + Math.sin(labelAngle) * labelRadius);
      }

      const legendItem = document.createElement("div");
      legendItem.className = "pie-legend-item";
      const swatch = document.createElement("span");
      swatch.className = "pie-legend-swatch";
      swatch.style.backgroundColor = color;
      const period = document.createElement("span");
      period.className = "pie-legend-period";
      period.textContent = entry.period;
      const value = document.createElement("span");
      value.className = "pie-legend-value";
      value.textContent = `${percentage.toFixed(1)}%`;
      legendItem.append(swatch, period, value);
      $("pie-chart-legend").append(legendItem);

      startAngle = endAngle;
    });

    pieCtx.beginPath();
    pieCtx.arc(centerX, centerY, innerRadius, 0, Math.PI * 2);
    pieCtx.fillStyle = "#1e293b";
    pieCtx.fill();
    pieCtx.fillStyle = "#f1f5f9";
    pieCtx.font = '600 11px "JetBrains Mono", monospace';
    pieCtx.textAlign = "center";
    pieCtx.textBaseline = "middle";
    pieCtx.fillText(`${entries.length} PERIODS`, centerX, centerY);
    pieCanvas.setAttribute("aria-label", `${metricInfo.title} contribution by decade for ${countrySelect.value}: ${entries.map((entry) => `${entry.period} ${(entry.value / total * 100).toFixed(1)} percent`).join(", ")}`);
  }

  async function loadWeather() {
    const query = $("location-query").value.trim() || "Kanchipuram";
    const button = $("search-button");
    const error = $("weather-error");
    button.disabled = true;
    button.textContent = "Loading weather…";
    error.hidden = true;
    try {
      const response = await fetch(`/api/live-location?query=${encodeURIComponent(query)}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Weather lookup failed.");
      $("weather-location").textContent = data.name;
      $("weather-region").textContent = [data.region, data.country].filter(Boolean).join(", ");
      $("weather-country").textContent = data.country || "—";
      $("weather-temp").textContent = Number(data.temperature).toFixed(1);
      $("weather-feels").textContent = `${Number(data.feels_like).toFixed(1)}°C`;
      $("weather-humidity").textContent = `${data.humidity}%`;
      $("weather-wind").textContent = `${Number(data.wind_speed).toFixed(1)} km/h`;
      $("weather-coordinates").textContent = `${Number(data.latitude).toFixed(3)}, ${Number(data.longitude).toFixed(3)}`;
      $("weather-condition").textContent = data.condition;
      $("weather-time").textContent = data.timestamp ? data.timestamp.replace("T", " ") : "—";
      $("weather-time").dateTime = data.timestamp || "";
    } catch (errorValue) {
      error.textContent = errorValue.message;
      error.hidden = false;
      $("weather-condition").textContent = "Unable to retrieve current conditions";
    } finally {
      button.disabled = false;
      button.innerHTML = 'Search Live Weather <span aria-hidden="true">→</span>';
    }
  }

  $("search-form").addEventListener("submit", (event) => { event.preventDefault(); loadWeather(); });
  countrySelect.addEventListener("change", () => loadHistory().catch((error) => {
    $("milestone-grid").replaceChildren();
    $("milestone-count").textContent = error.message;
  }));
  metricSelect.addEventListener("change", () => {
    state.metric = metricSelect.value;
    drawChart();
    drawPieChart(state.metric);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!state.points.length) return;
    const bounds = canvas.getBoundingClientRect();
    const pointerX = event.clientX - bounds.left;
    const closest = state.points.reduce((best, point) => Math.abs(point.x - pointerX) < Math.abs(best.x - pointerX) ? point : best);
    const value = Number(closest.value).toLocaleString(undefined, { maximumFractionDigits: state.metric === "temps" ? 2 : 1 });
    tooltip.textContent = `${closest.year} · ${value} ${state.metric === "co2" ? state.history.co2_unit : metrics[state.metric].unit}`;
    tooltip.hidden = false;
    tooltip.style.left = `${Math.min(bounds.width - tooltip.offsetWidth - 4, Math.max(4, closest.x + 8))}px`;
    tooltip.style.top = `${Math.max(4, closest.y - 30)}px`;
  });
  canvas.addEventListener("pointerleave", () => { tooltip.hidden = true; });
  let resizeScheduled = false;
  window.addEventListener("resize", () => {
    if (resizeScheduled) return;
    resizeScheduled = true;
    window.requestAnimationFrame(() => {
      resizeScheduled = false;
      drawChart();
      drawPieChart(state.metric);
    });
  });

  loadHistory().catch((error) => { $("milestone-count").textContent = error.message; });
  loadWeather();
  window.setInterval(loadWeather, 60_000);
})();
