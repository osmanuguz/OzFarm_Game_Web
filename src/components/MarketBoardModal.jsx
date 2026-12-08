import React, { useMemo, useState } from "react";
import {
  generateDailyMarket,
  generateNeighborOrders,
  getWeatherCropBonus,
  canFulfillOrder,
} from "../game/market";

export default function MarketBoardModal({ state, onClose, onSellMarketItem, onDeliverOrder }) {
  const [completedIds, setCompletedIds] = useState([]);
  const day = state?.day || 1;
  const season = state?.season || "spring";
  const weather = state?.weather || "sunny";
  const inventory = state?.inventory || {};

  const market = useMemo(() => generateDailyMarket(day, season), [day, season]);
  const orders = useMemo(() => generateNeighborOrders(day, season), [day, season]);
  const weatherInfo = useMemo(() => getWeatherCropBonus(weather), [weather]);

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1200,
        background: "rgba(15, 23, 42, 0.72)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 680,
          maxHeight: "86vh",
          overflowY: "auto",
          background: "#1e293b",
          color: "#f8fafc",
          border: "2px solid #f59e0b",
          borderRadius: 18,
          padding: 20,
          boxShadow: "0 20px 50px rgba(0,0,0,0.5)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 20 }}>📊 Günlük Köy Borsası & Komşu Siparişleri</h2>
            <div style={{ fontSize: 12, color: "#cbd5e1", marginTop: 4 }}>
              Gün {day} • {weatherInfo.label}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: "#334155",
              color: "#fff",
              border: "none",
              borderRadius: 8,
              padding: "6px 12px",
              cursor: "pointer",
              fontWeight: 700,
            }}
          >
            ✖ Kapat
          </button>
        </div>

        <h3 style={{ fontSize: 15, margin: "14px 0 8px", color: "#fbbf24" }}>
          🚚 Komşu Sipariş Panosu (+%35 Ekstra Kâr)
        </h3>
        <div style={{ display: "grid", gap: 8, marginBottom: 16 }}>
          {orders.map((ord) => {
            const done = completedIds.includes(ord.id);
            const hasEnough = canFulfillOrder(inventory, ord);
            const owned = Number(inventory[ord.itemId]) || 0;
            return (
              <div
                key={ord.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 10,
                  background: "rgba(15, 23, 42, 0.55)",
                  padding: "10px 12px",
                  borderRadius: 12,
                  border: "1px solid #334155",
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>
                    {ord.itemIcon} {ord.villager}: {ord.qty}x {ord.itemName}
                  </div>
                  <div style={{ fontSize: 12, color: "#94a3b8" }}>
                    Elinde: {owned} • Ödül: +{ord.rewardGold} 🪙 (+{ord.rewardXp} XP)
                  </div>
                </div>
                <button
                  type="button"
                  disabled={done || !hasEnough}
                  onClick={() => {
                    onDeliverOrder?.(ord);
                    setCompletedIds((prev) => [...prev, ord.id]);
                  }}
                  style={{
                    background: done ? "#065f46" : hasEnough ? "#16a34a" : "#475569",
                    color: "#fff",
                    border: "none",
                    borderRadius: 8,
                    padding: "7px 12px",
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: done || !hasEnough ? "not-allowed" : "pointer",
                  }}
                >
                  {done ? "✅ Teslim Edildi" : hasEnough ? "Teslim Et" : "Eksik"}
                </button>
              </div>
            );
          })}
        </div>

        <h3 style={{ fontSize: 15, margin: "14px 0 8px", color: "#38bdf8" }}>
          📈 Günün Dinamik Pazar Fiyatları
        </h3>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))", gap: 8 }}>
          {market.map((item) => {
            const owned = Number(inventory[item.id]) || 0;
            const badgeColor =
              item.trend === "hot" ? "#22c55e" : item.trend === "low" ? "#f87171" : "#94a3b8";
            return (
              <div
                key={item.id}
                style={{
                  background: "rgba(15, 23, 42, 0.55)",
                  border: "1px solid #334155",
                  borderRadius: 10,
                  padding: 10,
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <strong style={{ fontSize: 13 }}>
                    {item.icon} {item.name}
                  </strong>
                  <span style={{ fontSize: 11, fontWeight: 700, color: badgeColor }}>
                    {item.changePct >= 0 ? `+${item.changePct}%` : `${item.changePct}%`}
                  </span>
                </div>
                <div style={{ fontSize: 12, color: "#cbd5e1" }}>
                  Fiyat: <strong>{item.livePrice} 🪙</strong> (Stok: {owned})
                </div>
                <button
                  type="button"
                  disabled={owned < 1}
                  onClick={() => onSellMarketItem?.(item)}
                  style={{
                    background: owned > 0 ? "#d97706" : "#334155",
                    color: "#fff",
                    border: "none",
                    borderRadius: 7,
                    padding: "5px 8px",
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: owned > 0 ? "pointer" : "not-allowed",
                  }}
                >
                  {owned > 0 ? `1 Adet Sat (+${item.livePrice} 🪙)` : "Stok Yok"}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
