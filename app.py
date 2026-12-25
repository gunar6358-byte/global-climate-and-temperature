from pathlib import Path

import pandas as pd
import requests
from flask import Flask, jsonify, render_template, request

app = Flask(__name__)
DATA_FILE = Path(__file__).with_name("climate_data.csv")
REQUEST_TIMEOUT = 10

WEATHER_CODES = {
    0: "Clear Sky",
    1: "Mainly Clear",
    2: "Partly Cloudy",
    3: "Overcast",
    45: "Fog",
    48: "Depositing Rime Fog",
    51: "Light Drizzle",
    53: "Moderate Drizzle",
    55: "Dense Drizzle",
    56: "Light Freezing Drizzle",
    57: "Dense Freezing Drizzle",
    61: "Slight Rain",
    63: "Moderate Rain",
    65: "Heavy Rain",
    66: "Light Freezing Rain",
    67: "Heavy Freezing Rain",
    71: "Slight Snowfall",
    73: "Moderate Snowfall",
    75: "Heavy Snowfall",
    77: "Snow Grains",
    80: "Slight Rain Showers",
    81: "Moderate Rain Showers",
    82: "Violent Rain Showers",
    85: "Slight Snow Showers",
    86: "Heavy Snow Showers",
    95: "Thunderstorm",
    96: "Thunderstorm with Slight Hail",
    99: "Thunderstorm with Heavy Hail",
}


@app.get("/")
def index():
    return render_template("index.html")


@app.get("/api/historical")
def historical():
    country = request.args.get("country", "Global").strip() or "Global"
    data = pd.read_csv(DATA_FILE)
    available = data["Country"].drop_duplicates().tolist()
    selected = data[data["Country"].str.casefold() == country.casefold()].sort_values("Year")
    if selected.empty:
        return jsonify({"error": "Unknown country", "countries": available}), 404

    years = selected["Year"].astype(int).tolist()
    temps = selected["Temp_Anomaly"].astype(float).tolist()
    co2 = selected["CO2_Level"].astype(float).tolist()
    sea_level = selected["Sea_Level_Rise_mm"].astype(float).tolist()
    latest = selected.iloc[-1]
    co2_unit = "ppm" if country.casefold() == "global" else "Mt"
    elapsed_years = years[-1] - years[0]

    return jsonify({
        "kpis": {
            "max_temp": round(max(temps), 2),
            "max_temp_year": years[temps.index(max(temps))],
            "avg_temp": round(sum(temps) / len(temps), 2),
            "latest_co2": round(float(latest["CO2_Level"]), 1),
            "co2_increase": round(float(latest["CO2_Level"] - selected.iloc[0]["CO2_Level"]), 1),
            "total_sea_rise": round(float(latest["Sea_Level_Rise_mm"]), 1),
            "sea_rate": round(float(latest["Sea_Level_Rise_mm"]) / elapsed_years, 2) if elapsed_years else 0,
        },
        "countries": available,
        "co2_unit": co2_unit,
        "years": years,
        "temps": temps,
        "co2": co2,
        "sea_level": sea_level,
    })


@app.get("/api/live-location")
def live_location():
    query = request.args.get("query", "").strip() or "Kanchipuram"
    try:
        geo_response = requests.get(
            "https://geocoding-api.open-meteo.com/v1/search",
            params={"name": query, "count": 1, "language": "en", "format": "json"},
            timeout=REQUEST_TIMEOUT,
        )
        geo_response.raise_for_status()
        results = geo_response.json().get("results") or []
        if not results:
            return jsonify({"error": "Location not found. Try a different city, region, or country."}), 404

        location = results[0]
        latitude = location["latitude"]
        longitude = location["longitude"]
        weather_response = requests.get(
            "https://api.open-meteo.com/v1/forecast",
            params={
                "latitude": latitude,
                "longitude": longitude,
                "current": "temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,weather_code",
                "timezone": "auto",
            },
            timeout=REQUEST_TIMEOUT,
        )
        weather_response.raise_for_status()
        weather = weather_response.json()
        current = weather["current"]
        code = int(current.get("weather_code", -1))

        return jsonify({
            "name": location.get("name", query),
            "region": location.get("admin1") or "",
            "country": location.get("country") or "",
            "latitude": latitude,
            "longitude": longitude,
            "temperature": current.get("temperature_2m"),
            "feels_like": current.get("apparent_temperature"),
            "humidity": current.get("relative_humidity_2m"),
            "wind_speed": current.get("wind_speed_10m"),
            "condition": WEATHER_CODES.get(code, "Weather conditions unavailable"),
            "timestamp": current.get("time"),
        })
    except requests.RequestException:
        return jsonify({"error": "Live weather is temporarily unavailable. Please try again shortly."}), 502
    except (KeyError, TypeError, ValueError):
        return jsonify({"error": "The weather service returned an unexpected response."}), 502


if __name__ == "__main__":
    app.run(debug=False)
