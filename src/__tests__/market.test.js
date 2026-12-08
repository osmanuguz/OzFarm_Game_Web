import { describe, it, expect } from 'vitest';
import {
  generateDailyMarket,
  generateNeighborOrders,
  getWeatherCropBonus,
  canFulfillOrder,
} from '../game/market';

describe('OzFarm Dinamik Pazar & Komşu Siparişleri', () => {
  it('aynı gün ve mevsim için tutarlı dinamik fiyatlar üretir', () => {
    const m1 = generateDailyMarket(5, 'summer');
    const m2 = generateDailyMarket(5, 'summer');
    expect(m1).toEqual(m2);
    expect(m1.length).toBeGreaterThan(5);
    expect(m1.every((item) => item.livePrice >= 10)).toBe(true);
  });

  it('yağmurlu günde otomatik sulama ve +%15 verim bonusu döner', () => {
    const rainy = getWeatherCropBonus('rainy');
    expect(rainy.autoWater).toBe(true);
    expect(rainy.yieldMultiplier).toBe(1.15);

    const sunny = getWeatherCropBonus('sunny');
    expect(sunny.autoWater).toBe(false);
    expect(sunny.yieldMultiplier).toBe(1.0);
  });

  it('günlük 3 komşu siparişi oluşturur ve envanter kontrolünü doğru yapar', () => {
    const orders = generateNeighborOrders(3, 'spring');
    expect(orders).toHaveLength(3);
    const first = orders[0];
    expect(canFulfillOrder({ [first.itemId]: first.qty - 1 }, first)).toBe(false);
    expect(canFulfillOrder({ [first.itemId]: first.qty }, first)).toBe(true);
  });
});
