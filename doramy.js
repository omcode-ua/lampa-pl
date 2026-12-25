(function () {
    'use strict';

    // Допоміжна функція для дати "Онгоїнгів" (останні 4 місяці)
    function getRecentDate(monthsAgo) {
        var d = new Date();
        d.setMonth(d.getMonth() - monthsAgo);
        return d.toISOString().split('T')[0];
    }

    var recentAirDate = getRecentDate(4);
    var currentYearStart = new Date().getFullYear() - 1 + '-01-01'; // Наприклад, 2025-2026

    // =========================================================================
    // 1. КОНФІГУРАЦІЯ ПОЛИЦЬ ДЛЯ РОЗДІЛУ "ДОРАМИ" (Анімація виключена: without_genres=16)
    // =========================================================================
    var DORAMY_CATEGORIES = [
        {
            title: '🔥 Зараз в тренді (Вся Азія)',
            url: 'discover/tv?with_origin_country=KR|CN|JP|TW|TH&without_genres=16,10764,10767&sort_by=popularity.desc&vote_count.gte=15'
        },
        {
            title: '📺 Зараз виходять (Онгоїнги)',
            url: 'discover/tv?with_origin_country=KR|CN|JP|TW|TH&without_genres=16,10764,10767&air_date.gte=' + recentAirDate + '&first_air_date.gte=' + currentYearStart + '&sort_by=popularity.desc&vote_count.gte=5'
        },
        {
            title: '⭐ Золотий фонд (Найвищий рейтинг)',
            url: 'discover/tv?with_origin_country=KR|CN|JP|TW|TH&without_genres=16&sort_by=vote_average.desc&vote_count.gte=200'
        },
        {
            title: '🎬 K-Drama від Netflix',
            // 213 = ID мережі Netflix у TMDB
            url: 'discover/tv?with_origin_country=KR&with_networks=213&without_genres=16&sort_by=popularity.desc&vote_count.gte=20'
        },
        {
            title: '🏆 Хіти телеканалу tvN (Південна Корея)',
            // 866 = ID мережі tvN у TMDB
            url: 'discover/tv?with_origin_country=KR&with_networks=866&without_genres=16&sort_by=popularity.desc&vote_count.gte=20'
        },
        {
            title: '🇰🇷 Південна Корея — Популярні',
            url: 'discover/tv?with_origin_country=KR&without_genres=16,10764&sort_by=popularity.desc&vote_count.gte=15'
        },
        {
            title: '🇨🇳 Китай (C-Drama: Уся, Сянься та Сучасність)',
            url: 'discover/tv?with_origin_country=CN&without_genres=16,10764&sort_by=popularity.desc&vote_count.gte=10'
        },
        {
            title: '🇯🇵 Японія (Ігрові J-Drama)',
            url: 'discover/tv?with_origin_country=JP&without_genres=16,10764&sort_by=popularity.desc&vote_count.gte=15'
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
            title: '⚔️ Екшн, виживання та бойовики',
            url: 'discover/tv?with_origin_country=KR|CN|JP&with_genres=10759&without_genres=16&sort_by=popularity.desc&vote_count.gte=25'
        },
        {
            title: '🎤 Корейські та азіатські реаліті-шоу',
            // 10764 = Reality
            url: 'discover/tv?with_origin_country=KR|CN|JP&with_genres=10764&without_genres=16&sort_by=popularity.desc&vote_count.gte=10'
        },
        {
            title: '🎞️ Повнометражне азіатське кіно (Хіти)',
            url: 'discover/movie?with_origin_country=KR|CN|JP|TW|TH|HK&without_genres=16&sort_by=popularity.desc&vote_count.gte=80',
            is_movie: true
        },
        {
            title: '🏅 Топ азіатських фільмів за рейтингом',
            url: 'discover/movie?with_origin_country=KR|CN|JP|TW|HK&without_genres=16&sort_by=vote_average.desc&vote_count.gte=300',
            is_movie: true
        }
    ];

    // =========================================================================
    // 2. КОНФІГУРАЦІЯ ПОЛИЦЬ ДЛЯ РОЗДІЛУ "АНІМЕ" (Жанр 16 = Анімація)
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
            title: '😂 Аніме-комедії',
            url: 'discover/tv?with_origin_country=JP&with_genres=16,35&sort_by=popularity.desc&vote_count.gte=40'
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
            title: '🏆 Найкращі повнометражні Аніме (Міязакі, Сінкай та ін.)',
            url: 'discover/movie?with_origin_country=JP&with_genres=16&sort_by=vote_average.desc&vote_count.gte=400',
            is_movie: true
        }
    ];

    // =========================================================================
    // 3. ІНТЕРАКТИВНИЙ КОНСТРУКТОР ФІЛЬТРІВ (Викликається з меню або шапки)
    // =========================================================================
    function openCustomFilterDialog(defaultMode) {
        var isAnime = defaultMode === 'anime';

        var countries = isAnime ? [
            { title: '🇯🇵 Японія (Аніме)', val: 'JP' },
            { title: '🇨🇳 Китай (Дунхуа)', val: 'CN' },
            { title: '🇰🇷 Південна Корея (Манхва-анімація)', val: 'KR' },
            { title: '🌏 Вся Азія', val: 'JP|CN|KR' }
        ] : [
            { title: '🌏 Вся Азія (KR, CN, JP, TH, TW)', val: 'KR|CN|JP|TH|TW' },
            { title: '🇰🇷 Тільки Південна Корея', val: 'KR' },
            { title: '🇨🇳 Тільки Китай', val: 'CN' },
            { title: '🇯🇵 Тільки Японія', val: 'JP' },
            { title: '🇹🇭 Тільки Таїланд (Лакорни)', val: 'TH' },
            { title: '🇹🇼 Тільки Тайвань', val: 'TW' }
        ];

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
            { title: '🔫 Кримінал', val: '80' },
            { title: '👨‍👩‍👧 Сімейний', val: '10751' }
        ];

        var genresMovie = [
            { title: 'Будь-який жанр', val: '' },
            { title: '💔 Драма', val: '18' },
            { title: '💕 Мелодрама / Романтика', val: '10749' },
            { title: '😂 Комедія', val: '35' },
            { title: '⚔️ Бойовик', val: '28' },
            { title: '🕵️ Трилер', val: '53' },
            { title: '🐉 Фентезі', val: '14' },
            { title: '👻 Жахи', val: '27' }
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
            { title: '2015–2019 (Хіти десятиліття)', gte: '2015-01-01', lte: '2019-12-31' },
            { title: 'До 2015 (Класика)', gte: '', lte: '2014-12-31' }
        ];

        // Покроковий майстер вибору через нативний Lampa.Select
        Lampa.Select.show({
            title: '1/5: Оберіть країну',
            items: countries,
            onSelect: function (country) {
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

                                                // Логіка жанрів (додаємо 16 для аніме або виключаємо 16 для дорам)
                                                if (isAnime) {
                                                    query += '&with_genres=' + (genre.val ? '16,' + genre.val : '16');
                                                } else {
                                                    if (genre.val) query += '&with_genres=' + genre.val;
                                                    query += '&without_genres=16';
                                                }

                                                // Період дат
                                                var dateField = format.type === 'movie' ? 'primary_release_date' : 'first_air_date';
                                                if (period.gte) query += '&' + dateField + '.gte=' + period.gte;
                                                if (period.lte) query += '&' + dateField + '.lte=' + period.lte;

                                                query += '&sort_by=' + sortParam + '&vote_count.gte=' + sort.votes;

                                                Lampa.Activity.push({
                                                    url: query,
                                                    title: (isAnime ? 'Аніме: ' : 'Дорами: ') + country.title + (genre.val ? ' • ' + genre.title : ''),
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
    // 4. УНІВЕРСАЛЬНИЙ КОМПОНЕНТ ХАБУ (Рендерить полиці та обробляє кнопку "Ще")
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
                    Lampa.Api.sources.tmdb.get(cat.url, {}, function (data) {
                        data.title = cat.title;
                        data.url = cat.url;
                        // Додаємо мітку типу для коректного відкриття картки (серіал чи фільм)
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
                });

                return this.render();
            };

            // Гарантуємо, що кнопка "Ще" відкриває повний нескінченний каталог цієї полиці
            comp.onMore = function (data) {
                Lampa.Activity.push({
                    url: data.url,
                    title: data.title,
                    component: 'category_full',
                    source: 'tmdb',
                    card_type: true,
                    page: 1
                });
            };

            return comp;
        };
    }

    // =========================================================================
    // 5. ІНІЦІАЛІЗАЦІЯ ТА ДОДАВАННЯ КНОПОК У МЕНЮ LAMPA
    // =========================================================================
    function startPlugin() {
        if (window.asia_ultimate_loaded) return;
        window.asia_ultimate_loaded = true;

        Lampa.Component.add('doramy_hub', createHubComponent(DORAMY_CATEGORIES));
        Lampa.Component.add('anime_hub', createHubComponent(ANIME_CATEGORIES));

        // Іконка Дорам (Квітка сакури / Зірка)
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

        // Іконка Аніме (Блискавка / Іскра)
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

        // Кнопка швидкого виклику Конструктора фільтрів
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

        // Клік: Відкрити хаб Дорам (довге натискання відкриває конструктор фільтрів для Дорам)
        doramyBtn.on('hover:enter', function () {
            Lampa.Activity.push({
                url: '',
                title: 'Дорами та Азіатське кіно',
                component: 'doramy_hub',
                source: 'tmdb',
                page: 1
            });
        }).on('hover:long', function () {
            openCustomFilterDialog('doramy');
        });

        // Клік: Відкрити хаб Аніме (довге натискання відкриває конструктор фільтрів для Аніме)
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

        // Клік на "Фільтр Азії": запитує, що шукаємо (Дорами чи Аніме), і запускає майстер
        filterBtn.on('hover:enter', function () {
            Lampa.Select.show({
                title: 'Що будемо шукати?',
                items: [
                    { title: '🎭 Дорами та Азіатські фільми (без аніме)', mode: 'doramy' },
                    { title: '⚡ Аніме та Дунхуа', mode: 'anime' }
                ],
                onSelect: function (item) {
                    openCustomFilterDialog(item.mode);
                }
            });
        });

        // Вставляємо всі три пункти в меню одразу після "Серіали"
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
