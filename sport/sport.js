function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

var SPORT_COMMITTEES_API = window.STF_COMMITTEES_API || 'https://api.swisstablesoccer.ch/committees';
var SPORT_PROFILE_IMAGE = 'https://app.tablesoccer.org/icon/profile.svg';

function findSportCommission(committees) {
  var found = null;
  function visit(items) {
    if (!Array.isArray(items)) return;
    items.forEach(function (committee) {
      if (!found && committee && /sport( commission|kommission)|commission sportive|commissione sportiva/i.test(committee.name || '')) {
        found = committee;
      }
      if (committee && committee.committees) visit(committee.committees);
    });
  }
  visit(committees);
  return found;
}

function getSportProfileImage(url) {
  if (typeof url !== 'string' || !url.trim()) return SPORT_PROFILE_IMAGE;
  try {
    var parsed = new URL(url, window.location.href);
    return (parsed.protocol === 'http:' || parsed.protocol === 'https:') ? parsed.href : SPORT_PROFILE_IMAGE;
  } catch (e) {
    return SPORT_PROFILE_IMAGE;
  }
}

function renderSportMembers(committees) {
  var commission = findSportCommission(committees);
  if (!commission || !Array.isArray(commission.members) || !commission.members.length) {
    var message = (typeof tr === 'function') ? tr('membersNoEntries') : 'No members available.';
    return '<p class="sport-members-unavailable text-secondary">' + escapeHtml(message) + '</p>';
  }

  var members = commission.members.slice().sort(function (a, b) {
    return (Number(a.rank) || 99) - (Number(b.rank) || 99);
  });

  return (
    '<div class="sport-members-grid">' +
      members.map(function (member) {
        var person = member.person || {};
        var fullName = [person.first_name, person.last_name].filter(Boolean).join(' ');
        var title = member.title || '';
        var image = getSportProfileImage(person.image);
        return (
          '<article class="sport-member-card">' +
            '<img src="' + escapeHtml(image) + '" alt="' + escapeHtml(fullName) + '" loading="lazy" />' +
            '<div class="sport-member-info">' +
              '<div class="sport-member-name">' + escapeHtml(fullName) + '</div>' +
              (title ? '<div class="sport-member-title">' + escapeHtml(title) + '</div>' : '') +
            '</div>' +
          '</article>'
        );
      }).join('') +
    '</div>'
  );
}

function splitSportMarkdown(markdown) {
  var lines = String(markdown || '').replace(/\r\n/g, '\n').split('\n');
  var h1 = '';
  var introLines = [];
  var sections = [];
  var currentSection = null;

  lines.forEach(function (line) {
    if (!h1 && line.indexOf('# ') === 0) {
      h1 = line.slice(2).trim();
    } else if (line.indexOf('## ') === 0) {
      if (currentSection) sections.push(currentSection);
      currentSection = { title: line.slice(3).trim(), bodyLines: [] };
    } else if (currentSection) {
      currentSection.bodyLines.push(line);
    } else {
      introLines.push(line);
    }
  });
  if (currentSection) sections.push(currentSection);

  return {
    h1: h1,
    intro: introLines.join('\n').trim(),
    sections: sections
  };
}

function renderSportMarkdown(markdown) {
  var parsed = splitSportMarkdown(markdown);
  var parts = [];
  var mainCards = [];
  var sidebarCards = [];

  if (parsed.h1) {
    parts.push('<h1 class="page-title">' + escapeHtml(parsed.h1) + '</h1>');
  }

  mainCards.push('<section class="sport-hero"><div class="sport-hero-text">' +
    (parsed.intro ? marked.parse(parsed.intro) : '') + '</div></section>');

  parsed.sections.forEach(function (section) {
    var body = section.bodyLines.join('\n').trim();
    var marker = body.match(/^<!-- sport:(members|sidebar) -->\s*/);
    var isMembersSection = marker && marker[1] === 'members';
    if (marker) body = body.slice(marker[0].length);
    var bodyHtml = body ? marked.parse(body) : '';
    var card = (
      '<article class="sport-card' + (isMembersSection ? ' sport-members-card' : '') + '">' +
        '<h2>' + escapeHtml(section.title) + '</h2>' +
        (isMembersSection ? '<div class="sport-members-status text-secondary">' + escapeHtml((typeof tr === 'function' ? tr('loading') : 'Loading\u2026')) + '</div>' : bodyHtml) +
      '</article>'
    );
    (marker ? sidebarCards : mainCards).push(card);
  });

  parts.push('<div class="sport-card-grid"><div class="sport-column">' + mainCards.join('') +
    '</div><aside class="sport-column">' + sidebarCards.join('') + '</aside></div>');
  $('#sport-content').html(parts.join(''));

  var $status = $('#sport-content .sport-members-status');
  fetch(SPORT_COMMITTEES_API)
    .then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    })
    .then(function (committees) {
      $status.replaceWith(renderSportMembers(committees));
    })
    .catch(function () {
      var message = (typeof tr === 'function') ? tr('membersFailedLoad') : 'Members could not be loaded.';
      $status.replaceWith('<p class="sport-members-unavailable text-danger">' + escapeHtml(message) + '</p>');
    });
}

function loadSportMarkdown() {
  var lang = (typeof currentLang !== 'undefined' ? currentLang : 'de');
  fetch('./sport-' + lang + '.md')
    .then(function (res) {
      if (!res.ok) return fetch('./sport-de.md');
      return res;
    })
    .then(function (res) {
      if (!res.ok) throw new Error('missing markdown');
      return res.text();
    })
    .then(renderSportMarkdown)
    .catch(function () {
      $('#sport-content').html('<p class="text-danger">Inhalt konnte nicht geladen werden.</p>');
    });
}

function syncSportTitle() {
  var suffix = (typeof tr === 'function') ? tr('pageTitle_sportsCommission') : 'Sportkommission';
  document.title = 'Swiss Tablesoccer Federation - ' + suffix;
}

$(function () {
  syncSportTitle();
  loadSportMarkdown();

  document.addEventListener('langChanged', function () {
    syncSportTitle();
    loadSportMarkdown();
  });
});
