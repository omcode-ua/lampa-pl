(function () {
    'use strict';

    var DORAMY_BASE = 'https://doramy.club';

    function getRecentDate(monthsAgo) {
        var d = new Date();
        d.setMonth(d.getMonth() - monthsAgo);
        return d.toISOString().split('T')[0];
    }

    var recentAirDate = getRecentDate(4);
    var currentYearStart = (new Date().getFullYear() - 1) + '-01-01';

    // =========================================================================
    // 1. ПАРСЕР ТА МЕРЕЖЕВИЙ КЛІЄНТ DORAMY.CLUB (НАТИВНИЙ APK + ФОЛБЕК)
    // =========================================================================
    var dcCache = {};

    function fetchHtml(url, onSuccess, onError) {
        if (dcCache[url] && (Date.now() - dcCache[url].time < 15 * 60 * 1000)) {
            onSuccess(dcCache[url].html);
            return;
        }

        var net = new Lampa.Reguest();
        net.timeout(12000);

        // Спроба 1: Прямий нативний запит через Android APK міст Lampa
        net.native(url, function (html) {
            if (typeof html === 'string' && html.indexOf('<html') !== -1) {
                dcCache[url] = { time: Date.now(), html: html };
                onSuccess(html);
            } else {
                fallbackProxy();
            }
        }, function () {
            fallbackProxy();
        }, false, {
            dataType: 'text',
            headers: {
                'User-Agent': 'Mozilla/5.0 (Linux; Android 13; Android TV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Accept-Language': 'uk-UA,uk;q=0.9,ru;q=0.8,en;q=0.7'
            }
        });

        // Спроба 2 (Резервна): Якщо відкрито не в APK, а в браузері з CORS
        function fallbackProxy() {
            var proxyUrl = 'https://api.allorigins.win/raw?url=' + encodeURIComponent(url);
            var proxyNet = new Lampa.Reguest();
            proxyNet.timeout(15000);
            proxyNet.native(proxyUrl, function (html) {
                if (typeof html === 'string' && html.length > 500) {
                    dcCache[url] = { time: Date.now(), html: html };
                    onSuccess(html);
                } else {
                    onError();
                }
            }, function () {
                onError();
            }, false, { dataType: 'text' });
        }
    }

    // Універсальний парсер HTML-сторінки doramy.club
    function parseDoramyHtml(html) {
        var items = [];
        var seenLinks = {};

        try {
            var parser = new DOMParser();
            var doc = parser.parseFromString(html, 'text/html');

            // Основні контейнери карток на doramy.club (WordPress кастомна тема)
            var nodes = doc.querySelectorAll('.post-home, .post-list > div, article.post, .short-story');

            for (var i = 0; i < nodes.length; i++) {
                var el = nodes[i];

                // Посилання та заголовок
                var linkEl = el.querySelector('a[href*="doramy.club/"], a');
                if (!linkEl) continue;

                var href = linkEl.getAttribute('href') || '';
                if (!href || href.indexOf('#') === 0 || seenLinks[href]) continue;
                // Пропускаємо посилання на категорії/теги/сторінки пагінації
                if (/\/(page|category|genre|strana|god|top|regs)\b/i.test(href)) continue;

                var titleEl = el.querySelector('span, h2, h3, .title, .post-home-title') || linkEl;
                var rawTitle = (titleEl.textContent || linkEl.getAttribute('title') || '').trim();

                // Постер (враховуємо lazy-loading атрибути)
                var imgEl = el.querySelector('img');
                if (!imgEl) continue;
                var poster = imgEl.getAttribute('data-src') ||
                             imgEl.getAttribute('data-lazy-src') ||
                             imgEl.getAttribute('src') || '';

                if (poster && poster.indexOf('//') === 0) poster = 'https:' + poster;
                else if (poster && poster.indexOf('/') === 0) poster = DORAMY_BASE + poster;

                if (!rawTitle && imgEl.getAttribute('alt')) {
                    rawTitle = imgEl.getAttribute('alt').trim();
                }
                if (!rawTitle) continue;

                // Очищення назви від зайвих суфіксів ("дивитися онлайн", номерів серій у дужках тощо)
                var cleanTitle = rawTitle.replace(/\s*\(\d+\s*(сер[іи][яї]|сезон).*\)/gi, '').trim();

                // Пошук оригінальної/англійської назви (часто в <em>, <i> або другому рядку таблиці/блоку)
                var origEl = el.querySelector('em, i, .orig-title, .en-title, u');
                var origTitle = origEl ? origEl.textContent.trim() : '';
                if (origTitle && (origTitle.length < 2 || origTitle === cleanTitle)) {
                    origTitle = '';
                }

                var fullText = (el.textContent || '').replace(/\s+/g, ' ');

                // Пошук року виходу (1990–2029)
                var yearMatch = fullText.match(/\b(199\d|20[0-2]\d)\b/);
                var year = yearMatch ? yearMatch[1] : '';

                // Пошук рейтингу на картці (напр. 8.7 або 9,2 з блоку рейтингу)
                var rating = '';
                var rateEl = el.querySelector('[class*="rat"], [class*="imdb"], [class*="kp"], .post-rates, .stars');
                if (rateEl) {
                    var rm = rateEl.textContent.match(/\b([1-9](?:[.,]\d{1,2})?|10(?:[.,]0)?)\b/);
                    if (rm) rating = rm[1].replace(',', '.');
                }
                if (!rating) {
                    var textRateMatch = fullText.match(/(?:Рейтинг|IMDb|Оцінка|Оценка)\s*[:\-]?\s*(\d[.,]\d{1,2})/i);
                    if (textRateMatch) rating = textRateMatch[1].replace(',', '.');
                }

                // Статус серій (якщо вказано на картці, напр. "12 серія" або "Фінал")
                var epEl = el.querySelector('.seria, .series, .status, .ep, .label');
                var epInfo = epEl ? epEl.textContent.trim() : '';

                seenLinks[href] = true;

                items.push({
                    id: 'dc_' + items.length + '_' + Date.now(),
                    title: cleanTitle,
                    name: cleanTitle,
                    original_title: origTitle || cleanTitle,
                    original_name: origTitle || cleanTitle,
                    img: poster,
                    poster_path: poster,
                    release_year: year,
                    first_air_date: year ? (year + '-01-01') : '',
                    vote_average: rating ? parseFloat(rating) : 0,
                    dc_rating: rating,
                    dc_ep: epInfo,
                    dc_link: href,
                    is_doramy_club: true
                });
            }
        } catch (e) {
            console.error('Doramy.club parse error:', e);
        }

        return items;
    }

    // =========================================================================
    // 2. ПЕРЕХІД ІЗ КАРТКИ DORAMY.CLUB У ПОВНОЦІННУ КАРТКУ TMDB LAMPA
    // =========================================================================
    function openDoramyClubCard(card) {
        Lampa.Loading.start(function () {
            Lampa.Loading.stop();
        });

        var queries = [];
        if (card.original_name && card.original_name !== card.title) {
            // Якщо оригінальна назва містить кілька варіантів через "/", беремо перший
            queries.push(card.original_name.split('/')[0].trim());
        }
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
                // Якщо в TMDB автоматично не знайдено — відкриваємо глобальний пошук Lampa
                Lampa.Noty.show('Точний збіг у TMDB не знайдено, відкриваємо пошук...');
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

                // Пріоритет азіатським країнам та збігу за роком виходу
                var filtered = list.filter(function (r) {
                    if (!card.release_year) return true;
                    var dateStr = r.first_air_date || r.release_date || '';
                    var rYear = parseInt(dateStr.substring(0, 4), 10);
                    var cYear = parseInt(card.release_year, 10);
                    return !rYear || Math.abs(rYear - cYear) <= 1;
                });

                var candidates = filtered.length > 0 ? filtered : list;

                if (candidates.length === 1) {
                    openTmdbItem(candidates[0]);
                } else {
                    // Перевіряємо, чи перший результат майже точно збігається за назвою та роком
                    var first = candidates[0];
                    var firstYear = (first.first_air_date || first.release_date || '').substring(0, 4);
                    var exactTitle = (first.name || first.title || '').toLowerCase() === card.title.toLowerCase() ||
                                     (first.original_name || first.original_title || '').toLowerCase() === (card.original_name || '').toLowerCase();

                    if (exactTitle && (!card.release_year || firstYear === card.release_year)) {
                        openTmdbItem(first);
                    } else {
                        Lampa.Loading.stop();
                        // Якщо є кілька схожих версій (наприклад, корейська і японська адаптація), даємо вибрати з пульта
                        var selectItems = candidates.slice(0, 7).map(function (c) {
                            var y = (c.first_air_date || c.release_date || '').substring(0, 4);
                            var typeLabel = c.media_type === 'movie' ? 'Фільм' : 'Серіал';
                            var country = (c.origin_country && c.origin_country.length) ? ' [' + c.origin_country.join(',') + ']' : '';
                            return {
                                title: (c.name || c.title) + (y ? ' (' + y + ')' : ''),
                                subtitle: typeLabel + country + (c.vote_average ? ' • ★ ' + c.vote_average.toFixed(1) : ''),
                                tmdb_card: c
                            };
                        });

                        Lampa.Select.show({
                            title: 'Оберіть відповідність у TMDB',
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

    // Прив'язка кастомної картки doramy.club (постер + перехоплення кліку)
    function attachDoramyCardBehavior(items) {
        items.forEach(function (item) {
            item.params = {
                onEnter: function () {
                    openDoramyClubCard(item);
                }
            };
        });
    }

    // Будуємо URL пагінації doramy.club (напр. https://doramy.club/top/page/2/)
    function buildDcPageUrl(basePath, page) {
        var clean = basePath.replace(/\/+$/, '');
        var full = clean.indexOf('http') === 0 ? clean : (DORAMY_BASE + (clean ? '/' + clean.replace(/^\/+/, '') : ''));
        if (page && page > 1) {
            return full + '/page/' + page + '/';
        }
        return full + '/';
    }

    // =========================================================================
    // 3. ОКРЕМИЙ КОМПОНЕНТ ПОВНОГО КАТАЛОГУ DORAMY.CLUB (КОЛИ НАТИСНУЛИ "ЩЕ")
    // =========================================================================
    function DoramyClubFullCategory(object) {
        var comp = new Lampa.InteractionCategory(object);
        var currentPage = 1;

        comp.create = function () {
            var _this = this;
            this.activity.loader(true);
            var targetUrl = buildDcPageUrl(object.dc_path || '', 1);

            fetchHtml(targetUrl, function (html) {
                var items = parseDoramyHtml(html);
                attachDoramyCardBehavior(items);
                _this.build({
                    results: items,
                    page: 1,
                    total_pages: items.length >= 10 ? 50 : 1
                });
            }, function () {
                _this.empty();
            });

            return this.render();
        };

        comp.nextPageReuest = function (obj, resolve, reject) {
            currentPage++;
            var targetUrl = buildDcPageUrl(object.dc_path || '', currentPage);

            fetchHtml(targetUrl, function (html) {
                var items = parseDoramyHtml(html);
                if (items.length > 0) {
                    attachDoramyCardBehavior(items);
                    resolve({
                        results: items,
                        page: currentPage,
                        total_pages: items.length >= 10 ? currentPage + 5 : currentPage
                    });
                } else {
                    reject();
                }
            }, function () {
                reject();
            });
        };

        comp.cardRender = function (obj, elem, card) {
            if (elem && elem.is_doramy_club) {
                // Фіксуємо пряме URL-посилання на постер doramy.club замість TMDB image proxy
                setTimeout(function () {
                    var img = card.render().find('img');
                    if (img.length && elem.img) {
                        img.attr('src', elem.img);
                        card.render().find('.card__img').addClass('imageloaded');
                    }
                    if (elem.dc_ep) {
                        card.render().find('.card__age').text(elem.dc_ep).show();
                    }
                }, 10);

                card.onEnter = function () {
                    openDoramyClubCard(elem);
                };
            }
        };

        return comp;
    }

    // =========================================================================
    // 4. ПОЛИЦІ РОЗДІЛУ "ДОРАМИ" (DORAMY.CLUB НА ПОЧАТКУ + РОЗШИРЕНІ TMDB)
    // =========================================================================
    var DORAMY_CATEGORIES = [
        // --- ЖИВІ ПОЛИЦІ ПРЯМО З DORAMY.CLUB ---
        {
            title: '🌐 Doramy.club: Свіжі оновлення та серії',
            dc_path: '',
            is_dc: true
        },
        {
            title: '🏆 Doramy.club: Топ-100 найкращих дорам',
            dc_path: 'top',
            is_dc: true
        },
        {
            title: '🇰🇷 Doramy.club: Корейські дорами (Оновлення)',
            dc_path: 'strana/yuzhnaya-koreya',
            is_dc: true
        },
        {
            title: '🇨🇳 Doramy.club: Китайські дорами (Оновлення)',
            dc_path: 'strana/kitaj',
            is_dc: true
        },
        {
            title: '🇯🇵 Doramy.club: Японські дорами (Оновлення)',
            dc_path: 'strana/yaponiya',
            is_dc: true
        },

        // --- БАГАТІ ПОЛИЦІ TMDB ---
        {
            title: '🔥 Зараз в тренді (TMDB Азія)',
            url: 'discover/tv?with_origin_country=KR|CN|JP|TW|TH&without_genres=16,10764,10767&sort_by=popularity.desc&vote_count.gte=15'
        },
        {
            title: '📺 Зараз виходять (Онгоїнги)',
            url: 'discover/tv?with_origin_country=KR|CN|JP|TW|TH&without_genres=16,10764,10767&air_date.gte=' + recentAirDate + '&first_air_date.gte=' + currentYearStart + '&sort_by=popularity.desc&vote_count.gte=5'
        },
        {
            title: '⭐ Золотий фонд TMDB (Найвищий рейтинг)',
            url: 'discover/tv?with_origin_country=KR|CN|JP|TW|TH&without_genres=16&sort_by=vote_average.desc&vote_count.gte=200'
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
            title: '🇹🇭 Таїланд (Лакорни) та 🇹🇼 Тайвань',
            url: 'discover/tv?with_origin_country=TH|TW&without_genres=16&sort_by=popularity.desc&vote_count.gte=5'
        },
        {
            title: '💔 Романтика, драми та мелодрами',
            url: 'discover/tv?with_origin_country=KR|CN|JP|TW|TH&with_genres=18&without_genres=16,10764&sort_by=popularity.desc&vote_count.gte=30'
        },
        {
            title: '🕵️ Трилери, детективи та кримінал',
            url: 'discover/tv?with_origin_country=KR|CN|JP&with_genres=80|9648&without_genres=16&sort_by=popularity.desc&vote_count.gte=25'
        },
        {
            title: '🐉 Фентезі, містика та переміщення в часі',
            url: 'discover/tv?with_origin_country=KR|CN|JP&with_genres=10765&without_genres=16&sort_by=popularity.desc&vote_count.gte=20'
        },
        {
            title: '😂 Легкі романтичні комедії',
            url: 'discover/tv?with_origin_country=KR|CN|JP|TW|TH&with_genres=35&without_genres=16,10764&sort_by=popularity.desc&vote_count.gte=20'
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

    // =========================================================================
    // 5. ПОЛИЦІ РОЗДІЛУ "АНІМЕ"
    // =========================================================================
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
    // 6. КОНСТРУКТОР ФІЛЬТРІВ (TMDB + ШВИДКИЙ ПЕРЕХІД У КАТАЛОГИ DORAMY.CLUB)
    // =========================================================================
    function openCustomFilterDialog(defaultMode) {
        var isAnime = defaultMode === 'anime';

        var countries = isAnime ? [
            { title: '🇯🇵 Японія (Аніме)', val: 'JP' },
            { title: '🇨🇳 Китай (Дунхуа)', val: 'CN' },
            { title: '🇰🇷 Південна Корея', val: 'KR' },
            { title: '🌏 Вся Азія', val: 'JP|CN|KR' }
        ] : [
            { title: '🌐 Жанри напряму з Doramy.club...', is_dc_menu: true },
            { title: '🌏 TMDB: Вся Азія (KR, CN, JP, TH, TW)', val: 'KR|CN|JP|TH|TW' },
            { title: '🇰🇷 TMDB: Тільки Південна Корея', val: 'KR' },
            { title: '🇨🇳 TMDB: Тільки Китай', val: 'CN' },
            { title: '🇯🇵 TMDB: Тільки Японія', val: 'JP' },
            { title: '🇹🇭 TMDB: Тільки Таїланд (Лакорни)', val: 'TH' },
            { title: '🇹🇼 TMDB: Тільки Тайвань', val: 'TW' }
        ];

        // Якщо обрано прямі жанри з Doramy.club
        function openDoramyClubGenres() {
            var dcGenres = [
                { title: '🏆 Топ-100 рейтингу Doramy.club', path: 'top' },
                { title: '🆕 Всі останні оновлення', path: '' },
                { title: '💕 Мелодрами / Романтика', path: 'genre/melodrama' },
                { title: '😂 Комедії', path: 'genre/komediya' },
                { title: '🐉 Фентезі', path: 'genre/fentezi' },
                { title: '🏯 Історичні дорами', path: 'genre/istoricheskij' },
                { title: '🕵️ Детективи', path: 'genre/detektiv' },
                { title: '🔪 Трилери', path: 'genre/triller' },
                { title: '🏫 Школа / Молодіжні', path: 'genre/shkola' },
                { title: '⚔️ Бойовики', path: 'genre/boevik' },
                { title: '🩺 Медицина', path: 'genre/medicina' }
            ];

            Lampa.Select.show({
                title: 'Каталог Doramy.club',
                items: dcGenres,
                onSelect: function (g) {
                    Lampa.Activity.push({
                        url: '',
                        title: 'Doramy.club: ' + g.title,
                        component: 'doramy_club_full',
                        dc_path: g.path,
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
                    openDoramyClubGenres();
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
    // 7. УНІВЕРСАЛЬНИЙ КОМПОНЕНТ ХАБУ (ПІДТРИМУЄ І DORAMY.CLUB, І TMDB)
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
                    var valid = results.filter(function (item) {
                        return item && item.results && item.results.length > 0;
                    });
                    _this.build(valid);
                };

                categoriesList.forEach(function (cat, index) {
                    if (cat.is_dc) {
                        // Пряме завантаження HTML із doramy.club
                        var targetUrl = buildDcPageUrl(cat.dc_path, 1);
                        fetchHtml(targetUrl, function (html) {
                            var parsed = parseDoramyHtml(html);
                            if (parsed.length > 0) {
                                attachDoramyCardBehavior(parsed);
                                results[index] = {
                                    title: cat.title,
                                    results: parsed,
                                    is_dc: true,
                                    dc_path: cat.dc_path
                                };
                            }
                            completed++;
                            if (completed === categoriesList.length) finish();
                        }, function () {
                            completed++;
                            if (completed === categoriesList.length) finish();
                        });
                    } else {
                        // Стандартне завантаження полиці через TMDB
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

            // Перехоплення рендеру карток на полицях для підстановки прямих постерів та кліку doramy.club
            var origLine = comp.cardRender;
            comp.cardRender = function (obj, elem, card) {
                if (origLine) origLine.call(this, obj, elem, card);

                if (elem && elem.is_doramy_club) {
                    setTimeout(function () {
                        var dom = card.render();
                        var img = dom.find('img');
                        if (img.length && elem.img) {
                            img.attr('src', elem.img);
                            dom.find('.card__img').addClass('imageloaded');
                        }
                        if (elem.dc_ep) {
                            dom.find('.card__age').text(elem.dc_ep).show();
                        }
                    }, 10);

                    card.onEnter = function () {
                        openDoramyClubCard(elem);
                    };
                }
            };

            // Обробка кнопки "Ще" (окремо для doramy.club і окремо для TMDB)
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
    // 8. РЕЄСТРАЦІЯ ПЛАГІНА ТА КНОПОК У МЕНЮ LAMPA
    // =========================================================================
    function startPlugin() {
        if (window.asia_ultimate_dc_loaded) return;
        window.asia_ultimate_dc_loaded = true;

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
