(function () {
    'use strict';

    function startPlugin() {
        // Унікальний ідентифікатор плагіна
        var manifest = {
            type: 'other',
            version: '1.0.0',
            name: 'Дорами (TMDB)',
            description: 'Додає розділ Дорами (KR, CN, JP) у бокове меню',
            component: 'doramy_tmdb'
        };

        // 1. Створюємо кнопку для бокового меню
        var menu_item = $(
            '<li class="menu__item selector" data-action="doramy_tmdb">' +
                '<div class="menu__ico">' +
                    '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">' +
                        '<path d="M12 2L15.09 8.26L22 9.27L17 14.14L18.18 21.02L12 17.77L5.82 21.02L7 14.14L2 9.27L8.91 8.26L12 2Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>' +
                    '</svg>' +
                '</div>' +
                '<div class="menu__text">Дорами</div>' +
            '</li>'
        );

        // 2. Обробник натискання (відкриває стандартний каталог Lampa з TMDB-фільтром)
        menu_item.on('hover:enter', function () {
            Lampa.Activity.push({
                url: 'discover/tv?with_origin_country=KR|CN|JP&sort_by=popularity.desc&vote_count.gte=20',
                title: 'Дорами',
                component: 'category_full',
                source: 'tmdb',
                card_type: true,
                page: 1
            });
        });

        // 3. Додаємо кнопку в бокове меню одразу після пункту «Серіали»
        var tv_item = $('.menu .menu__list .menu__item[data-action="tv"]');
        if (tv_item.length) {
            tv_item.after(menu_item);
        } else {
            $('.menu .menu__list').eq(0).append(menu_item);
        }
    }

    // Чекаємо повної ініціалізації інтерфейсу Lampa
    if (window.appready) {
        startPlugin();
    } else {
        Lampa.Listener.follow('app', function (e) {
            if (e.type === 'ready') startPlugin();
        });
    }
})();
