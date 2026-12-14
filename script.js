const cities = {
    Chicago: { latitude: 41.8781, longitude: -87.6298 },
    "New York": { latitude: 40.7128, longitude: -74.006 },
    "Los Angeles": { latitude: 34.0522, longitude: -118.2437 },
    Miami: { latitude: 25.7617, longitude: -80.1918 },
    Dallas: { latitude: 32.7767, longitude: -96.797 }
};

const citySelect = document.getElementById("city");
const forecastTitle = document.getElementById("forecastTitle");
const currentTemperature = document.getElementById("currentTemperature");
const statusMessage = document.getElementById("status");
let weatherChart;
let requestNumber = 0;

async function fetchWeatherJson(url) {
    const response = await fetch(url, {
        headers: { Accept: "application/geo+json" }
    });

    if (!response.ok) {
        throw new Error(`Weather service returned ${response.status}`);
    }

    return response.json();
}

function toFahrenheit(value, unit) {
    const unitCode = unit || "";
    return unitCode === "C" || unitCode.includes("degC")
        ? (value * 9) / 5 + 32
        : value;
}

function temperatureColor(temperature) {
    if (temperature <= 50) return "darkblue";
    if (temperature <= 75) return "lightblue";
    return "red";
}

function displayForecast(city, periods) {
    const labels = periods.map(period => {
        const date = new Date(period.startTime);
        return date.toLocaleString("en-US", {
            weekday: "short",
            hour: "numeric"
        });
    });
    const temperatures = periods.map(period =>
        toFahrenheit(period.temperature, period.temperatureUnit)
    );

    if (weatherChart) {
        weatherChart.destroy();
    }

    weatherChart = new Chart(document.getElementById("weatherChart"), {
        type: "bar",
        data: {
            labels,
            datasets: [{
                label: "Forecast temperature (°F)",
                data: temperatures,
                backgroundColor: temperatures.map(temperatureColor),
                borderWidth: 1
            }]
        },
        options: {
            responsive: true,
            plugins: {
                title: {
                    display: true,
                    text: `${city} hourly forecast`
                }
            },
            scales: {
                y: {
                    title: { display: true, text: "Temperature (°F)" }
                }
            }
        }
    });
}

async function displayCurrentObservation(city, stationsUrl, requestId) {
    if (!stationsUrl) {
        currentTemperature.textContent = "Current observed temperature is unavailable.";
        return;
    }

    const stations = await fetchWeatherJson(stationsUrl);
    const station = stations.features && stations.features[0];
    if (!station) {
        currentTemperature.textContent = "Current observed temperature is unavailable.";
        return;
    }

    const stationId = station.properties.stationIdentifier;
    const observationData = await fetchWeatherJson(
        `https://api.weather.gov/stations/${encodeURIComponent(stationId)}/observations/latest`
    );
    if (requestId !== requestNumber) return;

    const observation = observationData.properties;
    const temperature = observation.temperature;
    if (!temperature || typeof temperature.value !== "number") {
        currentTemperature.textContent = "Current observed temperature is unavailable.";
        return;
    }

    const fahrenheit = toFahrenheit(temperature.value, temperature.unitCode);
    const observedAt = new Date(observation.timestamp).toLocaleString();
    currentTemperature.textContent =
        `${city} latest observed temperature: ${Math.round(fahrenheit)}°F ` +
        `(as of ${observedAt})`;
}

async function changeCity() {
    const city = citySelect.value;
    const coordinates = cities[city];
    const requestId = ++requestNumber;

    forecastTitle.textContent = `Temperature Forecast for ${city}`;
    currentTemperature.textContent = "Loading current observation...";
    statusMessage.textContent = `Loading weather for ${city}...`;

    try {
        const point = await fetchWeatherJson(
            `https://api.weather.gov/points/${coordinates.latitude},${coordinates.longitude}`
        );
        const properties = point.properties;
        const [forecastResult, stationsResult] = await Promise.allSettled([
            fetchWeatherJson(properties.forecastHourly),
            fetchWeatherJson(properties.observationStations)
        ]);

        if (requestId !== requestNumber) return;
        if (forecastResult.status === "rejected") {
            throw forecastResult.reason;
        }

        const periods = forecastResult.value.properties.periods.slice(0, 24);
        if (periods.length === 0) {
            throw new Error("The weather service returned no hourly forecast.");
        }

        displayForecast(city, periods);
        statusMessage.textContent = `Showing the next 24 hourly forecast periods for ${city}.`;

        const stationsUrl = stationsResult.status === "fulfilled"
            ? properties.observationStations
            : null;
        try {
            await displayCurrentObservation(city, stationsUrl, requestId);
        } catch (error) {
            if (requestId === requestNumber) {
                currentTemperature.textContent =
                    "Current observed temperature could not be retrieved.";
                console.error("Could not retrieve the current observation:", error);
            }
        }
    } catch (error) {
        if (requestId !== requestNumber) return;
        currentTemperature.textContent = "Current observed temperature is unavailable.";
        statusMessage.textContent =
            `Could not load weather for ${city}. Check your internet connection and try again.`;
        console.error("Could not load the weather forecast:", error);
    }
}

citySelect.addEventListener("change", changeCity);
changeCity();
