(function () {
  'use strict';

  var formSettings = {
    prize: 2900,
    seniorCutoffYears: 51,
    juniorCutoffYears: 18,
    textDefaults: {
      registration: 'https://app.tablesoccer.org',
      hotels: 'www.booking.com\nwww.airbnb.com'
    },
    hallOpening: '08:30',
    tableTypes: {
      leonhart: { model: 'Leonhart Tournament', image: 'leonhart' },
      ullrich: { model: 'Ullrich Tournament', image: 'ullrich' },
      garlando: { model: 'Garlando Tournament', image: 'garlando' },
      multitable: { model: 'Multitable', image: 'multitable' }
    }
  };
  var defaults = [
    ['Mixed Doubles', 1, 'Anyone', ['4 rounds\nBest of 3', '2 or more wins', 'Single KO\nBest of 3; best of 5 from semifinals'], '08:45', '09:00', 'CHF 20', 'Yes', '600', '1st 200; 2nd 150; 3rd 100; 4th 50; 5th–8th 25'],
    ['Open Doubles', 1, 'Anyone', ['5 rounds\nBest of 3', '3 or more wins', 'Single KO\nBest of 5'], '09:30', '10:00', 'CHF 20', 'Yes', '1200', '1st 400; 2nd 300; 3rd 200; 4th 100; 5th–8th 50'],
    ['Women Doubles', 1, 'Women', ['Combined with Open Doubles', 'All women teams', 'Single KO\nBest of 5'], '09:30', '10:00', 'CHF 20', 'Yes', '350', '1st 125; 2nd 100; 3rd 75; 4th 50'],
    ['Senior Doubles', 1, 'Born {seniorYear} or before', ['Combined with Open Doubles', 'All senior teams', 'Single KO\nBest of 3; best of 5 from semifinals'], '09:30', '10:00', 'CHF 20', 'Yes', '100', '1st 50; 2nd 30; 3rd 20'],
    ['Amateur Doubles', 1, 'Anyone', ['4 rounds\n1 set to 7', 'Main: 2+ wins\nSecondary: 0–1 wins', 'Single KO\nBest of 3'], '16:00', '16:15', 'CHF 10 or free', 'No', '0', ''],
    ['Open Singles', 2, 'Anyone', ['5 rounds\nBest of 3', '3 or more wins', 'Single KO\nBest of 5'], '09:30', '10:00', 'CHF 20', 'Yes', '450', '1st 125; 2nd 100; 3rd 75; 4th 50; 5th–8th 25'],
    ['Women Singles', 2, 'Women', ['Combined with Open Singles', 'All women', 'Single KO\nBest of 5'], '09:30', '10:00', 'CHF 20', 'Yes', '100', '1st 50; 2nd 30; 3rd 20'],
    ['Senior Singles', 2, 'Born {seniorYear} or before', ['Combined with Open Singles', 'All seniors', 'Single KO\nBest of 5'], '09:30', '10:00', 'CHF 20', 'Yes', '100', '1st 50; 2nd 30; 3rd 20'],
    ['Junior Singles', 2, 'Born {juniorYear} or after', ['4 rounds\nBest of 3', 'Main: 2+ wins\nSecondary: 0–1 wins', 'Single KO\nBest of 3; best of 5 from semifinals'], '09:30', '10:00', 'Free', 'Yes', '0', ''],
    ['Junior Doubles', 2, 'Born {juniorYear} or after', ['4 rounds\nBest of 3', 'Main: 2+ wins\nSecondary: 0–1 wins', 'Single KO\nBest of 3; best of 5 from semifinals'], '09:30', '10:00', 'Free', 'Yes', '0', ''],
    ['Amateur Singles', 2, 'Anyone', ['4 rounds\n1 set to 7', 'Main: 2+ wins\nSecondary: 0–1 wins', 'Single KO\nBest of 3'], '14:00', '14:15', 'CHF 10 or free', 'No', '0', '']
  ];
  var eligibilityDefaults = {
    0: 'One woman and one man. Seniors choose between Mixed and Senior Doubles.',
    4: 'Players not qualified for Open/Women Doubles elimination; new players may enter. Minimum 6 teams.',
    8: 'Junior players must choose between Open/Women Singles and Junior Singles; Junior Doubles are exempt.',
    10: 'Players not qualified for Open/Women/Senior Singles elimination; new players may enter. Minimum 6 players.'
  };
  var form = document.getElementById('infoForm');
  var eventsNode = document.getElementById('events');
  var root = document.getElementById('pdfRoot');
  var message = document.getElementById('statusMessage');
  var button = document.getElementById('downloadBtn');
  var onsiteFee = 5;
  var images = {};
  var examplePaymentImage = false;
  var removePaymentImage = document.getElementById('removePaymentImage');
  var clubSelect = form.elements.club;
  var clubStatus = document.getElementById('clubStatus');
  var retryClubs = document.getElementById('retryClubs');
  var clubs = [];
  var exampleClubPending = false;
  var clubLookupSequence = 0;
  var selectedClubReady = false;
  var mapMatches = [];
  var mapQuery = '';
  var mapMatchLabel = document.getElementById('mapMatchLabel');
  var mapStatus = document.getElementById('mapStatus');
  var tableCounts = Array.prototype.slice.call(form.querySelectorAll('[data-table-count]'));

  form.elements.prize.value = String(formSettings.prize);
  form.elements.opening1.value = formSettings.hallOpening;
  form.elements.opening2.value = formSettings.hallOpening;
  Object.keys(formSettings.textDefaults).forEach(function (name) {
    form.elements[name].placeholder = formSettings.textDefaults[name];
  });
  function validateFirstDay() {
    var value = form.elements.date1.value;
    var isSaturday = value && new Date(value + 'T12:00:00Z').getUTCDay() === 6;
    form.elements.date1.setCustomValidity(value && !isSaturday ? 'The first day must be a Saturday.' : '');
  }

  function clearMapMatches() {
    mapMatches = [];
    mapQuery = '';
    form.elements.mapMatch.replaceChildren(new Option('Select a matching location', ''));
    mapMatchLabel.hidden = true;
    mapStatus.textContent = '';
  }
  ['venue', 'address'].forEach(function (name) {
    form.elements[name].addEventListener('input', clearMapMatches);
  });
  form.elements.mapMatch.addEventListener('change', function () {
    mapStatus.textContent = form.elements.mapMatch.value ? 'Location selected. Please verify it in the PDF.' : '';
  });

  function prepareVenueMap() {
    if (images.mapImage || !form.elements.automaticMap.checked) return Promise.resolve(null);
    var query = get('address');
    if (mapQuery === query && mapMatches.length) {
      if (!form.elements.mapMatch.value) {
        return Promise.reject(new Error('Select the matching venue location above, then download the PDF again.'));
      }
      var selected = mapMatches[Number(form.elements.mapMatch.value) - 1];
      var lat = selected.lat;
      var lon = selected.lon;
      var latSpan = 0.006;
      var lonSpan = latSpan * (800 / 480) / Math.cos(lat * Math.PI / 180);
      var params = new URLSearchParams({
        SERVICE: 'WMS', REQUEST: 'GetMap', VERSION: '1.3.0',
        LAYERS: 'ch.swisstopo.pixelkarte-farbe', STYLES: '', CRS: 'CRS:84',
        BBOX: [lon - lonSpan / 2, lat - latSpan / 2, lon + lonSpan / 2, lat + latSpan / 2].join(','),
        WIDTH: '800', HEIGHT: '480', FORMAT: 'image/png'
      });
      return Promise.resolve({ url: 'https://wms.geo.admin.ch/?' + params.toString(), label: selected.label });
    }
    message.textContent = 'Looking up the venue address…';
    var search = new URLSearchParams({ searchText: query, type: 'locations', origins: 'address', sr: '4326', limit: '10' });
    return fetch('https://api3.geo.admin.ch/rest/services/api/SearchServer?' + search.toString())
      .catch(function () {
        throw new Error('Venue lookup could not connect to swisstopo. Check your connection and try again.');
      })
      .then(function (response) {
        if (!response.ok) throw new Error('Venue lookup failed (HTTP ' + response.status + '). Try again.');
        return response.json();
      })
      .then(function (data) {
        if (!data || !Array.isArray(data.results)) throw new Error('Venue lookup returned an invalid response. Try again.');
        if (get('address') !== query) throw new Error('The venue address changed. Please download the PDF again.');
        mapMatches = data.results.filter(function (result) {
          return result && result.attrs && Number.isFinite(result.attrs.lat) && Number.isFinite(result.attrs.lon) && typeof result.attrs.label === 'string';
        }).map(function (result) {
          var label = new DOMParser().parseFromString(result.attrs.label, 'text/html').body.textContent;
          return { lat: result.attrs.lat, lon: result.attrs.lon, label: label };
        });
        mapQuery = query;
        if (!mapMatches.length) throw new Error('No venue address was found. Check the address and try again.');
        form.elements.mapMatch.replaceChildren(new Option('Select a matching location', ''));
        mapMatches.forEach(function (match, index) {
          form.elements.mapMatch.add(new Option(match.label, String(index + 1)));
        });
        mapMatchLabel.hidden = false;
        mapStatus.textContent = 'Choose the exact address; if none matches, correct the address.';
        form.elements.mapMatch.focus();
        throw new Error('Select the matching venue location above, then download the PDF again.');
      });
  }

  function clubImageUrl(club) {
    if (!club || typeof club.image !== 'string') return '';
    try {
      var url = new URL(club.image);
      if (url.protocol !== 'https:' && url.protocol !== 'http:') return '';
      if (url.hostname === 'app.tablesoccer.org' && url.pathname === '/icon/organization.svg') {
        return 'organization.svg';
      }
      return url.href;
    } catch (error) {
      return '';
    }
  }
  function clubContactValues(club, type) {
    if (!club || !Array.isArray(club.contact)) return [];
    return club.contact.filter(function (item) {
      return item && item.type === type && typeof item.value === 'string' && item.value.trim();
    }).map(function (item) { return item.value.trim(); });
  }
  function clubWebsiteUrl(value) {
    try {
      if (/^[a-z][a-z0-9+.-]*:\/\//i.test(value) && !/^https?:\/\//i.test(value)) return '';
      var url = new URL(/^https?:\/\//i.test(value) ? value : 'https://' + value);
      return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : '';
    } catch (error) {
      return '';
    }
  }
  function validClubContacts(club, type) {
    return clubContactValues(club, type).filter(function (value) {
      if (type === 'website') return !!clubWebsiteUrl(value);
      var input = document.createElement('input');
      input.type = 'email';
      input.value = value;
      return input.validity.valid;
    });
  }
  function effectiveClubContacts(club, type) {
    var override = get(type === 'email' ? 'clubEmail' : 'clubWebsite');
    return override ? [override] : type === 'website' ? validClubContacts(club, type) : [];
  }
  function updateClubStatus() {
    var club = clubs.find(function (member) { return member.name === clubSelect.value; });
    var image = clubImageUrl(club);
    if (!club) {
      clubStatus.textContent = '';
      return;
    }
    var notices = [];
    if (!image) notices.push('This club has no valid badge image.');
    else if (image === 'organization.svg') notices.push('This club has no custom badge; the generic member image will be used.');
    ['email', 'website'].forEach(function (type) {
      var invalid = clubContactValues(club, type).length - validClubContacts(club, type).length;
      if (invalid) notices.push('The directory has an invalid ' + type + '; please update the club profile.');
    });
    clubStatus.textContent = notices.join(' ');
  }

  function fetchClubs() {
    return fetch(window.STF_MEMBERS_API || 'https://api.swisstablesoccer.ch/members')
      .then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      })
      .then(function (data) {
        if (!Array.isArray(data)) throw new Error('Invalid members response');
        var members = data.length && data[0] && Array.isArray(data[0].members)
          ? data.reduce(function (all, group) {
            return group && Array.isArray(group.members) ? all.concat(group.members) : all;
          }, [])
          : data;
        members = members.filter(function (member) {
          return member && typeof member.name === 'string' && member.name.trim();
        }).sort(function (a, b) { return a.name.localeCompare(b.name); });
        if (!members.length) throw new Error('No clubs returned');
        return members;
      });
  }
  function refreshSelectedClub() {
    var name = clubSelect.value;
    var sequence = ++clubLookupSequence;
    selectedClubReady = false;
    updateLiveConfiguration();
    retryClubs.hidden = true;
    if (!name) {
      clubStatus.textContent = '';
      return;
    }
    clubStatus.textContent = 'Loading club details…';
    fetchClubs().then(function (members) {
      if (sequence !== clubLookupSequence) return;
      var club = members.find(function (member) { return member.name === name; });
      if (!club) throw new Error('Selected club not found');
      var index = clubs.findIndex(function (member) { return member.name === name; });
      clubs[index] = club;
      var emails = validClubContacts(club, 'email');
      if (!form.elements.clubEmail.value.trim() && emails.length) form.elements.clubEmail.value = emails[0];
      selectedClubReady = true;
      updateClubStatus();
      updateLiveConfiguration();
    }).catch(function (error) {
      if (sequence !== clubLookupSequence) return;
      console.error('Failed to load selected club details', error);
      clubStatus.textContent = 'Could not load the selected club details. Check your connection and try again.';
      retryClubs.hidden = false;
      updateLiveConfiguration();
    });
  }
  function loadClubs() {
    clubStatus.textContent = 'Loading clubs…';
    retryClubs.hidden = true;
    fetchClubs()
      .then(function (members) {
        clubs = members;
        clubSelect.replaceChildren(new Option('Select a club', ''));
        clubs.forEach(function (club) { clubSelect.add(new Option(club.name, club.name)); });
        if (exampleClubPending && !clubSelect.value) {
          clubSelect.value = 'TFC Luzern';
          if (!clubSelect.value) {
            clubStatus.textContent = 'TFC Luzern is not available in the club list. Please select a club.';
            exampleClubPending = false;
            return;
          }
        }
        exampleClubPending = false;
        updateLiveConfiguration();
        if (clubSelect.value) refreshSelectedClub();
        else updateClubStatus();
      })
      .catch(function (error) {
        console.error('Failed to load organising clubs', error);
        clubStatus.textContent = 'Could not load clubs. Check your connection and try again.';
        retryClubs.hidden = false;
      });
  }
  clubSelect.addEventListener('change', function () {
    exampleClubPending = false;
    form.elements.clubEmail.value = '';
    form.elements.clubWebsite.value = '';
    message.textContent = '';
    refreshSelectedClub();
  });
  retryClubs.addEventListener('click', function () {
    if (clubSelect.value) refreshSelectedClub();
    else loadClubs();
  });
  loadClubs();

  ['paymentImage', 'mapImage'].forEach(function (name) {
    var input = form.elements[name];
    input.addEventListener('change', function () {
      if (images[name] && !(name === 'paymentImage' && examplePaymentImage)) URL.revokeObjectURL(images[name]);
      delete images[name];
      if (name === 'paymentImage') {
        examplePaymentImage = false;
        removePaymentImage.hidden = true;
      }
      input.setCustomValidity('');
      var file = input.files[0];
      if (!file) return;
      if (['image/png', 'image/jpeg'].indexOf(file.type) === -1 || file.size > 3 * 1024 * 1024) {
        input.setCustomValidity('Choose a PNG or JPEG image no larger than 3 MB.');
        input.reportValidity();
        return;
      }
      images[name] = URL.createObjectURL(file);
      if (name === 'paymentImage') removePaymentImage.hidden = false;
    });
  });
  removePaymentImage.addEventListener('click', function () {
    if (images.paymentImage && !examplePaymentImage) URL.revokeObjectURL(images.paymentImage);
    delete images.paymentImage;
    examplePaymentImage = false;
    form.elements.paymentImage.value = '';
    form.elements.paymentImage.setCustomValidity('');
    removePaymentImage.hidden = true;
  });

  function element(tag, text, className) {
    var node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function field(parent, label, name, value, type, maxLength) {
    var wrapper = element('label', label);
    var input = document.createElement(type === 'textarea' ? 'textarea' : 'input');
    input.name = name;
    if (type !== 'textarea') input.type = type || 'text';
    else input.rows = 3;
    if (maxLength) input.maxLength = maxLength;
    input.value = value;
    wrapper.appendChild(input);
    parent.appendChild(wrapper);
    return input;
  }

  defaults.forEach(function (item, index) {
    var card = element('details', undefined, 'event-card');
    card.dataset.day = item[1];
    card.appendChild(element('summary', 'Day ' + item[1] + ' — ' + item[0]));
    var includeLabel = element('label', undefined, 'event-include');
    var include = document.createElement('input');
    include.type = 'checkbox';
    include.checked = true;
    includeLabel.appendChild(include);
    includeLabel.appendChild(document.createTextNode(' Include this discipline'));
    card.appendChild(includeLabel);
    var grid = element('div', undefined, 'event-grid');
    field(grid, 'Discipline name', 'eventName', item[0], 'text', 60).required = true;
    field(grid, 'Maximum players / teams (or shared capacity)', 'capacity', '', 'text', 80).required = true;
    field(grid, 'Who can play?', 'eligibility', item[2], 'textarea', 280).required = true;
    field(grid, 'Eligibility footnote (optional)', 'eligibilityNote', eligibilityDefaults[index] || '', 'textarea', 280);
    field(grid, 'Qualification phase', 'qualification', item[3][0], 'textarea', 250).required = true;
    field(grid, 'Qualified players / teams', 'qualified', item[3][1], 'textarea', 250).required = true;
    field(grid, 'Elimination phase', 'elimination', item[3][2], 'textarea', 250).required = true;
    field(grid, 'Registration closes', 'closes', item[4], 'time').required = true;
    field(grid, 'Qualification starts', 'starts', item[5], 'time').required = true;
    field(grid, 'Entry fee per person', 'fee', item[6], 'text', 100).required = true;
    if (index === 4 || index === 10) {
      field(grid, 'Entry fee details for schedule footnote', 'feeDetails',
        'Free for players who participated in Open ' + (index === 4 ? 'Doubles' : 'Singles') + '.', 'text', 200).required = true;
    }
    field(grid, 'Licence required?', 'licence', item[7], 'text', 80).required = true;
    var prize = field(grid, 'Prize money total (CHF)', 'eventPrize', item[8], 'number');
    prize.min = '0'; prize.step = '0.01'; prize.required = true;
    field(grid, 'Prize distribution (CHF per team / player)', 'distribution', item[9], 'textarea', 250);
    card.appendChild(grid);
    eventsNode.appendChild(card);
    include.addEventListener('change', function () {
      grid.querySelectorAll('input, textarea').forEach(function (input) { input.disabled = !include.checked; });
    });
    card.dataset.index = index;
  });
  eventsNode.querySelectorAll('input, textarea').forEach(function (input) { input.disabled = true; });

  var capacityMultipliers = [3, 5, 5, 5, 2, 5, 5, 5, null, null, 2];
  function updateCalculatedFields() {
    var firstDay = form.elements.date1.value;
    form.elements.seniorYear.value = firstDay ? String(Number(firstDay.slice(0, 4)) - formSettings.seniorCutoffYears) : '';
    form.elements.juniorYear.value = firstDay ? String(Number(firstDay.slice(0, 4)) - formSettings.juniorCutoffYears) : '';
    if (firstDay) {
      var secondDay = new Date(firstDay + 'T12:00:00Z');
      secondDay.setUTCDate(secondDay.getUTCDate() + 1);
      form.elements.date2.value = secondDay.toISOString().slice(0, 10);
      var registrationDate = new Date(firstDay + 'T12:00:00Z');
      registrationDate.setUTCDate(registrationDate.getUTCDate() - 3);
      form.elements.deadline.value = registrationDate.toISOString().slice(0, 10);
    } else {
      form.elements.date2.value = '';
      form.elements.deadline.value = '';
    }
    var count = Number(form.elements.tables.value);
    var validCount = form.elements.tables.value !== '';
    eventsNode.querySelectorAll('.event-card').forEach(function (card, index) {
      var multiplier = capacityMultipliers[index];
      if (!multiplier) return;
      var capacity = card.querySelector('[name="capacity"]');
      if (!capacity.value.trim() || capacity.value === capacity.dataset.calculated) {
        capacity.value = validCount ? String(count * multiplier) : '';
        capacity.dataset.calculated = capacity.value;
      }
    });
  }
  form.elements.date1.addEventListener('input', function () {
    validateFirstDay();
    updateCalculatedFields();
  });
  form.elements.date1.addEventListener('change', function () {
    validateFirstDay();
    updateCalculatedFields();
  });
  function updateTableCounts() {
    tableCounts[0].setCustomValidity('');
    var valid = tableCounts.every(function (input) { return input.validity.valid; });
    var total = tableCounts.reduce(function (sum, input) { return sum + Number(input.value); }, 0);
    if (valid && total === 0) tableCounts[0].setCustomValidity('Enter at least one table.');
    else if (valid && total > 999) tableCounts[0].setCustomValidity('The total number of tables must not exceed 999.');
    valid = valid && tableCounts[0].validity.valid;
    var selectedTypes = tableCounts.filter(function (input) { return Number(input.value) > 0; });
    var selectedType = valid ? (selectedTypes.length > 1 ? 'multitable' : selectedTypes[0].dataset.tableCount) : '';
    var selected = formSettings.tableTypes[selectedType];
    form.elements.tables.value = valid ? String(total) : '';
    form.elements.tableModel.value = selected ? selected.model : '';
    form.elements.tableBanner.value = selected ? selected.image : '';
    form.querySelectorAll('.info-table-option').forEach(function (option) {
      option.classList.toggle('is-selected', option.dataset.table === selectedType);
    });
    updateCalculatedFields();
  }
  tableCounts.forEach(function (input) {
    input.addEventListener('input', updateTableCounts);
    input.addEventListener('change', updateTableCounts);
  });
  updateTableCounts();
  eventsNode.querySelectorAll('[name="capacity"]').forEach(function (capacity) {
    capacity.addEventListener('change', updateCalculatedFields);
  });

  var seedingChanged = false;
  form.elements.seeding.addEventListener('change', function () { seedingChanged = true; });

  function fillExample() {
    var example = {
      name: 'Jahreseröffnungsturnier 2027',
      status: '500',
      date1: '2027-02-13',
      date2: '2027-02-14',
      venue: 'Chärnshalle',
      address: 'Chärnsmatt 5, 6023 Rothenburg',
      town: '6023 Rothenburg (LU)',
      prize: '2900',
      payment: 'Raiffeisen Schweiz Genossenschaft (80808)\nTischfussballclub Luzern\nHauptstrasse 40\n6014 Luzern\nSchweiz',
      paymentIban: 'CH34 8080 8002 4246 1449 9',
      transport: 'Rothenburg, Eschenbachstrasse.',
      parking: 'Highway A2, exit Emmen Nord or Rothenburg. Parking at Chärnshalle.',
      contact: 'Martin H. Felder'
    };
    var useExamplePayment = !form.elements.payment.value.trim() && !form.elements.paymentIban.value.trim();
    Object.keys(example).forEach(function (name) {
      if ((name === 'payment' || name === 'paymentIban') && !useExamplePayment) return;
      if (!form.elements[name].value.trim()) form.elements[name].value = example[name];
    });
    if (tableCounts.every(function (input) { return input.value === ''; })) {
      form.elements.leonhartTables.value = '25';
      updateTableCounts();
    }
    if (useExamplePayment && !images.paymentImage) {
      images.paymentImage = 'example-twint.png';
      examplePaymentImage = true;
      removePaymentImage.hidden = false;
    }
    updateCalculatedFields();
    if (!clubSelect.value) {
      exampleClubPending = true;
      if (clubs.length) {
        clubSelect.value = 'TFC Luzern';
        exampleClubPending = false;
        if (!clubSelect.value) clubStatus.textContent = 'TFC Luzern is not available in the club list. Please select a club.';
        else refreshSelectedClub();
      }
    }
    if (!seedingChanged) form.elements.seeding.checked = true;
    var juniorCapacities = { 8: '50', 9: '50' };
    eventsNode.querySelectorAll('.event-card').forEach(function (card, index) {
      var capacity = card.querySelector('[name="capacity"]');
      if (juniorCapacities[index] && !capacity.value.trim()) capacity.value = juniorCapacities[index];
    });
    updateLiveConfiguration();
  }

  function get(name) {
    return form.elements[name].value.trim() || formSettings.textDefaults[name] || '';
  }
  function tableBreakdown() {
    return tableCounts.filter(function (input) { return Number(input.value) > 0; })
      .map(function (input) {
        return input.value + ' × ' + formSettings.tableTypes[input.dataset.tableCount].model;
      }).join('\n');
  }
  function updateLiveConfiguration() {
    var status = form.querySelector('input[name="status"]:checked');
    var date1 = get('date1');
    var date2 = get('date2');
    var venue = [get('venue'), get('address'), get('town')].filter(Boolean).join(', ');
    var club = selectedClubReady ? clubs.find(function (member) { return member.name === clubSelect.value; }) : null;
    function liveClubContact(type) {
      if (!club) return clubSelect.value ? 'Loading or unavailable' : 'Not set';
      var contacts = effectiveClubContacts(club, type);
      return contacts.length ? contacts.join('\n') : 'Not set';
    }
    var values = {
      liveTournament: get('name') || 'Not set',
      liveStatus: !status ? 'Not selected' : status.value === 'none' ? 'None' : 'ITSF ' + status.value,
      liveDate: date1 && date2 ? coverDate(date1) + ' – ' + coverDate(date2) : 'Not set',
      liveVenue: venue || 'Not set',
      liveTables: get('tables') ? tableBreakdown() : 'Not set',
      liveRegistration: get('registration'),
      liveClub: get('club') || 'Not selected',
      liveEmail: liveClubContact('email'),
      liveWebsite: liveClubContact('website'),
      liveContact: get('contact') || 'Not set'
    };
    Object.keys(values).forEach(function (id) {
      document.getElementById(id).textContent = values[id];
    });
  }
  form.addEventListener('input', updateLiveConfiguration);
  form.addEventListener('change', updateLiveConfiguration);
  updateLiveConfiguration();
  if (new URLSearchParams(window.location.search).get('example') === 'true') fillExample();
  function date(value) {
    var parts = value.split('-');
    return parts[2] + '.' + parts[1] + '.' + parts[0];
  }
  function coverDate(value) {
    var parts = value.split('-');
    var months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return parts[2] + ' ' + months[Number(parts[1]) - 1] + ' ' + parts[0];
  }
  function eventDate(value) {
    var days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    return days[new Date(value + 'T12:00:00').getDay()] + ' · ' + coverDate(value);
  }
  function deadline(locale) {
    var day = new Date(get('deadline') + 'T12:00:00Z');
    return new Intl.DateTimeFormat(locale, {
      weekday: 'long', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'
    }).format(day) + ' · 23:59';
  }
  function eventValue(card, name) {
    return card.querySelector('[name="' + name + '"]').value.trim()
      .replace(/\{seniorYear\}/g, get('seniorYear'))
      .replace(/\{juniorYear\}/g, get('juniorYear'));
  }
  function append(parent, tag, text, className) {
    var child = element(tag, text, className);
    parent.appendChild(child);
    return child;
  }
  function link(parent, text, href) {
    var a = append(parent, 'a', text);
    a.href = href;
    return a;
  }
  function page(doc, heading) {
    var section = append(doc, 'section', undefined, 'pdf-page');
    var brand = append(section, 'div', undefined, 'pdf-brand');
    var stf = document.createElement('img');
    stf.src = '../assets/img/Logo%20STF_RZ_komplett.png';
    stf.alt = 'Swiss Tablesoccer Federation';
    brand.appendChild(stf);
    var olympic = document.createElement('img');
    olympic.src = 'swiss-olympic.png';
    olympic.alt = 'Swiss Olympic member';
    olympic.className = 'pdf-olympic';
    brand.appendChild(olympic);
    if (get('status') !== 'none') {
      var itsf = document.createElement('img');
      itsf.src = '../assets/img/itsf_' + get('status') + '.svg';
      itsf.alt = 'ITSF ' + get('status');
      brand.appendChild(itsf);
    }
    if (heading) {
      append(section, 'div', 'TOURNAMENT INFORMATION  /  ' + get('town'), 'pdf-kicker');
      append(section, 'h2', heading);
    }
    return section;
  }
  function footer(section) {
    var line = append(section, 'div', undefined, 'pdf-footer');
    append(line, 'span', 'SWISS TABLESOCCER FEDERATION  ·  swisstablesoccer.ch');
    append(line, 'span', String(section.parentNode.children.length).padStart(2, '0'));
  }
  function paragraph(section, heading, text) {
    var block = append(section, 'div', undefined, 'pdf-block');
    append(block, 'h3', heading);
    append(block, 'p', text);
    return block;
  }
  function table(section, columns, rows) {
    var tableNode = append(section, 'table', undefined, 'pdf-table');
    var head = append(tableNode, 'thead');
    var header = append(head, 'tr');
    columns.forEach(function (column) { append(header, 'th', column); });
    var body = append(tableNode, 'tbody');
    rows.forEach(function (row) {
      var tr = append(body, 'tr');
      row.forEach(function (cell) { append(tr, 'td', cell); });
    });
  }

  function footnoteNumber(number) {
    var digits = '⁰¹²³⁴⁵⁶⁷⁸⁹';
    return String(number).replace(/\d/g, function (digit) { return digits[Number(digit)]; });
  }

  function eventTable(section, selected, fields, opening, eligibilityNotes) {
    if (!selected.length) {
      append(section, 'p', 'No disciplines offered on this day.');
      return;
    }
    table(section, [''].concat(selected.map(function (card) { return eventValue(card, 'eventName'); })),
      fields.map(function (field) {
        return [field[0]].concat(selected.map(function (card) {
          var value = field[1] === null ? opening : eventValue(card, field[1]) || '–';
          if (field[1] === 'eligibility' && eligibilityNotes) {
            var note = eventValue(card, 'eligibilityNote');
            if (note) value += footnoteNumber(eligibilityNotes.indexOf(note) + 1);
          }
          if (field[1] === 'fee' && (card.dataset.index === '4' || card.dataset.index === '10')) value += '³';
          return field[1] === 'distribution'
            ? value.replace(/;\s*/g, '\n').replace(/^(\s*\d+(?:st|nd|rd|th)(?:\s*[–-]\s*\d+(?:st|nd|rd|th))?)[ \t]+(?=(?:CHF[ \t]+)?\d)/gim, '$1 · ')
            : value;
        }));
      }));
  }

  function exportPdf(pages, filename) {
    var options = {
      margin: 0,
      filename: filename,
      image: { type: 'jpeg', quality: 0.95 },
      html2canvas: { scale: 1.5, useCORS: true },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'landscape' },
      pagebreak: { mode: [] }
    };

    function getWorkerValue(worker, key) {
      return new Promise(function (resolve, reject) {
        worker.get(key).thenExternal(resolve, reject);
      });
    }

    return getWorkerValue(window.html2pdf().set(options).from(pages[0]).toPdf(), 'pdf')
      .then(function (pdf) {
        return pages.slice(1).reduce(function (previous, section) {
          return previous.then(function () {
            return getWorkerValue(window.html2pdf().set(options).from(section).toCanvas(), 'canvas')
              .then(function (canvas) {
                var width = pdf.internal.pageSize.getWidth();
                var height = width * canvas.height / canvas.width;
                var scale = width * options.html2canvas.scale / canvas.width;
                var bounds = section.getBoundingClientRect();
                pdf.addPage();
                pdf.addImage(canvas.toDataURL('image/jpeg', options.image.quality), 'JPEG', 0, 0, width, height);
                section.querySelectorAll('a[href]').forEach(function (anchor) {
                  Array.prototype.forEach.call(anchor.getClientRects(), function (rect) {
                    pdf.link((rect.left - bounds.left) * scale, (rect.top - bounds.top) * scale,
                      rect.width * scale, rect.height * scale, { url: anchor.href });
                  });
                });
              });
          });
        }, Promise.resolve()).then(function () {
          pdf.save(filename);
        });
      });
  }

  function embedPdfImages(imagesToEmbed) {
    var embedded = new Map();
    return Promise.all(imagesToEmbed.map(function (image) {
      var source = image.currentSrc || image.src;
      if (!embedded.has(source)) {
        embedded.set(source, image.decode().then(function () {
          var canvas = document.createElement('canvas');
          canvas.width = image.naturalWidth;
          canvas.height = image.naturalHeight;
          var context = canvas.getContext('2d');
          if (!context || !canvas.width || !canvas.height) throw new Error('Invalid image');
          context.drawImage(image, 0, 0);
          return canvas.toDataURL('image/png');
        }));
      }
      return embedded.get(source).then(function (data) {
        image.src = data;
        return image.decode();
      }).catch(function (error) {
        console.error('Could not embed PDF image', error);
        if (image.classList.contains('pdf-map-automatic')) {
          throw new Error('Could not load the venue map from swisstopo. Try again.');
        }
        throw new Error('Could not load the badge for ' + get('club') + '. Check your connection and try again.');
      });
    }));
  }

  function render(venueMap) {
    var doc = element('div', undefined, 'pdf-document');
    var all = Array.prototype.slice.call(eventsNode.querySelectorAll('.event-card')).filter(function (card) {
      return card.querySelector('input[type="checkbox"]').checked;
    });
    var cover = page(doc);
    cover.classList.add('pdf-cover');
    if (get('tableBanner') === 'multitable') cover.classList.add('pdf-cover-multitable');
    var hero = append(cover, 'div', undefined, 'pdf-hero');
    var heroBackground = append(hero, 'div', undefined, 'pdf-hero-background');
    heroBackground.style.backgroundImage = 'linear-gradient(90deg, rgba(18, 19, 23, .88), rgba(18, 19, 23, .25)), url("' + (images.coverImage || 'cover.png') + '")';
    var heroKicker = 'SWISS TABLESOCCER SERIES';
    if (get('status') !== 'none') heroKicker += '  /  ITSF ' + get('status');
    append(hero, 'p', heroKicker, 'pdf-hero-kicker');
    append(hero, 'h1', get('name'));
    append(hero, 'p', get('town'), 'pdf-hero-town');
    var registrationLink = append(hero, 'div', undefined, 'pdf-cover-link');
    link(registrationLink, 'REGISTER  →', get('registration')).className = 'pdf-register-button';
    var coverDetails = append(cover, 'div', undefined, 'pdf-cover-details');
    var dates = append(coverDetails, 'div', undefined, 'pdf-cover-dates');
    paragraph(dates, coverDate(get('date1')), get('programme1'));
    paragraph(dates, coverDate(get('date2')), get('programme2'));
    var details = append(coverDetails, 'div', undefined, 'pdf-cover-facts');
    var prizeBlock = paragraph(details, 'GUARANTEED PRIZE MONEY', 'CHF ' + get('prize'));
    prizeBlock.classList.add('pdf-prize');
    var organiser = append(details, 'div', undefined, 'pdf-organiser');
    paragraph(organiser, 'ORGANISED BY', get('club'));
    var badge = append(organiser, 'img', undefined, 'pdf-club-badge');
    badge.crossOrigin = 'anonymous';
    badge.src = clubImageUrl(clubs.find(function (club) { return club.name === get('club'); }));
    badge.alt = get('club') + ' badge';
    paragraph(details, 'VENUE', get('venue') + '\n' + get('address'));
    paragraph(details, 'TABLES', tableBreakdown());
    var coverBottom = append(cover, 'div', undefined, 'pdf-cover-bottom');
    var tableImage = get('tableBanner');
    if (['leonhart', 'garlando', 'ullrich', 'multitable'].indexOf(tableImage) !== -1) {
      var models = tableImage === 'multitable' ? ['leonhart', 'garlando', 'ullrich'] : [tableImage];
      var tableImages = append(coverBottom, 'div', undefined, 'pdf-table-images');
      models.forEach(function (model) {
        var imageContainer = append(tableImages, 'div');
        var image = append(imageContainer, 'img');
        image.src = 'table-images/' + model + '.png';
        image.alt = model + ' table';
      });
    }
    footer(cover);

    [1, 2].forEach(function (day) {
      var section = page(doc, eventDate(get('date' + day)) + ' · Events');
      section.classList.add('pdf-events');
      var selected = all.filter(function (card) { return Number(card.dataset.day) === day; });
      var eligibilityNotes = [];
      selected.forEach(function (card) {
        var note = eventValue(card, 'eligibilityNote');
        if (note && eligibilityNotes.indexOf(note) === -1) eligibilityNotes.push(note);
      });
      eventTable(section, selected, [
        ['Who can play?', 'eligibility'],
        ['Qualification phase', 'qualification'],
        [(day === 1 ? 'Qualified teams' : 'Qualified players') + (selected.length ? footnoteNumber(eligibilityNotes.length + 1) : ''), 'qualified'],
        ['Elimination phase', 'elimination'],
        [(day === 1 ? 'Maximum teams' : 'Maximum players') + (selected.length ? footnoteNumber(eligibilityNotes.length + 2) : ''), 'capacity']
      ], undefined, eligibilityNotes);
      eligibilityNotes.forEach(function (note, index) {
        append(section, 'p', footnoteNumber(index + 1) + ' ' + note, 'pdf-note');
      });
      if (selected.length) {
        append(section, 'p', footnoteNumber(eligibilityNotes.length + 1) + ' Women and senior players may participate in their category and Open eliminations when qualified; female seniors must choose between women and senior eliminations.', 'pdf-note');
        append(section, 'p', footnoteNumber(eligibilityNotes.length + 2) + ' If fewer than 6 players or teams enter, qualification rounds are adjusted under the individual sport regulations.', 'pdf-note');
      }
      [
        'Best of 3: first to win two sets to 5. Best of 5: first to win three sets to 5. The final set requires a two-goal lead, up to 8 goals (10 when playing one set to 7).',
        'In case of delays, the tournament administration may adapt the schedule or format in accordance with the regulations.'
      ].forEach(function (note) { append(section, 'p', note, 'pdf-note'); });
      if (form.elements.seeding.checked) append(section, 'p', 'For each discipline, one team from the ITSF rankings is seeded for every eight teams. Seedings are announced five days before the tournament.', 'pdf-note pdf-seeding-note');
      footer(section);
    });

    [1, 2].forEach(function (day) {
      var section = page(doc, eventDate(get('date' + day)) + ' · Schedule & prizes');
      section.classList.add('pdf-schedule');
      var selected = all.filter(function (card) { return Number(card.dataset.day) === day; });
      var amateurEvents = selected.filter(function (card) { return card.dataset.index === '4' || card.dataset.index === '10'; });
      var licenceNoteMarker = amateurEvents.length ? '⁴' : '³';
      if (!selected.length) append(section, 'p', 'HALL OPENING  /  ' + get('opening' + day), 'pdf-highlight');
      eventTable(section, selected, [
        ['Hall opening', null],
        ['Registration closes¹', 'closes'],
        ['Qualification starts¹', 'starts'],
        ['Entry fee / person²', 'fee'],
        ['Licence required?' + licenceNoteMarker, 'licence'],
        ['Prize total (CHF)', 'eventPrize'],
        ['Distribution (CHF)', 'distribution']
      ], get('opening' + day));
      append(section, 'p', 'A substitute may register in place of another player. Late arrivals must report personally to the tournament administration and pay a CHF ' + get('lateFee') + ' fee. Players who do not report at least 15 minutes before the discipline starts will be excluded.', 'pdf-note');
      append(section, 'p', '¹ Times are approximate and may change depending on tournament progress.', 'pdf-note');
      append(section, 'p', '² Please pay in advance; payment on site incurs an additional CHF ' + onsiteFee + ' fee.', 'pdf-note');
      if (amateurEvents.length) {
        append(section, 'p', '³ ' + amateurEvents.map(function (card) {
          return eventValue(card, 'eventName') + ': ' + eventValue(card, 'fee') + ' per person. ' + eventValue(card, 'feeDetails');
        }).join(' '), 'pdf-note');
      }
      append(section, 'p', licenceNoteMarker + ' Players without a valid STF licence pay a CHF ' + get('licenceFee') + ' tournament fee, unless they only play amateur events.', 'pdf-note');
      if (get('scheduleNotes')) append(section, 'p', get('scheduleNotes'), 'pdf-note');
      footer(section);
    });

    var referee = page(doc, 'Table 3 · Passive refereeing');
    var refereeGrid = append(referee, 'div', undefined, 'pdf-columns');
    var refereeIntro = append(refereeGrid, 'div', undefined, 'pdf-panel pdf-panel-dark');
    append(refereeIntro, 'div', '03', 'pdf-big-number');
    append(refereeIntro, 'p', 'A FAIR GAME, TOGETHER', 'pdf-panel-label');
    append(refereeIntro, 'p', 'Passive refereeing is available free of charge.', 'pdf-panel-lead');
    var refereeDetails = append(refereeGrid, 'div', undefined, 'pdf-panel');
    paragraph(refereeDetails, 'Before the match', 'As part of the referee programme, Table 3 can be supervised by a passive referee free of charge. Players may decline the referee before the match starts.');
    paragraph(refereeDetails, 'During the match', 'A passive referee will not call fouls or make decisions unless a disagreement arises and a player consults the referee.');
    paragraph(refereeDetails, 'Join the community', 'Start your theoretical training and become part of the STF referee community.');
    link(refereeDetails, 'Learn more about the STF referee programme →', 'https://referee.swisstablesoccer.ch/');
    footer(referee);

    var registrationTexts = [
      ['Registration via Coral', 'Places are limited and advance registration is mandatory. Registrations are considered in order of receipt.', 'Registration deadline', 'Payment', 'Pay in advance using the details in this package. Payment on site is possible up to 30 minutes before the discipline starts and incurs an additional CHF ' + onsiteFee + ' fee. Participants playing both doubles and singles must pay the full fee by the doubles check-in on the first day.', 'Late arrival and non-appearance', 'If the fee has not been paid 30 minutes before the start, an additional CHF ' + get('lateFee') + ' fee applies unless there is still a queue. Before the deadline, cancel through Coral. After the deadline, notify the organiser with your name, disciplines and reason. Fees remain due and may not be refunded; failure to notify may result in a ban.'],
      ['Anmeldung über Coral', 'Die Startplätze sind beschränkt. Eine Voranmeldung ist Pflicht; Anmeldungen werden nach Eingang berücksichtigt.', 'Anmeldeschluss', 'Bezahlung', 'Bitte im Voraus gemäss den Angaben in diesem Paket bezahlen. Die Bezahlung vor Ort ist bis 30 Minuten vor Disziplinbeginn möglich und kostet zusätzlich CHF ' + onsiteFee + '. Wer Doppel und Einzel spielt, bezahlt die gesamte Gebühr spätestens bei der Anmeldung zum Doppel am ersten Tag.', 'Verspätung und Nichterscheinen', 'Wer die Gebühr nicht 30 Minuten vor Beginn bezahlt hat, bezahlt zusätzlich CHF ' + get('lateFee') + ', sofern keine Warteschlange mehr besteht. Vor Anmeldeschluss über Coral abmelden. Danach den Veranstalter mit Name, Disziplinen und Grund informieren. Gebühren bleiben geschuldet und können nicht zurückerstattet werden; bei unterlassener Meldung kann eine Sperre erfolgen.'],
      ['Inscription sur Coral', 'Les places sont limitées et une inscription préalable est obligatoire. Les inscriptions sont prises en compte dans leur ordre de réception.', 'Date limite d’inscription', 'Paiement', 'Veuillez payer à l’avance selon les informations de ce dossier. Le paiement sur place est possible jusqu’à 30 minutes avant le début de la discipline, avec un supplément de CHF ' + onsiteFee + '. Les participants aux doubles et aux simples paient la totalité au plus tard lors du contrôle des doubles le premier jour.', 'Retard et absence', 'Si les frais ne sont pas payés 30 minutes avant le début, un supplément de CHF ' + get('lateFee') + ' est dû, sauf s’il reste une file d’attente. Avant la date limite, se désinscrire sur Coral. Ensuite, informer l’organisateur du nom, des disciplines et du motif. Les frais restent dus et ne sont pas remboursables ; une absence de notification peut entraîner une suspension.'],
      ['Iscrizione tramite Coral', 'I posti sono limitati e l’iscrizione anticipata è obbligatoria. Le iscrizioni sono considerate in ordine di arrivo.', 'Termine d’iscrizione', 'Pagamento', 'Pagare in anticipo secondo le informazioni contenute in questo dossier. Il pagamento sul posto è possibile fino a 30 minuti prima dell’inizio della disciplina, con un supplemento di CHF ' + onsiteFee + '. Chi partecipa al doppio e al singolo deve pagare l’intera quota al più tardi al controllo delle presenze del doppio il primo giorno.', 'Ritardo e mancata presentazione', 'Se la quota non è stata pagata 30 minuti prima dell’inizio, si applica un supplemento di CHF ' + get('lateFee') + ', salvo in presenza di una coda. Prima del termine, annullare l’iscrizione su Coral. Dopo il termine, informare l’organizzatore indicando nome, discipline e motivo. Le quote restano dovute e potrebbero non essere rimborsate; la mancata comunicazione può comportare una sospensione.']
    ];
    var registrationHelpLabels = [
      'Registration guide & licence information →',
      'Anleitung zur Anmeldung & Lizenzinformationen →',
      'Guide d’inscription et informations sur les licences →',
      'Guida all’iscrizione e informazioni sulle licenze →'
    ];
    var registrationButtonLabels = ['REGISTER →', 'ANMELDEN →', 'S’INSCRIRE →', 'ISCRIVITI →'];
    var registrationLocales = ['en-GB', 'de-CH', 'fr-CH', 'it-CH'];
    registrationTexts.forEach(function (content, index) {
      var section = page(doc, content[0]);
      var registrationGrid = append(section, 'div', undefined, 'pdf-columns');
      var registrationLeft = append(registrationGrid, 'div', undefined, 'pdf-registration-left');
      var registrationIntro = append(registrationLeft, 'div', undefined, 'pdf-panel pdf-panel-dark');
      var registrationDeadline = paragraph(registrationIntro, content[2], deadline(registrationLocales[index]));
      registrationDeadline.classList.add('pdf-registration-deadline');
      append(registrationIntro, 'p', content[1]);
      link(registrationIntro, registrationButtonLabels[index], get('registration')).className = 'pdf-register-button';
      var coralCard = append(registrationLeft, 'div', undefined, 'pdf-panel pdf-coral-card');
      var coralLink = link(coralCard, undefined, get('registration'));
      coralLink.className = 'pdf-coral-logo';
      var coralLogo = append(coralLink, 'img');
      coralLogo.src = '../assets/img/coral-logo.png';
      coralLogo.alt = 'Register on Coral';
      var registrationDetails = append(registrationGrid, 'div', undefined, 'pdf-panel pdf-registration-details');
      paragraph(registrationDetails, content[3], content[4]);
      paragraph(registrationDetails, content[5], content[6]);
      var registrationHelp = append(registrationDetails, 'p', undefined, 'pdf-registration-help');
      link(registrationHelp, registrationHelpLabels[index], 'https://register.swisstablesoccer.ch');
      footer(section);
    });

    var payment = page(doc, 'Payment · Zahlung · Paiement · Pagamento');
    var paymentGrid = append(payment, 'div', undefined, 'pdf-columns');
    if (images.paymentImage) {
      var paymentQr = append(paymentGrid, 'div', undefined, 'pdf-panel pdf-payment-qr-card');
      var paymentImage = document.createElement('img');
      paymentImage.src = images.paymentImage;
      paymentImage.alt = 'TWINT payment QR code';
      paymentImage.className = 'pdf-payment-qr';
      paymentQr.appendChild(paymentImage);
    }
    var paymentRight = append(paymentGrid, 'div', undefined, 'pdf-payment-right');
    var paymentInfo = append(paymentRight, 'div', undefined, 'pdf-panel pdf-payment-details');
    append(paymentInfo, 'h3', 'Payment details');
    if (get('paymentIban')) {
      append(paymentInfo, 'p', 'IBAN', 'pdf-payment-iban-label');
      append(paymentInfo, 'p', get('paymentIban'), 'pdf-payment-iban');
    }
    append(paymentInfo, 'p', get('payment'), 'pdf-payment-copy');
    var surcharge = append(paymentRight, 'div', undefined, 'pdf-panel pdf-payment-surcharge');
    var surchargeLabels = append(surcharge, 'div', undefined, 'pdf-payment-surcharge-labels');
    [
      ['🇬🇧', 'On-site payment'],
      ['🇩🇪', 'Bezahlung vor Ort'],
      ['🇫🇷', 'Paiement sur place'],
      ['🇮🇹', 'Pagamento sul posto']
    ].forEach(function (item) {
      var row = append(surchargeLabels, 'div', undefined, 'pdf-payment-surcharge-row');
      append(row, 'span', item[0], 'pdf-payment-surcharge-flag');
      append(row, 'span', item[1]);
    });
    append(surcharge, 'div', '+ CHF ' + onsiteFee, 'pdf-payment-surcharge-amount');
    footer(payment);

    var rules = [
      ['Remarks (EN)', 'Rules and regulations', 'ITSF rules and all STF regulations apply, including the individual sport, licence and administration fee regulations. See www.swisstablesoccer.ch.', 'Anti-doping and ethics', 'STF is a member of Swiss Olympic. Swiss Sport Integrity anti-doping regulations and the STF Ethics Charter apply.', 'Tournament administration', 'The administration may adjust the format or schedule when necessary, after consulting the individual sport regulations.', 'Photo and video', 'By registering, participants agree that STF may use photos and video and share them with partners. STF recording cameras cannot be used for video review; only a private camera or the official STF livestream may be used.', 'Exclusion', 'There is no right to a refund in case of exclusion or cancellation.'],
      ['Bemerkungen (DE)', 'Regelwerke', 'Es gelten die ITSF-Regeln und alle STF-Reglemente, insbesondere das Reglement Individualsport sowie die Lizenz- und Administrationsgebührenregelungen. Siehe www.swisstablesoccer.ch.', 'Antidoping und Ethik', 'Die STF ist Mitglied von Swiss Olympic. Es gelten die Antidoping-Regelungen von Swiss Sport Integrity und die Ethik-Charta der STF.', 'Turnierleitung', 'Die Turnierleitung kann bei Bedarf Format oder Zeitplan anpassen; zuerst ist das Reglement Individualsport zu konsultieren.', 'Foto und Video', 'Mit der Anmeldung stimmen die Teilnehmenden der Nutzung von Foto- und Filmaufnahmen durch die STF und der Weitergabe an Partner zu. STF-Aufzeichnungskameras dürfen nicht für Videobeweise verwendet werden; zulässig sind private Kameras oder der offizielle STF-Livestream.', 'Ausschluss', 'Bei Ausschluss oder Abmeldung besteht kein Anspruch auf Rückerstattung.'],
      ['Remarques (FR)', 'Règles et règlements', 'Les règles ITSF et tous les règlements STF s’appliquent, notamment le règlement sport individuel et les règles sur les licences et frais administratifs. Voir www.swisstablesoccer.ch.', 'Antidopage et éthique', 'La STF est membre de Swiss Olympic. Les règles antidopage de Swiss Sport Integrity et la charte éthique de la STF s’appliquent.', 'Direction du tournoi', 'La direction peut adapter le format ou les horaires si nécessaire, après consultation du règlement sport individuel.', 'Photos et vidéos', 'En s’inscrivant, les participants acceptent que la STF utilise les photos et vidéos et les transmette à ses partenaires. Les caméras STF destinées à l’enregistrement ne peuvent servir à un examen vidéo ; seules une caméra privée ou la diffusion officielle STF sont admises.', 'Exclusion', 'Aucun remboursement n’est dû en cas d’exclusion ou d’annulation.'],
      ['Osservazioni (IT)', 'Regole e regolamenti', 'Si applicano le regole ITSF e tutti i regolamenti STF, in particolare quelli sullo sport individuale, le licenze e le tasse amministrative. Vedere www.swisstablesoccer.ch.', 'Antidoping ed etica', 'La STF è membro di Swiss Olympic. Si applicano le norme antidoping di Swiss Sport Integrity e la Carta etica della STF.', 'Direzione del torneo', 'La direzione può modificare il formato o gli orari se necessario, dopo aver consultato il regolamento dello sport individuale.', 'Foto e video', 'Con l’iscrizione, i partecipanti accettano che la STF utilizzi foto e video e li condivida con i partner. Le telecamere STF destinate alle registrazioni non possono essere utilizzate per la verifica video; sono ammesse solo telecamere private o la diretta ufficiale STF.', 'Esclusione', 'In caso di esclusione o rinuncia non è previsto alcun rimborso.']
    ];
    var dressCodeTexts = [
      ['Dress code', 'Sportswear is mandatory for all players (e.g. no jeans). Non-compliance may lead to exclusion from the tournament.'],
      ['Kleiderordnung', 'Für alle Spielerinnen und Spieler gilt die Kleiderordnung. Sportliche Kleidung ist erforderlich (z. B. keine Jeans). Zuwiderhandlungen können zum Ausschluss führen.'],
      ['Code vestimentaire', 'Une tenue sportive est obligatoire pour tous les joueurs et joueuses (par ex. pas de jeans). Tout manquement peut entraîner une exclusion.'],
      ['Abbigliamento', 'L’abbigliamento sportivo è obbligatorio per tutti i giocatori (per esempio, niente jeans). Il mancato rispetto può comportare l’esclusione dal torneo.']
    ];
    var ethicsLinks = [
      ['Swiss Sport Integrity anti-doping regulations', 'STF Ethics Charter', 'en'],
      ['Antidoping-Regelungen von Swiss Sport Integrity', 'Ethik-Charta', 'de'],
      ['règles antidopage de Swiss Sport Integrity', 'charte éthique', 'fr'],
      ['norme antidoping di Swiss Sport Integrity', 'Carta etica', 'it']
    ];
    var remarksFlags = ['🇬🇧', '🇩🇪', '🇫🇷', '🇮🇹'];
    rules.forEach(function (content, index) {
      var section = page(doc, content[0].replace(/ \([A-Z]{2}\)$/, ''));
      var heading = section.querySelector('h2');
      heading.appendChild(document.createTextNode(' '));
      append(heading, 'span', remarksFlags[index], 'pdf-remarks-flag');
      var rulesGrid = append(section, 'div', undefined, 'pdf-rules');
      for (var i = 1; i < content.length; i += 2) {
        var text = content[i + 1];
        var block = paragraph(rulesGrid, content[i], i === 1 ? text.replace('www.swisstablesoccer.ch', 'swisstablesoccer.ch') : text);
        if (i === 1) {
          var description = block.querySelector('p');
          var parts = description.textContent.split('swisstablesoccer.ch');
          description.textContent = parts[0];
          link(description, 'swisstablesoccer.ch', 'https://swisstablesoccer.ch');
          if (parts.length > 1) description.appendChild(document.createTextNode(parts[1]));
        }
        if (i === 3) {
          var ethicsDescription = block.querySelector('p');
          var antiDopingParts = text.split(ethicsLinks[index][0]);
          var ethicsParts = antiDopingParts[1].split(ethicsLinks[index][1]);
          ethicsDescription.textContent = antiDopingParts[0];
          link(ethicsDescription, ethicsLinks[index][0], 'https://swisstablesoccer.ch/anti-doping/');
          ethicsDescription.appendChild(document.createTextNode(ethicsParts[0]));
          link(ethicsDescription, ethicsLinks[index][1], 'https://swisstablesoccer.ch/documents/?doc=ethik-charta-' + ethicsLinks[index][2] + '.md');
          ethicsDescription.appendChild(document.createTextNode(ethicsParts[1]));
        }
      }
      paragraph(rulesGrid, dressCodeTexts[index][0], dressCodeTexts[index][1]);
      footer(section);
    });

    var travel = page(doc, 'Travel and accommodation');
    var travelGrid = append(travel, 'div', undefined, 'pdf-columns');
    var travelVenue = append(travelGrid, 'div', undefined, 'pdf-panel pdf-panel-dark pdf-travel-venue');
    paragraph(travelVenue, 'Venue', get('venue') + '\n' + get('address'));
    var travelDetails = append(travelGrid, 'div', undefined, 'pdf-panel');
    paragraph(travelDetails, 'Public transport', get('transport'));
    paragraph(travelDetails, 'Car & parking', get('parking'));
    if (get('hotels')) paragraph(travelDetails, 'Accommodation', get('hotels'));
    if (images.mapImage || venueMap) {
      var mapContainer = append(travelVenue, 'div', undefined, 'pdf-venue-map');
      var mapImage = document.createElement('img');
      if (venueMap) {
        mapImage.crossOrigin = 'anonymous';
        mapImage.className = 'pdf-map-automatic';
      }
      else mapImage.className = 'pdf-map-upload';
      mapImage.src = images.mapImage || venueMap.url;
      mapImage.alt = 'Venue map';
      mapContainer.appendChild(mapImage);
      if (venueMap) {
        append(mapContainer, 'span', undefined, 'pdf-venue-map-marker');
        append(mapContainer, 'span', '© Data: swisstopo', 'pdf-venue-map-credit');
        append(travelVenue, 'p', 'Map location: ' + venueMap.label, 'pdf-map-match');
      }
    }
    footer(travel);

    var contact = page(doc, 'Contact');
    var contactGrid = append(contact, 'div', undefined, 'pdf-columns');
    var contactClub = clubs.find(function (club) { return club.name === get('club'); });
    var logoPanel = append(contactGrid, 'div', undefined, 'pdf-panel pdf-contact-logo-panel');
    var contactLogo = append(logoPanel, 'img', undefined, 'pdf-contact-logo');
    contactLogo.crossOrigin = 'anonymous';
    contactLogo.src = clubImageUrl(contactClub);
    contactLogo.alt = contactClub.name + ' logo';
    var contactDetails = append(contactGrid, 'div', undefined, 'pdf-panel pdf-contact-details');
    paragraph(contactDetails, 'ORGANISING CLUB', contactClub.name);
    if (typeof contactClub.status === 'string' && contactClub.status.trim()) paragraph(contactDetails, 'Status', contactClub.status.trim());
    if (get('contact')) paragraph(contactDetails, 'Tournament contact', get('contact'));
    [['Email', 'email'], ['Website', 'website']].forEach(function (item) {
      var values = effectiveClubContacts(contactClub, item[1]);
      if (!values.length) return;
      var block = append(contactDetails, 'div', undefined, 'pdf-block');
      append(block, 'h3', item[0]);
      values.forEach(function (value) {
        var line = append(block, 'p');
        link(line, value, item[1] === 'email' ? 'mailto:' + value : clubWebsiteUrl(value));
      });
    });
    footer(contact);
    return doc;
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    message.textContent = '';
    if (get('date2') < get('date1')) {
      message.textContent = 'The second day must not be before the first day.';
      return;
    }
    validateFirstDay();
    if (form.elements.date1.validationMessage) {
      message.textContent = form.elements.date1.validationMessage;
      form.elements.date1.reportValidity();
      return;
    }
    if (!eventsNode.querySelector('input[type="checkbox"]:checked')) {
      message.textContent = 'Include at least one discipline.';
      return;
    }
    var club = clubs.find(function (member) { return member.name === get('club'); });
    if (!selectedClubReady) {
      message.textContent = 'Club details are not loaded. Wait for the lookup or retry it.';
      return;
    }
    if (!clubImageUrl(club)) {
      message.textContent = 'The selected club has no valid badge image. Please select a club with a badge.';
      return;
    }
    if (typeof window.html2pdf !== 'function') {
      message.textContent = 'The PDF library could not be loaded. Check your connection and try again.';
      return;
    }
    button.disabled = true;
    message.textContent = 'Generating PDF…';
    Promise.resolve().then(prepareVenueMap).then(function (venueMap) {
      root.replaceChildren(render(venueMap));
      var coverImage = new Image();
      coverImage.src = images.coverImage || 'cover.png';
      var pdfImages = Array.prototype.slice.call(root.querySelectorAll('img')).concat(coverImage);
      return Promise.all(pdfImages.map(function (image) {
        return image.decode().catch(function (error) {
          if (image.classList.contains('pdf-club-badge') || image.classList.contains('pdf-contact-logo')) {
            throw new Error('Could not load the badge for ' + get('club') + '. Check your connection and try again.');
          }
          if (image.classList.contains('pdf-map-automatic')) {
            throw new Error('Could not load the venue map from swisstopo. Try again.');
          }
          throw error;
        });
      })).then(function () {
        return embedPdfImages(Array.prototype.slice.call(root.querySelectorAll('.pdf-club-badge, .pdf-contact-logo, .pdf-map-automatic')));
      });
    }).then(function () {
      var tooLong = Array.prototype.find.call(root.querySelectorAll('.pdf-page'), function (section) {
        var bounds = section.getBoundingClientRect();
        var footerBounds = section.querySelector('.pdf-footer').getBoundingClientRect();
        return section.scrollHeight > section.clientHeight ||
          footerBounds.bottom > bounds.bottom - 24 ||
          Array.prototype.some.call(section.children, function (child) {
            return !child.classList.contains('pdf-footer') && child.getBoundingClientRect().bottom > footerBounds.top;
          }) ||
          Array.prototype.some.call(section.querySelectorAll('.pdf-panel, .pdf-hero, .pdf-cover-details, .pdf-table, .pdf-rules'), function (node) {
            return node.scrollHeight > node.clientHeight + 1;
          });
      });
      if (tooLong) {
        var title = tooLong.querySelector('h1, h2');
        throw new Error('The content on "' + (title ? title.textContent : 'the cover') + '" is too long for one page. Please shorten the corresponding entries.');
      }
      var filename = 'info-package-' + get('name').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() + '.pdf';
      return exportPdf(Array.prototype.slice.call(root.querySelectorAll('.pdf-page')), filename);
    }).then(function () {
      message.textContent = 'PDF downloaded. Please review it before publishing.';
    }).catch(function (error) {
      console.error('PDF generation failed', error);
      message.textContent = error.message && (error.message.indexOf('The content on "') === 0 || error.message.indexOf('Could not load the badge for ') === 0 || error.message.indexOf('Could not load the venue map') === 0 || error.message.indexOf('Venue lookup') === 0 || error.message.indexOf('No venue address') === 0 || error.message.indexOf('Select the matching venue') === 0 || error.message.indexOf('The venue address changed') === 0)
        ? error.message
        : 'Could not generate the PDF. Check that the images loaded and try again.';
    }).then(function () {
      root.replaceChildren();
      button.disabled = false;
    });
  });

  form.addEventListener('invalid', function (event) {
    var details = event.target.closest('details');
    if (details) details.open = true;
  }, true);
}());
