// OzFarm Dinamik Günlük Pazar Ekonomisi, Hava Durumu Verim Bonusu & Komşu Sipariş Panosu

export const MARKET_ITEMS = [
  { id: 'parsnip', name: 'Yaban Havucu', icon: '🥕', basePrice: 35 },
  { id: 'potato', name: 'Patates', icon: '🥔', basePrice: 55 },
  { id: 'strawberry', name: 'Çilek', icon: '🍓', basePrice: 120 },
  { id: 'corn', name: 'Mısır', icon: '🌽', basePrice: 65 },
  { id: 'tomato', name: 'Domates', icon: '🍅', basePrice: 70 },
  { id: 'pumpkin', name: 'Balkabağı', icon: '🎃', basePrice: 180 },
  { id: 'egg', name: 'Taze Yumurta', icon: '🥚', basePrice: 50 },
  { id: 'milk', name: 'Köy Sütü', icon: '🥛', basePrice: 95 },
  { id: 'cheese', name: 'Taze Peynir', icon: '🧀', basePrice: 190 },
  { id: 'honey', name: 'Çiçek Balı', icon: '🍯', basePrice: 140 },
];

// Gün ve mevsime göre deterministik pseudo-random (aynı gün boyunca fiyat sabit kalır)
function seeded(seed) {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

export function generateDailyMarket(day = 1, season = 'spring') {
  const seasonOffset = { spring: 1, summer: 2, autumn: 3, winter: 4 }[season] || 1;
  const seedBase = day * 37 + seasonOffset * 101;

  return MARKET_ITEMS.map((item, idx) => {
    const r = seeded(seedBase + idx * 17);
    // %20 ihtimalle yüksek talep (+30%..+55%), %20 bolluk (-15%..-5%), diğerleri normal (%-5..+15%)
    let multiplier = 1;
    let trend = 'normal';
    if (r > 0.78) {
      multiplier = Number((1.3 + (r - 0.78) * 1.1).toFixed(2));
      trend = 'hot';
    } else if (r < 0.2) {
      multiplier = Number((0.85 + r * 0.5).toFixed(2));
      trend = 'low';
    } else {
      multiplier = Number((0.95 + (r - 0.2) * 0.35).toFixed(2));
    }

    const livePrice = Math.max(10, Math.round(item.basePrice * multiplier));
    const changePct = Math.round((multiplier - 1) * 100);
    return { ...item, multiplier, livePrice, changePct, trend };
  });
}

export function getWeatherCropBonus(weather = 'sunny') {
  const w = String(weather || 'sunny').toLowerCase();
  if (w.includes('rain') || w.includes('yağmur')) {
    return {
      weather: 'rainy',
      autoWater: true,
      yieldMultiplier: 1.15,
      label: '🌧️ Yağmurlu Gün: Otomatik Sulama & +%15 Hasat Verimi',
    };
  }
  if (w.includes('storm') || w.includes('fırtına')) {
    return {
      weather: 'storm',
      autoWater: true,
      yieldMultiplier: 1.2,
      label: '⛈️ Fırtına: Otomatik Sulama & +%20 Nadir Ürün Şansı',
    };
  }
  return {
    weather: 'sunny',
    autoWater: false,
    yieldMultiplier: 1.0,
    label: '☀️ Güneşli Gün: Standart Büyüme (Sulama Gerekir)',
  };
}

const VILLAGERS = ['Muhtar Hasan', 'Fırıncı Ayşe', 'Aşçı Kemal', 'Bakkal Zeynep', 'Tüccar Selim'];

export function generateNeighborOrders(day = 1, season = 'spring') {
  const market = generateDailyMarket(day, season);
  const orders = [];
  for (let i = 0; i < 3; i++) {
    const pickIdx = Math.floor(seeded(day * 53 + i * 19) * market.length);
    const item = market[pickIdx];
    const qty = 2 + Math.floor(seeded(day * 29 + i * 11) * 4); // 2..5 adet
    const rewardGold = Math.round(item.livePrice * qty * 1.35);
    const rewardXp = 25 + qty * 8;
    orders.push({
      id: `order-${day}-${i}`,
      villager: VILLAGERS[(day + i) % VILLAGERS.length],
      itemId: item.id,
      itemName: item.name,
      itemIcon: item.icon,
      qty,
      rewardGold,
      rewardXp,
    });
  }
  return orders;
}

export function canFulfillOrder(inventory = {}, order) {
  return (Number(inventory[order.itemId]) || 0) >= order.qty;
}
