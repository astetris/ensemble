window.Sprites = (() => {
  const SVG_RAW = {
    // 自分（提灯を持つ参拝者：上向き正面）
    player: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <circle cx="32" cy="14" r="10" fill="#ffdf8e" opacity="0.28"/>
      <ellipse cx="32" cy="14" rx="5.5" ry="7" fill="#ffe6a3" stroke="#d99432" stroke-width="2"/>
      <rect x="29" y="6" width="6" height="2.5" rx="1" fill="#4a2e1f"/>
      <rect x="29" y="20.5" width="6" height="2.5" rx="1" fill="#4a2e1f"/>
      <path d="M16 44 C18 28, 46 28, 48 44 L44 54 L20 54 Z" fill="#2d3b54" stroke="#c8d6eb" stroke-width="2"/>
      <circle cx="32" cy="34" r="9.5" fill="#18171c" stroke="#f2e7d3" stroke-width="2"/>
      <path d="M25 32 Q32 23 39 32" fill="none" stroke="#9ec5ff" stroke-width="2"/>
    </svg>`,

    // 集める鈴（通常：紅白紐の金色神楽鈴）
    bell_normal: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <circle cx="32" cy="34" r="24" fill="#ffd970" opacity="0.18"/>
      <path d="M24 16 Q32 6 40 16" fill="none" stroke="#e63946" stroke-width="4" stroke-linecap="round"/>
      <path d="M22 18 L42 18" stroke="#f7f2e8" stroke-width="3" stroke-linecap="round"/>
      <circle cx="32" cy="35" r="15" fill="#e6b94c" stroke="#fff3c4" stroke-width="2.5"/>
      <path d="M20 35 Q32 42 44 35" fill="none" stroke="#6b440c" stroke-width="3"/>
      <circle cx="32" cy="39" r="3" fill="#4a2b06"/>
      <path d="M28 50 L25 60 M36 50 L39 60" stroke="#e63946" stroke-width="3" stroke-linecap="round"/>
    </svg>`,

    // 集める鈴（裏参道：紅い古鈴＋裏）
    bell_hidden: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <circle cx="32" cy="34" r="25" fill="#ff3355" opacity="0.25"/>
      <path d="M24 16 Q32 6 40 16" fill="none" stroke="#ff99aa" stroke-width="4" stroke-linecap="round"/>
      <circle cx="32" cy="35" r="15" fill="#a81428" stroke="#ff8fa3" stroke-width="2.5"/>
      <path d="M20 35 Q32 42 44 35" fill="none" stroke="#30040a" stroke-width="3"/>
      <text x="32" y="33" text-anchor="middle" font-size="13" font-weight="bold" fill="#ffdbe2" font-family="serif">裏</text>
      <path d="M28 50 L25 60 M36 50 L39 60" stroke="#ff8fa3" stroke-width="3" stroke-linecap="round"/>
    </svg>`,

    // 出口：鳥居（封印中）
    torii_closed: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <path d="M8 16 Q32 10 56 16 L54 22 Q32 17 10 22 Z" fill="#5e5955"/>
      <rect x="14" y="27" width="36" height="5" fill="#5e5955"/>
      <rect x="18" y="21" width="6" height="36" fill="#4a4542"/>
      <rect x="40" y="21" width="6" height="36" fill="#4a4542"/>
      <path d="M22 36 L42 50 M42 36 L22 50" stroke="#8c2b32" stroke-width="3"/>
    </svg>`,

    // 出口：鳥居（開門）
    torii_open: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <circle cx="32" cy="36" r="24" fill="#52ffb8" opacity="0.25"/>
      <path d="M8 16 Q32 10 56 16 L54 22 Q32 17 10 22 Z" fill="#d92b38" stroke="#a6ffdb" stroke-width="1.5"/>
      <rect x="14" y="27" width="36" height="5" fill="#d92b38"/>
      <rect x="18" y="21" width="6" height="36" fill="#c4212e"/>
      <rect x="40" y="21" width="6" height="36" fill="#c4212e"/>
      <circle cx="32" cy="42" r="7" fill="#8affd1"/>
    </svg>`,

    // ギミック：水たまり
    puddle: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <ellipse cx="32" cy="34" rx="24" ry="15" fill="#1e577a" opacity="0.72" stroke="#6ec6ff" stroke-width="2"/>
      <ellipse cx="29" cy="32" rx="13" ry="7" fill="none" stroke="#a6ddff" stroke-width="1.8" opacity="0.8"/>
      <circle cx="40" cy="38" r="3" fill="#a6ddff" opacity="0.6"/>
    </svg>`,

    // ギミック：鳴子罠
    naruko: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <line x1="8" y1="20" x2="56" y2="20" stroke="#d4b483" stroke-width="3"/>
      <rect x="14" y="20" width="9" height="24" rx="2" fill="#8f6b3e" stroke="#f0d9b5" stroke-width="1.5"/>
      <rect x="27" y="20" width="9" height="26" rx="2" fill="#a67c47" stroke="#f0d9b5" stroke-width="1.5"/>
      <rect x="40" y="20" width="9" height="24" rx="2" fill="#8f6b3e" stroke="#f0d9b5" stroke-width="1.5"/>
      <path d="M12 49 L20 55 M52 49 L44 55" stroke="#ff6b6b" stroke-width="2.5" stroke-linecap="round"/>
    </svg>`,

    // 補給アイテム：供えろうそく
    candle: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <circle cx="32" cy="20" r="14" fill="#ffbe55" opacity="0.32"/>
      <path d="M32 8 C37 16, 37 22, 32 26 C27 22, 27 16, 32 8 Z" fill="#ffe17d" stroke="#ff9130" stroke-width="1.5"/>
      <rect x="25" y="27" width="14" height="25" rx="2" fill="#f0ead8" stroke="#c9bfa6" stroke-width="1.5"/>
      <rect x="20" y="51" width="24" height="5" rx="2" fill="#705844"/>
    </svg>`,

    // 怪異1：鈴鳴（ひび割れた能面）
    suzunari: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <ellipse cx="32" cy="32" rx="18" ry="23" fill="#e6dfd3" stroke="#ff3849" stroke-width="2.5"/>
      <path d="M22 26 Q26 23 29 26 M35 26 Q38 23 42 26" stroke="#111" stroke-width="3" fill="none"/>
      <circle cx="25.5" cy="27" r="2.2" fill="#d90429"/>
      <circle cx="38.5" cy="27" r="2.2" fill="#d90429"/>
      <ellipse cx="32" cy="43" rx="6" ry="4" fill="#1a0508"/>
      <path d="M34 10 L30 22 L35 29 L31 38" stroke="#6e0e18" stroke-width="2" fill="none"/>
    </svg>`,

    // 怪異2：這い摺り（闇から伸びる手）
    haizuri: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <circle cx="32" cy="36" r="17" fill="#231233" stroke="#c07dff" stroke-width="2.5"/>
      <path d="M20 38 L14 16 M27 34 L25 12 M34 34 L36 11 M41 36 L47 16 M46 42 L54 28" stroke="#e1c7ff" stroke-width="4" stroke-linecap="round"/>
      <circle cx="26" cy="40" r="2.5" fill="#ff3b5c"/>
      <circle cx="38" cy="40" r="2.5" fill="#ff3b5c"/>
    </svg>`,

    // 怪異3：息継ぎ（虚ろな口元の影）
    ikitsugi: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <circle cx="32" cy="32" r="21" fill="#0d1e2b" stroke="#4cc9ff" stroke-width="2.5"/>
      <ellipse cx="32" cy="36" rx="12" ry="14" fill="#04070a" stroke="#85dcff" stroke-width="2"/>
      <path d="M23 32 L26 36 L29 32 L32 36 L35 32 L38 36 L41 32" stroke="#d6f3ff" stroke-width="2" fill="none"/>
      <path d="M18 18 Q32 10 46 18" stroke="#4cc9ff" stroke-width="2" fill="none" stroke-dasharray="3 3"/>
    </svg>`,

    // 怪異4：鼓打ち（割れた和鼓）
    tsuzumi: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <ellipse cx="32" cy="18" rx="17" ry="8" fill="#f0d9b5" stroke="#ff9f43" stroke-width="2.5"/>
      <ellipse cx="32" cy="46" rx="17" ry="8" fill="#d9bc8c" stroke="#ff9f43" stroke-width="2.5"/>
      <path d="M20 22 Q32 32 20 42 M44 22 Q32 32 44 42" stroke="#d62828" stroke-width="4" fill="none"/>
      <line x1="28" y1="24" x2="36" y2="40" stroke="#d62828" stroke-width="3"/>
      <line x1="36" y1="24" x2="28" y2="40" stroke="#d62828" stroke-width="3"/>
    </svg>`,

    // 怪異5：童唄（おかっぱ人形の影）
    warabeuta: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <path d="M14 48 C14 14, 50 14, 50 48 L44 50 L44 30 L20 30 L20 50 Z" fill="#17121a" stroke="#ff70a6" stroke-width="2.2"/>
      <circle cx="32" cy="34" r="11" fill="#e8dfe0"/>
      <path d="M21 26 L43 26 L43 21 L21 21 Z" fill="#17121a"/>
      <circle cx="27.5" cy="35" r="2.2" fill="#111"/>
      <circle cx="36.5" cy="35" r="2.2" fill="#111"/>
      <circle cx="32" cy="41" r="2.2" fill="#c9184a"/>
    </svg>`,

    // 怪異6：鏡写し（ひび割れ手鏡）
    kagami: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <circle cx="32" cy="26" r="18" fill="#8ecae6" stroke="#e0fbfc" stroke-width="3"/>
      <rect x="28" y="44" width="8" height="14" rx="3" fill="#4a2c2a" stroke="#e0fbfc" stroke-width="1.5"/>
      <path d="M22 14 L33 27 L45 20 M33 27 L25 39 M33 27 L41 37" stroke="#1d3557" stroke-width="2.4" fill="none"/>
      <circle cx="27" cy="24" r="2.2" fill="#e63946"/>
      <circle cx="37" cy="24" r="2.2" fill="#e63946"/>
    </svg>`,

    // 怪異7：影法師（無音の闇影）
    kageboushi: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <path d="M16 56 C16 26, 20 12, 32 12 C44 12, 48 26, 48 56 Q40 50 32 56 Q24 50 16 56 Z" fill="#08080c" stroke="#d9d9e8" stroke-width="2.2"/>
      <ellipse cx="26" cy="28" rx="3" ry="1.8" fill="#fff"/>
      <ellipse cx="38" cy="28" rx="3" ry="1.8" fill="#fff"/>
      <path d="M20 40 Q32 45 44 40" stroke="#7f8299" stroke-width="1.5" fill="none"/>
    </svg>`
  };

  const images = {};
  const dataUrls = {};

  for (const [key, svg] of Object.entries(SVG_RAW)) {
    const url = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    dataUrls[key] = url;
    const img = new Image();
    img.src = url;
    images[key] = img;
  }

  function draw(ctx, key, x, y, size, alpha = 1) {
    const img = images[key];
    if (!img || !img.complete) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(img, x - size / 2, y - size / 2, size, size);
    ctx.restore();
  }

  return { draw, dataUrls };
})();
