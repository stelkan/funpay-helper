# Материалы для публикации в Chrome Web Store / Edge Add-ons

## Название
`FunPay Helper`

## Краткое описание (до 132 символов, совпадает с manifest.json)
`Тёмные Glassmorphism-темы, CRM, аналитика продаж и финансов, шаблоны чата, переводчик, автоподнятие и Клуб для FunPay.`

## Подробное описание для карточки магазина (RU)

**FunPay Helper** — современный, быстрый и полностью бесплатный комбайн для продавцов и покупателей на FunPay. Все настройки удобно собраны на отдельной вкладке прямо внутри сайта (`funpay.com/helper`).

### 🎨 Оформление и кастомизация
- **Тёмная тема и Glassmorphism** — 19 готовых тем (включая HD-коллекцию), загрузка своих обоев по ссылке или с ПК, настройка затемнения и отдельной цветовой палитры интерфейса.
- **Публичные баннеры и стили ника** — бесплатные цвета, шрифты и эффекты ника + настраиваемый баннер шапки профиля, который видят другие пользователи расширения.
- **Режим стримера / приватности (`Alt+P`)** — размывает баланс, ники, номера заказов и переписку; при наведении курсора текст плавно открывается.
- **Живые эффекты обоев** — лёгкая Canvas-анимация снега, лепестков сакуры или искр.

### 💬 Умный чат и CRM
- **Закрепы и фильтры диалогов** — безлимитные закрепы, поиск по списку и вкладки (`Все`, `Непроч.`, `Закрепы`, `Ожидают заказ`, `CRM`).
- **Черновики и слэш-команды `/`** — сохранение недописанного текста по каждому чату, быстрые шаблоны, цитирование сообщений и чипсы быстрых ответов на отзывы.
- **Переводчик в 1 клик** — встроенный перевод сообщений и автоперевод лота на английский язык.
- **Режим AFK и автоответчик** — автоматические ответы по ключевым словам или при отходе от ПК.
- **Локальная CRM** — теги клиентов (VIP, Постоянник, ЧС), заметки, напоминание о неподтверждённом заказе и история покупок клиента прямо в чате.

### 📊 Аналитика, финансы и лоты
- **Аналитика продаж (`/orders/trade`) и покупок (`/orders/`)** — автозагрузка всех страниц, карточки выручки с учётом комиссий, графики динамики, ТОП покупателей/категорий, конвертер валют и экспорт в CSV.
- **Финансы и прогноз холда 48ч (`/account/balance`)** — сколько средств доступно к выводу прямо сейчас и точный таймлайн разблокировки.
- **Автоподнятие лотов** — аккуратная зелёная кнопка `+ В автоподнятие` прямо рядом с заголовком раздела.
- **Монитор конкурентов и калькулятор лота** — отображение чистой выплаты продавца, статистика цен раздела и расчёт итоговой цены для покупателя.
- **Командная палитра (`Ctrl+K`)**, избранные разделы `★` и **свои звуки уведомлений** (`.mp3` / `.wav` / `.ogg`).

### 🌐 Клуб FunPay Helper
- Закрытый чат пользователей расширения в реальном времени, живой счётчик онлайна и бейджи статусов прямо на FunPay (можно отключить в один клик).

---

## Обоснование прав для вкладки Privacy Practices (Chrome Web Store — EN)

**Single Purpose Description:**
> Enhances seller and buyer workflow on funpay.com with dark Glassmorphism themes, chat productivity tools (drafts, pins, templates, translation), local CRM, sales/finance analytics, background offer bumping, and an optional community club chat.

**Permission Justifications:**
- **`storage`**: Stores user preferences, themes, chat templates, drafts, pinned chats, local CRM notes, custom audio alerts, and sales analytics caches locally in `chrome.storage.local`.
- **`alarms`**: Schedules periodic background offer raising for FunPay sections explicitly selected by the user via the in-page toggle button.
- **`notifications`**: Displays desktop alerts for new FunPay chat messages, incoming orders, and completed auto-raise events when enabled by the user.
- **`host_permissions` (`https://funpay.com/*`)**: Injects the extension UI, themes, analytics widgets, and chat tools on FunPay pages, and performs offer-raise requests within the user's active session.
- **`host_permissions` (`https://translate.googleapis.com/*`)**: Translates chat messages and offer descriptions strictly when the user clicks a translate button.
- **`host_permissions` (`https://cyentvsuzeefuuuzxcel.supabase.co/*`)**: Powers the optional real-time Club chat, online badges, and public nickname/banner sync when enabled in `/helper#club`.
- **Remote Code**: No remote code is downloaded or executed; all scripts are bundled directly inside the extension package.

**Privacy Policy URL (после включения GitHub Pages):**
`https://stelkan.github.io/funpay-helper/privacy.html`

**Telegram-канал сообщества:**
`https://t.me/funpayhelper_ext`
