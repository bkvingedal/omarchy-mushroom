import QtQuick
import Quickshell
import Quickshell.Io
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "MushroomModel.js" as MushroomModel

BarWidget {
  id: root
  moduleName: "bk.mushroom"

  property var mushroomData: null
  property bool showAlways: false
  property bool reactiveTheme: true
  property string locationName: "Sandnes"
  property real latitude: 58.85244
  property real longitude: 5.73521

  readonly property bool isFavorable: mushroomData && (mushroomData.score >= 30 || mushroomData.alert)
  visible: showAlways || isFavorable
  implicitWidth: button.implicitWidth
  implicitHeight: button.implicitHeight

  Commons.Translations {
    id: strings
    directory: Qt.resolvedUrl("i18n")
  }

  function sanitizeText(value, maxLen) {
    return String(value || "")
      .replace(/[\r\n\t]+/g, " ")
      .replace(/[<>]/g, "")
      .trim()
      .slice(0, maxLen || 64)
  }

  function localizedLevel(data) {
    var key = data && data.levelKey ? data.levelKey : "unknown"
    return strings.t("level." + key)
  }

  function localizedLabel(data) {
    var key = data && data.levelKey ? data.levelKey : "unknown"
    return strings.t("label." + key)
  }

  function refresh() {
    if (!fetchProc.running) {
      fetchProc.command = [
        "curl", "-fsS", "--max-time", "6", "--max-filesize", "131072",
        "https://api.open-meteo.com/v1/forecast?latitude=" + encodeURIComponent(String(root.latitude))
          + "&longitude=" + encodeURIComponent(String(root.longitude))
          + "&current=temperature_2m,relative_humidity_2m,dew_point_2m,precipitation"
          + "&hourly=precipitation&past_hours=72&forecast_hours=0"
          + "&timezone=auto"
      ]
      fetchProc.running = true
    }
  }

  function syncThemeWithConditions() {
    if (!root.reactiveTheme || !root.mushroomData) return

    var currentTheme = (themeFile.text() || "").trim().toLowerCase()
    // Only react if the user is currently using a mushroom theme variant
    if (currentTheme.indexOf("mushroom") !== 0) {
      return
    }

    var targetTheme = "mushroom-fair"
    if (root.mushroomData.score >= 45 || root.mushroomData.alert) {
      targetTheme = "mushroom-prime"
    } else if (root.mushroomData.score < 30) {
      targetTheme = "mushroom-dry"
    } else {
      targetTheme = "mushroom-fair"
    }

    if (currentTheme !== targetTheme && !themeSwitchProc.running) {
      console.log("bk.mushroom: Condition changed to " + root.mushroomData.level + " (" + root.mushroomData.score + "/100). Switching theme: " + currentTheme + " -> " + targetTheme)
      themeSwitchProc.command = ["omarchy-theme-set", targetTheme]
      themeSwitchProc.running = true
    }
  }

  function updateLocationFromJson(raw) {
    try {
      if (!raw) return
      var obj = JSON.parse(raw)
      var cleanName = sanitizeText(obj.name, 64)
      if (cleanName) root.locationName = cleanName
      var lat = parseFloat(obj.latitude)
      var lon = parseFloat(obj.longitude)
      if (!isNaN(lat) && lat >= -90 && lat <= 90) root.latitude = lat
      if (!isNaN(lon) && lon >= -180 && lon <= 180) root.longitude = lon
    } catch (e) {
      // Keep defaults
    }
  }

  function sendAlertNotification() {
    if (notifyProc.running) return

    if (!mushroomData) {
      notifyProc.command = [
        "omarchy-notification-send", "-g", "🍄",
        strings.t("notify.loadingTitle"),
        strings.t("notify.loadingBody")
      ]
      notifyProc.running = true
      return
    }

    var headline = strings.t("notify.headline")
      .arg(localizedLevel(mushroomData))
      .arg(Commons.I18n.formatNumber(mushroomData.score))

    var advice = mushroomData.alert
      ? strings.t("notify.advice.prime")
      : (mushroomData.score >= 30 ? strings.t("notify.advice.fair") : strings.t("notify.advice.dry"))

    var desc = strings.t("notify.body")
      .arg(sanitizeText(root.locationName, 64))
      .arg(Commons.I18n.formatNumber(mushroomData.rain3d, 1))
      .arg(Commons.I18n.formatNumber(mushroomData.temp))
      .arg(Commons.I18n.formatNumber(mushroomData.rh))
      .arg(Commons.I18n.formatNumber(mushroomData.dew))
      .arg(advice)

    notifyProc.command = ["omarchy-notification-send", "-g", "🍄", headline, desc]
    notifyProc.running = true
  }

  IpcHandler {
    target: "bk.mushroom"

    function refresh(): void {
      root.refresh()
    }

    function notify(): void {
      root.sendAlertNotification()
    }

    function syncTheme(): void {
      root.syncThemeWithConditions()
    }
  }

  property FileView themeFile: FileView {
    path: Quickshell.env("HOME") + "/.local/state/omarchy/current/theme.name"
    watchChanges: true
    printErrors: false
    onFileChanged: reload()
    onLoaded: {
      if (root.mushroomData) {
        root.syncThemeWithConditions()
      }
    }
  }

  property FileView locationFile: FileView {
    path: Quickshell.env("HOME") + "/.local/state/omarchy/settings/weather.json"
    watchChanges: true
    printErrors: false
    onFileChanged: reload()
    onLoaded: {
      root.updateLocationFromJson(text())
      root.refresh()
    }
    onLoadFailed: {
      root.refresh()
    }
  }

  Process {
    id: fetchProc
    stdout: StdioCollector {
      waitForEnd: true
      onStreamFinished: {
        var raw = String(text || "").trim()
        if (!raw) return
        try {
          var parsed = JSON.parse(raw)
          root.mushroomData = MushroomModel.evaluateConditions(parsed)
          console.log("bk.mushroom updated: score=" + root.mushroomData.score + " level=" + root.mushroomData.level)
          root.syncThemeWithConditions()
        } catch (e) {
          // Keep previous data
        }
      }
    }
  }

  Process {
    id: themeSwitchProc
    onExited: function(exitCode, exitStatus) {
      if (themeFile) themeFile.reload()
    }
  }

  Process {
    id: notifyProc
  }

  // Auto-refresh every 30 minutes (initial fetch is driven by locationFile)
  Timer {
    interval: 1800000
    running: true
    repeat: true
    onTriggered: root.refresh()
  }

  WidgetButton {
    id: button
    anchors.fill: parent
    bar: root.bar
    text: root.mushroomData ? root.localizedLabel(root.mushroomData) : "🍄"
    active: root.mushroomData ? root.mushroomData.alert : false
    horizontalMargin: 8.75
    verticalPadding: 8.75
    tooltipText: root.mushroomData
      ? (strings.t("tooltip.summary")
           .arg(root.localizedLevel(root.mushroomData))
           .arg(Commons.I18n.formatNumber(root.mushroomData.score))
           .arg(Commons.I18n.formatNumber(root.mushroomData.rain3d, 1))
           .arg(Commons.I18n.formatNumber(root.mushroomData.rh))
           .arg(Commons.I18n.formatNumber(root.mushroomData.temp))
         + "\n"
         + (root.reactiveTheme ? strings.t("tooltip.reactive") + "\n" : "")
         + strings.t("tooltip.actions"))
      : strings.t("tooltip.loading")

    onPressed: function(b) {
      if (!root.bar) return
      if (b === Qt.RightButton) {
        root.refresh()
      } else {
        root.sendAlertNotification()
      }
    }
  }
}
