function getMachineDisplayName(machine, idx = 0) {
      if (machine?.displayName) return machine.displayName;
      const num = String(machine?.numText || "").match(/\d+/)?.[0] || String(idx + 1);
      if (machine?.type === "Lavadora") return `Lavadora ${num}`;
      if (machine?.type === "Secadora") return `Secadora ${num}`;
      return machine?.fullLabel || machine?.numText || `Máquina ${idx + 1}`;
    }

    const machineAxisIconPlugin = {
      id: "machineAxisIconPlugin",
      afterDraw(chart) {
        const yScale = chart.scales.y;
        if (!yScale) return;
        const ctx = chart.ctx;
        const machines = state.monthlyMachineSales || [];
        const iconSize = 14;

        ctx.save();
        ctx.font = "700 11px system-ui, -apple-system, sans-serif";
        ctx.textBaseline = "middle";
        ctx.fillStyle = getCssVar("--chart-label") || "#0f172a";

        machines.forEach((machine, index) => {
          const labelText = getMachineDisplayName(machine, index);
          const yCenter = yScale.getPixelForValue(index);
          const iconX = yScale.left + 2;
          const iconY = yCenter - iconSize / 2;
          drawMachineBadgeIcon(ctx, machine.type, iconX, iconY, iconSize);
          ctx.fillText(labelText, iconX + iconSize + 6, yCenter + 0.5);
        });
        ctx.restore();
      }
    };

    function renderMachineChart() {
      const ctx = document.getElementById("monthlyByMachineChart").getContext("2d");
      const labels = state.monthlyMachineSales.map((m, idx) => getMachineDisplayName(m, idx));
      const values = state.monthlyMachineSales.map((m) => Number(m.amount.toFixed(2)));
      const colors = state.monthlyMachineSales.map((m) =>
        m.type === "Lavadora" ? "#0284c7" : m.type === "Secadora" ? "#0ea5e9" : "#10b981"
      );

      if (machineChart) {
        machineChart.data.labels = labels;
        machineChart.data.datasets[0].data = values;
        machineChart.data.datasets[0].backgroundColor = colors;
        machineChart.update();
        return;
      }

      machineChart = new Chart(ctx, {
        type: "bar",
        data: { labels, datasets: [{ data: values, backgroundColor: colors, borderRadius: 6, maxBarThickness: 20 }] },
        options: {
          indexAxis: "y",
          responsive: true,
          maintainAspectRatio: false,
          layout: { padding: { left: 2, right: 6 } },
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                title: (items) => {
                  const idx = items[0]?.dataIndex ?? 0;
                  const m = state.monthlyMachineSales[idx];
                  return getMachineDisplayName(m, idx);
                },
                label: (c) => ` ${formatEUR(c.parsed.x)}`
              }
            }
          },
          scales: {
            x: {
              beginAtZero: true,
              grid: { color: getCssVar("--grid-line") },
              ticks: { callback: (val) => `${val} €` }
            },
            y: {
              afterFit: (scale) => { scale.width = 135; },
              grid: { display: false },
              ticks: { color: "transparent" }
            }
          }
        },
        plugins: [machineAxisIconPlugin]
      });
    }
