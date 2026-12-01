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
  property bool popupOpen: false
  property string locationName: "Sandnes"
  property real latitude: 58.85244
  property real longitude: 5.73521

  readonly property bool isFavorable: mushroomData && (mushroomData.score >= 30 || mushroomData.alert)
  visible: showAlways || isFavorable
  implicitWidth: button.implicitWidth
  implicitHeight: button.implicitHeight

  function close() {
    popupOpen = false
  }

  Commons.Translations {
    id: strings
    directory: Qt.resolvedUrl("i18n")
  }

  component PlainText: Text {
    textFormat: Text.PlainText
    font.family: Style.font.family
    color: Commons.Color.popups.text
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

  function localizedGuild(guildKey) {
    var key = guildKey || "autumn"
    return strings.t("guild." + key)
  }

  function localizedGuildSpecies(guildKey) {
    var key = guildKey || "autumn"
    return strings.t("guild.species." + key)
  }

  function localizedFavorableGuilds(data) {
    if (!data) return ""
    var list = (data.favorableGuilds && data.favorableGuilds.length > 0)
      ? data.favorableGuilds
      : [data.activeGuild || "autumn"]
    var names = []
    for (var i = 0; i < list.length; i++) {
      names.push(localizedGuild(list[i]))
    }
    return names.join(" · ")
  }

  function localizedFavorableSpecies(data) {
    if (!data) return ""
    var list = (data.favorableGuilds && data.favorableGuilds.length > 0)
      ? data.favorableGuilds
      : [data.activeGuild || "autumn"]
    var parts = []
    for (var i = 0; i < list.length; i++) {
      parts.push(localizedGuild(list[i]) + ": " + localizedGuildSpecies(list[i]))
    }
    return parts.join("\n")
  }

  function localizedOutlook(data) {
    if (!data) return ""
    var key = data.outlookKey || "dry"
    if (key === "flushAhead") {
      return strings.t("outlook.flushAhead").arg(Commons.I18n.formatNumber(data.upcomingRain, 1))
    }
    return strings.t("outlook." + key)
  }

  function formatDayShort(isoDate) {
    if (!isoDate || isoDate.length < 10) return ""
    var parts = isoDate.slice(0, 10).split("-")
    var d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10))
    return Qt.locale(Commons.I18n.formatLocale).toString(d, "ddd")
  }

  function levelAccent(levelKey) {
    if (levelKey === "prime" || levelKey === "good") return Commons.Color.accent
    if (levelKey === "fair") return Commons.Color.popups.text
    return Qt.alpha(Commons.Color.popups.text, 0.6)
  }

  function scoreAccent(score) {
    if (score >= 45) return Commons.Color.accent
    if (score >= 30) return Commons.Color.popups.text
    return Qt.alpha(Commons.Color.popups.text, 0.55)
  }

  function refresh() {
    if (!fetchProc.running) {
      fetchProc.command = [
        "curl", "-fsS", "--max-time", "8", "--max-filesize", "262144",
        "https://api.open-meteo.com/v1/forecast?latitude=" + encodeURIComponent(String(root.latitude))
          + "&longitude=" + encodeURIComponent(String(root.longitude))
          + "&current=temperature_2m,relative_humidity_2m,dew_point_2m,precipitation"
          + "&hourly=soil_temperature_6cm,soil_moisture_3_to_9cm"
          + "&daily=precipitation_sum,temperature_2m_min,temperature_2m_max"
          + "&past_days=7&forecast_days=5&timezone=auto"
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

    var soilLine = (mushroomData.soilTemp !== null && mushroomData.soilMoisture !== null)
      ? (strings.t("notify.soilLine")
           .arg(Commons.I18n.formatNumber(mushroomData.soilTemp, 1))
           .arg(Commons.I18n.formatNumber(mushroomData.soilMoisture)) + "\n")
      : ""

    var desc = strings.t("notify.body")
      .arg(sanitizeText(root.locationName, 64))
      .arg(localizedFavorableGuilds(mushroomData))
      .arg(Commons.I18n.formatNumber(mushroomData.rain7d, 1))
      .arg(Commons.I18n.formatNumber(mushroomData.rain3d, 1))
      .arg(Commons.I18n.formatNumber(mushroomData.temp))
      .arg(Commons.I18n.formatNumber(mushroomData.rh))
      .arg(Commons.I18n.formatNumber(mushroomData.dew))
      .arg(soilLine + localizedFavorableSpecies(mushroomData) + "\n" + localizedOutlook(mushroomData))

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
          root.mushroomData = MushroomModel.evaluateConditions(parsed, { latitude: root.latitude })
          console.log("bk.mushroom updated: score=" + root.mushroomData.score + " guild=" + root.mushroomData.activeGuild + " level=" + root.mushroomData.level + " outlook=" + root.mushroomData.outlookKey)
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
           .arg(root.localizedFavorableGuilds(root.mushroomData))
           .arg(Commons.I18n.formatNumber(root.mushroomData.rain7d, 1))
           .arg(Commons.I18n.formatNumber(root.mushroomData.rh))
           .arg(Commons.I18n.formatNumber(root.mushroomData.temp))
         + "\n"
         + root.localizedFavorableSpecies(root.mushroomData) + "\n"
         + root.localizedOutlook(root.mushroomData) + "\n"
         + (root.reactiveTheme ? strings.t("tooltip.reactive") + "\n" : "")
         + strings.t("tooltip.actions"))
      : strings.t("tooltip.loading")

    onPressed: function(b) {
      if (!root.bar) return
      if (b === Qt.RightButton) {
        root.refresh()
      } else {
        root.popupOpen = !root.popupOpen
      }
    }
  }

  PopupCard {
    id: popup
    anchorItem: root
    bar: root.bar
    owner: root
    open: root.popupOpen
    contentWidth: popup.fittedContentWidth(Style.space(330))
    contentHeight: popup.fittedContentHeight(column.implicitHeight)

    Column {
      id: column
      width: parent.width
      spacing: Style.space(10)

      // Header
      Row {
        width: parent.width
        spacing: Style.space(8)

        Column {
          width: parent.width - badgeText.implicitWidth - Style.space(8)
          spacing: Style.space(2)

          PlainText {
            text: strings.t("popup.title")
            font.pixelSize: Style.font.subtitle
            font.bold: true
            elide: Text.ElideRight
            width: parent.width
          }

          PlainText {
            text: root.mushroomData
              ? strings.t("popup.activeGuild")
                  .arg(root.sanitizeText(root.locationName, 64))
                  .arg(root.localizedFavorableGuilds(root.mushroomData))
              : root.sanitizeText(root.locationName, 64)
            font.pixelSize: Style.font.caption
            color: Qt.alpha(Commons.Color.popups.text, 0.7)
            elide: Text.ElideRight
            width: parent.width
          }
        }

        PlainText {
          id: badgeText
          anchors.verticalCenter: parent.verticalCenter
          text: root.mushroomData
            ? strings.t("popup.score")
                .arg(root.localizedLevel(root.mushroomData))
                .arg(Commons.I18n.formatNumber(root.mushroomData.score))
            : "…"
          font.pixelSize: Style.font.bodySmall
          font.bold: true
          color: root.mushroomData ? root.levelAccent(root.mushroomData.levelKey) : Commons.Color.popups.text
        }
      }

      // Outlook banner
      PlainText {
        width: parent.width
        visible: root.mushroomData !== null
        text: root.localizedOutlook(root.mushroomData)
        font.pixelSize: Style.font.bodySmall
        wrapMode: Text.WordWrap
        color: root.mushroomData && root.mushroomData.alert ? Commons.Color.accent : Commons.Color.popups.text
      }

      // Foraging types (all seasonal guilds, sorted by score; favorable guilds show their species)
      Column {
        width: parent.width
        visible: root.mushroomData && root.mushroomData.guilds !== undefined
        spacing: Style.space(6)

        Rectangle {
          width: parent.width
          height: 1
          color: Qt.alpha(Commons.Color.popups.border, 0.35)
        }

        PlainText {
          text: strings.t("popup.guildsTitle")
          font.pixelSize: Style.font.caption
          font.bold: true
          color: Qt.alpha(Commons.Color.popups.text, 0.75)
        }

        Repeater {
          model: root.mushroomData && root.mushroomData.orderedGuilds
            ? root.mushroomData.orderedGuilds
            : ["autumn", "lateAutumn", "winter"]

          delegate: Column {
            required property string modelData
            readonly property int guildScore: root.mushroomData && root.mushroomData.guilds
              ? root.mushroomData.guilds[modelData]
              : 0
            readonly property bool isGood: guildScore >= 45
            readonly property bool showSpecies: guildScore >= 30 || (root.mushroomData && root.mushroomData.activeGuild === modelData)

            width: column.width
            spacing: Style.space(1)

            Row {
              width: parent.width
              spacing: Style.space(6)

              PlainText {
                width: parent.width - guildScoreText.implicitWidth - Style.space(6)
                text: root.localizedGuild(modelData)
                font.pixelSize: Style.font.caption
                font.bold: isGood
                elide: Text.ElideRight
                color: isGood
                  ? Commons.Color.accent
                  : (guildScore >= 30 ? Commons.Color.popups.text : Qt.alpha(Commons.Color.popups.text, 0.55))
              }

              PlainText {
                id: guildScoreText
                text: strings.t("popup.guildScore").arg(Commons.I18n.formatNumber(guildScore))
                font.pixelSize: Style.font.caption
                font.bold: isGood
                color: root.scoreAccent(guildScore)
              }
            }

            PlainText {
              width: parent.width
              visible: showSpecies
              text: root.localizedGuildSpecies(modelData)
              font.pixelSize: Style.font.caption
              color: isGood ? Qt.alpha(Commons.Color.popups.text, 0.85) : Qt.alpha(Commons.Color.popups.text, 0.65)
              wrapMode: Text.WordWrap
            }
          }
        }
      }

      // Metrics grid
      Column {
        width: parent.width
        visible: root.mushroomData !== null
        spacing: Style.space(4)

        Rectangle {
          width: parent.width
          height: 1
          color: Qt.alpha(Commons.Color.popups.border, 0.35)
        }

        Row {
          width: parent.width
          PlainText {
            width: parent.width * 0.48
            text: strings.t("popup.metric.rain")
            font.pixelSize: Style.font.caption
            color: Qt.alpha(Commons.Color.popups.text, 0.7)
          }
          PlainText {
            width: parent.width * 0.52
            horizontalAlignment: Text.AlignRight
            text: root.mushroomData
              ? strings.t("popup.metric.rainVal")
                  .arg(Commons.I18n.formatNumber(root.mushroomData.rain7d, 1))
                  .arg(Commons.I18n.formatNumber(root.mushroomData.rain3d, 1))
              : ""
            font.pixelSize: Style.font.caption
          }
        }

        Row {
          width: parent.width
          PlainText {
            width: parent.width * 0.48
            text: strings.t("popup.metric.air")
            font.pixelSize: Style.font.caption
            color: Qt.alpha(Commons.Color.popups.text, 0.7)
          }
          PlainText {
            width: parent.width * 0.52
            horizontalAlignment: Text.AlignRight
            text: root.mushroomData
              ? strings.t("popup.metric.airVal")
                  .arg(Commons.I18n.formatNumber(root.mushroomData.temp))
                  .arg(Commons.I18n.formatNumber(root.mushroomData.rh))
                  .arg(Commons.I18n.formatNumber(root.mushroomData.dew))
              : ""
            font.pixelSize: Style.font.caption
          }
        }

        Row {
          width: parent.width
          visible: root.mushroomData && root.mushroomData.soilTemp !== null && root.mushroomData.soilMoisture !== null
          PlainText {
            width: parent.width * 0.48
            text: strings.t("popup.metric.soil")
            font.pixelSize: Style.font.caption
            color: Qt.alpha(Commons.Color.popups.text, 0.7)
          }
          PlainText {
            width: parent.width * 0.52
            horizontalAlignment: Text.AlignRight
            text: root.mushroomData && root.mushroomData.soilTemp !== null && root.mushroomData.soilMoisture !== null
              ? strings.t("popup.metric.soilVal")
                  .arg(Commons.I18n.formatNumber(root.mushroomData.soilTemp, 1))
                  .arg(Commons.I18n.formatNumber(root.mushroomData.soilMoisture))
              : ""
            font.pixelSize: Style.font.caption
          }
        }

        Row {
          width: parent.width
          visible: root.mushroomData && root.mushroomData.recentMinTemp !== null
          PlainText {
            width: parent.width * 0.48
            text: strings.t("popup.metric.frost")
            font.pixelSize: Style.font.caption
            color: Qt.alpha(Commons.Color.popups.text, 0.7)
          }
          PlainText {
            width: parent.width * 0.52
            horizontalAlignment: Text.AlignRight
            text: root.mushroomData && root.mushroomData.recentMinTemp !== null
              ? strings.t("popup.metric.frostVal").arg(Commons.I18n.formatNumber(root.mushroomData.recentMinTemp, 1))
              : ""
            font.pixelSize: Style.font.caption
            color: root.mushroomData && root.mushroomData.recentMinTemp <= 0 ? Commons.Color.urgent : Commons.Color.popups.text
          }
        }
      }

      // 4-Day Forecast
      Column {
        width: parent.width
        visible: root.mushroomData && root.mushroomData.forecast && root.mushroomData.forecast.length > 0
        spacing: Style.space(6)

        Rectangle {
          width: parent.width
          height: 1
          color: Qt.alpha(Commons.Color.popups.border, 0.35)
        }

        PlainText {
          text: strings.t("popup.forecastTitle")
          font.pixelSize: Style.font.caption
          font.bold: true
          color: Qt.alpha(Commons.Color.popups.text, 0.75)
        }

        Row {
          width: parent.width
          spacing: Style.space(4)

          Repeater {
            model: root.mushroomData && root.mushroomData.forecast ? root.mushroomData.forecast : []

            delegate: Column {
              required property var modelData
              width: (column.width - Style.space(12)) / 4
              spacing: Style.space(2)

              PlainText {
                width: parent.width
                horizontalAlignment: Text.AlignHCenter
                text: root.formatDayShort(modelData.date)
                font.pixelSize: Style.font.caption
                font.bold: true
              }

              PlainText {
                width: parent.width
                horizontalAlignment: Text.AlignHCenter
                text: strings.t("popup.forecastScore").arg(Commons.I18n.formatNumber(modelData.score))
                font.pixelSize: Style.font.bodySmall
                font.bold: true
                color: root.levelAccent(modelData.levelKey)
              }

              PlainText {
                width: parent.width
                horizontalAlignment: Text.AlignHCenter
                text: strings.t("popup.forecastRain").arg(Commons.I18n.formatNumber(modelData.rain, 1))
                font.pixelSize: Style.font.caption
                color: Qt.alpha(Commons.Color.popups.text, 0.75)
              }

              PlainText {
                width: parent.width
                horizontalAlignment: Text.AlignHCenter
                text: strings.t("popup.forecastTemps")
                  .arg(Commons.I18n.formatNumber(modelData.tmin))
                  .arg(Commons.I18n.formatNumber(modelData.tmax))
                font.pixelSize: Style.font.caption
                color: modelData.frost ? Commons.Color.urgent : Qt.alpha(Commons.Color.popups.text, 0.7)
              }
            }
          }
        }
      }

      // Footer actions
      Row {
        width: parent.width
        spacing: Style.space(8)
        layoutDirection: Qt.RightToLeft

        Button {
          text: strings.t("popup.refresh")
          onClicked: root.refresh()
        }

        Button {
          text: strings.t("popup.notify")
          onClicked: {
            root.sendAlertNotification()
            root.popupOpen = false
          }
        }
      }
    }
  }
}
