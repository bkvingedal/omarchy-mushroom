// Evaluates mushroom foraging suitability score (0 - 100) and multi-day outlook

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function round1(val) {
  return Math.round(val * 10) / 10;
}

function lastValidNumber(arr) {
  if (!Array.isArray(arr)) return null;
  for (var i = arr.length - 1; i >= 0; i--) {
    if (arr[i] !== null && arr[i] !== undefined) {
      var n = parseFloat(arr[i]);
      if (!isNaN(n)) return n;
    }
  }
  return null;
}

function findTodayIndex(daily, current) {
  if (!daily || !Array.isArray(daily.time) || daily.time.length === 0) return -1;
  if (current && typeof current.time === "string" && current.time.length >= 10) {
    var todayStr = current.time.slice(0, 10);
    for (var i = 0; i < daily.time.length; i++) {
      if (daily.time[i] === todayStr) return i;
    }
  }
  // Default when past_days=7 & forecast_days=5 (12 entries -> index 7)
  if (daily.time.length >= 8) return 7;
  return daily.time.length - 1;
}

// Lag-weighted precipitation over [dayIdx-7 .. dayIdx].
// Mycelium typically fruits 2-6 days after soaking rain.
function effectiveDailyRain(precipArr, dayIdx) {
  if (!Array.isArray(precipArr) || dayIdx < 0) return 0;
  var weights = [0.35, 0.70, 1.00, 1.15, 1.15, 1.00, 0.75, 0.45];
  var weighted = 0;
  for (var offset = 0; offset < weights.length; offset++) {
    var idx = dayIdx - offset;
    if (idx >= 0 && idx < precipArr.length) {
      var mm = parseFloat(precipArr[idx]);
      if (!isNaN(mm) && mm > 0) weighted += mm * weights[offset];
    }
  }
  return weighted;
}

function sumRange(arr, startIdx, endIdx) {
  if (!Array.isArray(arr)) return 0;
  var total = 0;
  var s = Math.max(0, startIdx);
  var e = Math.min(arr.length - 1, endIdx);
  for (var i = s; i <= e; i++) {
    var v = parseFloat(arr[i]);
    if (!isNaN(v)) total += v;
  }
  return total;
}

function minRange(arr, startIdx, endIdx) {
  if (!Array.isArray(arr)) return null;
  var minVal = null;
  var s = Math.max(0, startIdx);
  var e = Math.min(arr.length - 1, endIdx);
  for (var i = s; i <= e; i++) {
    if (arr[i] === null || arr[i] === undefined) continue;
    var v = parseFloat(arr[i]);
    if (!isNaN(v) && (minVal === null || v < minVal)) minVal = v;
  }
  return minVal;
}

function scoreEffectiveRain(effRain, soilMoisture) {
  var rainPts = 0;
  if (effRain >= 28) rainPts = 35;
  else if (effRain >= 18) rainPts = 30;
  else if (effRain >= 10) rainPts = 23;
  else if (effRain >= 5) rainPts = 15;
  else if (effRain >= 2) rainPts = 8;

  if (soilMoisture !== null && soilMoisture !== undefined && !isNaN(soilMoisture)) {
    var soilPts = 0;
    if (soilMoisture >= 0.30) soilPts = 10;
    else if (soilMoisture >= 0.22) soilPts = 7;
    else if (soilMoisture >= 0.16) soilPts = 4;
    return rainPts + soilPts;
  }
  // Scale to 0-45 when soil moisture is unavailable
  return Math.round((rainPts / 35) * 45);
}

function scoreTemperature(airTemp, soilTemp) {
  var airPts = 0;
  if (airTemp >= 10 && airTemp <= 18) airPts = 20;
  else if (airTemp >= 7 && airTemp <= 21) airPts = 14;
  else if (airTemp >= 4 && airTemp <= 24) airPts = 7;

  if (soilTemp !== null && soilTemp !== undefined && !isNaN(soilTemp)) {
    var soilPts = 0;
    if (soilTemp >= 9 && soilTemp <= 16) soilPts = 10;
    else if (soilTemp >= 6 && soilTemp <= 19) soilPts = 6;
    else if (soilTemp >= 4 && soilTemp <= 22) soilPts = 2;
    return airPts + soilPts;
  }
  // Scale to 0-30 when soil temperature is unavailable
  return Math.round((airPts / 20) * 30);
}

function scoreHumidityAndDew(rh, temp, dew) {
  var rhPts = 0;
  if (rh >= 80) rhPts = 18;
  else if (rh >= 70) rhPts = 13;
  else if (rh >= 60) rhPts = 7;

  var dewPts = 0;
  var spread = temp - dew;
  if (spread <= 2.0) dewPts = 7;
  else if (spread <= 4.0) dewPts = 4;
  else if (spread <= 6.0) dewPts = 2;

  return rhPts + dewPts;
}

