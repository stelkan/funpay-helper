(() => {
  'use strict';

  function extUrl(relPath, fallbackUrl) {
    try {
      if (chrome?.runtime?.getURL) return chrome.runtime.getURL(relPath);
    } catch (_) {}
    return fallbackUrl;
  }

  const PIN_IMAGES = {
    crimson: extUrl(
      'assets/themes/crimson-butterfly.jpg',
      'https://i.pinimg.com/originals/fc/22/34/fc2234d9a209fa38cc04baf140f5da2b.png'
    ),
    sakuraAnime: extUrl(
      'assets/themes/anime-sakura.jpg',
      'https://i.pinimg.com/originals/46/33/d8/4633d808b3271a5694aec05c9eacfae8.jpg'
    ),
    moonSakura: extUrl(
      'assets/themes/moonlit-sakura.jpg',
      'https://i.pinimg.com/originals/a6/4b/39/a64b3957da76fddc12668888007214bf.png'
    ),
    shadowDuel: extUrl(
      'assets/themes/shadow-duel.jpg',
      'https://i.pinimg.com/originals/61/e3/d2/61e3d2b0498fab09177f12ecaf1363e8.jpg'
    ),
    lunarKatana: extUrl(
      'assets/themes/lunar-katana.png',
      'https://i.pinimg.com/originals/66/93/18/669318c401c3c9b6f6f8ffd940df29f9.png'
    ),
    gothicNight: extUrl(
      'assets/themes/gothic-night.jpg',
      'https://i.pinimg.com/originals/de/64/b4/de64b42e9a915d7da8956db4eab61489.jpg'
    ),
    snowyNight: extUrl(
      'assets/themes/snowy-night.jpg',
      'https://i.pinimg.com/originals/fc/34/f2/fc34f21ebed28f2774d00583ac20abb0.jpg'
    )
  };

  /* =========================================================================
     Curated Theme Packs (Custom Pinterest Collection + Built-in Packs)
     ========================================================================= */
  const THEME_PACKS = [
    /* --- User Pinterest Collection --- */
    {
      id: 'crimson_butterfly',
      name: 'Алая бабочка',
      group: 'pinterest',
      accent: '#f43f5e',
      accentHover: '#fb7185',
      accentSoft: 'rgba(244, 63, 94, 0.20)',
      onAccent: '#ffffff',
      glassBg: 'rgba(15, 10, 14, 0.76)',
      glassBgStrong: 'rgba(12, 7, 11, 0.92)',
      glassBorder: 'rgba(244, 63, 94, 0.26)',
      defaultDim: 0.34,
      gradient:
        'radial-gradient(circle at 60% 35%, rgba(244,63,94,0.38), transparent 50%), linear-gradient(135deg, #09080a 0%, #190c11 55%, #0c0a0d 100%)',
      image: PIN_IMAGES.crimson
    },
    {
      id: 'anime_sakura',
      name: 'Сакура Аниме',
      group: 'pinterest',
      accent: '#f472b6',
      accentHover: '#f9a8d4',
      accentSoft: 'rgba(244, 114, 182, 0.22)',
      onAccent: '#1f0b18',
      glassBg: 'rgba(24, 14, 28, 0.78)',
      glassBgStrong: 'rgba(20, 11, 24, 0.93)',
      glassBorder: 'rgba(244, 114, 182, 0.28)',
      defaultDim: 0.44,
      gradient:
        'radial-gradient(circle at 45% 40%, rgba(244,114,182,0.42), transparent 52%), linear-gradient(135deg, #1b1020 0%, #2d1833 50%, #170e1f 100%)',
      image: PIN_IMAGES.sakuraAnime
    },
    {
      id: 'moonlit_sakura',
      name: 'Лунная сакура',
      group: 'pinterest',
      accent: '#e8a8be',
      accentHover: '#f6cad9',
      accentSoft: 'rgba(232, 168, 190, 0.20)',
      onAccent: '#1c1017',
      glassBg: 'rgba(15, 12, 18, 0.74)',
      glassBgStrong: 'rgba(12, 9, 15, 0.92)',
      glassBorder: 'rgba(232, 168, 190, 0.22)',
      defaultDim: 0.24,
      gradient:
        'radial-gradient(circle at 80% 22%, rgba(234,179,8,0.28), transparent 42%), radial-gradient(circle at 22% 35%, rgba(232,168,190,0.30), transparent 48%), linear-gradient(135deg, #0a090d 0%, #17121b 55%, #0d0b12 100%)',
      image: PIN_IMAGES.moonSakura
    },
    {
      id: 'shadow_duel',
      name: 'Тень клинка',
      group: 'pinterest',
      accent: '#d4d8e2',
      accentHover: '#f1f5f9',
      accentSoft: 'rgba(212, 216, 226, 0.20)',
      onAccent: '#0d0f14',
      glassBg: 'rgba(12, 13, 16, 0.80)',
      glassBgStrong: 'rgba(9, 10, 13, 0.94)',
      glassBorder: 'rgba(212, 216, 226, 0.24)',
      defaultDim: 0.46,
      gradient:
        'radial-gradient(circle at 46% 32%, rgba(226,232,240,0.34), transparent 52%), linear-gradient(135deg, #0b0c0f 0%, #1d2027 52%, #0a0b0e 100%)',
      image: PIN_IMAGES.shadowDuel
    },
    {
      id: 'lunar_katana',
      name: 'Лунная катана',
      group: 'pinterest',
      accent: '#e4e4e7',
      accentHover: '#ffffff',
      accentSoft: 'rgba(228, 228, 231, 0.18)',
      onAccent: '#09090b',
      glassBg: 'rgba(10, 10, 13, 0.76)',
      glassBgStrong: 'rgba(8, 8, 10, 0.92)',
      glassBorder: 'rgba(228, 228, 231, 0.22)',
      defaultDim: 0.14,
      gradient:
        'radial-gradient(circle at 78% 45%, rgba(244,244,245,0.28), transparent 40%), linear-gradient(135deg, #050507 0%, #111116 55%, #060608 100%)',
      image: PIN_IMAGES.lunarKatana
    },
    {
      id: 'gothic_night',
      name: 'Готическая ночь',
      group: 'pinterest',
      accent: '#cbd5e1',
      accentHover: '#f8fafc',
      accentSoft: 'rgba(203, 213, 225, 0.20)',
      onAccent: '#0c0f14',
      glassBg: 'rgba(12, 13, 16, 0.80)',
      glassBgStrong: 'rgba(9, 10, 13, 0.94)',
      glassBorder: 'rgba(203, 213, 225, 0.26)',
      defaultDim: 0.38,
      gradient:
        'radial-gradient(circle at 75% 24%, rgba(226,232,240,0.30), transparent 44%), radial-gradient(circle at 38% 58%, rgba(203,213,225,0.22), transparent 46%), linear-gradient(135deg, #07080a 0%, #16181e 55%, #090a0d 100%)',
      image: PIN_IMAGES.gothicNight
    },
    {
      id: 'snowy_night',
      name: 'Ночной снегопад',
      group: 'pinterest',
      accent: '#93c5fd',
      accentHover: '#bfdbfe',
      accentSoft: 'rgba(147, 197, 253, 0.20)',
      onAccent: '#081221',
      glassBg: 'rgba(11, 14, 20, 0.78)',
      glassBgStrong: 'rgba(8, 11, 16, 0.93)',
      glassBorder: 'rgba(147, 197, 253, 0.24)',
      defaultDim: 0.36,
      gradient:
        'radial-gradient(circle at 80% 18%, rgba(191,219,254,0.32), transparent 42%), linear-gradient(135deg, #080b10 0%, #151d29 55%, #0c1118 100%)',
      image: PIN_IMAGES.snowyNight
    },

    /* --- Standard Collection --- */
    {
      id: 'aurora',
      name: 'Северное сияние',
      group: 'main',
      accent: '#38bdf8',
      accentHover: '#7dd3fc',
      accentSoft: 'rgba(56, 189, 248, 0.18)',
      onAccent: '#061926',
      glassBg: 'rgba(10, 18, 28, 0.72)',
      glassBgStrong: 'rgba(8, 14, 24, 0.92)',
      glassBorder: 'rgba(56, 189, 248, 0.20)',
      gradient:
        'radial-gradient(circle at 20% 20%, rgba(56,189,248,0.45), transparent 50%), radial-gradient(circle at 78% 22%, rgba(52,211,153,0.4), transparent 50%), linear-gradient(135deg, #07131e 0%, #0d2236 50%, #15112c 100%)',
      image: 'https://images.unsplash.com/photo-1531366936337-7c912a4589a7?auto=format&fit=crop&w=1920&q=80'
    },
    {
      id: 'xmas_tree',
      name: 'Новогодняя ёлка',
      group: 'main',
      accent: '#60a5fa',
      accentHover: '#93c5fd',
      accentSoft: 'rgba(96, 165, 250, 0.20)',
      onAccent: '#071426',
      glassBg: 'rgba(10, 16, 30, 0.74)',
      glassBgStrong: 'rgba(8, 13, 26, 0.92)',
      glassBorder: 'rgba(147, 197, 253, 0.20)',
      gradient:
        'radial-gradient(circle at 50% 30%, rgba(147,197,253,0.4), transparent 55%), linear-gradient(135deg, #070d1f 0%, #102042 50%, #0a1428 100%)',
      image: 'https://images.unsplash.com/photo-1512389142860-9c449e58a543?auto=format&fit=crop&w=1920&q=80'
    },
    {
      id: 'event_horizon',
      name: 'Горизонт событий',
      group: 'main',
      accent: '#f59e0b',
      accentHover: '#fbbf24',
      accentSoft: 'rgba(245, 158, 11, 0.20)',
      onAccent: '#1c1002',
      glassBg: 'rgba(18, 13, 10, 0.76)',
      glassBgStrong: 'rgba(14, 10, 8, 0.93)',
      glassBorder: 'rgba(245, 158, 11, 0.24)',
      gradient:
        'radial-gradient(circle at 50% 45%, rgba(245,158,11,0.42), transparent 48%), linear-gradient(135deg, #09080c 0%, #1c1310 50%, #0a0912 100%)',
      image: 'https://images.unsplash.com/photo-1462331940025-496dfbfc7564?auto=format&fit=crop&w=1920&q=80'
    },
    {
      id: 'sakura',
      name: 'Сакура',
      group: 'main',
      accent: '#f472b6',
      accentHover: '#f9a8d4',
      accentSoft: 'rgba(244, 114, 182, 0.20)',
      onAccent: '#1f0b18',
      glassBg: 'rgba(22, 13, 24, 0.76)',
      glassBgStrong: 'rgba(18, 10, 20, 0.92)',
      glassBorder: 'rgba(244, 114, 182, 0.22)',
      gradient:
        'radial-gradient(circle at 30% 25%, rgba(244,114,182,0.4), transparent 50%), linear-gradient(135deg, #160b18 0%, #2a1329 50%, #120d1e 100%)',
      image: 'https://images.unsplash.com/photo-1522383225653-ed111181a951?auto=format&fit=crop&w=1920&q=80'
    },
    {
      id: 'neon_ring',
      name: 'Неоновое кольцо',
      group: 'main',
      accent: '#a855f7',
      accentHover: '#c084fc',
      accentSoft: 'rgba(168, 85, 247, 0.22)',
      onAccent: '#ffffff',
      glassBg: 'rgba(16, 11, 28, 0.74)',
      glassBgStrong: 'rgba(13, 8, 24, 0.92)',
      glassBorder: 'rgba(168, 85, 247, 0.26)',
      gradient:
        'radial-gradient(circle at 50% 40%, rgba(168,85,247,0.45), transparent 50%), linear-gradient(135deg, #0b0718 0%, #1d0e38 50%, #0d0a1f 100%)',
      image: 'https://images.unsplash.com/photo-1550684848-fac1c5b4e853?auto=format&fit=crop&w=1920&q=80'
    },
    {
      id: 'purple_mountains',
      name: 'Лиловые горы',
      group: 'main',
      accent: '#c084fc',
      accentHover: '#d8b4fe',
      accentSoft: 'rgba(192, 132, 252, 0.20)',
      onAccent: '#180a26',
      glassBg: 'rgba(16, 12, 28, 0.74)',
      glassBgStrong: 'rgba(12, 9, 24, 0.92)',
      glassBorder: 'rgba(192, 132, 252, 0.22)',
      gradient:
        'radial-gradient(circle at 65% 25%, rgba(192,132,252,0.38), transparent 50%), linear-gradient(135deg, #100b1e 0%, #23163b 50%, #131129 100%)',
      image: 'https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1920&q=80'
    },
    {
      id: 'red_sunset',
      name: 'Красный закат',
      group: 'main',
      accent: '#fb7185',
      accentHover: '#fda4af',
      accentSoft: 'rgba(251, 113, 133, 0.20)',
      onAccent: '#21070d',
      glassBg: 'rgba(22, 11, 16, 0.76)',
      glassBgStrong: 'rgba(18, 9, 13, 0.92)',
      glassBorder: 'rgba(251, 113, 133, 0.24)',
      gradient:
        'radial-gradient(circle at 50% 30%, rgba(251,113,133,0.42), transparent 52%), linear-gradient(135deg, #18090e 0%, #2d111a 50%, #140a16 100%)',
      image: 'https://images.unsplash.com/photo-1495616811223-4d98c6e9c869?auto=format&fit=crop&w=1920&q=80'
    },
    {
      id: 'night_forest',
      name: 'Ночной лес',
      group: 'main',
      accent: '#34d399',
      accentHover: '#6ee7b7',
      accentSoft: 'rgba(52, 211, 153, 0.18)',
      onAccent: '#041f16',
      glassBg: 'rgba(9, 19, 17, 0.74)',
      glassBgStrong: 'rgba(7, 15, 13, 0.92)',
      glassBorder: 'rgba(52, 211, 153, 0.22)',
      gradient:
        'radial-gradient(circle at 30% 30%, rgba(52,211,153,0.35), transparent 50%), linear-gradient(135deg, #061311 0%, #0d2420 50%, #081518 100%)',
      image: 'https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=1920&q=80'
    },
    {
      id: 'neon_city',
      name: 'Неоновый город',
      group: 'main',
      accent: '#22d3ee',
      accentHover: '#67e8f9',
      accentSoft: 'rgba(34, 211, 238, 0.18)',
      onAccent: '#051d24',
      glassBg: 'rgba(10, 14, 26, 0.74)',
      glassBgStrong: 'rgba(8, 11, 22, 0.92)',
      glassBorder: 'rgba(34, 211, 238, 0.24)',
      gradient:
        'radial-gradient(circle at 25% 75%, rgba(236,72,153,0.38), transparent 48%), radial-gradient(circle at 75% 25%, rgba(34,211,238,0.38), transparent 48%), linear-gradient(135deg, #080a16 0%, #15122b 50%, #091824 100%)',
      image: 'https://images.unsplash.com/photo-1519608487953-e999c86e7455?auto=format&fit=crop&w=1920&q=80'
    },
    {
      id: 'retrowave',
      name: 'Ретровейв',
      group: 'main',
      accent: '#e879f9',
      accentHover: '#f0abfc',
      accentSoft: 'rgba(232, 121, 249, 0.20)',
      onAccent: '#220629',
      glassBg: 'rgba(20, 10, 30, 0.76)',
      glassBgStrong: 'rgba(16, 8, 25, 0.92)',
      glassBorder: 'rgba(232, 121, 249, 0.26)',
      gradient:
        'radial-gradient(circle at 50% 60%, rgba(232,121,249,0.4), transparent 50%), linear-gradient(135deg, #130720 0%, #28103c 50%, #1b0c2e 100%)',
      image: 'https://images.unsplash.com/photo-1557682250-33bd709cbe85?auto=format&fit=crop&w=1920&q=80'
    },
    {
      id: 'polar_night',
      name: 'Полярная ночь',
      group: 'main',
      accent: '#5b8cff',
      accentHover: '#749fff',
      accentSoft: 'rgba(91, 140, 255, 0.20)',
      onAccent: '#ffffff',
      glassBg: 'rgba(10, 15, 28, 0.74)',
      glassBgStrong: 'rgba(8, 12, 24, 0.92)',
      glassBorder: 'rgba(91, 140, 255, 0.22)',
      gradient:
        'radial-gradient(circle at 40% 25%, rgba(91,140,255,0.4), transparent 52%), linear-gradient(135deg, #060b18 0%, #0e1a36 50%, #091224 100%)',
      image: 'https://images.unsplash.com/photo-1475274047050-1d0c0975c63e?auto=format&fit=crop&w=1920&q=80'
    },
    {
      id: 'firewatch',
      name: 'Firewatch',
      group: 'main',
      accent: '#fb923c',
      accentHover: '#fdba74',
      accentSoft: 'rgba(251, 146, 60, 0.20)',
      onAccent: '#240f03',
      glassBg: 'rgba(24, 13, 11, 0.76)',
      glassBgStrong: 'rgba(19, 10, 9, 0.92)',
      glassBorder: 'rgba(251, 146, 60, 0.26)',
      gradient:
        'radial-gradient(circle at 50% 35%, rgba(251,146,60,0.42), transparent 50%), linear-gradient(135deg, #1a0c0a 0%, #331610 50%, #170b14 100%)',
      image: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1920&q=80'
    }
  ];

  /* =========================================================================
     Curated Profile Banners
     ========================================================================= */
  const BANNER_CATEGORIES = [
    { id: 'fav', label: '★ Избранное' },
    { id: 'all', label: 'Все' },
    { id: 'anime', label: 'Аниме / Pinterest' },
    { id: 'space', label: 'Космос' },
    { id: 'nature', label: 'Природа' },
    { id: 'mountains', label: 'Горы' },
    { id: 'forest', label: 'Лес' },
    { id: 'sunset', label: 'Закат' },
    { id: 'winter', label: 'Зима' },
    { id: 'cyberpunk', label: 'Киберпанк' },
    { id: 'neon', label: 'Неон' }
  ];

  const PROFILE_BANNERS = [
    { id: 'b_pin_crimson', cat: 'anime', title: 'Алая бабочка', url: PIN_IMAGES.crimson },
    { id: 'b_pin_sakura', cat: 'anime', title: 'Сакура Аниме', url: PIN_IMAGES.sakuraAnime },
    { id: 'b_pin_moon', cat: 'anime', title: 'Лунная сакура', url: PIN_IMAGES.moonSakura },
    { id: 'b_pin_shadow_duel', cat: 'anime', title: 'Тень клинка', url: PIN_IMAGES.shadowDuel },
    { id: 'b_pin_lunar_katana', cat: 'anime', title: 'Лунная катана', url: PIN_IMAGES.lunarKatana },
    { id: 'b_pin_gothic_night', cat: 'anime', title: 'Готическая ночь', url: PIN_IMAGES.gothicNight },
    { id: 'b_pin_snowy_night', cat: 'winter', title: 'Ночной снегопад', url: PIN_IMAGES.snowyNight },
    { id: 'b_aurora', cat: 'nature', title: 'Северное сияние', url: 'https://images.unsplash.com/photo-1531366936337-7c912a4589a7?auto=format&fit=crop&w=1600&q=80' },
    { id: 'b_forest', cat: 'forest', title: 'Туманный лес', url: 'https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=1600&q=80' },
    { id: 'b_winter', cat: 'winter', title: 'Зимняя дорога', url: 'https://images.unsplash.com/photo-1483664852095-d6cc6870702d?auto=format&fit=crop&w=1600&q=80' },
    { id: 'b_space1', cat: 'space', title: 'Туманность', url: 'https://images.unsplash.com/photo-1462331940025-496dfbfc7564?auto=format&fit=crop&w=1600&q=80' },
    { id: 'b_space2', cat: 'space', title: 'Млечный путь', url: 'https://images.unsplash.com/photo-1475274047050-1d0c0975c63e?auto=format&fit=crop&w=1600&q=80' },
    { id: 'b_mount1', cat: 'mountains', title: 'Озеро в горах', url: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1600&q=80' },
    { id: 'b_mount2', cat: 'mountains', title: 'Звёздные пики', url: 'https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1600&q=80' },
    { id: 'b_cyber1', cat: 'cyberpunk', title: 'Неоновый Токио', url: 'https://images.unsplash.com/photo-1519608487953-e999c86e7455?auto=format&fit=crop&w=1600&q=80' },
    { id: 'b_cyber2', cat: 'cyberpunk', title: 'Ночной мегаполис', url: 'https://images.unsplash.com/photo-1514565131-fce0801e5785?auto=format&fit=crop&w=1600&q=80' },
    { id: 'b_neon1', cat: 'neon', title: 'Неоновый свет', url: 'https://images.unsplash.com/photo-1550684848-fac1c5b4e853?auto=format&fit=crop&w=1600&q=80' },
    { id: 'b_neon2', cat: 'neon', title: 'Синтвейв', url: 'https://images.unsplash.com/photo-1579546929518-9e396f3cc809?auto=format&fit=crop&w=1600&q=80' },
    { id: 'b_sunset1', cat: 'sunset', title: 'Огненный закат', url: 'https://images.unsplash.com/photo-1495616811223-4d98c6e9c869?auto=format&fit=crop&w=1600&q=80' },
    { id: 'b_sunset2', cat: 'sunset', title: 'Море на закате', url: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1600&q=80' },
    { id: 'b_sakura', cat: 'nature', title: 'Сакура', url: 'https://images.unsplash.com/photo-1522383225653-ed111181a951?auto=format&fit=crop&w=1600&q=80' },
    { id: 'b_winter2', cat: 'winter', title: 'Снежный лес', url: 'https://images.unsplash.com/photo-1512389142860-9c449e58a543?auto=format&fit=crop&w=1600&q=80' },
    { id: 'b_forest2', cat: 'forest', title: 'Тёмные ели', url: 'https://images.unsplash.com/photo-1511497584788-876760111969?auto=format&fit=crop&w=1600&q=80' }
  ];

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getThemePack(id) {
    return THEME_PACKS.find((t) => t.id === id) || THEME_PACKS.find((t) => t.id === 'aurora') || THEME_PACKS[0];
  }

  /* =========================================================================
     Apply Profile Banner on /users/... — Replaces Native Curved Center Arch
     ========================================================================= */
  function findProfileCoverTargets() {
    const found = [];
    const seen = new Set();

    const addTarget = (el, kind) => {
      if (!el) return;
      const key = `${kind}`;
      if (seen.has(el) && el.dataset.fphCoverKind === key) return;
      seen.add(el);
      found.push({ el, kind });
    };

    // Scan only the upper profile cover/header containers (avoids reflowing hundreds of review/lot divs)
    const roots = document.querySelectorAll(
      '.profile-cover, .profile-header, .profile-header-bg, .cd-container, .promo-cd, #content > .container > .profile > :first-child, .content-account > :first-child'
    );
    const pool = new Set();
    for (const r of roots) {
      pool.add(r);
      r.querySelectorAll('div, section, img, image').forEach((child) => pool.add(child));
    }
    const all = pool.size ? Array.from(pool) : Array.from(document.querySelectorAll('#content img, #content image, #content > div > div'));
    for (const el of all) {
      if (
        el.closest(
          'header, #header, footer, #footer, .avatar-photo, .user-link-photo, .media-left, .fph-modal-overlay, .offer, .tc, .fph-profile-bar, .fph-analytics-wrap, .review-list, .profile-offers, .profile-reviews'
        )
      ) {
        continue;
      }

      const tag = el.tagName.toLowerCase();
      const rect = el.getBoundingClientRect();
      const absTop = rect.top + window.scrollY;

      // Must be in the upper profile hero area and wide enough to be the arch/cover
      if (rect.width < 220 || rect.height < 60 || absTop > 650) continue;

      if (tag === 'img' && el.src && !/avatar|logo|als-logo/i.test(el.src)) {
        addTarget(el, 'img');
        continue;
      }

      if (tag === 'image') {
        addTarget(el, 'svg-image');
        continue;
      }

      const cs = window.getComputedStyle(el);
      if (cs.backgroundImage && cs.backgroundImage !== 'none' && cs.backgroundImage.includes('url(')) {
        addTarget(el, 'bg');
      }

      const csBefore = window.getComputedStyle(el, '::before');
      if (csBefore.backgroundImage && csBefore.backgroundImage !== 'none' && csBefore.backgroundImage.includes('url(')) {
        addTarget(el, 'before');
      }

      const csAfter = window.getComputedStyle(el, '::after');
      if (csAfter.backgroundImage && csAfter.backgroundImage !== 'none' && csAfter.backgroundImage.includes('url(')) {
        addTarget(el, 'after');
      }
    }

    return found;
  }

  function updatePseudoBannerStyle(url, posY) {
    let styleEl = document.getElementById('fph-banner-pseudo-style');
    if (!url) {
      styleEl?.remove();
      return;
    }
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'fph-banner-pseudo-style';
      document.head.appendChild(styleEl);
    }
    const safeUrl = String(url || '').replace(/["\\()\r\n<>]/g, '');
    if (!safeUrl) {
      styleEl?.remove();
      return;
    }
    styleEl.textContent = `
      [data-fph-banner-pseudo="before"]::before,
      [data-fph-banner-pseudo="both"]::before {
        background-image: url("${safeUrl}") !important;
        background-size: cover !important;
        background-position: center ${posY}% !important;
      }
      [data-fph-banner-pseudo="after"]::after,
      [data-fph-banner-pseudo="both"]::after {
        background-image: url("${safeUrl}") !important;
        background-size: cover !important;
        background-position: center ${posY}% !important;
      }
    `;
  }

  function resolveEffectiveBannerUrl(settings) {
    const banner = settings?.profileBanner || {};
    if (banner.syncWithTheme && settings?.theme?.darkEnabled && settings?.theme?.glassEnabled !== false) {
      const customBg = (settings.theme.wallpaperUrl || '').trim();
      if (customBg) return customBg;
      const pack = getThemePack(settings.theme.wallpaperPreset || 'aurora');
      if (pack?.image) return pack.image;
    }
    const raw = (banner.url || '').trim();
    if (raw.endsWith('assets/themes/crimson-butterfly.png')) {
      return raw.replace(/crimson-butterfly\.png$/, 'crimson-butterfly.jpg');
    }
    return raw;
  }

  function applyBannerUrlToProfilePage(url, posY = 50) {
    if (!/^\/(?:en\/)?users\/\d+/i.test(location.pathname)) return;
    document.querySelector('.fph-custom-banner')?.remove();
    const safePosY = Math.min(100, Math.max(0, Number(posY ?? 50)));
    const targets = findProfileCoverTargets();

    // Clear previous pseudo tags first
    document.querySelectorAll('[data-fph-banner-pseudo]').forEach((el) => {
      delete el.dataset.fphBannerPseudo;
    });

    if (!url) {
      updatePseudoBannerStyle('', safePosY);
      for (const { el, kind } of targets) {
        if (kind === 'img' && el.dataset.fphOrigSrc) {
          el.src = el.dataset.fphOrigSrc;
          el.style.objectFit = '';
          el.style.objectPosition = '';
        } else if (kind === 'svg-image' && el.dataset.fphOrigHref) {
          el.setAttribute('href', el.dataset.fphOrigHref);
          el.setAttribute('xlink:href', el.dataset.fphOrigHref);
        } else if (kind === 'bg' && el.dataset.fphOrigBg !== undefined) {
          el.style.backgroundImage = el.dataset.fphOrigBg;
          el.style.backgroundPosition = el.dataset.fphOrigPos || '';
          el.style.backgroundSize = '';
        }
      }
      return;
    }

    let usedPseudo = false;
    for (const { el, kind } of targets) {
      if (kind === 'img') {
        if (!el.dataset.fphOrigSrc) el.dataset.fphOrigSrc = el.src;
        el.src = url;
        el.style.setProperty('object-fit', 'cover', 'important');
        el.style.setProperty('object-position', `center ${safePosY}%`, 'important');
      } else if (kind === 'svg-image') {
        if (!el.dataset.fphOrigHref) {
          el.dataset.fphOrigHref = el.getAttribute('href') || el.getAttribute('xlink:href') || '';
        }
        el.setAttribute('href', url);
        el.setAttribute('xlink:href', url);
      } else if (kind === 'bg') {
        if (el.dataset.fphOrigBg === undefined) {
          el.dataset.fphOrigBg = el.style.backgroundImage || '';
          el.dataset.fphOrigPos = el.style.backgroundPosition || '';
        }
        el.style.setProperty('background-image', `url("${url.replace(/"/g, '\\"')}")`, 'important');
        el.style.setProperty('background-size', 'cover', 'important');
        el.style.setProperty('background-position', `center ${safePosY}%`, 'important');
      } else if (kind === 'before' || kind === 'after') {
        usedPseudo = true;
        const prev = el.dataset.fphBannerPseudo;
        el.dataset.fphBannerPseudo = prev && prev !== kind ? 'both' : kind;
      }
    }

    updatePseudoBannerStyle(usedPseudo ? url : '', safePosY);
  }

  function isOwnProfilePage() {
    const m = location.pathname.match(/^\/(?:en\/)?users\/(\d+)/i);
    if (!m) return false;
    try {
      const appData = JSON.parse(document.body?.dataset?.appData || '{}');
      if (appData?.userId) return Number(m[1]) === Number(appData.userId);
    } catch (_) {}
    return true;
  }

  function applyProfileBanner(settings) {
    if (!/^\/(?:en\/)?users\/\d+/i.test(location.pathname)) return;
    if (!isOwnProfilePage()) return;
    const banner = settings?.profileBanner || {};
    const url = resolveEffectiveBannerUrl(settings);
    applyBannerUrlToProfilePage(url, banner.posY ?? 50);
  }

  function applyPublicProfileBanner(url, posY = 50) {
    if (!url) return;
    applyBannerUrlToProfilePage(url, posY);
  }

  function fileToCompressedDataUrl(file, maxWidth = 2560) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('read_error'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('img_error'));
        img.onload = () => {
          const scale = img.width > maxWidth ? maxWidth / img.width : 1;
          const w = Math.round(img.width * scale);
          const h = Math.round(img.height * scale);
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.94));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function probeImageLoad(url) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(true);
      img.onerror = () => resolve(false);
      img.src = url;
    });
  }

  /**
   * Automatically upgrade compressed Pinterest URLs (/736x/, /564x/, /474x/, /236x/)
   * to full-resolution /originals/ (.png or .jpg) or /1200x/!
   */
  async function upgradePinterestUrl(url) {
    const m = String(url || '').match(/^(https?:\/\/i\.pinimg\.com\/)(?:236x|474x|564x|736x|1200x)\/(.+)\.(jpg|jpeg|png|webp)$/i);
    if (!m) return url;
    const [, host, pathNoExt] = m;
    const candidates = [
      `${host}originals/${pathNoExt}.png`,
      `${host}originals/${pathNoExt}.jpg`,
      `${host}1200x/${pathNoExt}.jpg`
    ];
    for (const c of candidates) {
      if (await probeImageLoad(c)) return c;
    }
    return url;
  }

  function validateDirectImageUrl(url, showToast) {
    if (!url) return true;
    if (/pinterest\.[a-z.]+\/pin\//i.test(url)) {
      showToast?.(
        'Это ссылка на страницу пина Pinterest. Нажми ПКМ по картинке → «Копировать URL картинки» (i.pinimg.com/...).',
        'warn'
      );
      return false;
    }
    return true;
  }

  /* =========================================================================
     Inject "🖼 Баннер профиля" Button on Profile Page
     ========================================================================= */
  function injectBannerButton(getSettings, saveSettings, showToast) {
    if (!/^\/users\/\d+/.test(location.pathname)) return;
    if (document.querySelector('.fph-banner-open-btn')) return;

    const anchor = document.querySelector('.fph-profile-bar-actions') || document.querySelector('.profile-header');
    if (!anchor) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'fph-an-btn fph-banner-open-btn';
    btn.textContent = '🖼 Баннер профиля';
    btn.addEventListener('click', () => openBannerModal(getSettings, saveSettings, showToast));
    anchor.appendChild(btn);
  }

  /* =========================================================================
     Banner Picker Modal
     ========================================================================= */
  function openBannerModal(getSettings, saveSettings, showToast) {
    document.querySelector('.fph-modal-overlay')?.remove();

    const settings = getSettings();
    const savedBanner = settings?.profileBanner || { url: '', posY: 50, syncWithTheme: false, favorites: [] };
    let selectedUrl = savedBanner.url || PROFILE_BANNERS[0].url;
    let posY = savedBanner.posY ?? 50;
    let syncWithTheme = Boolean(savedBanner.syncWithTheme);
    let activeCat = 'all';
    let favorites = new Set(savedBanner.favorites || []);
    let bannersOrder = [...PROFILE_BANNERS];

    const overlay = document.createElement('div');
    overlay.className = 'fph-modal-overlay';

    const render = () => {
      const list = bannersOrder.filter((b) => {
        if (activeCat === 'all') return true;
        if (activeCat === 'fav') return favorites.has(b.id);
        return b.cat === activeCat;
      });

      const previewUrl = syncWithTheme
        ? resolveEffectiveBannerUrl({ ...getSettings(), profileBanner: { url: selectedUrl, posY, syncWithTheme: true } })
        : selectedUrl;

      overlay.innerHTML = `
        <div class="fph-modal fph-modal-wide">
          <div class="fph-modal-head">
            <div>
              <div class="fph-modal-title">Баннер профиля</div>
              <div class="fph-modal-sub">Заменяет изогнутую обложку в шапке профиля. Можно выбрать картинку, вставить ссылку из Pinterest или синхронизировать с темой.</div>
            </div>
            <button type="button" class="fph-barter-close" data-act="close">×</button>
          </div>

          <div class="fph-banner-preview" style="background-image:url('${esc(previewUrl)}'); background-position: center ${posY}%;">
            <div class="fph-banner-preview-arch"></div>
            <div class="fph-banner-preview-avatar"></div>
          </div>

          <div class="fph-banner-tools">
            <label class="fph-banner-pos-label" style="cursor:pointer;">
              <input type="checkbox" data-act="sync-theme" ${syncWithTheme ? 'checked' : ''}>
              Как фон текущей темы
            </label>
            <label class="fph-banner-pos-label">
              Позиция:
              <input type="range" min="0" max="100" value="${posY}" data-act="pos">
            </label>
            <input type="text" class="fph-profile-search fph-banner-url-input" placeholder="Ссылка на картинку (i.pinimg.com/... или URL)..." value="${esc(selectedUrl.startsWith('data:') ? '' : selectedUrl)}" data-act="url">
            <label class="fph-an-btn" style="margin:0; cursor:pointer;">
              📁 С ПК
              <input type="file" accept="image/*" style="display:none;" data-act="upload-banner">
            </label>
            <a href="https://www.pinterest.com/search/pins/?q=dark%20aesthetic%20banner%20header%20wallpaper" target="_blank" rel="noopener" class="fph-an-btn fph-pinterest-btn">📌 Pinterest ↗</a>
            <button type="button" class="fph-an-btn" data-act="shuffle">🔀</button>
          </div>

          <div class="fph-barter-cats fph-banner-cats">
            ${BANNER_CATEGORIES.map(
              (c) => `<button type="button" class="fph-cat-btn ${activeCat === c.id ? 'is-active' : ''}" data-cat="${c.id}">${c.label}</button>`
            ).join('')}
          </div>

          <div class="fph-banner-grid">
            ${
              list.length
                ? list
                    .map(
                      (b) => `
                  <div class="fph-banner-card ${!syncWithTheme && selectedUrl === b.url ? 'is-selected' : ''}" data-url="${esc(b.url)}" title="${esc(b.title)}">
                    <img src="${esc(b.url)}" alt="${esc(b.title)}" loading="lazy">
                    <button type="button" class="fph-banner-fav ${favorites.has(b.id) ? 'is-fav' : ''}" data-fav="${b.id}" title="В избранное">★</button>
                    <span class="fph-banner-name">${esc(b.title)}</span>
                  </div>
                `
                    )
                    .join('')
                : '<div class="fph-barter-muted" style="grid-column:1/-1; padding:16px 0;">В избранном пока пусто. Нажмите ★ на любой картинке.</div>'
            }
          </div>

          <div class="fph-modal-foot">
            <button type="button" class="fph-an-btn" data-act="reset">Сбросить баннер</button>
            <div style="display:flex; gap:8px;">
              <button type="button" class="fph-an-btn" data-act="close">Отмена</button>
              <button type="button" class="fph-an-btn is-blue" data-act="save">Сохранить</button>
            </div>
          </div>
        </div>
      `;

      overlay.querySelectorAll('[data-act="close"]').forEach((el) => el.addEventListener('click', () => overlay.remove()));
      overlay.querySelectorAll('[data-cat]').forEach((btn) =>
        btn.addEventListener('click', () => {
          activeCat = btn.dataset.cat;
          render();
        })
      );

      overlay.querySelector('[data-act="sync-theme"]')?.addEventListener('change', (e) => {
        syncWithTheme = e.target.checked;
        render();
      });

      overlay.querySelector('[data-act="shuffle"]')?.addEventListener('click', () => {
        bannersOrder = [...bannersOrder].sort(() => Math.random() - 0.5);
        render();
      });

      overlay.querySelector('[data-act="pos"]')?.addEventListener('input', (e) => {
        posY = Number(e.target.value) || 50;
        const prev = overlay.querySelector('.fph-banner-preview');
        if (prev) prev.style.backgroundPosition = `center ${posY}%`;
      });

      overlay.querySelector('[data-act="url"]')?.addEventListener('change', async (e) => {
        const val = e.target.value.trim();
        if (!validateDirectImageUrl(val, showToast)) return;
        const upgraded = await upgradePinterestUrl(val);
        if (upgraded !== val) {
          e.target.value = upgraded;
          showToast?.('Pinterest-ссылка автоматически улучшена до оригинала (HD)!', 'success');
        }
        syncWithTheme = false;
        selectedUrl = upgraded;
        const prev = overlay.querySelector('.fph-banner-preview');
        if (prev) prev.style.backgroundImage = selectedUrl ? `url("${selectedUrl.replace(/"/g, '\\"')}")` : 'none';
      });

      overlay.querySelector('[data-act="upload-banner"]')?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          syncWithTheme = false;
          selectedUrl = await fileToCompressedDataUrl(file, 1600);
          const prev = overlay.querySelector('.fph-banner-preview');
          if (prev) prev.style.backgroundImage = `url("${selectedUrl}")`;
          showToast?.('Картинка загружена! Нажми «Сохранить».', 'success');
        } catch (_) {
          showToast?.('Не удалось прочитать картинку.', 'warn');
        }
      });

      overlay.querySelectorAll('.fph-banner-card').forEach((card) => {
        card.addEventListener('click', (e) => {
          if (e.target.closest('.fph-banner-fav')) return;
          syncWithTheme = false;
          selectedUrl = card.dataset.url;
          render();
        });
      });

      overlay.querySelectorAll('.fph-banner-fav').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const id = btn.dataset.fav;
          if (favorites.has(id)) favorites.delete(id);
          else favorites.add(id);
          render();
        });
      });

      overlay.querySelector('[data-act="reset"]')?.addEventListener('click', async () => {
        const s = getSettings();
        s.profileBanner = { url: '', posY: 50, syncWithTheme: false, favorites: [...favorites] };
        await saveSettings(s);
        applyProfileBanner(s);
        overlay.remove();
        showToast?.('Баннер профиля сброшен.', 'info');
      });

      overlay.querySelector('[data-act="save"]')?.addEventListener('click', async () => {
        const s = getSettings();
        s.profileBanner = { url: selectedUrl, posY, syncWithTheme, favorites: [...favorites] };
        await saveSettings(s);
        applyProfileBanner(s);
        overlay.remove();
        showToast?.('Баннер профиля сохранён!', 'success');
      });
    };

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) overlay.remove();
    });

    render();
    document.body.appendChild(overlay);
  }

  /* =========================================================================
     Navbar "✨ Темы" Button & In-Page Theme Gallery Modal
     ========================================================================= */
  function injectNavbarThemeButton(getSettings, saveSettings, applyTheme, showToast) {
    const navRight = document.querySelector('.navbar-nav.navbar-right.logged');
    if (!navRight || document.querySelector('.fph-nav-themes-item')) return;

    const li = document.createElement('li');
    li.className = 'fph-nav-themes-item';
    li.innerHTML = `<a href="javascript:void(0)" class="fph-nav-themes-link" title="Темы и оформление FunPay Helper">✨ Темы</a>`;
    li.querySelector('a').addEventListener('click', (e) => {
      e.preventDefault();
      openThemesModal(getSettings, saveSettings, applyTheme, showToast);
    });
    navRight.insertBefore(li, navRight.firstChild);
  }

  function renderThemeCardHtml(pack, isActive) {
    return `
      <div class="fph-theme-card ${isActive ? 'is-active' : ''}" data-pack="${pack.id}">
        <div class="fph-theme-thumb" style="background-image: url('${esc(pack.image)}'), ${pack.gradient};">
          <div class="fph-theme-mini-ui" style="border-color:${pack.glassBorder || 'rgba(255,255,255,0.12)'}">
            <span class="fph-mini-line"></span>
            <span class="fph-mini-line short"></span>
            <span class="fph-mini-pill" style="background:${pack.accent}"></span>
          </div>
          ${isActive ? '<span class="fph-theme-check">✓</span>' : ''}
        </div>
        <div class="fph-theme-name">${esc(pack.name)}</div>
      </div>
    `;
  }

  function openThemesModal(getSettings, saveSettings, applyTheme, showToast) {
    document.querySelector('.fph-modal-overlay')?.remove();

    const overlay = document.createElement('div');
    overlay.className = 'fph-modal-overlay';

    const render = () => {
      const s = getSettings();
      const t = s?.theme || {};
      const currentPack = t.wallpaperPreset || 'aurora';
      const darkOn = Boolean(t.darkEnabled);
      const glassOn = t.glassEnabled !== false;
      const customUrl = t.wallpaperUrl || '';
      const dim = t.bgDim ?? 0.34;
      const syncBanner = Boolean(s?.profileBanner?.syncWithTheme);
      const pal = t.palette || {
        mode: 'theme',
        accent: '#e11d48',
        glassColor: '#120b12',
        glassOpacity: 0.74,
        textColor: '#e6eaf2'
      };
      const palCustom = pal.mode === 'custom';
      const PAL_SWATCHES = [
        { name: 'Алый', accent: '#e11d48', glass: '#140a10' },
        { name: 'Сакура', accent: '#f472b6', glass: '#180e18' },
        { name: 'Фиолет', accent: '#a855f7', glass: '#120c1d' },
        { name: 'Синий', accent: '#5b8cff', glass: '#0c1220' },
        { name: 'Бирюза', accent: '#22d3ee', glass: '#08141c' },
        { name: 'Изумруд', accent: '#34d399', glass: '#091612' },
        { name: 'Золото', accent: '#f59e0b', glass: '#17120a' },
        { name: 'Монохром', accent: '#e2e8f0', glass: '#0f1116' }
      ];

      const pinPacks = THEME_PACKS.filter((p) => p.group === 'pinterest');
      const mainPacks = THEME_PACKS.filter((p) => p.group !== 'pinterest');

      const pinHtml = pinPacks
        .map((p) => renderThemeCardHtml(p, darkOn && glassOn && !customUrl && currentPack === p.id))
        .join('');
      const mainHtml = mainPacks
        .map((p) => renderThemeCardHtml(p, darkOn && glassOn && !customUrl && currentPack === p.id))
        .join('');

      overlay.innerHTML = `
        <div class="fph-modal fph-modal-wide">
          <div class="fph-modal-head">
            <div>
              <div class="fph-modal-title">✨ Наборы тем FunPay Helper</div>
              <div class="fph-modal-sub">Выбирай готовые темы с подобранной цветовой гаммой или добавь свою картинку с Pinterest.</div>
            </div>
            <button type="button" class="fph-barter-close" data-act="close">×</button>
          </div>

          <div class="fph-theme-base-row">
            <button type="button" class="fph-an-btn ${!darkOn ? 'is-blue' : ''}" data-mode="light">☀️ Светлая</button>
            <button type="button" class="fph-an-btn ${darkOn && !glassOn ? 'is-blue' : ''}" data-mode="dark">🌙 Тёмная</button>
            <button type="button" class="fph-an-btn ${darkOn && glassOn ? 'is-blue' : ''}" data-mode="glass">✨ Стекло + обои</button>
            <button type="button" class="fph-an-btn" data-act="random">🎲 Случайная</button>
            <a href="https://www.pinterest.com/search/pins/?q=dark%20aesthetic%20desktop%20wallpaper%204k" target="_blank" rel="noopener" class="fph-an-btn fph-pinterest-btn">📌 Темы в Pinterest ↗</a>
          </div>

          <div class="fph-pinterest-bar">
            <span class="fph-barter-muted">Подборки Pinterest:</span>
            <a href="https://www.pinterest.com/search/pins/?q=anime%20dark%20scenery%20wallpaper%20desktop%204k" target="_blank" rel="noopener" class="fph-cat-btn">Аниме ↗</a>
            <a href="https://www.pinterest.com/search/pins/?q=cyberpunk%20neon%20city%20wallpaper%204k" target="_blank" rel="noopener" class="fph-cat-btn">Киберпанк ↗</a>
            <a href="https://www.pinterest.com/search/pins/?q=aurora%20borealis%20night%20forest%20wallpaper%204k" target="_blank" rel="noopener" class="fph-cat-btn">Северное сияние ↗</a>
            <a href="https://www.pinterest.com/search/pins/?q=dark%20fantasy%20stalker%20wallpaper%204k" target="_blank" rel="noopener" class="fph-cat-btn">Сталкер / Фэнтези ↗</a>
            <a href="https://www.pinterest.com/search/pins/?q=space%20nebula%20galaxy%20wallpaper%204k" target="_blank" rel="noopener" class="fph-cat-btn">Космос ↗</a>
          </div>

          <div class="fph-themes-scroll">
            <div class="fph-themes-group-label">📌 Коллекция Pinterest</div>
            <div class="fph-themes-grid">${pinHtml}</div>

            <div class="fph-themes-group-label" style="margin-top:12px;">🎨 Стандартные темы</div>
            <div class="fph-themes-grid">${mainHtml}</div>
          </div>

          <div class="fph-banner-tools" style="margin-top:12px;">
            <label class="fph-banner-pos-label" style="cursor:pointer;">
              <input type="checkbox" data-act="sync-banner" ${syncBanner ? 'checked' : ''}>
              Менять баннер профиля вместе с темой
            </label>
          </div>

          <div class="fph-banner-tools">
            <label class="fph-banner-pos-label">
              Затемнение:
              <input type="range" min="0.1" max="0.85" step="0.05" value="${dim}" data-act="dim">
            </label>
            <input type="text" class="fph-profile-search fph-banner-url-input" placeholder="Вставь URL картинки (ПКМ в Pinterest → Копировать URL картинки)..." value="${esc(customUrl.startsWith('data:') ? '' : customUrl)}" data-act="custom-url">
            <label class="fph-an-btn" style="margin:0; cursor:pointer;">
              📁 С ПК
              <input type="file" accept="image/*" style="display:none;" data-act="upload-bg">
            </label>
            <button type="button" class="fph-an-btn is-blue" data-act="apply-url">Применить</button>
          </div>

          <div class="fph-pal-box">
            <div class="fph-pal-head">
              <label class="fph-banner-pos-label" style="cursor:pointer;">
                <input type="checkbox" data-act="pal-mode" ${palCustom ? 'checked' : ''}>
                🎨 Своя палитра отдельно от темы
              </label>
              <button type="button" class="fph-quick-btn" data-act="pal-reset">Сбросить к теме</button>
            </div>
            <div class="fph-pal-row">
              <div class="fph-pal-swatches">
                ${PAL_SWATCHES.map(
                  (sw) =>
                    `<button type="button" class="fph-pal-swatch ${palCustom && pal.accent?.toLowerCase() === sw.accent ? 'is-active' : ''}" data-sw-accent="${sw.accent}" data-sw-glass="${sw.glass}" style="--sw:${sw.accent}" title="${sw.name}"></button>`
                ).join('')}
              </div>
              <div class="fph-pal-pickers">
                <label>Акцент <input type="color" data-act="pal-accent" value="${esc(pal.accent || '#e11d48')}"></label>
                <label>Стекло <input type="color" data-act="pal-glass" value="${esc(pal.glassColor || '#120b12')}"></label>
                <label>Текст <input type="color" data-act="pal-text" value="${esc(pal.textColor || '#e6eaf2')}"></label>
                <label>Плотность <input type="range" min="0.35" max="0.94" step="0.02" data-act="pal-opacity" value="${pal.glassOpacity ?? 0.74}"></label>
              </div>
            </div>
          </div>
        </div>
      `;

      overlay.querySelectorAll('[data-act="close"]').forEach((el) => el.addEventListener('click', () => overlay.remove()));

      const ensureModalPalette = (st) => {
        if (!st.theme.palette) {
          st.theme.palette = {
            mode: 'theme',
            accent: '#e11d48',
            glassColor: '#120b12',
            glassOpacity: 0.74,
            textColor: '#e6eaf2'
          };
        }
        return st.theme.palette;
      };

      overlay.querySelector('[data-act="pal-mode"]')?.addEventListener('change', async (e) => {
        const st = getSettings();
        ensureModalPalette(st).mode = e.target.checked ? 'custom' : 'theme';
        applyTheme(st);
        await saveSettings(st);
        render();
      });

      overlay.querySelector('[data-act="pal-reset"]')?.addEventListener('click', async () => {
        const st = getSettings();
        ensureModalPalette(st).mode = 'theme';
        applyTheme(st);
        await saveSettings(st);
        render();
        showToast?.('Палитра сброшена к цветам текущей темы.', 'info');
      });

      overlay.querySelectorAll('[data-sw-accent]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const st = getSettings();
          const p = ensureModalPalette(st);
          p.mode = 'custom';
          p.accent = btn.dataset.swAccent;
          p.glassColor = btn.dataset.swGlass;
          applyTheme(st);
          await saveSettings(st);
          render();
        });
      });

      const bindPalLive = (sel, field, isNum = false) => {
        overlay.querySelector(sel)?.addEventListener('input', async (e) => {
          const st = getSettings();
          const p = ensureModalPalette(st);
          p.mode = 'custom';
          p[field] = isNum ? Number(e.target.value) : e.target.value;
          const modeChk = overlay.querySelector('[data-act="pal-mode"]');
          if (modeChk) modeChk.checked = true;
          applyTheme(st);
          await saveSettings(st);
        });
      };
      bindPalLive('[data-act="pal-accent"]', 'accent');
      bindPalLive('[data-act="pal-glass"]', 'glassColor');
      bindPalLive('[data-act="pal-text"]', 'textColor');
      bindPalLive('[data-act="pal-opacity"]', 'glassOpacity', true);

      overlay.querySelector('[data-act="sync-banner"]')?.addEventListener('change', async (e) => {
        const st = getSettings();
        if (!st.profileBanner) st.profileBanner = { url: '', posY: 50, favorites: [] };
        st.profileBanner.syncWithTheme = e.target.checked;
        await saveSettings(st);
        applyProfileBanner(st);
      });

      overlay.querySelectorAll('[data-mode]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const mode = btn.dataset.mode;
          const st = getSettings();
          if (mode === 'light') {
            st.theme.darkEnabled = false;
            st.theme.glassEnabled = false;
          } else if (mode === 'dark') {
            st.theme.darkEnabled = true;
            st.theme.glassEnabled = false;
          } else {
            st.theme.darkEnabled = true;
            st.theme.glassEnabled = true;
          }
          await saveSettings(st);
          applyTheme(st);
          applyProfileBanner(st);
          render();
        });
      });

      overlay.querySelector('[data-act="random"]')?.addEventListener('click', async () => {
        const pick = THEME_PACKS[Math.floor(Math.random() * THEME_PACKS.length)];
        const st = getSettings();
        st.theme.darkEnabled = true;
        st.theme.glassEnabled = true;
        st.theme.wallpaperPreset = pick.id;
        st.theme.wallpaperUrl = '';
        if (pick.defaultDim !== undefined) st.theme.bgDim = pick.defaultDim;
        await saveSettings(st);
        applyTheme(st);
        applyProfileBanner(st);
        render();
        showToast?.(`Включена тема «${pick.name}»`, 'success');
      });

      overlay.querySelectorAll('[data-pack]').forEach((card) => {
        card.addEventListener('click', async () => {
          const pack = getThemePack(card.dataset.pack);
          const st = getSettings();
          st.theme.darkEnabled = true;
          st.theme.glassEnabled = true;
          st.theme.wallpaperPreset = pack.id;
          st.theme.wallpaperUrl = '';
          if (pack.defaultDim !== undefined) st.theme.bgDim = pack.defaultDim;
          await saveSettings(st);
          applyTheme(st);
          applyProfileBanner(st);
          render();
        });
      });

      overlay.querySelector('[data-act="dim"]')?.addEventListener('input', async (e) => {
        const st = getSettings();
        st.theme.bgDim = Number(e.target.value) || 0.34;
        applyTheme(st);
        await saveSettings(st);
      });

      overlay.querySelector('[data-act="apply-url"]')?.addEventListener('click', async () => {
        const rawUrl = overlay.querySelector('[data-act="custom-url"]')?.value.trim() || '';
        if (!validateDirectImageUrl(rawUrl, showToast)) return;
        const url = rawUrl ? await upgradePinterestUrl(rawUrl) : '';
        const st = getSettings();
        st.theme.darkEnabled = true;
        st.theme.glassEnabled = true;
        st.theme.wallpaperUrl = url;
        await saveSettings(st);
        applyTheme(st);
        applyProfileBanner(st);
        render();
        if (url && url !== rawUrl) {
          showToast?.('Обои применены в оригинальном HD-качестве!', 'success');
        } else {
          showToast?.(url ? 'Свои обои применены!' : 'Свои обои очищены.', 'success');
        }
      });

      overlay.querySelector('[data-act="upload-bg"]')?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          const dataUrl = await fileToCompressedDataUrl(file, 1920);
          const st = getSettings();
          st.theme.darkEnabled = true;
          st.theme.glassEnabled = true;
          st.theme.wallpaperUrl = dataUrl;
          await saveSettings(st);
          applyTheme(st);
          applyProfileBanner(st);
          render();
          showToast?.('Обои с ПК применены!', 'success');
        } catch (_) {
          showToast?.('Не удалось загрузить картинку.', 'warn');
        }
      });
    };

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) overlay.remove();
    });

    render();
    document.body.appendChild(overlay);
  }

  window.FPHThemes = {
    THEME_PACKS,
    PROFILE_BANNERS,
    getThemePack,
    applyProfileBanner,
    applyPublicProfileBanner,
    injectBannerButton,
    injectNavbarThemeButton,
    openBannerModal,
    openThemesModal,
    upgradePinterestUrl,
    validateDirectImageUrl,
    fileToCompressedDataUrl
  };
})();
