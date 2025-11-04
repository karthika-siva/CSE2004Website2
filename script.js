const API_KEY = "A2ETSXLOGFIEWP5Y"; // Replace with your real key
const addBtn = document.getElementById("add-btn");
const tickerInput = document.getElementById("ticker-input");
const tickersList = document.getElementById("tickers-list");
const form = document.getElementById("portfolio-form");
const errorMsg = document.getElementById("error-message");
const ctx = document.getElementById("portfolio-chart");

let tickers = [];
let chart;

// Add ticker to list
addBtn.addEventListener("click", () => {
  const ticker = tickerInput.value.trim().toUpperCase();
  if (ticker && !tickers.includes(ticker)) {
    tickers.push(ticker);
    renderTickers();
    tickerInput.value = "";
  }
});

function renderTickers() {
  tickersList.innerHTML = tickers
    .map(
      (t, i) =>
        `<span class="ticker">${t} <button class="remove-btn" data-index="${i}">×</button></span>`
    )
    .join("");

  // Add remove button functionality
  document.querySelectorAll(".remove-btn").forEach(btn => {
    btn.addEventListener("click", (e) => {
      const index = parseInt(e.target.dataset.index);
      tickers.splice(index, 1);
      renderTickers();
    });
  });
}

// Fetch historical stock prices (free endpoint)
async function fetchStockData(symbol) {
  const url = `https://www.alphavantage.co/query?function=TIME_SERIES_DAILY&symbol=${symbol}&outputsize=full&apikey=${API_KEY}`;
  console.log("Fetching:", url);
  const response = await fetch(url);
  if (!response.ok) throw new Error("Network error");

  const data = await response.json();
  if (!data["Time Series (Daily)"]) {
    console.log("Full API response:", data);
    throw new Error(data["Error Message"] || data["Note"] || "Invalid symbol or API limit reached");
  }
  return data["Time Series (Daily)"];
}

// Compute portfolio and S&P data
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  errorMsg.textContent = "";

  const startDate = document.getElementById("start-date").value;
  const endDate = document.getElementById("end-date").value;

  if (startDate > endDate) {
    errorMsg.textContent = "Start date must be earlier than end date.";
    return;
  }

  if (tickers.length === 0) {
    errorMsg.textContent = "Please add at least one ticker.";
    return;
  }
  if (!startDate || !endDate) {
    errorMsg.textContent = "Please select both start and end dates.";
    return;
  }

  try {
    const allData = await Promise.all(tickers.map(t => fetchStockData(t)));
    const spData = await fetchStockData("SPY");

    // Get all unique trading dates within range
    const allDates = Object.keys(spData)
      .filter(d => d >= startDate && d <= endDate)
      .sort((a, b) => new Date(a) - new Date(b));

    if (allDates.length === 0) {
      errorMsg.textContent = "No trading data available for the selected range.";
      return;
    }

    // Portfolio average close for each date
    const portfolioValues = allDates.map(date => {
      const validPrices = allData
        .map(stock => parseFloat(stock[date]?.["4. close"] || NaN))
        .filter(v => !isNaN(v));
      if (validPrices.length === 0) return NaN;
      const avg = validPrices.reduce((a, b) => a + b, 0) / validPrices.length;
      return avg;
    });

    const spyValues = allDates.map(date => parseFloat(spData[date]?.["4. close"] || NaN));

    // Filter out missing data
    const filtered = allDates.map((d, i) => ({
      date: d,
      port: portfolioValues[i],
      spy: spyValues[i],
    })).filter(row => !isNaN(row.port) && !isNaN(row.spy));

    if (filtered.length === 0) {
      errorMsg.textContent = "No valid overlapping data found for portfolio and S&P 500.";
      return;
    }

    // Normalize to 100 at start date
    const startPort = filtered[0].port;
    const startSpy = filtered[0].spy;
    const normPort = filtered.map(x => (x.port / startPort) * 100);
    const normSpy = filtered.map(x => (x.spy / startSpy) * 100);
    const normDates = filtered.map(x => x.date);

    renderChart(normDates, normPort, normSpy);

  } catch (err) {
    console.error(err);
    errorMsg.textContent = "Error fetching data. Check ticker symbols or API limit.";
  }
});

function renderChart(dates, portfolio, spy) {
  if (chart) chart.destroy();
  chart = new Chart(ctx, {
    type: "line",
    data: {
      labels: dates,
      datasets: [
        {
          label: "Portfolio",
          data: portfolio,
          borderColor: "#007bff",
          fill: false,
          pointRadius: 0, 
        },
        {
          label: "S&P 500",
          data: spy,
          borderColor: "#28a745",
          fill: false,
          pointRadius: 0, 
        },
      ],
    },
    options: {
      responsive: true,
      interaction: { mode: "index", intersect: false },
      plugins: {
        title: {
          display: true,
          text: "Portfolio vs S&P 500 Performance",
        },
      },
      scales: {
        x: {
          ticks: {
            maxTicksLimit: 8, 
            maxRotation: 45,
            minRotation: 0
          },
        },
        y: {
          beginAtZero: false,
          title: { display: true, text: "Normalized Value" },
        },
      },
    },
  });
}
