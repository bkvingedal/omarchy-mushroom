// Evaluates mushroom foraging suitability score (0 - 100) across seasonal guilds:
// - autumn:     Chanterelles, Porcini, Boletes (warm soil, frost-sensitive)
// - lateAutumn: Funnel Chanterelles (Traktkantarell), Hedgehog (cool damp woods, light-frost tolerant)
// - winter:     Velvet Shank (Vintersopp), Winter Oyster, Wood Ear (deadwood, freeze-thaw triggered)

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
  if (daily.time.length >= 8) return 7;
  return daily.time.length - 1;
}

// Lag-weighted precipitation over [dayIdx-7 .. dayIdx].
// Soil mycelium typically fruits 2-6 days after soaking rain.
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

function effectiveMonth(dateObj, latitude) {
  var month = dateObj.getMonth(); // 0=Jan .. 11=Dec
  if (latitude !== null && latitude !== undefined && latitude < 0) {
    month = (month + 6) % 12;
  }
  return month;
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
  return Math.round((rainPts / 35) * 45);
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

// --- Guild 1: Autumn (Chanterelles, Porcini, Boletes) ---
function scoreAutumnGuild(p) {
  var season = 0.20;
  if (p.month >= 7 && p.month <= 9) season = 1.0;        // Aug-Oct
  else if (p.month === 6 || p.month === 10) season = 0.75; // Jul, Nov
  else if (p.month >= 3 && p.month <= 5) season = 0.45;  // Spring

  var airPts = 0;
  if (p.meanTemp >= 10 && p.meanTemp <= 18) airPts = 20;
  else if (p.meanTemp >= 7 && p.meanTemp <= 21) airPts = 14;
  else if (p.meanTemp >= 4 && p.meanTemp <= 24) airPts = 7;

  var tempScore = 0;
  if (p.soilTemp !== null && !isNaN(p.soilTemp)) {
    var soilPts = 0;
    if (p.soilTemp >= 9 && p.soilTemp <= 16) soilPts = 10;
    else if (p.soilTemp >= 6 && p.soilTemp <= 19) soilPts = 6;
    else if (p.soilTemp >= 4 && p.soilTemp <= 22) soilPts = 2;
    tempScore = airPts + soilPts;
  } else {
    tempScore = Math.round((airPts / 20) * 30);
  }

  var frostFactor = 1.0;
  if (p.recentMinTemp !== null) {
    if (p.recentMinTemp <= -2.0) frostFactor = 0.20;
    else if (p.recentMinTemp <= 0.0) frostFactor = 0.60;
  }
  if (p.soilTemp !== null && p.soilTemp < 3.5) {
    frostFactor = Math.min(frostFactor, 0.30);
  }

  return clamp(Math.round((p.rainScore + tempScore + p.humScore) * season * frostFactor), 0, 100);
}

// --- Guild 2: Late Autumn (Funnel Chanterelles / Traktkantarell, Hedgehog) ---
function scoreLateAutumnGuild(p) {
  var season = 0.15;
  if (p.month >= 8 && p.month <= 10) season = 1.0;       // Sep-Nov
  else if (p.month === 11) season = 0.85;                // Dec
  else if (p.month === 7 || p.month === 0) season = 0.50; // Aug, mild Jan

  var airPts = 0;
  if (p.meanTemp >= 4 && p.meanTemp <= 11) airPts = 20;
  else if (p.meanTemp >= 2 && p.meanTemp <= 14) airPts = 14;
  else if (p.meanTemp >= 0.5 && p.meanTemp <= 17) airPts = 7;

  var tempScore = 0;
  if (p.soilTemp !== null && !isNaN(p.soilTemp)) {
    var soilPts = 0;
    if (p.soilTemp >= 4 && p.soilTemp <= 11) soilPts = 10;
    else if (p.soilTemp >= 2 && p.soilTemp <= 14) soilPts = 6;
    else if (p.soilTemp >= 1 && p.soilTemp <= 17) soilPts = 2;
    tempScore = airPts + soilPts;
  } else {
    tempScore = Math.round((airPts / 20) * 30);
  }

  // Tolerates light frost; only suppressed by hard freeze or sub-zero day
  var frostFactor = 1.0;
  if (p.tmax <= 0.0) {
    frostFactor = 0.25;
  } else if (p.recentMinTemp !== null) {
    if (p.recentMinTemp <= -6.0) frostFactor = 0.40;
    else if (p.recentMinTemp <= -3.0) frostFactor = 0.70;
  }
  if (p.soilTemp !== null && p.soilTemp < 1.5) {
    frostFactor = Math.min(frostFactor, 0.45);
  }

  return clamp(Math.round((p.rainScore + tempScore + p.humScore) * season * frostFactor), 0, 100);
}

// --- Guild 3: Winter (Velvet Shank / Vintersopp, Winter Oyster, Wood Ear) ---
// Wood-inhabiting fungi: do not rely on warm soil; triggered by cold shock / frost followed by a damp thaw.
function scoreWinterGuild(p) {
  var season = 0.10;
  if (p.month === 10 || p.month === 11 || p.month === 0 || p.month === 1) season = 1.0; // Nov-Feb
  else if (p.month === 9 || p.month === 2) season = 0.75; // Oct, Mar
  else if (p.month === 3) season = 0.40;                  // Apr

  // Must be thawing / above freezing during the day to actively fruit
  if (p.tmax <= 0.5) {
    return clamp(Math.round(12 * season), 0, 100);
  }

  var tempPts = 0;
  if (p.meanTemp >= 1.5 && p.meanTemp <= 8.5) tempPts = 28;
  else if (p.meanTemp >= 0.0 && p.meanTemp <= 11.5) tempPts = 20;
  else if (p.meanTemp > 11.5 && p.meanTemp <= 14.5) tempPts = 10;

  // Wood retains moisture from recent rain + ambient humidity
  var woodRainPts = 0;
  var rainRef = Math.max(p.rain7d, p.effRain);
  if (rainRef >= 20) woodRainPts = 32;
  else if (rainRef >= 10) woodRainPts = 26;
  else if (rainRef >= 4) woodRainPts = 18;
  else if (rainRef >= 1) woodRainPts = 10;
  else if (p.soilMoisture !== null && p.soilMoisture >= 0.30) woodRainPts = 14;

  // Cold-shock / freeze-thaw trigger bonus (up to +15 pts)
  var coldTriggerPts = 0;
  if (p.recentMinTemp !== null && p.recentMinTemp <= 0.5 && p.tmax >= 2.0) {
    coldTriggerPts = 15;
  } else if (p.recentMinTemp !== null && p.recentMinTemp <= 3.0) {
    coldTriggerPts = 8;
  }

  return clamp(Math.round((woodRainPts + tempPts + p.humScore + coldTriggerPts) * season), 0, 100);
}

function evaluateGuildsForDay(p) {
  var autumn = scoreAutumnGuild(p);
  var lateAutumn = scoreLateAutumnGuild(p);
  var winter = scoreWinterGuild(p);

  var guilds = {
    autumn: autumn,
    lateAutumn: lateAutumn,
    winter: winter
  };

  var ordered = ["autumn", "lateAutumn", "winter"].sort(function(a, b) {
    return guilds[b] - guilds[a];
  });

  var activeGuild = ordered[0];
  var bestScore = guilds[activeGuild];

  // Collect all good/prime guilds (>= 45); if none, fall back to fair (>= 30), else top guild
  var favorableGuilds = ordered.filter(function(k) { return guilds[k] >= 45; });
  if (favorableGuilds.length === 0) {
    favorableGuilds = ordered.filter(function(k) { return guilds[k] >= 30; });
  }
  if (favorableGuilds.length === 0) {
    favorableGuilds = [activeGuild];
  }

  return {
    score: bestScore,
    activeGuild: activeGuild,
    favorableGuilds: favorableGuilds,
    orderedGuilds: ordered,
    guilds: guilds
  };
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
      activeGuild: "autumn",
      favorableGuilds: ["autumn"],
      orderedGuilds: ["autumn", "lateAutumn", "winter"],
      guilds: { autumn: 0, lateAutumn: 0, winter: 0 },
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

  var soilTemp = hourly ? lastValidNumber(hourly.soil_temperature_6cm) : null;
  var soilMoisture = hourly ? lastValidNumber(hourly.soil_moisture_3_to_9cm) : null;

  var curTemp = parseFloat(cur.temperature_2m);
  if (isNaN(curTemp)) curTemp = 0;
  var rh = parseFloat(cur.relative_humidity_2m);
  if (isNaN(rh)) rh = 0;
  var dew = (cur.dew_point_2m !== undefined && cur.dew_point_2m !== null && !isNaN(parseFloat(cur.dew_point_2m)))
    ? parseFloat(cur.dew_point_2m)
    : (curTemp - ((100 - rh) / 5));

  var scoringAirTemp = curTemp;
  var todayMax = curTemp;
  if (daily && Array.isArray(daily.temperature_2m_min) && Array.isArray(daily.temperature_2m_max) && todayIdx >= 0) {
    var tMinToday = parseFloat(daily.temperature_2m_min[todayIdx]);
    var tMaxToday = parseFloat(daily.temperature_2m_max[todayIdx]);
    if (!isNaN(tMinToday) && !isNaN(tMaxToday)) {
      scoringAirTemp = (tMinToday + tMaxToday) / 2;
      todayMax = tMaxToday;
    }
  }

  var recentMinTemp = (daily && Array.isArray(daily.temperature_2m_min) && todayIdx >= 0)
    ? minRange(daily.temperature_2m_min, todayIdx - 4, todayIdx)
    : null;

  var frostStatus = "none";
  if (recentMinTemp !== null) {
    if (recentMinTemp <= -2.0) frostStatus = "hard";
    else if (recentMinTemp <= 0.0) frostStatus = "light";
  }
  if (frostStatus === "none" && soilTemp !== null && soilTemp < 3.5) {
    frostStatus = "coldSoil";
  }

  var rainScore = scoreEffectiveRain(effRain, soilMoisture);
  var humScore = scoreHumidityAndDew(rh, curTemp, dew);

  var todayEval = evaluateGuildsForDay({
    month: effectiveMonth(nowDate, latitude),
    meanTemp: scoringAirTemp,
    tmax: todayMax,
    soilTemp: soilTemp,
    soilMoisture: soilMoisture,
    recentMinTemp: recentMinTemp,
    rain7d: rain7d,
    effRain: effRain,
    rainScore: rainScore,
    humScore: humScore
  });

  var finalScore = todayEval.score;
  var activeGuild = todayEval.activeGuild;
  var cls = classifyScore(finalScore);

  // Build 4-day forecast across all guilds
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
      var fRain7d = sumRange(daily.precipitation_sum, d - 6, d);
      var fMeanTemp = (fMin + fMax) / 2;
      var fRecentMin = minRange(daily.temperature_2m_min, d - 4, d);
      var fSoilTemp = soilTemp !== null ? (soilTemp * 0.6 + fMeanTemp * 0.4) : null;

      var fRainScore = scoreEffectiveRain(fEffRain, soilMoisture);
      var fHumScore = fRain >= 2 ? 19 : (fEffRain >= 10 ? 15 : 10);

      var fEval = evaluateGuildsForDay({
        month: effectiveMonth(fDate, latitude),
        meanTemp: fMeanTemp,
        tmax: fMax,
        soilTemp: fSoilTemp,
        soilMoisture: soilMoisture,
        recentMinTemp: fRecentMin,
        rain7d: fRain7d,
        effRain: fEffRain,
        rainScore: fRainScore,
        humScore: fHumScore
      });

      var fCls = classifyScore(fEval.score);
      var hasFrost = fMin <= 0.0;
      if (hasFrost && nextFrostDay === null) nextFrostDay = daily.time[d];

      forecast.push({
        date: daily.time[d],
        rain: round1(fRain),
        tmin: Math.round(fMin),
        tmax: Math.round(fMax),
        score: fEval.score,
        levelKey: fCls.levelKey,
        activeGuild: fEval.activeGuild,
        frost: hasFrost
      });
    }
  }
  upcomingRain = round1(upcomingRain);

  // Guild-aware outlook key
  var outlookKey = "dry";
  if (cls.alert && activeGuild === "autumn" && nextFrostDay !== null) {
    outlookKey = "frostWarning";
  } else if (cls.alert && activeGuild === "winter") {
    outlookKey = "winterThaw";
  } else if (cls.alert && activeGuild === "lateAutumn") {
    outlookKey = "lateAutumnPrime";
  } else if (cls.alert) {
    outlookKey = "prime";
  } else if (todayMax <= 0.5) {
    outlookKey = "hardFrost";
  } else if (upcomingRain >= 15 && todayMax >= 2.0) {
    outlookKey = "flushAhead";
  } else if (finalScore >= 30) {
    outlookKey = "fair";
  } else if (frostStatus === "hard" || frostStatus === "coldSoil") {
    outlookKey = "hardFrost";
  }

  return {
    score: finalScore,
    levelKey: cls.levelKey,
    level: cls.level,
    label: cls.label,
    alert: cls.alert,
    activeGuild: activeGuild,
    favorableGuilds: todayEval.favorableGuilds,
    orderedGuilds: todayEval.orderedGuilds,
    guilds: todayEval.guilds,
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
