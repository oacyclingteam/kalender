/**
 * OA Kalender — GPX-lijst synchronisatie
 *
 * Leest alle GPX-bestanden uit de GitHub-repo (gpx/<map>/*.gpx) en schrijft
 * ze in het tabblad "GPX-bestanden" van deze Google Sheet.
 *
 * Draait manueel: menu "GPX-lijst" → "Nu vernieuwen" bovenaan de Sheet.
 * Instellen: zie de beheerdersgids (bijlage A).
 * Vereist: Script Property GITHUB_TOKEN (GitHub personal access token).
 */

var CONFIG = {
  OWNER: 'oacyclingteam',
  REPO: 'kalender',
  BRANCH: 'main',
  GPX_ROOT: 'gpx',
  SHEET_NAME: 'GPX-bestanden'
};

/** Menu "GPX-lijst" bovenaan de Sheet. */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('GPX-lijst')
    .addItem('Nu vernieuwen', 'updateGpxLijst')
    .addToUi();
}

/** Hoofdfunctie: haalt de bestanden op en vult het tabblad. */
function updateGpxLijst() {
  var rows = [];
  var folders = listDir_(CONFIG.GPX_ROOT)
    .filter(function (e) { return e.type === 'dir'; })
    .map(function (e) { return e.name; })
    .sort();

  folders.forEach(function (folder) {
    var files = listDir_(CONFIG.GPX_ROOT + '/' + folder)
      .filter(function (e) { return e.type === 'file' && /\.gpx$/i.test(e.name); })
      .map(function (e) { return e.name; })
      .sort();
    files.forEach(function (name) {
      var info = parseGpxName_(name);
      rows.push([
        folder,
        name,
        info.route,
        info.km,
        info.hm,
        'https://github.com/' + CONFIG.OWNER + '/' + CONFIG.REPO + '/blob/' +
          CONFIG.BRANCH + '/' + CONFIG.GPX_ROOT + '/' + folder + '/' + encodeURIComponent(name)
      ]);
    });
  });

  writeSheet_(rows);
}

/**
 * Bestandsnaam -> routenaam, km en hm. Voorbeeld: OA27-Boom-Tml-99Km382hm.gpx
 * Ook de prefixen OACT- en Haecky- (map _Nieuw) en GRVL- (map Gravel) worden herkend.
 */
function parseGpxName_(fileName) {
  var base = fileName.replace(/\.gpx$/i, '');
  var m = /^(?:OA\d{2}|OACT|Haecky|GRVL)-(.+?)[-\s]+(\d+)\s*Km[-\s]*(\d+)\s*Hm$/i.exec(base);
  if (m) {
    return { route: m[1].replace(/-/g, ' ').trim(), km: Number(m[2]), hm: Number(m[3]) };
  }
  // Naam volgt de conventie niet: toon de naam zonder prefix, km/hm blijven leeg.
  return { route: base.replace(/^(?:OA\d{2}|OACT|Haecky|GRVL)-/i, '').replace(/-/g, ' ').trim(), km: '', hm: '' };
}

/** Geeft de inhoud van een map in de repo terug (GitHub Contents API). */
function listDir_(path) {
  var token = PropertiesService.getScriptProperties().getProperty('GITHUB_TOKEN');
  if (!token) {
    throw new Error('GITHUB_TOKEN ontbreekt in Script Properties (Project Settings).');
  }
  var url = 'https://api.github.com/repos/' + CONFIG.OWNER + '/' + CONFIG.REPO +
    '/contents/' + path + '?ref=' + CONFIG.BRANCH;
  var res = UrlFetchApp.fetch(url, {
    headers: {
      Authorization: 'Bearer ' + token,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'oact-gpx-lijst'
    },
    muteHttpExceptions: true
  });
  var code = res.getResponseCode();
  if (code !== 200) {
    throw new Error('GitHub gaf status ' + code + ' voor ' + path + ': ' +
      res.getContentText().substring(0, 200));
  }
  return JSON.parse(res.getContentText());
}

/** Wist het tabblad en schrijft kop + rijen. */
function writeSheet_(rows) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(CONFIG.SHEET_NAME) || ss.insertSheet(CONFIG.SHEET_NAME);
  var stamp = Utilities.formatDate(new Date(), 'Europe/Brussels', 'd/M/yyyy, HH:mm:ss');
  var header = ['Map', 'Bestandsnaam', 'Routenaam', 'Km', 'Hm', 'Link', 'Laatst bijgewerkt: ' + stamp];

  sheet.clear();
  sheet.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold');
  if (rows.length) {
    sheet.getRange(2, 1, rows.length, 6).setValues(rows);
  }
  sheet.setFrozenRows(1);
}