function computeSeasonFactor(dateObj, latitude) {
  var month = dateObj.getMonth(); // 0=Jan .. 11=Dec
  if (latitude !== null && latitude !== undefined && latitude < 0) {
    month = (month + 6) % 12;
  }
  if (month >= 7 && month <= 9) return 1.0;       // Peak autumn (Aug-Oct NH / Feb-Apr SH)
  if (month === 6 || month === 10) return 0.75;   // Shoulder (Jul, Nov)
  if (month >= 3 && month <= 5) return 0.45;      // Spring (Apr-Jun)
  return 0.25;                                    // Winter (Dec-Mar)
}

function classifyScore(score) {
  if (score >= 65) return { levelKey: "prime", level: "Prime", label: "🍄 Prime", alert: true };
  if (score >= 45) return { levelKey: "good", level: "Good", label: "🍄 Good", alert: true };
  if (score >= 30) return { levelKey: "fair", level: "Fair", label: "🍄 Fair", alert: false };
  return { levelKey: "dry", level: "Dry", label: "🍄 Low", alert: false };
}

function parseDateSafe(dateStr, fallback) {
  if (typeof dateStr === "string" && /^\d{4}-\d{2}-\d{2}/.test(dateStr)) {
    var parts = dateStr.slice(0, 10).split("-");
    return new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
  }
  return fallback || new Date();
}

