# 🌾 OzFarm — Bereket Vadisi (2D Çiftlik RPG)

[![OzFarm CI & Deploy](https://github.com/osmanuguz/OzFarm_Game_Web/actions/workflows/deploy.yml/badge.svg)](https://github.com/osmanuguz/OzFarm_Game_Web/actions/workflows/deploy.yml)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)
![HTML5 Canvas](https://img.shields.io/badge/HTML5_Canvas-RPG-E34F26?logo=html5&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-Tested-6E9F18?logo=vitest&logoColor=white)

> 🎮 **Canlı Oyna (GitHub Pages):** https://osmanuguz.github.io/OzFarm_Game_Web/

**OzFarm — Bereket Vadisi**, React 19 UI katmanı ile HTML5 Canvas oyun motorunu birleştiren kapsamlı bir tarım, hayvancılık, madencilik, balıkçılık ve köy yaşamı RPG oyunudur.

## ✨ Öne Çıkan Özellikler
- **Günlük Dinamik Köy Borsası & Komşu Sipariş Panosu:** Deterministik (seeded) günlük fiyat dalgalanmaları (`src/game/market.js`), +%35 kârlı komşu teslimat siparişleri ve yağmurlu/fırtınalı gün verim bonusları.
- **Zengin Oyun Mekanikleri:** 4 mevsim, ekin/hayvan yetiştirme, maden, balıkçılık, mutfak/üretim (crafting), köy festivalleri, NPC diyalogları ve cihazlar arası kayıt aktarımı.
- **Otomatik Test & CI/CD:** Her `main` push'unda GitHub Actions önce **Vitest** birim testlerini (`npm test`) çalıştırır, ardından `vite build` alıp **GitHub Pages**'e yayınlar.

## 🚀 Kurulum & Test

```bash
npm install --legacy-peer-deps
npm run dev      # Geliştirme sunucusu
npm test         # Vitest birim testleri
npm run build    # Üretim derlemesi
```
