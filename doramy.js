(function () {
    'use strict';

    var DORAMY_BASE = 'https://doramy.club';
    var DORAMY_MIRROR = 'https://kumiho.one';

    function getRecentDate(monthsAgo) {
        var d = new Date();
        d.setMonth(d.getMonth() - monthsAgo);
        return d.toISOString().split('T')[0];
    }

    var recentAirDate = getRecentDate(4);
    var currentYearStart = (new Date().getFullYear() - 1) + '-01-01';

    // =========================================================================
    // 1. ФОРМУВАННЯ КАНОНІЧНИХ URL БЕЗ КІНЦЕВОГО СЛЕША (ЗА СПЕЦИФІКАЦІЄЮ САЙТУ)
    // =========================================================================
    function buildDcUrl(baseDomain, path, page) {
        var clean = (path || '').replace(/^\/+|\/+$/g, '');
        var url = baseDomain;
        if (clean) url += '/' + clean;
        if (page && page > 1) url += '/page/' + page;
        // Тільки корінь головної сторінки має слеш, усі інші маршрути — без слеша в кінці
        if (!clean && (!page || page <= 1)) url += '/';
        return url;
    }

    // Перевірка, чи отримали ми реальну сторінку з картками (або валідну сторінку без 404)
    function isValidDcHtml(str) {
        if (typeof str !== 'string' || str.length < 800) return false;
        if (str.indexOf('class="o404"') !== -1 || str.indexOf('nenaydeno') !== -1) return false;
        return str.indexOf('post-list') !== -1 || str.indexOf('img-link') !== -1;
    }

    // =========================================================================
    // 2. КАСКАД ЗАВАНТАЖЕННЯ (Прямий APK -> Дзеркало kumiho.one -> CORS Проксі)
    // =========================================================================
    var dcCache = {};

    function fetchDcPage(path, page, onSuccess, onError, silent) {
        var cacheKey = (path || 'home') + '_p' + (page || 1);
        if (dcCache[cacheKey] && (Date.now() - dcCache[cacheKey].time < 15 * 60 * 1000)) {
            onSuccess(dcCache[cacheKey].html);
            return;
        }

        var primaryUrl = buildDcUrl(DORAMY_BASE, path, page);
        var mirrorUrl = buildDcUrl(DORAMY_MIRROR, path, page);

        var attempts = [
            // 1. Прямий нативний запит до doramy.club (Android APK)
            function (next) {
                var net = new Lampa.Reguest();
                net.timeout(7000);
                net.native(primaryUrl, function (res) {
                    if (isValidDcHtml(res)) {
                        dcCache[cacheKey] = { time: Date.now(), html: res };
                        onSuccess(res);
                    } else next();
                }, function () { next(); }, false, { dataType: 'text' });
            },
            // 2. Прямий нативний запит до офіційного дзеркала kumiho.one (якщо DNS провайдера блокує doramy.club)
            function (next) {
                var net = new Lampa.Reguest();
                net.timeout(7000);
                net.native(mirrorUrl, function (res) {
                    if (isValidDcHtml(res)) {
                        dcCache[cacheKey] = { time: Date.now(), html: res };
                        onSuccess(res);
                    } else next();
                }, function () { next(); }, false, { dataType: 'text' });
            },
            // 3. Проксі CodeTabs
            function (next) {
                var proxyUrl = 'https://api.codetabs.com/v1/proxy?quest=' + encodeURIComponent(primaryUrl);
                var net = new Lampa.Reguest();
                net.timeout(12000);
                net.native(proxyUrl, function (res) {
                    if (isValidDcHtml(res)) {
                        dcCache[cacheKey] = { time: Date.now(), html: res };
                        onSuccess(res);
                    } else next();
                }, function () { next(); }, false, { dataType: 'text' });
            },
            // 4. Проксі AllOrigins (JSON обгортка)
            function (next) {
                var proxyUrl = 'https://api.allorigins.win/get?url=' + encodeURIComponent(primaryUrl);
                var net = new Lampa.Reguest();
                net.timeout(12000);
                net.native(proxyUrl, function (res) {
                    var html = (res && res.contents) ? res.contents : (typeof res === 'string' ? res : '');
                    if (isValidDcHtml(html)) {
                        dcCache[cacheKey] = { time: Date.now(), html: html };
                        onSuccess(html);
                    } else next();
                }, function () { next(); }, false, { dataType: 'json' });
            }
        ];

        function run(idx) {
            if (idx >= attempts.length) {
                if (!silent) {
                    Lampa.Noty.show('Doramy.club недоступний (перевірте підключення): /' + (path || ''));
                }
                onError();
                return;
            }
            attempts[idx](function () { run(idx + 1); });
        }

        run(0);
    }

    // =========================================================================
    // 3. ТОЧНИЙ ПАРСЕР ЗА РЕАЛЬНОЮ СТРУКТУРОЮ <section class="post-list">
    // =========================================================================
    function parseDoramyHtml(html) {
        var items = [];
        var seen = {};

        try {
            var parser = new DOMParser();
            var doc = parser.parseFromString(html, 'text/html');

            // Точний кореневий селектор картки
            var sections = doc.querySelectorAll('section.post-list');

            for (var i = 0; i < sections.length; i++) {
                var card = sections[i];

                var linkEl = card.querySelector('.img-link > a') || card.querySelector('.img-link a');
                if (!linkEl) continue;

                var href = linkEl.getAttribute('href') || '';
                if (!href || seen[href]) continue;

                var spanEl = linkEl.querySelector('span');
                var title = spanEl ? spanEl.textContent.trim() : linkEl.textContent.trim();
                if (!title) continue;

                var imgEl = linkEl.querySelector('img');
                var poster = imgEl ? (imgEl.getAttribute('src') || '') : '';
                if (poster && poster.indexOf('/') === 0) poster = DORAMY_BASE + poster;

                // Оригінальна назва (:scope > em, у старих WebView надійніше перебрати прямих дітей)
                var origTitle = '';
                for (var c = 0; c < card.children.length; c++) {
                    if (card.children[c].tagName === 'EM') {
                        origTitle = card.children[c].textContent.trim();
                        break;
                    }
                }

                // Країна, рік та жанри з першої таблиці (не .table-hom)
                var country = '';
                var year = '';
                var genresText = '';
                var metaTable = null;
                for (var t = 0; t < card.children.length; t++) {
                    if (card.children[t].tagName === 'TABLE' && !card.children[t].classList.contains('table-hom')) {
                        metaTable = card.children[t];
                        break;
                    }
                }
                if (metaTable) {
                    var uTags = metaTable.querySelectorAll('tr td u');
                    if (uTags.length >= 1) {
                        var line1 = uTags[0].textContent.trim(); // Напр. "Китай, 2026"
                        var ym = line1.match(/\b(19\d\d|20\d\d)\b/);
                        if (ym) year = ym[1];
                        country = line1.replace(/,?\s*(19\d\d|20\d\d)/, '').trim();
                    }
                    if (uTags.length >= 2) {
                        genresText = uTags[1].textContent.trim();
                    }
                }

                // Таблиця серій та перекладу (.table-hom)
                var totalEps = '';
                var dubEp = '';
                var subEp = '';
                var homRows = card.querySelectorAll('.table-hom tr');
                for (var r = 0; r < homRows.length; r++) {
                    var labelEl = homRows[r].querySelector('.i1');
                    if (!labelEl) continue;
                    var labelTxt = labelEl.textContent.trim();
                    var rowFull = homRows[r].textContent.replace(labelEl.textContent, '').trim();
                    var bNumEl = homRows[r].querySelector('.s2 b');
                    var epNum = bNumEl ? bNumEl.textContent.trim() : '';

                    if (labelTxt.indexOf('Сериал') !== -1) {
                        var tm = rowFull.match(/\d+/);
                        totalEps = tm ? tm[0] : rowFull;
                    } else if (labelTxt.indexOf('Озвучка') !== -1) {
                        dubEp = epNum || rowFull;
                    } else if (labelTxt.indexOf('Субтитры') !== -1) {
                        subEp = epNum || rowFull;
                    }
                }

                // Статус онгоїнгу (.status -> "Выходит") та позначка вебдорами (.mini-web)
                var statusEl = card.querySelector('.status');
                var isOngoing = statusEl && statusEl.textContent.trim().length > 0;
                var webEl = card.querySelector('.mini-web');
                var isWeb = webEl && webEl.textContent.trim().length > 0;

                // Рейтинг у топах (.average -> "9.77")
                var avgEl = card.querySelector('.average');
                var ratingStr = avgEl ? avgEl.textContent.trim().replace(',', '.') : '';
                var ratingVal = ratingStr ? parseFloat(ratingStr) : 0;

                // Формуємо компактний інформативний бейдж на постер
                var badgeParts = [];
                if (dubEp) {
                    badgeParts.push('Озв: ' + dubEp + (totalEps ? '/' + totalEps : ''));
                } else if (subEp) {
                    badgeParts.push('Суб: ' + subEp + (totalEps ? '/' + totalEps : ''));
                } else if (totalEps) {
                    badgeParts.push(totalEps + ' сер.');
                }
                if (isOngoing && !dubEp && !subEp) {
                    badgeParts.push('Онгоїнг');
                } else if (isWeb && badgeParts.length === 0) {
                    badgeParts.push('Веб');
                }
                var badgeText = badgeParts.join(' • ');

                // Перевіряємо, чи є наступна сторінка пагінації
                var hasNextPage = !!doc.querySelector('a.next.page-numbers');

                seen[href] = true;

                items.push({
                    id: 'dc_' + href.replace(/[^a-z0-9]/gi, '').slice(-18),
                    title: title,
                    name: title,
                    original_title: origTitle || title,
                    original_name: origTitle || title,
                    img: poster,
                    poster_path: poster,
                    release_year: year,
                    first_air_date: year ? (year + '-01-01') : '',
                    release_date: year ? (year + '-01-01') : '',
                    vote_average: ratingVal,
                    dc_rating: ratingStr,
                    dc_badge: badgeText,
                    dc_country: country,
                    dc_genres: genresText,
                    dc_ongoing: isOngoing,
                    dc_link: href,
                    dc_has_next: hasNextPage,
                    is_doramy_club: true
                });
            }
        } catch (e) {
            console.error('Doramy.club DOM parse error:', e);
        }

        return items;
    }

    // =========================================================================
    // 4. РОЗУМНИЙ ПЕРЕХІД У ПОВНУ КАРТКУ TMDB (ПО ОРИГІНАЛЬНІЙ НАЗВІ З <em> ТА РОКУ)
    // =========================================================================
    function openDoramyClubCard(card) {
        Lampa.Loading.start(function () {
            Lampa.Loading.stop();
        });

        var queries = [];
        // Пріоритет 1: точна оригінальна назва з тегу <em> (напр. "Xin Liao Zhai")
        if (card.original_name && card.original_name !== card.title) {
            var cleanOrig = card.original_name.split('/')[0].trim();
            if (cleanOrig) queries.push(cleanOrig);
        }
        // Пріоритет 2: локалізована назва з тегу <span>
        queries.push(card.title.split('/')[0].trim());

        function openTmdbItem(tmdbCard) {
            Lampa.Loading.stop();
            var mediaType = tmdbCard.media_type || (tmdbCard.first_air_date ? 'tv' : 'movie');
            Lampa.Activity.push({
                url: '',
                component: 'full',
                id: tmdbCard.id,
                method: mediaType,
                card: tmdbCard,
                source: 'tmdb'
            });
        }

        function trySearch(index) {
            if (index >= queries.length) {
                Lampa.Loading.stop();
                Lampa.Noty.show('У TMDB не знайдено за оригінальною назвою, відкриваємо пошук...');
                Lampa.Activity.push({
                    url: '',
                    title: 'Пошук: ' + card.title,
                    component: 'search',
                    search: card.title,
                    search_auto: true
                });
                return;
            }

            var q = encodeURIComponent(queries[index]);
            Lampa.Api.sources.tmdb.get('search/multi?query=' + q, {}, function (res) {
                var list = (res && res.results ? res.results : []).filter(function (r) {
                    return r.media_type === 'tv' || r.media_type === 'movie';
                });

                if (list.length === 0) {
                    trySearch(index + 1);
                    return;
                }

                // Фільтруємо за роком виходу з таблиці doramy.club (±1 рік на випадок різниці релізів)
                var yearMatched = list.filter(function (r) {
                    if (!card.release_year) return true;
                    var dateStr = r.first_air_date || r.release_date || '';
                    var rYear = parseInt(dateStr.substring(0, 4), 10);
                    var cYear = parseInt(card.release_year, 10);
                    return !rYear || Math.abs(rYear - cYear) <= 1;
                });

                var candidates = yearMatched.length > 0 ? yearMatched : list;

                if (candidates.length === 1) {
                    openTmdbItem(candidates[0]);
                } else {
                    var first = candidates[0];
                    var firstOrig = (first.original_name || first.original_title || '').toLowerCase();
                    var firstLoc = (first.name || first.title || '').toLowerCase();
                    var targetOrig = (card.original_name || '').toLowerCase();
                    var targetLoc = (card.title || '').toLowerCase();
                    var firstYear = (first.first_air_date || first.release_date || '').substring(0, 4);

                    if ((firstOrig === targetOrig || firstLoc === targetLoc) && (!card.release_year || firstYear === card.release_year)) {
                        openTmdbItem(first);
                    } else {
                        Lampa.Loading.stop();
                        var selectItems = candidates.slice(0, 8).map(function (c) {
                            var y = (c.first_air_date || c.release_date || '').substring(0, 4);
                            var typeLabel = c.media_type === 'movie' ? 'Фільм' : 'Серіал';
                            var countryCode = (c.origin_country && c.origin_country.length) ? ' [' + c.origin_country.join(',') + ']' : '';
                            var origSub = c.original_name || c.original_title || '';
                            return {
                                title: (c.name || c.title) + (y ? ' (' + y + ')' : ''),
                                subtitle: typeLabel + countryCode + (origSub ? ' • ' + origSub : '') + (c.vote_average ? ' • ★ ' + c.vote_average.toFixed(1) : ''),
                                tmdb_card: c
                            };
                        });

                        Lampa.Select.show({
                            title: card.title + (card.dc_rating ? ' (Doramy.club ★ ' + card.dc_rating + ')' : ''),
                            items: selectItems,
                            onSelect: function (selected) {
                                openTmdbItem(selected.tmdb_card);
                            }
                        });
                    }
                }
            }, function () {
                trySearch(index + 1);
            });
        }

        trySearch(0);
    }

    // Візуальне оформлення картки Doramy.club (прямий JPEG постер 340x470 + бейдж озвучки + оцінка .average)
    function patchDoramyCardInstance(cardInstance, elem) {
        if (!elem || !elem.is_doramy_club || !cardInstance) return;

        cardInstance.onEnter = function () {
            openDoramyClubCard(elem);
        };

        setTimeout(function () {
            try {
                var dom = cardInstance.render();
                if (!dom || !dom.length) return;

                var img = dom.find('img');
                if (img.length && elem.img) {
                    img.attr('src', elem.img);
                    img[0].onload = function () {
                        dom.find('.card__img').addClass('imageloaded');
                    };
                    dom.find('.card__img').addClass('imageloaded');
                }

                // Виводимо точний рейтинг .average (9.77) у штатний блок оцінки картки Lampa
                if (elem.dc_rating) {
                    var voteBox = dom.find('.card__vote');
                    if (voteBox.length) {
                        voteBox.text(elem.dc_rating).show();
                    } else {
                        dom.find('.card__view').append('<div class="card__vote">' + elem.dc_rating + '</div>');
                    }
                }

                // Виводимо прогрес озвучки/субтитрів ("Озв: 24/40") поверх постера
                if (elem.dc_badge) {
                    var ageBox = dom.find('.card__age');
                    if (ageBox.length) {
                        ageBox.text(elem.dc_badge).css({ display: 'block', background: 'rgba(0,0,0,0.75)', color: '#fff' });
                    }
                }

                // Рік і країна під назвою
                if (elem.release_year || elem.dc_country) {
                    var subInfo = [elem.release_year, elem.dc_country].filter(Boolean).join(' • ');
                    dom.find('.card__age-year').text(subInfo);
                }

                dom.off('hover:enter').on('hover:enter', function () {
                    openDoramyClubCard(elem);
                });
            } catch (e) {}
        }, 25);
    }

    // =========================================================================
    // 5. ПОВНИЙ КАТАЛОГ DORAMY.CLUB ІЗ ПАГІНАЦІЄЮ (/page/2, /page/3 ... по 10 карток)
    // =========================================================================
    function DoramyClubFullCategory(object) {
        var comp = new Lampa.InteractionCategory(object);
        var currentPage = 1;

        // Автоматичне підвантаження 2 сторінок за раз (20 карток), щоб екран ТВ був заповнений
        function loadTwoPages(startPage, onDone, onFail, silent) {
            fetchDcPage(object.dc_path || '', startPage, function (html1) {
                var items1 = parseDoramyHtml(html1);
                if (items1.length === 0) {
                    onFail();
                    return;
                }
                var hasMore1 = items1[0].dc_has_next;
                if (!hasMore1) {
                    onDone(items1, false);
                    return;
                }
                // Довантажуємо наступну сторінку (бо на 1 сторінці doramy.club лише 10 карток)
                fetchDcPage(object.dc_path || '', startPage + 1, function (html2) {
                    var items2 = parseDoramyHtml(html2);
                    var combined = items1.concat(items2);
                    var hasMore2 = items2.length > 0 ? items2[0].dc_has_next : false;
                    onDone(combined, hasMore2);
                }, function () {
                    onDone(items1, true);
                }, true);
            }, function () {
                onFail();
            }, silent);
        }

        comp.create = function () {
            var _this = this;
            this.activity.loader(true);
            currentPage = 1;

            loadTwoPages(1, function (items, hasNext) {
                currentPage = 2; // Ми вже завантажили сторінки 1 та 2 (20 карток)
                _this.activity.loader(false);
                _this.build({
                    results: items,
                    page: 1,
                    total_pages: hasNext ? 100 : 1
                });
            }, function () {
                _this.activity.loader(false);
                _this.empty();
            }, false);

            return this.render();
        };

        comp.nextPageReuest = function (obj, resolve, reject) {
            var nextStart = currentPage + 1;
            loadTwoPages(nextStart, function (items, hasNext) {
                currentPage = nextStart + 1;
                resolve({
                    results: items,
                    page: currentPage,
                    total_pages: hasNext ? currentPage + 10 : currentPage
                });
            }, function () {
                reject();
            }, true);
        };

        var origCardRender = comp.cardRender;
        comp.cardRender = function (obj, elem, card) {
            if (origCardRender) origCardRender.call(this, obj, elem, card);
            patchDoramyCardInstance(card, elem);
        };

        return comp;
    }

    // =========================================================================
    // 6. ПЕРЕВІРЕНІ ПОЛИЦІ: 3 ТОПИ + ОНОВЛЕННЯ DORAMY.CLUB + РОЗШИРЕНІ TMDB
    // =========================================================================
    var DORAMY_CATEGORIES = [
        // --- ПЕРЕВІРЕНІ РЕАЛЬНІ URL DORAMY.CLUB (ЗІ ЗВІТУ) ---
        {
            title: '🔥 Doramy.club: Топ місяця (з рейтингом сайту)',
            dc_path: 'top-months',
            is_dc: true
        },
        {
            title: '🏆 Doramy.club: Топ року (з рейтингом сайту)',
            dc_path: 'top-year',
            is_dc: true
        },
        {
            title: '👑 Doramy.club: Загальний Топ за весь час',
            dc_path: 'top',
            is_dc: true
        },
        {
            title: '🆕 Doramy.club: Свіжі серії та озвучка (Головна)',
            dc_path: '',
            is_dc: true
        },
        {
            title: '✨ Doramy.club: Новинки сезону',
            dc_path: '1-novinki',
            is_dc: true
        },
        {
            title: '🇰🇷 Doramy.club: Південна Корея',
            dc_path: 'strana/2-yuzhnaya-koreya',
            is_dc: true
        },
        {
            title: '🇨🇳 Doramy.club: Китай',
            dc_path: 'strana/2-kitaj',
            is_dc: true
        },
        {
            title: '🇯🇵 Doramy.club: Японія',
            dc_path: 'strana/1-yaponiya',
            is_dc: true
        },

        // --- TMDB ПОЛИЦІ ---
        {
            title: '📈 Зараз в тренді (TMDB Азія)',
            url: 'discover/tv?with_origin_country=KR|CN|JP|TW|TH&without_genres=16,10764,10767&sort_by=popularity.desc&vote_count.gte=15'
        },
        {
            title: '📺 Онгоїнги у світовому ефірі (TMDB)',
            url: 'discover/tv?with_origin_country=KR|CN|JP|TW|TH&without_genres=16,10764,10767&air_date.gte=' + recentAirDate + '&first_air_date.gte=' + currentYearStart + '&sort_by=popularity.desc&vote_count.gte=5'
        },
        {
            title: '🎬 K-Drama від Netflix',
            url: 'discover/tv?with_origin_country=KR&with_networks=213&without_genres=16&sort_by=popularity.desc&vote_count.gte=20'
        },
        {
            title: '🏅 Хіти телеканалу tvN (Південна Корея)',
            url: 'discover/tv?with_origin_country=KR&with_networks=866&without_genres=16&sort_by=popularity.desc&vote_count.gte=20'
        },
        {
            title: '💔 Романтика, драми та мелодрами (TMDB)',
            url: 'discover/tv?with_origin_country=KR|CN|JP|TW|TH&with_genres=18&without_genres=16,10764&sort_by=popularity.desc&vote_count.gte=30'
        },
        {
            title: '🕵️ Трилери, детективи та кримінал (TMDB)',
            url: 'discover/tv?with_origin_country=KR|CN|JP&with_genres=80|9648&without_genres=16&sort_by=popularity.desc&vote_count.gte=25'
        },
        {
            title: '🐉 Фентезі та містика (TMDB)',
            url: 'discover/tv?with_origin_country=KR|CN|JP&with_genres=10765&without_genres=16&sort_by=popularity.desc&vote_count.gte=20'
        },
        {
            title: '🎤 Корейські та азіатські реаліті-шоу',
            url: 'discover/tv?with_origin_country=KR|CN|JP&with_genres=10764&without_genres=16&sort_by=popularity.desc&vote_count.gte=10'
        },
        {
            title: '🎞️ Повнометражне азіатське кіно',
            url: 'discover/movie?with_origin_country=KR|CN|JP|TW|TH|HK&without_genres=16&sort_by=popularity.desc&vote_count.gte=80',
            is_movie: true
        }
    ];

    var ANIME_CATEGORIES = [
        {
            title: '🔥 Популярне Аніме зараз',
            url: 'discover/tv?with_origin_country=JP&with_genres=16&sort_by=popularity.desc&vote_count.gte=30'
        },
        {
            title: '📺 Аніме-онгоїнги (Нові серії)',
            url: 'discover/tv?with_origin_country=JP&with_genres=16&air_date.gte=' + recentAirDate + '&first_air_date.gte=' + currentYearStart + '&sort_by=popularity.desc&vote_count.gte=10'
        },
        {
            title: '⭐ Шедеври Аніме (Топ рейтингу)',
            url: 'discover/tv?with_origin_country=JP&with_genres=16&sort_by=vote_average.desc&vote_count.gte=400'
        },
        {
            title: '🐉 Дунхуа — Китайське аніме (Культивація та 3D)',
            url: 'discover/tv?with_origin_country=CN&with_genres=16&sort_by=popularity.desc&vote_count.gte=10'
        },
        {
            title: '⚔️ Сьонен, екшн та пригоди',
            url: 'discover/tv?with_origin_country=JP&with_genres=16,10759&sort_by=popularity.desc&vote_count.gte=50'
        },
        {
            title: '🌌 Ісекай, фентезі та фантастика',
            url: 'discover/tv?with_origin_country=JP&with_genres=16,10765&sort_by=popularity.desc&vote_count.gte=50'
        },
        {
            title: '💕 Романтика, драма та повсякденність',
            url: 'discover/tv?with_origin_country=JP&with_genres=16,18&without_genres=10759&sort_by=popularity.desc&vote_count.gte=40'
        },
        {
            title: '🕵️ Психологія, містика та детективи',
            url: 'discover/tv?with_origin_country=JP&with_genres=16,9648&sort_by=popularity.desc&vote_count.gte=40'
        },
        {
            title: '🎞️ Повнометражні Аніме-фільми (Популярні)',
            url: 'discover/movie?with_origin_country=JP&with_genres=16&sort_by=popularity.desc&vote_count.gte=100',
            is_movie: true
        },
        {
            title: '🏆 Найкращі повнометражні Аніме',
            url: 'discover/movie?with_origin_country=JP&with_genres=16&sort_by=vote_average.desc&vote_count.gte=400',
            is_movie: true
        }
    ];

    // =========================================================================
    // 7. ТОЧНЕ МЕНЮ ФІЛЬТРА DORAMY.CLUB (УСІ ПЕРЕВІРЕНІ МАРШРУТИ ЗІ ЗВІТУ)
    // =========================================================================
    function openCustomFilterDialog(defaultMode) {
        var isAnime = defaultMode === 'anime';

        var countries = isAnime ? [
            { title: '🇯🇵 Японія (Аніме)', val: 'JP' },
            { title: '🇨🇳 Китай (Дунхуа)', val: 'CN' },
            { title: '🇰🇷 Південна Корея', val: 'KR' },
            { title: '🌏 Вся Азія', val: 'JP|CN|KR' }
        ] : [
            { title: '🌐 Каталоги та Топи Doramy.club...', is_dc_menu: true },
            { title: '🌏 TMDB: Вся Азія (KR, CN, JP, TH, TW)', val: 'KR|CN|JP|TH|TW' },
            { title: '🇰🇷 TMDB: Тільки Південна Корея', val: 'KR' },
            { title: '🇨🇳 TMDB: Тільки Китай', val: 'CN' },
            { title: '🇯🇵 TMDB: Тільки Японія', val: 'JP' },
            { title: '🇹🇭 TMDB: Тільки Таїланд (Лакорни)', val: 'TH' },
            { title: '🇹🇼 TMDB: Тільки Тайвань', val: 'TW' }
        ];

        function openDoramyClubMenu() {
            // Усі шляхи точно відповідають звіту дослідження (без кінцевих слешів та з цифровими префіксами)
            var dcRoutes = [
                { title: '🔥 Топ місяця (з рейтингом)', path: 'top-months' },
                { title: '🏆 Топ року (з рейтингом)', path: 'top-year' },
                { title: '👑 Загальний Топ за весь час', path: 'top' },
                { title: '🆕 Головна (Свіжі оновлення серій)', path: '' },
                { title: '✨ Новинки', path: '1-novinki' },
                { title: '📺 Усі серіали', path: 'serialy' },
                { title: '🎞️ Повнометражні фільми', path: 'filmy' },
                { title: '🌺 Лакорни', path: 'lakorny' },
                { title: '🎙️ З озвучкою', path: 'perevod/russkaya-ozvuchka' },
                { title: '💬 Із субтитрами', path: 'perevod/subtitry' },
                { title: '🇰🇷 Країна: Південна Корея', path: 'strana/2-yuzhnaya-koreya' },
                { title: '🇨🇳 Країна: Китай', path: 'strana/2-kitaj' },
                { title: '🇯🇵 Країна: Японія', path: 'strana/1-yaponiya' },
                { title: '🇹🇭 Країна: Таїланд', path: 'strana/tailand' },
                { title: '🇹🇼 Країна: Тайвань', path: 'strana/1-tajvan' },
                { title: '💕 Жанр: Мелодрама', path: 'genre/melodrama' },
                { title: '🐉 Жанр: Фентезі', path: 'genre/fentezi' },
                { title: '🏯 Жанр: Історичний', path: 'genre/1-istoricheskij' },
                { title: '🕵️ Жанр: Детектив', path: 'genre/detektiv' },
                { title: '😂 Жанр: Комедія', path: 'genre/komediya' },
                { title: '🔪 Жанр: Трилер', path: 'genre/triller' }
            ];

            Lampa.Select.show({
                title: 'Каталог Doramy.club',
                items: dcRoutes,
                onSelect: function (route) {
                    Lampa.Activity.push({
                        url: '',
                        title: 'Doramy.club: ' + route.title,
                        component: 'doramy_club_full',
                        dc_path: route.path,
                        page: 1
                    });
                }
            });
        }

        var formats = [
            { title: '📺 Серіали', type: 'tv' },
            { title: '🎞️ Повнометражні фільми', type: 'movie' }
        ];

        var genresTv = [
            { title: 'Будь-який жанр', val: '' },
            { title: '💔 Драма / Мелодрама', val: '18' },
            { title: '😂 Комедія', val: '35' },
            { title: '🐉 Фантастика та Фентезі', val: '10765' },
            { title: '⚔️ Екшн та Пригоди', val: '10759' },
            { title: '🕵️ Детектив / Містика', val: '9648' },
            { title: '🔫 Кримінал', val: '80' }
        ];

        var genresMovie = [
            { title: 'Будь-який жанр', val: '' },
            { title: '💔 Драма', val: '18' },
            { title: '💕 Мелодрама / Романтика', val: '10749' },
            { title: '😂 Комедія', val: '35' },
            { title: '⚔️ Бойовик', val: '28' },
            { title: '🕵️ Трилер', val: '53' },
            { title: '🐉 Фентезі', val: '14' }
        ];

        var sorts = [
            { title: '🔥 За популярністю', val: 'popularity.desc', votes: 10 },
            { title: '⭐ За найвищим рейтингом', val: 'vote_average.desc', votes: 100 },
            { title: '📅 За датою виходу (Новіші перші)', val: 'first_air_date.desc', votes: 3 }
        ];

        var periods = [
            { title: 'За весь час', gte: '', lte: '' },
            { title: '2025–2026 (Свіжі новинки)', gte: '2025-01-01', lte: '' },
            { title: '2020–2024', gte: '2020-01-01', lte: '2024-12-31' },
            { title: '2015–2019', gte: '2015-01-01', lte: '2019-12-31' },
            { title: 'До 2015 (Класика)', gte: '', lte: '2014-12-31' }
        ];

        Lampa.Select.show({
            title: '1/5: Джерело або країна',
            items: countries,
            onSelect: function (country) {
                if (country.is_dc_menu) {
                    openDoramyClubMenu();
                    return;
                }
                Lampa.Select.show({
                    title: '2/5: Формат',
                    items: formats,
                    onSelect: function (format) {
                        var genreList = format.type === 'movie' ? genresMovie : genresTv;
                        Lampa.Select.show({
                            title: '3/5: Жанр',
                            items: genreList,
                            onSelect: function (genre) {
                                Lampa.Select.show({
                                    title: '4/5: Період виходу',
                                    items: periods,
                                    onSelect: function (period) {
                                        Lampa.Select.show({
                                            title: '5/5: Сортування',
                                            items: sorts,
                                            onSelect: function (sort) {
                                                var sortParam = sort.val;
                                                if (format.type === 'movie' && sortParam === 'first_air_date.desc') {
                                                    sortParam = 'primary_release_date.desc';
                                                }

                                                var query = 'discover/' + format.type + '?with_origin_country=' + country.val;
                                                if (isAnime) {
                                                    query += '&with_genres=' + (genre.val ? '16,' + genre.val : '16');
                                                } else {
                                                    if (genre.val) query += '&with_genres=' + genre.val;
                                                    query += '&without_genres=16';
                                                }

                                                var dateField = format.type === 'movie' ? 'primary_release_date' : 'first_air_date';
                                                if (period.gte) query += '&' + dateField + '.gte=' + period.gte;
                                                if (period.lte) query += '&' + dateField + '.lte=' + period.lte;
                                                query += '&sort_by=' + sortParam + '&vote_count.gte=' + sort.votes;

                                                Lampa.Activity.push({
                                                    url: query,
                                                    title: (isAnime ? 'Аніме: ' : 'Дорами: ') + country.title,
                                                    component: 'category_full',
                                                    source: 'tmdb',
                                                    card_type: true,
                                                    page: 1
                                                });
                                            }
                                        });
                                    }
                                });
                            }
                        });
                    }
                });
            }
        });
    }

    // =========================================================================
    // 8. УНІВЕРСАЛЬНИЙ КОМПОНЕНТ ХАБУ ПОЛИЦЬ
    // =========================================================================
    function createHubComponent(categoriesList) {
        return function (object) {
            var comp = new Lampa.InteractionMain(object);

            comp.create = function () {
                var _this = this;
                this.activity.loader(true);

                var results = new Array(categoriesList.length);
                var completed = 0;

                var finish = function () {
                    _this.activity.loader(false);
                    var valid = results.filter(function (item) {
                        return item && item.results && item.results.length > 0;
                    });
                    if (valid.length > 0) {
                        _this.build(valid);
                    } else {
                        _this.empty();
                    }
                };

                categoriesList.forEach(function (cat, index) {
                    if (cat.is_dc) {
                        // Підвантажуємо сторінки 1 і 2 (20 карток на полицю замість 10)
                        fetchDcPage(cat.dc_path, 1, function (html1) {
                            var parsed1 = parseDoramyHtml(html1);
                            if (parsed1.length > 0 && parsed1[0].dc_has_next) {
                                fetchDcPage(cat.dc_path, 2, function (html2) {
                                    var parsed2 = parseDoramyHtml(html2);
                                    results[index] = {
                                        title: cat.title,
                                        results: parsed1.concat(parsed2),
                                        is_dc: true,
                                        dc_path: cat.dc_path
                                    };
                                    completed++;
                                    if (completed === categoriesList.length) finish();
                                }, function () {
                                    results[index] = {
                                        title: cat.title,
                                        results: parsed1,
                                        is_dc: true,
                                        dc_path: cat.dc_path
                                    };
                                    completed++;
                                    if (completed === categoriesList.length) finish();
                                }, true);
                            } else {
                                if (parsed1.length > 0) {
                                    results[index] = {
                                        title: cat.title,
                                        results: parsed1,
                                        is_dc: true,
                                        dc_path: cat.dc_path
                                    };
                                }
                                completed++;
                                if (completed === categoriesList.length) finish();
                            }
                        }, function () {
                            completed++;
                            if (completed === categoriesList.length) finish();
                        }, true);
                    } else {
                        Lampa.Api.sources.tmdb.get(cat.url, {}, function (data) {
                            data.title = cat.title;
                            data.url = cat.url;
                            if (data.results) {
                                data.results.forEach(function (card) {
                                    if (!card.media_type) {
                                        card.media_type = cat.is_movie ? 'movie' : 'tv';
                                    }
                                });
                            }
                            results[index] = data;
                            completed++;
                            if (completed === categoriesList.length) finish();
                        }, function () {
                            completed++;
                            if (completed === categoriesList.length) finish();
                        });
                    }
                });

                return this.render();
            };

            var origLine = comp.cardRender;
            comp.cardRender = function (obj, elem, card) {
                if (origLine) origLine.call(this, obj, elem, card);
                patchDoramyCardInstance(card, elem);
            };

            comp.onMore = function (data) {
                if (data.is_dc) {
                    Lampa.Activity.push({
                        url: '',
                        title: data.title,
                        component: 'doramy_club_full',
                        dc_path: data.dc_path,
                        page: 1
                    });
                } else {
                    Lampa.Activity.push({
                        url: data.url,
                        title: data.title,
                        component: 'category_full',
                        source: 'tmdb',
                        card_type: true,
                        page: 1
                    });
                }
            };

            return comp;
        };
    }

    // =========================================================================
    // 9. РЕЄСТРАЦІЯ В МЕНЮ LAMPA
    // =========================================================================
    function startPlugin() {
        if (window.asia_ultimate_v4_loaded) return;
        window.asia_ultimate_v4_loaded = true;

        Lampa.Component.add('doramy_club_full', DoramyClubFullCategory);
        Lampa.Component.add('doramy_hub', createHubComponent(DORAMY_CATEGORIES));
        Lampa.Component.add('anime_hub', createHubComponent(ANIME_CATEGORIES));

        var doramyBtn = $(
            '<li class="menu__item selector" data-action="doramy_hub">' +
                '<div class="menu__ico">' +
                    '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">' +
                        '<path d="M12 2L14.8 8.2L21.5 9.2L16.7 14L17.8 20.7L12 17.6L6.2 20.7L7.3 14L2.5 9.2L9.2 8.2L12 2Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>' +
                    '</svg>' +
                '</div>' +
                '<div class="menu__text">Дорами</div>' +
            '</li>'
        );

        var animeBtn = $(
            '<li class="menu__item selector" data-action="anime_hub">' +
                '<div class="menu__ico">' +
                    '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">' +
                        '<path d="M13 2L3 14H12L11 22L21 10H12L13 2Z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
                    '</svg>' +
                '</div>' +
                '<div class="menu__text">Аніме</div>' +
            '</li>'
        );

        var filterBtn = $(
            '<li class="menu__item selector" data-action="asia_filter">' +
                '<div class="menu__ico">' +
                    '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">' +
                        '<path d="M4 6H20M7 12H17M10 18H14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
                    '</svg>' +
                '</div>' +
                '<div class="menu__text">Фільтр Азії</div>' +
            '</li>'
        );

        doramyBtn.on('hover:enter', function () {
            Lampa.Activity.push({
                url: '',
                title: 'Дорами (Doramy.club + TMDB)',
                component: 'doramy_hub',
                source: 'tmdb',
                page: 1
            });
        }).on('hover:long', function () {
            openCustomFilterDialog('doramy');
        });

        animeBtn.on('hover:enter', function () {
            Lampa.Activity.push({
                url: '',
                title: 'Аніме та Дунхуа',
                component: 'anime_hub',
                source: 'tmdb',
                page: 1
            });
        }).on('hover:long', function () {
            openCustomFilterDialog('anime');
        });

        filterBtn.on('hover:enter', function () {
            Lampa.Select.show({
                title: 'Що будемо шукати?',
                items: [
                    { title: '🎭 Дорами (Doramy.club та TMDB)', mode: 'doramy' },
                    { title: '⚡ Аніме та Дунхуа', mode: 'anime' }
                ],
                onSelect: function (item) {
                    openCustomFilterDialog(item.mode);
                }
            });
        });

        var tvItem = $('.menu .menu__list .menu__item[data-action="tv"]');
        if (tvItem.length) {
            tvItem.after(filterBtn).after(animeBtn).after(doramyBtn);
        } else {
            $('.menu .menu__list').eq(0).append(doramyBtn).append(animeBtn).append(filterBtn);
        }
    }

    if (window.appready) {
        startPlugin();
    } else {
        Lampa.Listener.follow('app', function (e) {
            if (e.type === 'ready') startPlugin();
        });
    }
})();