function evaluateConditions(data, options) {
  if (!data || !data.current || (!data.hourly && !data.daily)) {
    return {
      score: 0,
      levelKey: "unknown",
      level: "Unknown",
      label: "🍄 ?",
      alert: false,
      rain3d: 0,
      rain7d: 0,
      temp: 0,
      rh: 0,
      dew: 0,
      soilTemp: null,
      soilMoisture: null,
      recentMinTemp: null,
      frostStatus: "none",
      outlookKey: "dry",
      upcomingRain: 0,
      nextFrostDay: null,
      forecast: []
    };
  }

  var opts = options || {};
  var cur = data.current;
  var hourly = data.hourly;
  var daily = data.daily;

  var latitude = (opts.latitude !== undefined && opts.latitude !== null)
    ? parseFloat(opts.latitude)
    : (data.latitude !== undefined && data.latitude !== null ? parseFloat(data.latitude) : 58.85);

  var nowDate = opts.now instanceof Date
    ? opts.now
    : parseDateSafe(cur.time, new Date());

  var todayIdx = findTodayIndex(daily, cur);

  // Rainfall metrics
  var rain3d = 0;
  var rain7d = 0;
  var effRain = 0;

  if (daily && Array.isArray(daily.precipitation_sum) && todayIdx >= 0) {
    rain3d = round1(sumRange(daily.precipitation_sum, todayIdx - 2, todayIdx));
    rain7d = round1(sumRange(daily.precipitation_sum, todayIdx - 6, todayIdx));
    effRain = effectiveDailyRain(daily.precipitation_sum, todayIdx);
  } else if (hourly && Array.isArray(hourly.precipitation)) {
    rain3d = round1(sumRange(hourly.precipitation, 0, hourly.precipitation.length - 1));
    rain7d = rain3d;
    effRain = rain3d;
  }

  // Soil metrics (optional)
  var soilTemp = hourly ? lastValidNumber(hourly.soil_temperature_6cm) : null;
  var soilMoisture = hourly ? lastValidNumber(hourly.soil_moisture_3_to_9cm) : null;

  // Air temperature, humidity, dew point
  var curTemp = parseFloat(cur.temperature_2m);
  if (isNaN(curTemp)) curTemp = 0;
  var rh = parseFloat(cur.relative_humidity_2m);
  if (isNaN(rh)) rh = 0;
  var dew = (cur.dew_point_2m !== undefined && cur.dew_point_2m !== null && !isNaN(parseFloat(cur.dew_point_2m)))
    ? parseFloat(cur.dew_point_2m)
    : (curTemp - ((100 - rh) / 5));

  // Prefer daily mean temp for stability across time of day
  var scoringAirTemp = curTemp;
  if (daily && Array.isArray(daily.temperature_2m_min) && Array.isArray(daily.temperature_2m_max) && todayIdx >= 0) {
    var tMinToday = parseFloat(daily.temperature_2m_min[todayIdx]);
    var tMaxToday = parseFloat(daily.temperature_2m_max[todayIdx]);
    if (!isNaN(tMinToday) && !isNaN(tMaxToday)) {
      scoringAirTemp = (tMinToday + tMaxToday) / 2;
    }
  }

  // Recent frost-kill check over past 4 days
  var recentMinTemp = (daily && Array.isArray(daily.temperature_2m_min) && todayIdx >= 0)
    ? minRange(daily.temperature_2m_min, todayIdx - 3, todayIdx)
    : null;

  var frostStatus = "none";
  var frostFactor = 1.0;
  if (recentMinTemp !== null) {
    if (recentMinTemp <= -2.0) {
      frostStatus = "hard";
      frostFactor = 0.25;
    } else if (recentMinTemp <= 0.0) {
      frostStatus = "light";
      frostFactor = 0.65;
    }
  }
  if (soilTemp !== null && soilTemp < 3.5) {
    frostFactor = Math.min(frostFactor, 0.35);
    if (frostStatus === "none") frostStatus = "coldSoil";
  }

  var seasonFactor = computeSeasonFactor(nowDate, latitude);
  var rainScore = scoreEffectiveRain(effRain, soilMoisture);
  var tempScore = scoreTemperature(scoringAirTemp, soilTemp);
  var humScore = scoreHumidityAndDew(rh, curTemp, dew);

  var finalScore = clamp(Math.round((rainScore + tempScore + humScore) * seasonFactor * frostFactor), 0, 100);
  var cls = classifyScore(finalScore);

  // Build multi-day forecast (up to 4 future days)
  var forecast = [];
  var upcomingRain = 0;
  var nextFrostDay = null;

  if (daily && Array.isArray(daily.time) && todayIdx >= 0) {
    var maxDay = Math.min(daily.time.length - 1, todayIdx + 4);
    for (var d = todayIdx + 1; d <= maxDay; d++) {
      var fRain = Array.isArray(daily.precipitation_sum) ? (parseFloat(daily.precipitation_sum[d]) || 0) : 0;
      var fMin = Array.isArray(daily.temperature_2m_min) ? parseFloat(daily.temperature_2m_min[d]) : curTemp;
      var fMax = Array.isArray(daily.temperature_2m_max) ? parseFloat(daily.temperature_2m_max[d]) : curTemp;
      if (isNaN(fMin)) fMin = curTemp;
      if (isNaN(fMax)) fMax = curTemp;

      upcomingRain += fRain;

      var fDate = parseDateSafe(daily.time[d], nowDate);
      var fEffRain = effectiveDailyRain(daily.precipitation_sum, d);
      var fMeanTemp = (fMin + fMax) / 2;
      var fRecentMin = minRange(daily.temperature_2m_min, d - 3, d);
      var fFrostFactor = 1.0;
      if (fRecentMin !== null) {
        if (fRecentMin <= -2.0) fFrostFactor = 0.25;
        else if (fRecentMin <= 0.0) fFrostFactor = 0.65;
      }

      // Estimate soil temp drift slightly toward forecast air mean
      var fSoilTemp = soilTemp !== null ? (soilTemp * 0.6 + fMeanTemp * 0.4) : null;
      if (fSoilTemp !== null && fSoilTemp < 3.5) {
        fFrostFactor = Math.min(fFrostFactor, 0.35);
      }

      var fRainScore = scoreEffectiveRain(fEffRain, soilMoisture);
      var fTempScore = scoreTemperature(fMeanTemp, fSoilTemp);
      var fHumScore = fRain >= 2 ? 19 : (fEffRain >= 10 ? 15 : 10);
      var fSeason = computeSeasonFactor(fDate, latitude);
      var fScore = clamp(Math.round((fRainScore + fTempScore + fHumScore) * fSeason * fFrostFactor), 0, 100);
      var fCls = classifyScore(fScore);
      var hasFrost = fMin <= 0.0;

      if (hasFrost && nextFrostDay === null) {
        nextFrostDay = daily.time[d];
      }

      forecast.push({
        date: daily.time[d],
        rain: round1(fRain),
        tmin: Math.round(fMin),
        tmax: Math.round(fMax),
        score: fScore,
        levelKey: fCls.levelKey,
        frost: hasFrost
      });
    }
  }
  upcomingRain = round1(upcomingRain);

  // Choose outlook/advice key
  var outlookKey = "dry";
  if (cls.alert && nextFrostDay !== null) {
    outlookKey = "frostWarning";
  } else if (frostStatus === "hard" || frostStatus === "coldSoil") {
    outlookKey = "hardFrost";
  } else if (cls.alert) {
    outlookKey = "prime";
  } else if (upcomingRain >= 15 && frostStatus === "none" && (soilTemp === null || soilTemp >= 5)) {
    outlookKey = "flushAhead";
  } else if (finalScore >= 30) {
    outlookKey = "fair";
  }

  return {
    score: finalScore,
    levelKey: cls.levelKey,
    level: cls.level,
    label: cls.label,
    alert: cls.alert,
    rain3d: rain3d,
    rain7d: rain7d,
    temp: Math.round(curTemp),
    rh: Math.round(rh),
    dew: Math.round(dew),
    soilTemp: soilTemp !== null ? round1(soilTemp) : null,
    soilMoisture: soilMoisture !== null ? Math.round(soilMoisture * 100) : null,
    recentMinTemp: recentMinTemp !== null ? round1(recentMinTemp) : null,
    frostStatus: frostStatus,
    outlookKey: outlookKey,
    upcomingRain: upcomingRain,
    nextFrostDay: nextFrostDay,
    forecast: forecast
  };
}

if (typeof module !== "undefined") {
  module.exports = {
    evaluateConditions: evaluateConditions
  };
}
