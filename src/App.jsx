import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ANIMAL_PRODUCTS,
  ANIMAL_TYPES,
  ARTISAN_RECIPES,
  BEEHIVE_PRICE,
  BOARD_ORDERS,
  COOKING_RECIPES,
  CROPS,
  FERTILIZER_PRICE,
  FISH_TYPES,
  FORAGE_ITEMS,
  FRUIT_TREES,
  GREENHOUSE_COST_GOLD,
  GREENHOUSE_COST_STONE,
  HOUSE_DECOR,
  LAND_PARCELS,
  LANTERN_PRICE,
  MAP_COLS,
  MAP_ROWS,
  MERCHANT_DEALS,
  MINERALS,
  MUSEUM_MILESTONES,
  QUESTS,
  SCARECROW_PRICE,
  SEASONS,
  SPRINKLER_PRICE,
  TILE_SIZE,
  UPGRADES,
  ZONES,
  getMaxSoilForLevel,
  getParcelAt,
  getXpNeededForLevel,
  isFestivalDay,
  isMerchantDay,
  isTileSolid,
} from "./game/constants";
import { renderWorld } from "./game/renderer";
import { isMusicPlaying, isSoundMuted, setSoundMuted, sfx, startMusic, toggleMusic } from "./game/sound";
import {
  SAVE_KEY,
  advanceDay,
  applyXp,
  countTilledTiles,
  createInitialState,
  getSellPrice,
  hasSavedGame,
  loadSavedState,
  markDiscovered,
  rollHarvestQuality,
  saveGameState,
  spawnAnimal,
} from "./game/state";
import ShopModal from "./components/ShopModal";
import QuestsModal from "./components/QuestsModal";
import MarketBoardModal from "./components/MarketBoardModal";
import DaySummaryModal from "./components/DaySummaryModal";
import NpcDialogueModal from "./components/NpcDialogueModal";
import FishingModal from "./components/FishingModal";
import CraftingModal from "./components/CraftingModal";
import CollectionModal from "./components/CollectionModal";
import MineModal from "./components/MineModal";
import KitchenModal from "./components/KitchenModal";
import FestivalModal from "./components/FestivalModal";
import SaveTransferModal from "./components/SaveTransferModal";
import MerchantModal from "./components/MerchantModal";
import SkillsModal, { getSkillPointsEarned } from "./components/SkillsModal";
import WorldMapModal from "./components/WorldMapModal";
import StartScreen from "./components/StartScreen";
import { NPC_DEFS } from "./game/npcs";

function formatClock(totalMinutes) {
  const h = Math.floor(totalMinutes / 60) % 24;
  const m = Math.floor(totalMinutes % 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function getActiveTiles(st) {
  const z = st.currentZone || "farm";
  if (z === "forest") return st.forestTiles || st.tiles;
  if (z === "beach") return st.beachTiles || st.tiles;
  if (z === "mountain") return st.mountainTiles || st.tiles;
  if (z === "house") return st.houseTiles || st.tiles;
  if (z === "greenhouse") return st.greenhouseTiles || st.tiles;
  return st.tiles;
}

function getZoneTileKey(zoneId) {
  if (zoneId === "forest") return "forestTiles";
  if (zoneId === "beach") return "beachTiles";
  if (zoneId === "mountain") return "mountainTiles";
  if (zoneId === "greenhouse") return "greenhouseTiles";
  return "tiles";
}

function buildHotbar(state) {
  const slots = [
    { id: "hoe", kind: "tool", emoji: "⛏️", label: "Çapa" },
    {
      id: "water",
      kind: "tool",
      emoji: state.upgrades.sulama2 ? "🚿" : "💧",
      label: "Sula",
      count: state.water,
    },
    { id: "hand", kind: "tool", emoji: "🧺", label: "Topla" },
  ];

  for (const crop of Object.values(CROPS)) {
    const qty = state.seeds[crop.id] || 0;
    if (qty > 0 || crop.id === "bugday") {
      slots.push({
        id: crop.id,
        kind: "seed",
        emoji: crop.emoji,
        label: crop.ad,
        count: qty,
      });
    }
  }

  if ((state.fertilizers || 0) > 0) {
    slots.push({
      id: "fertilizer",
      kind: "fertilizer",
      emoji: "🧪",
      label: "Gübre",
      count: state.fertilizers,
    });
  }

  if (state.sprinklers > 0) {
    slots.push({
      id: "sprinkler",
      kind: "sprinkler",
      emoji: "💦",
      label: "Fıskiye",
      count: state.sprinklers,
    });
  }

  if ((state.beehives || 0) > 0) {
    slots.push({
      id: "beehive",
      kind: "beehive",
      emoji: "🐝",
      label: "Kovan",
      count: state.beehives,
    });
  }

  for (const ft of Object.values(FRUIT_TREES)) {
    const qty = state.saplings?.[ft.id] || 0;
    if (qty > 0) {
      slots.push({
        id: ft.id,
        kind: "sapling",
        emoji: ft.emoji,
        label: ft.id === "elma_agaci" ? "Elma F." : "Kiraz F.",
        count: qty,
      });
    }
  }

  if ((state.lanterns || 0) > 0) {
    slots.push({
      id: "lantern",
      kind: "lantern",
      emoji: "🏮",
      label: "Fener",
      count: state.lanterns,
    });
  }

  if ((state.scarecrows || 0) > 0) {
    slots.push({
      id: "scarecrow",
      kind: "scarecrow",
      emoji: "🌾",
      label: "Korkuluk",
      count: state.scarecrows,
    });
  }

  return slots.slice(0, 9);
}

export default function App() {
  const [gameState, setGameState] = useState(() => loadSavedState());
  const stateRef = useRef(gameState);
  stateRef.current = gameState;

  const canvasRef = useRef(null);
  const cameraRef = useRef({ camX: 0, camY: 0 });
  const keysRef = useRef({});
  const walkTargetRef = useRef(null);
  const interactAtRef = useRef(null);
  const particlesRef = useRef([]);

  const [showStartScreen, setShowStartScreen] = useState(true);
  const [hasSave, setHasSave] = useState(() => hasSavedGame());
  const [shopOpen, setShopOpen] = useState(false);
  const [questsOpen, setQuestsOpen] = useState(false);
  const [marketBoardOpen, setMarketBoardOpen] = useState(false);
  const [fishingOpen, setFishingOpen] = useState(false);
  const [craftingOpen, setCraftingOpen] = useState(false);
  const [collectionOpen, setCollectionOpen] = useState(false);
  const [mineOpen, setMineOpen] = useState(false);
  const [kitchenOpen, setKitchenOpen] = useState(false);
  const [festivalOpen, setFestivalOpen] = useState(false);
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [merchantOpen, setMerchantOpen] = useState(false);
  const [skillsOpen, setSkillsOpen] = useState(false);
  const [worldMapOpen, setWorldMapOpen] = useState(false);
  const [daySummary, setDaySummary] = useState(null);
  const [activeNpcId, setActiveNpcId] = useState(null);
  const [npcJustFulfilled, setNpcJustFulfilled] = useState(false);
  const [toast, setToast] = useState("");
  const [muted, setMuted] = useState(() => isSoundMuted());
  const [musicOn, setMusicOn] = useState(() => isMusicPlaying());

  const anyModalOpen = Boolean(
    showStartScreen ||
      shopOpen ||
      questsOpen ||
      fishingOpen ||
      craftingOpen ||
      collectionOpen ||
      mineOpen ||
      kitchenOpen ||
      festivalOpen ||
      saveModalOpen ||
      merchantOpen ||
      skillsOpen ||
      worldMapOpen ||
      daySummary ||
      activeNpcId
  );

  const toastTimerRef = useRef(null);
  const showToast = useCallback((msg) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(""), 2600);
  }, []);

  const addParticle = useCallback((x, y, text, color = "#ffffff") => {
    if (particlesRef.current.length >= 40) {
      particlesRef.current.shift();
    }
    particlesRef.current.push({ x, y, text, color, life: 1.25 });
  }, []);

  // XP ekle ve seviye atlamayı bildir
  const grantXp = useCallback(
    (draft, amount, px, py) => {
      const res = applyXp(draft, amount);
      if (res.leveledUp) {
        sfx.quest();
        addParticle(px, py - 26, `⭐ SEVİYE ${res.newLevel}!`, "#ffe066");
        showToast(
          `🎉 Seviye ${res.newLevel} oldun! Toprak hakkın ${res.newMaxSoil} kareye yükseldi!`
        );
      }
    },
    [addParticle, showToast]
  );

  // Arazi satın alma
  const handleBuyParcel = useCallback(
    (parcelId) => {
      const parcel = LAND_PARCELS.find((p) => p.id === parcelId);
      if (!parcel) return;
      setGameState((prev) => {
        if (prev.unlockedParcels.includes(parcelId)) return prev;
        if (prev.gold < parcel.fiyat) {
          sfx.error();
          showToast(`${parcel.ad} için ${parcel.fiyat} 🪙 gerekiyor.`);
          return prev;
        }
        sfx.quest();
        const draft = {
          ...prev,
          gold: prev.gold - parcel.fiyat,
          unlockedParcels: [...prev.unlockedParcels, parcelId],
        };
        const cx = ((parcel.minCol + parcel.maxCol + 1) / 2) * TILE_SIZE;
        const cy = ((parcel.minRow + parcel.maxRow + 1) / 2) * TILE_SIZE;
        addParticle(cx, cy, `🏞️ ${parcel.ad} Açıldı!`, "#ffe066");
        grantXp(draft, 35, cx, cy);
        saveGameState(draft);
        showToast(`🏞️ ${parcel.ad} satın alındı!`);
        return draft;
      });
    },
    [addParticle, grantXp, showToast]
  );

  // Görev kontrolü yardımcısı
  const checkQuestsOnState = useCallback(
    (draft) => {
      const doneSet = new Set(draft.completedQuests);
      let gained = 0;
      for (const q of QUESTS) {
        if (!doneSet.has(q.id) && q.kontrol(draft)) {
          doneSet.add(q.id);
          gained += q.odul;
          sfx.quest();
          applyXp(draft, 50);
          showToast(`🏆 Görev Tamamlandı: ${q.baslik} (+${q.odul} 🪙, +50 XP)`);
        }
      }
      if (gained > 0) {
        draft.gold += gained;
        draft.completedQuests = Array.from(doneSet);
      }
    },
    [showToast]
  );

  const handleSleep = useCallback(() => {
    sfx.sleep();
    const { nextState, summary } = advanceDay(stateRef.current);
    setGameState(nextState);
    saveGameState(nextState);
    setDaySummary(summary);
  }, []);

  // Başka vadiye kapıdan geçiş
  const gateCooldownRef = useRef(0);
  const travelToZone = useCallback(
    (targetZone, spawnCol, spawnRow, dir = "down") => {
      const now = performance.now();
      if (now - gateCooldownRef.current < 450) return;
      gateCooldownRef.current = now;
      walkTargetRef.current = null;

      const st = stateRef.current;
      const zInfo = ZONES[targetZone] || ZONES.farm;
      const visited = Array.isArray(st.visitedZones) ? st.visitedZones : ["farm"];
      const nextVisited = visited.includes(targetZone) ? visited : [...visited, targetZone];
      const px = spawnCol * TILE_SIZE;
      const py = spawnRow * TILE_SIZE;
      const nextPet = st.pet ? { ...st.pet, x: px - 28, y: py + 8, vx: 0, vy: 0 } : st.pet;

      const draft = {
        ...st,
        currentZone: targetZone,
        ridingHorse: targetZone === "house" ? false : st.ridingHorse,
        visitedZones: nextVisited,
        player: { ...st.player, x: px, y: py, dir, step: 0 },
        pet: nextPet,
      };
      sfx.quest();
      checkQuestsOnState(draft);
      saveGameState(draft);
      setGameState(draft);
      showToast(`${zInfo.emoji} ${zInfo.ad}'ne geçtin!`);
    },
    [checkQuestsOnState, showToast]
  );

  // Hedef kareyi hesapla (oyuncunun baktığı yöndeki kare)
  const getTargetTile = useCallback((st) => {
    const pCol = Math.floor(st.player.x / TILE_SIZE);
    const pRow = Math.floor(st.player.y / TILE_SIZE);
    const dir = st.player.dir;
    const dc = dir === "left" ? -1 : dir === "right" ? 1 : 0;
    const dr = dir === "up" ? -1 : dir === "down" ? 1 : 0;
    return { c: pCol + dc, r: pRow + dr };
  }, []);

  // Karabaş'ı sevme yardımcısı (hem doğrudan tıklamada hem de Topla [hand] ile [E] basınca)
  const petDog = useCallback(() => {
    const st = stateRef.current;
    if (!st.pet) return;
    sfx.heart();
    const alreadyPetted = Boolean(st.pet.pettedToday);
    const nextPet = { ...st.pet, pettedToday: true, giftFoundToday: true };
    const draft = {
      ...st,
      pet: nextPet,
      stats: {
        ...st.stats,
        dogPetted: (st.stats.dogPetted || 0) + (alreadyPetted ? 0 : 1),
      },
    };
    if (!alreadyPetted) {
      if (Math.random() < 0.5) {
        draft.gold += 25;
        addParticle(st.pet.x, st.pet.y - 22, "🐾 +25 🪙 Buldu!", "#ffe066");
        showToast("🐾 Karabaş seni çok sevdi ve bahçede 25 🪙 bulup getirdi!");
      } else {
        draft.produce = { ...st.produce, mantar: (st.produce.mantar || 0) + 1 };
        markDiscovered(draft, "mantar");
        addParticle(st.pet.x, st.pet.y - 22, "🐾 +1 🍄 Buldu!", "#ff9ebb");
        showToast("🐾 Karabaş sana taze bir Orman Mantarı (🍄) bulup getirdi!");
      }
      grantXp(draft, 8, st.pet.x, st.pet.y);
      checkQuestsOnState(draft);
      saveGameState(draft);
      setGameState(draft);
    } else {
      addParticle(st.pet.x, st.pet.y - 22, "❤️ Hav!", "#ff6b8b");
      showToast("🐾 Karabaş neşeyle kuyruk sallıyor!");
    }
  }, [addParticle, checkQuestsOnState, grantXp, showToast]);

  // Etkileşim / Araç kullanımı (Space, E veya Tıklama)
  const interactAt = useCallback(
    (customTile = null) => {
      const st = stateRef.current;
      const pCol = Math.floor(st.player.x / TILE_SIZE);
      const pRow = Math.floor(st.player.y / TILE_SIZE);
      const target = customTile || getTargetTile(st);
      const zoneId = st.currentZone || "farm";
      const activeTilesEarly = getActiveTiles(st);
      const targetTileEarly =
        target.r >= 0 && target.r < MAP_ROWS && target.c >= 0 && target.c < MAP_COLS
          ? activeTilesEarly[target.r][target.c]
          : null;

      // -1. Ev kapısına bakıyorsa veya tıkladıysa NPC/köpekten önce doğrudan eve gir!
      if (zoneId === "farm" && targetTileEarly?.type === "house_door") {
        travelToZone("house", 14.5, 12.8, "up");
        return;
      }

      // -0.8. Sera kapısı (onar veya içeri gir!)
      if (zoneId === "farm" && (targetTileEarly?.type === "greenhouse_door" || targetTileEarly?.type === "greenhouse_wall")) {
        if (st.greenhouseRepaired) {
          travelToZone("greenhouse", 14.5, 13.2, "up");
          return;
        }
        const stoneQty = st.produce.tas || 0;
        if (st.gold >= GREENHOUSE_COST_GOLD && stoneQty >= GREENHOUSE_COST_STONE) {
          sfx.quest();
          const draft = {
            ...st,
            gold: st.gold - GREENHOUSE_COST_GOLD,
            produce: { ...st.produce, tas: stoneQty - GREENHOUSE_COST_STONE },
            greenhouseRepaired: true,
          };
          grantXp(draft, 80, st.player.x, st.player.y);
          addParticle(2 * TILE_SIZE, 13.5 * TILE_SIZE, "🌿 SERA ONARILDI!", "#9be564");
          showToast("🌿 Bereket Serası onarıldı! İçindeki mahsuller 2 kat hızlı büyür!");
          setGameState(draft);
          saveGameState(draft);
        } else {
          sfx.error();
          showToast(
            `🔒 Serayı onarmak için ${GREENHOUSE_COST_GOLD} 🪙 ve ${GREENHOUSE_COST_STONE}× 🪨 Vadi Taşı (Maden'den çıkar) gerekiyor!`
          );
        }
        return;
      }

      // -0.5. Gezgin Tüccar Arabası yakınsa tüccar dükkanını aç
      if (zoneId === "farm" && isMerchantDay(st.day) && Math.hypot(pCol - 19, pRow - 10.8) < 2.5) {
        setMerchantOpen(true);
        return;
      }

      // 0. Yakında köylü/komşu NPC kontrolü:
      // Sandık, ev, kapı, tezgâh, yatak, ocak, tarla gibi dünya nesneleri HER ZAMAN NPC'den önceliklidir!
      const WORLD_PRIORITY_TYPES = new Set([
        "house_door",
        "house",
        "greenhouse_door",
        "greenhouse_wall",
        "shipping_bin",
        "chest",
        "box",
        "shop",
        "forest_shop",
        "beach_shop",
        "mountain_shop",
        "bed",
        "stove",
        "tv",
        "fountain",
        "hotspring",
        "well",
        "mine_door",
        "gate_farm_from_house",
        "gate_farm_from_greenhouse",
        "gate_farm_from_beach",
        "gate_farm_from_mountain",
        "gate_mountain",
        "gate_beach",
        "gate_forest",
        "soil",
      ]);
      const isTargetWorldObject =
        targetTileEarly &&
        (WORLD_PRIORITY_TYPES.has(targetTileEarly.type) ||
          Boolean(targetTileEarly.crop) ||
          Boolean(targetTileEarly.object) ||
          String(targetTileEarly.type || "").includes("chest") ||
          String(targetTileEarly.type || "").includes("bin") ||
          String(targetTileEarly.type || "").includes("door") ||
          String(targetTileEarly.type || "").includes("shop"));

      if (!customTile && !isTargetWorldObject) {
        for (const npc of st.npcs || []) {
          const def = NPC_DEFS.find((d) => d.id === npc.id);
          if (!def || (def.zone || "farm") !== zoneId) continue;
          const dist = Math.hypot(npc.x - st.player.x, npc.y - st.player.y);
          if (dist < TILE_SIZE * 1.4) {
            setNpcJustFulfilled(false);
            setActiveNpcId(npc.id);
            if (!npc.talkedToday) {
              sfx.heart();
              const nextNpcs = st.npcs.map((n) =>
                n.id === npc.id
                  ? { ...n, talkedToday: true, friendship: Math.min(5, (n.friendship || 0) + 1) }
                  : n
              );
              const draft = { ...st, npcs: nextNpcs };
              grantXp(draft, 5, npc.x, npc.y);
              addParticle(npc.x, npc.y - 24, "💬 +5 XP", "#fff8b8");
              setGameState(draft);
              saveGameState(draft);
            }
            return;
          }
        }
      }

      // 0b. Yakında çiftlik köpeği Karabaş varsa (yalnızca elinde Topla [hand] varken ve önünde açık tarla işi yokken)
      const hotbarEarly = buildHotbar(st);
      const activeEarly = hotbarEarly[st.selectedSlot] || hotbarEarly[0];
      const isFarmingTool =
        activeEarly &&
        (activeEarly.id === "hoe" ||
          activeEarly.id === "water" ||
          activeEarly.kind === "seed" ||
          activeEarly.kind === "fertilizer" ||
          activeEarly.kind === "sprinkler" ||
          activeEarly.kind === "beehive" ||
          activeEarly.kind === "sapling" ||
          activeEarly.kind === "lantern" ||
          activeEarly.kind === "scarecrow");

      if (
        !customTile &&
        !isFarmingTool &&
        st.pet &&
        Math.hypot(st.pet.x - st.player.x, st.pet.y - st.player.y) < TILE_SIZE * 1.45
      ) {
        petDog();
        return;
      }

      // 1. Yakında hayvan varsa sev ve ürününü topla (sadece Bereket Vadisi'nde)
      if (zoneId === "farm") {
        for (let i = 0; i < st.animals.length; i++) {
          const a = st.animals[i];
          const dist = Math.hypot(a.x - st.player.x, a.y - st.player.y);
          if (dist < TILE_SIZE * 1.35) {
            const def = ANIMAL_TYPES[a.type];
            const nextHearts = Math.min(3, (a.hearts || 0) + (a.pettedToday ? 0 : 1));
            const doubleBonus = a.hasProduct && nextHearts >= 3 && Math.random() < 0.35;
            const qtyDrop = doubleBonus ? 2 : 1;
            const nextAnimals = st.animals.map((item, idx) =>
              idx === i ? { ...item, pettedToday: true, hasProduct: false, hearts: nextHearts } : item
            );
            const nextProduce = { ...st.produce };
            if (a.hasProduct) {
              nextProduce[def.urun] = (nextProduce[def.urun] || 0) + qtyDrop;
              sfx.harvest();
              const prodIcon =
                a.type === "tavuk" ? "🥚" : a.type === "ordek" ? "🪶" : a.type === "koyun" ? "🧶" : "🥛";
              const prodName =
                a.type === "tavuk" ? "yumurta" : a.type === "ordek" ? "altın tüy" : a.type === "koyun" ? "doğal yün" : "süt";
              addParticle(a.x, a.y - 20, `+${qtyDrop} ${prodIcon}${doubleBonus ? " ❤️" : ""}`, "#fff8b8");
              showToast(
                `${a.name} (${"❤️".repeat(nextHearts)}) sana ${qtyDrop}× taze ${prodName} verdi!`
              );
            } else {
              sfx.heart();
              addParticle(a.x, a.y - 20, "❤️", "#ff6b8b");
              showToast(`${a.name} seni çok sevdi! (${"❤️".repeat(nextHearts)})`);
            }
            const updated = { ...st, animals: nextAnimals, produce: nextProduce };
            if (a.hasProduct) {
              markDiscovered(updated, def.urun);
            }
            grantXp(updated, a.hasProduct ? 12 : 4, a.x, a.y);
            setGameState(updated);
            saveGameState(updated);
            return;
          }
        }
      }

      if (target.r < 0 || target.r >= MAP_ROWS || target.c < 0 || target.c >= MAP_COLS) return;
      const activeTiles = getActiveTiles(st);
      let tile = activeTiles[target.r][target.c];

      // Tablet/PC akıllı hedefleme: [E]/İŞLEM basıldıysa ve baktığın kare tarla değilse ama durduğun kare tarlaysa orayı hedefle!
      if (
        !customTile &&
        isFarmingTool &&
        tile.type !== "soil" &&
        tile.type !== "water" &&
        activeTiles[pRow]?.[pCol]?.type === "soil"
      ) {
        target.r = pRow;
        target.c = pCol;
        tile = activeTiles[pRow][pCol];
      }

      // 1a. Vadi Geçiş Kapıları (E veya tıkla geçiş)
      if (tile.type === "gate_forest") {
        travelToZone("forest", 27.5, 9.5, "left");
        return;
      }
      if (tile.type === "gate_beach") {
        travelToZone("beach", 13.5, 1.8, "down");
        return;
      }
      if (tile.type === "gate_farm_from_forest") {
        travelToZone("farm", 1.8, 9.5, "right");
        return;
      }
      if (tile.type === "gate_farm_from_beach") {
        travelToZone("farm", 13.5, 17.8, "up");
        return;
      }
      if (tile.type === "gate_farm_from_house") {
        travelToZone("farm", 5.5, 6.4, "down");
        return;
      }
      if (tile.type === "gate_farm_from_greenhouse") {
        travelToZone("farm", 3.2, 14.5, "right");
        return;
      }
      if (tile.type === "gate_mountain") {
        travelToZone("mountain", 12, 17.8, "up");
        return;
      }
      if (tile.type === "gate_farm_from_mountain") {
        travelToZone("farm", 12.2, 1.8, "down");
        return;
      }
      if (tile.type === "hotspring") {
        if (st.hotspringUsedToday) {
          showToast("♨️ Bugün kaplıcada dinlendin! Yarın tekrar tamamen yenilenebilirsin.");
          return;
        }
        sfx.quest();
        const draft = {
          ...st,
          hotspringUsedToday: true,
          energy: st.maxEnergy,
        };
        addParticle(st.player.x, st.player.y - 24, "♨️ Enerji %100 Doldu!", "#8ce0ff");
        showToast("♨️ Sıcak kaplıcada tüm yorgunluğun gitti! Enerjin tamamen doldu!");
        setGameState(draft);
        saveGameState(draft);
        return;
      }
      if (tile.type === "bed") {
        handleSleep();
        return;
      }
      if (tile.type === "stove") {
        setKitchenOpen(true);
        return;
      }
      if (tile.type === "tv") {
        sfx.coin();
        const tw = st.tomorrowWeather || "gunesli";
        const wText =
          tw === "yagmurlu"
            ? "🌧️ Yarın YAĞMURLU olacak (tarlalar otomatik sulanacak!)"
            : tw === "bulutlu"
              ? "⛅ Yarın BULUTLU ve serin olacak (sabah gökkuşağı çıkabilir!)"
              : "☀️ Yarın GÜNEŞLİ ve pırıl pırıl bir gün olacak!";
        const luckText =
          st.dailyLuck === "bereketli"
            ? "🍀 Bugün çok bereketli bir gün!"
            : st.dailyLuck === "sansli"
              ? "✨ Bugün şansın yüksek!"
              : "🌿 Bugün dengeli bir gün.";
        showToast(`📺 Vadi TV: ${wText} ${luckText}`);
        return;
      }

      // 1a2. Zümrüt Ormanı Dilek Çeşmesi
      if (tile.type === "fountain") {
        if (st.wishedToday) {
          showToast("⛲ Bugün dileğini tuttun! Yarın sabah çeşme yeniden parlayacak.");
          return;
        }
        sfx.quest();
        const draft = {
          ...st,
          wishedToday: true,
          energy: Math.min(st.maxEnergy, st.energy + 50),
          gold: st.gold + 45,
        };
        grantXp(draft, 15, target.c * TILE_SIZE + 24, target.r * TILE_SIZE);
        addParticle(target.c * TILE_SIZE + 24, target.r * TILE_SIZE, "⛲ +50 ⚡ +45 🪙!", "#ffe066");
        showToast("⛲ Dileğin kabul oldu! +50 ⚡ Enerji ve +45 🪙 şans altını kazandın!");
        setGameState(draft);
        saveGameState(draft);
        return;
      }

      // 1b. Kilitli bir arazi parseline etkileşim -> doğrudan satın al veya uyar (sadece Bereket Vadisi'nde)
      if (zoneId === "farm" && tile.type === "soil") {
        const parcel = getParcelAt(target.r, target.c);
        if (parcel && !st.unlockedParcels.includes(parcel.id)) {
          if (st.gold >= parcel.fiyat) {
            handleBuyParcel(parcel.id);
          } else {
            sfx.error();
            showToast(
              `🔒 ${parcel.ad} kilitli! Satın almak için ${parcel.fiyat} 🪙 gerekiyor (Pazar → Arazi).`
            );
          }
          return;
        }
      }

      // 2. Ev kapısı -> Evin içine gir!
      if (tile.type === "house_door" || (Math.hypot(pCol - 5, pRow - 5.5) < 1.6 && tile.type === "house")) {
        travelToZone("house", 14.5, 12.8, "up");
        return;
      }

      // 3. Pazar Tezgahları (Bereket Vadisi, Orman, Kumsal ve Zirve Pazarları)
      if (
        tile.type === "shop" ||
        tile.type === "forest_shop" ||
        tile.type === "beach_shop" ||
        tile.type === "mountain_shop"
      ) {
        setShopOpen(true);
        return;
      }

      // 3a. Orman Kamp Ateşi -> Günde 1 kez dinlen (+25 Enerji)
      if (tile.type === "campfire") {
        if (st.campRestedToday) {
          showToast("🔥 Bugün kamp ateşinde dinlendin. Sıcaklığı hâlâ üstünde!");
          return;
        }
        sfx.heart();
        const draft = {
          ...st,
          campRestedToday: true,
          energy: Math.min(st.maxEnergy, st.energy + 25),
        };
        addParticle(target.c * TILE_SIZE + 24, target.r * TILE_SIZE, "🔥 +25 ⚡ Enerji!", "#ffe066");
        showToast("🔥 Kamp ateşinin yanında dinlendin (+25 ⚡ Enerji)!");
        setGameState(draft);
        saveGameState(draft);
        return;
      }

      // 3b. Yel Değirmeni -> Üretim Atölyesini aç
      if (tile.type === "mill") {
        setCraftingOpen(true);
        return;
      }

      // 3b2. Vadi Madeni -> Maden mini oyununu aç
      if (tile.type === "mine") {
        setMineOpen(true);
        return;
      }

      // 3b2.5. Parlayan gizli hazine kazı noktası (Artifact Spot)
      if (tile.treasure) {
        const zoneKey = getZoneTileKey(zoneId);
        const nextZoneTiles = activeTiles.map((row, rIdx) =>
          rIdx === target.r
            ? row.map((cell, cIdx) => (cIdx === target.c ? { ...cell, treasure: false } : cell))
            : row
        );
        const roll = Math.random();
        const draft = { ...st, [zoneKey]: nextZoneTiles };
        if (roll < 0.42) {
          const foundGold = 90 + Math.floor(Math.random() * 75);
          draft.gold = st.gold + foundGold;
          draft.stats = { ...st.stats, totalEarned: st.stats.totalEarned + foundGold };
          addParticle(target.c * TILE_SIZE + 24, target.r * TILE_SIZE, `🎁 +${foundGold} 🪙!`, "#ffe042");
          showToast(`✨ Gizli hazine noktasından ${foundGold} 🪙 altın kesesi çıkardın!`);
        } else if (roll < 0.72) {
          const seedId = Math.random() < 0.55 ? "cilek" : "kavun";
          draft.seeds = { ...st.seeds, [seedId]: (st.seeds[seedId] || 0) + 2 };
          addParticle(target.c * TILE_SIZE + 24, target.r * TILE_SIZE, `🎁 +2 ${CROPS[seedId].emoji} Tohum!`, "#9be564");
          showToast(`✨ Topraktan 2× ${CROPS[seedId].tohumAdi} buldun!`);
        } else {
          const rarePool = [
            { id: "kuvars", emoji: "🔮", ad: "Kuvars Kristali" },
            { id: "altin_cevher", emoji: "🪙", ad: "Altın Cevheri" },
            { id: "zumrut", emoji: "💎", ad: "Vadi Zümrüdü" },
          ];
          const pick = rarePool[Math.floor(Math.random() * rarePool.length)];
          draft.produce = { ...st.produce, [pick.id]: (st.produce[pick.id] || 0) + 1 };
          markDiscovered(draft, pick.id);
          addParticle(target.c * TILE_SIZE + 24, target.r * TILE_SIZE, `✨ +1 ${pick.emoji}!`, "#8ce0ff");
          showToast(`✨ Gizli kazıdan 1× ${pick.emoji} ${pick.ad} çıkardın!`);
        }
        sfx.quest();
        grantXp(draft, 25, target.c * TILE_SIZE + 24, target.r * TILE_SIZE);
        checkQuestsOnState(draft);
        setGameState(draft);
        saveGameState(draft);
        return;
      }

      // 3b3. Yabani Doğa Ürünü toplama (böğürtlen, çiçek, mantar, trüf, şifalı ot, inci, mercan)
      if (tile.forage) {
        const fg = FORAGE_ITEMS[tile.forage];
        if (fg) {
          const zoneKey = getZoneTileKey(zoneId);
          const nextZoneTiles = activeTiles.map((row, rIdx) =>
            rIdx === target.r
              ? row.map((cell, cIdx) => (cIdx === target.c ? { ...cell, forage: null } : cell))
              : row
          );
          const draft = {
            ...st,
            [zoneKey]: nextZoneTiles,
            produce: { ...st.produce, [fg.id]: (st.produce[fg.id] || 0) + 1 },
            stats: { ...st.stats, foraged: (st.stats.foraged || 0) + 1 },
          };
          markDiscovered(draft, fg.id);
          grantXp(draft, fg.xp, target.c * TILE_SIZE + 24, target.r * TILE_SIZE);
          checkQuestsOnState(draft);
          sfx.harvest();
          addParticle(target.c * TILE_SIZE + 24, target.r * TILE_SIZE, `+1 ${fg.emoji}`, "#ffe066");
          showToast(`${fg.emoji} ${fg.ad} topladın!`);
          setGameState(draft);
          saveGameState(draft);
          return;
        }
      }

      // 3b5. Meyve Ağacından olgun meyve toplama
      if (tile.fruitTree && tile.fruitTree.hasFruit) {
        const ftDef = FRUIT_TREES[tile.fruitTree.id];
        if (ftDef) {
          const nextTiles = st.tiles.map((row, rIdx) =>
            rIdx === target.r
              ? row.map((cell, cIdx) =>
                  cIdx === target.c ? { ...cell, fruitTree: { ...cell.fruitTree, hasFruit: false } } : cell
                )
              : row
          );
          const draft = {
            ...st,
            tiles: nextTiles,
            produce: { ...st.produce, [ftDef.urun]: (st.produce[ftDef.urun] || 0) + 1 },
          };
          markDiscovered(draft, ftDef.urun);
          grantXp(draft, 16, target.c * TILE_SIZE + 24, target.r * TILE_SIZE);
          checkQuestsOnState(draft);
          sfx.harvest();
          addParticle(target.c * TILE_SIZE + 24, target.r * TILE_SIZE, `+1 ${ftDef.emoji}`, "#ffe066");
          showToast(`${ftDef.emoji} Taze ${ftDef.urun === "elma" ? "Kırmızı Elma" : "Vadi Kirazı"} topladın!`);
          setGameState(draft);
          saveGameState(draft);
          return;
        }
      }

      // 3b4. Arı Kovanından taze bal toplama
      if (tile.beehive && tile.hasHoney) {
        const nextTiles = st.tiles.map((row, rIdx) =>
          rIdx === target.r
            ? row.map((cell, cIdx) => (cIdx === target.c ? { ...cell, hasHoney: false } : cell))
            : row
        );
        const draft = {
          ...st,
          tiles: nextTiles,
          produce: { ...st.produce, bal: (st.produce.bal || 0) + 1 },
        };
        markDiscovered(draft, "bal");
        grantXp(draft, 14, target.c * TILE_SIZE + 24, target.r * TILE_SIZE);
        checkQuestsOnState(draft);
        sfx.harvest();
        addParticle(target.c * TILE_SIZE + 24, target.r * TILE_SIZE, "+1 🍯 Bal!", "#ffd94a");
        showToast("🍯 Taze Vadi Balı topladın!");
        setGameState(draft);
        saveGameState(draft);
        return;
      }

      // 3c. Balık İskelesi -> Balık tutma mini oyununu aç
      const standingTile = activeTiles[pRow]?.[pCol];
      if (tile.type === "pier") {
        setFishingOpen(true);
        return;
      }
      if (tile.type === "water" && standingTile?.type === "pier") {
        const activeSlot = buildHotbar(st)[st.selectedSlot];
        if (activeSlot?.id !== "water" || st.water >= st.maxWater) {
          setFishingOpen(true);
          return;
        }
      }

      // 4. Nakliye Sandığı -> Eldeki tüm mahsulleri gece satışına ekle
      if (tile.type === "bin") {
        let moved = 0;
        const nextProduce = { ...st.produce };
        const nextBin = { ...st.shippingBin };
        for (const [k, qty] of Object.entries(nextProduce)) {
          if (qty > 0) {
            nextBin[k] = (nextBin[k] || 0) + qty;
            nextProduce[k] = 0;
            moved += qty;
          }
        }
        if (moved > 0) {
          sfx.coin();
          addParticle(target.c * TILE_SIZE + 24, target.r * TILE_SIZE, `+${moved} Sandığa!`, "#ffd966");
          showToast(`${moved} ürün nakliye sandığına kondu; sabah uyandığında satılacak!`);
          const updated = { ...st, produce: nextProduce, shippingBin: nextBin };
          setGameState(updated);
          saveGameState(updated);
        } else {
          showToast("Nakliye sandığına koyacak mahsulün yok.");
        }
        return;
      }

      // 5. Göletten su doldur
      if (tile.type === "water") {
        sfx.water();
        addParticle(st.player.x, st.player.y - 24, "💧 Su Doldu!", "#80d8ff");
        const updated = { ...st, water: st.maxWater };
        setGameState(updated);
        showToast("Sulama kabı göletten dolduruldu!");
        return;
      }

      // 6. Hasada hazır mahsul varsa herhangi bir aletle hemen hasat et
      if (tile.crop) {
        const cropDef = CROPS[tile.crop.id];
        if (cropDef && tile.crop.age >= cropDef.gun) {
          const zKey = getZoneTileKey(zoneId);
          const nextTiles = activeTiles.map((row, rIdx) =>
            rIdx === target.r
              ? row.map((cell, cIdx) => (cIdx === target.c ? { ...cell, crop: null } : cell))
              : row
          );
          const nextProduce = {
            ...st.produce,
            [cropDef.id]: (st.produce[cropDef.id] || 0) + 1,
          };
          const quality = rollHarvestQuality(st, target.r, target.c);
          const qualityBonusGold = quality.mult > 0 ? Math.round(cropDef.satisFiyat * quality.mult) : 0;
          const draft = {
            ...st,
            gold: st.gold + qualityBonusGold,
            [zKey]: nextTiles,
            produce: nextProduce,
            stats: {
              ...st.stats,
              harvested: st.stats.harvested + 1,
              goldQuality: (st.stats.goldQuality || 0) + (quality.tier === "gold" ? 1 : 0),
            },
          };
          markDiscovered(draft, cropDef.id);
          grantXp(draft, 20 + quality.xpBonus, target.c * TILE_SIZE + 24, target.r * TILE_SIZE);
          checkQuestsOnState(draft);
          sfx.harvest();
          addParticle(
            target.c * TILE_SIZE + 24,
            target.r * TILE_SIZE,
            quality.tier === "gold"
              ? `🌟 +1 ${cropDef.emoji} (+${qualityBonusGold} 🪙)`
              : quality.tier === "silver"
                ? `⭐ +1 ${cropDef.emoji} (+${qualityBonusGold} 🪙)`
                : `+1 ${cropDef.emoji}`,
            quality.tier === "gold" ? "#ffe042" : "#fff8b8"
          );
          if (quality.tier === "gold") {
            showToast(`🌟 Altın Kalite ${cropDef.ad}! +${qualityBonusGold} 🪙 kalite primi!`);
          }
          setGameState(draft);
          saveGameState(draft);
          return;
        }
      }

      const hotbar = buildHotbar(st);
      const active = hotbar[st.selectedSlot] || hotbar[0];
      if (!active) return;

      // 7. Çapa (Hoe) — seviye toprak hakkı kontrolü ile
      if (active.id === "hoe") {
        if (tile.type !== "soil") {
          showToast("Yalnızca açık tarla alanını çapalabilirsin.");
          return;
        }
        if (tile.tilled) return;
        const maxSoil = getMaxSoilForLevel(st.level);
        const currentTilled = countTilledTiles(st.tiles);
        if (currentTilled >= maxSoil) {
          sfx.error();
          showToast(
            `Seviye ${st.level} toprak hakkın doldu (${currentTilled}/${maxSoil})! Hasat yaparak seviye atla (+${st.level * 3} hak).`
          );
          return;
        }
        if (st.energy < 2) {
          sfx.error();
          showToast("Enerjin bitti! Evine gidip uyu veya mahsul ye.");
          return;
        }
        const nextTiles = st.tiles.map((row, rIdx) =>
          rIdx === target.r
            ? row.map((cell, cIdx) =>
                cIdx === target.c
                  ? { ...cell, tilled: true, watered: st.weather === "yagmurlu" }
                  : cell
              )
            : row
        );
        const draft = {
          ...st,
          energy: Math.max(0, st.energy - 2),
          tiles: nextTiles,
          stats: { ...st.stats, tilled: st.stats.tilled + 1 },
        };
        grantXp(draft, 5, target.c * TILE_SIZE + 24, target.r * TILE_SIZE);
        checkQuestsOnState(draft);
        sfx.hoe();
        addParticle(target.c * TILE_SIZE + 24, target.r * TILE_SIZE + 12, "⛏️", "#e8c49a");
        setGameState(draft);
        return;
      }

      // 8. Sulama Kabı
      if (active.id === "water") {
        if (st.water <= 0) {
          sfx.error();
          showToast("Su bitti! Sağ alttaki gölete gidip [E] ile doldur.");
          return;
        }
        if (st.energy < 2) {
          sfx.error();
          showToast("Enerjin bitti! Evine gidip uyu.");
          return;
        }
        // Bakır Sulama Kabı 3 kare birden sular
        const targets = [{ r: target.r, c: target.c }];
        if (st.upgrades.sulama2) {
          const dc = st.player.dir === "left" ? -1 : st.player.dir === "right" ? 1 : 0;
          const dr = st.player.dir === "up" ? -1 : st.player.dir === "down" ? 1 : 0;
          targets.push({ r: target.r + dr, c: target.c + dc });
          targets.push({ r: target.r + dr * 2, c: target.c + dc * 2 });
        }

        let wateredAny = 0;
        const zKeyWater = getZoneTileKey(zoneId);
        const nextTiles = activeTiles.map((row) => row.map((cell) => ({ ...cell })));
        for (const t of targets) {
          if (t.r >= 0 && t.r < MAP_ROWS && t.c >= 0 && t.c < MAP_COLS) {
            const cell = nextTiles[t.r][t.c];
            if (cell.tilled && !cell.watered) {
              cell.watered = true;
              wateredAny += 1;
              addParticle(t.c * TILE_SIZE + 24, t.r * TILE_SIZE + 12, "💧", "#80d8ff");
            }
          }
        }
        if (wateredAny > 0) {
          const draft = {
            ...st,
            water: Math.max(0, st.water - 1),
            energy: Math.max(0, st.energy - 2),
            [zKeyWater]: nextTiles,
            stats: { ...st.stats, watered: st.stats.watered + wateredAny },
          };
          grantXp(draft, 4 * wateredAny, target.c * TILE_SIZE + 24, target.r * TILE_SIZE);
          checkQuestsOnState(draft);
          sfx.water();
          setGameState(draft);
        } else {
          showToast("Sulamak için önce toprağı çapalamalısın.");
        }
        return;
      }

      // 9. Tohum Ekimi
      if (active.kind === "seed") {
        const seedQty = st.seeds[active.id] || 0;
        if (seedQty <= 0) {
          showToast("Bu tohumdan kalmadı, pazardan yenisini alabilirsin.");
          return;
        }
        if (tile.type !== "soil" || !tile.tilled) {
          showToast("Tohum ekmek için önce o kareyi çapa ile çapala.");
          return;
        }
        if (tile.crop || tile.sprinkler) {
          showToast("Bu kare zaten dolu.");
          return;
        }
        const zKeySeed = getZoneTileKey(zoneId);
        const nextTiles = activeTiles.map((row, rIdx) =>
          rIdx === target.r
            ? row.map((cell, cIdx) =>
                cIdx === target.c ? { ...cell, crop: { id: active.id, age: 0 } } : cell
              )
            : row
        );
        const draft = {
          ...st,
          [zKeySeed]: nextTiles,
          seeds: { ...st.seeds, [active.id]: seedQty - 1 },
          stats: { ...st.stats, planted: st.stats.planted + 1 },
        };
        grantXp(draft, 6, target.c * TILE_SIZE + 24, target.r * TILE_SIZE);
        checkQuestsOnState(draft);
        sfx.plant();
        addParticle(target.c * TILE_SIZE + 24, target.r * TILE_SIZE + 12, "🌱", "#9be564");
        setGameState(draft);
        return;
      }

      // 10. Fıskiye Yerleştirme
      if (active.kind === "sprinkler") {
        if (st.sprinklers <= 0) return;
        if (tile.type !== "soil" || tile.crop || tile.sprinkler || tile.beehive) {
          showToast("Fıskiyeyi boş bir tarla karesine yerleştirebilirsin.");
          return;
        }
        const nextTiles = st.tiles.map((row, rIdx) =>
          rIdx === target.r
            ? row.map((cell, cIdx) => (cIdx === target.c ? { ...cell, sprinkler: true } : cell))
            : row
        );
        const draft = {
          ...st,
          sprinklers: st.sprinklers - 1,
          tiles: nextTiles,
          stats: { ...st.stats, sprinklersPlaced: st.stats.sprinklersPlaced + 1 },
        };
        checkQuestsOnState(draft);
        sfx.water();
        addParticle(target.c * TILE_SIZE + 24, target.r * TILE_SIZE, "💦 Fıskiye!", "#80d8ff");
        setGameState(draft);
        saveGameState(draft);
        return;
      }

      // 11. Arı Kovanı Yerleştirme
      if (active.kind === "beehive") {
        if ((st.beehives || 0) <= 0) return;
        if (tile.type !== "soil" || tile.crop || tile.sprinkler || tile.beehive) {
          showToast("Arı kovanını boş bir tarla karesine yerleştirebilirsin.");
          return;
        }
        const nextTiles = st.tiles.map((row, rIdx) =>
          rIdx === target.r
            ? row.map((cell, cIdx) =>
                cIdx === target.c ? { ...cell, beehive: true, hasHoney: false } : cell
              )
            : row
        );
        const draft = {
          ...st,
          beehives: (st.beehives || 0) - 1,
          tiles: nextTiles,
          stats: { ...st.stats, beehivesPlaced: (st.stats.beehivesPlaced || 0) + 1 },
        };
        checkQuestsOnState(draft);
        sfx.craft();
        addParticle(target.c * TILE_SIZE + 24, target.r * TILE_SIZE, "🐝 Arı Kovanı!", "#ffd94a");
        showToast("🐝 Arı kovanı kuruldu! Her sabah bal üretecek.");
        setGameState(draft);
        saveGameState(draft);
        return;
      }

      // 12. Meyve Fidanı Dikimi
      if (active.kind === "sapling") {
        const qty = st.saplings?.[active.id] || 0;
        if (qty <= 0) return;
        if (tile.type !== "soil" || tile.crop || tile.sprinkler || tile.beehive || tile.fruitTree || tile.lantern || tile.scarecrow) {
          showToast("Fidanı boş bir tarla karesine dikebilirsin.");
          return;
        }
        const nextTiles = st.tiles.map((row, rIdx) =>
          rIdx === target.r
            ? row.map((cell, cIdx) =>
                cIdx === target.c ? { ...cell, fruitTree: { id: active.id, age: 0, hasFruit: false } } : cell
              )
            : row
        );
        const draft = {
          ...st,
          saplings: { ...(st.saplings || {}), [active.id]: qty - 1 },
          tiles: nextTiles,
        };
        sfx.plant();
        addParticle(target.c * TILE_SIZE + 24, target.r * TILE_SIZE, `${active.emoji} Fidan Dikildi!`, "#9be564");
        showToast(`${active.emoji} Meyve fidanı dikildi! 3 günde büyüyüp meyve verecek.`);
        setGameState(draft);
        saveGameState(draft);
        return;
      }

      // 13. Bahçe Feneri Yerleştirme
      if (active.kind === "lantern") {
        if ((st.lanterns || 0) <= 0) return;
        if (tile.type !== "soil" || tile.crop || tile.sprinkler || tile.beehive || tile.fruitTree || tile.lantern || tile.scarecrow) {
          showToast("Feneri boş bir tarla karesine yerleştirebilirsin.");
          return;
        }
        const nextTiles = st.tiles.map((row, rIdx) =>
          rIdx === target.r
            ? row.map((cell, cIdx) => (cIdx === target.c ? { ...cell, lantern: true } : cell))
            : row
        );
        const draft = { ...st, lanterns: (st.lanterns || 0) - 1, tiles: nextTiles };
        sfx.craft();
        addParticle(target.c * TILE_SIZE + 24, target.r * TILE_SIZE, "🏮 Fener Kuruldu!", "#ffe066");
        setGameState(draft);
        saveGameState(draft);
        return;
      }

      // 14. Kuş Korkuluğu Yerleştirme
      if (active.kind === "scarecrow") {
        if ((st.scarecrows || 0) <= 0) return;
        if (tile.type !== "soil" || tile.crop || tile.sprinkler || tile.beehive || tile.fruitTree || tile.lantern || tile.scarecrow) {
          showToast("Korkuluğu boş bir tarla karesine yerleştirebilirsin.");
          return;
        }
        const nextTiles = st.tiles.map((row, rIdx) =>
          rIdx === target.r
            ? row.map((cell, cIdx) => (cIdx === target.c ? { ...cell, scarecrow: true } : cell))
            : row
        );
        const draft = { ...st, scarecrows: (st.scarecrows || 0) - 1, tiles: nextTiles };
        sfx.craft();
        addParticle(target.c * TILE_SIZE + 24, target.r * TILE_SIZE, "🌾 Korkuluk!", "#ffe066");
        showToast("🌾 Kuş Korkuluğu dikildi! Etrafındaki mahsuller daha kaliteli çıkacak.");
        setGameState(draft);
        saveGameState(draft);
        return;
      }

      // 15. Bereket Gübresi Uygulama
      if (active.kind === "fertilizer") {
        if ((st.fertilizers || 0) <= 0) return;
        if (tile.type !== "soil" || !tile.tilled || tile.fertilized) {
          showToast("Gübreyi çapalanmış ve gübresiz bir toprağa dökebilirsin.");
          return;
        }
        const zKeyF = getZoneTileKey(zoneId);
        const nextTiles = activeTiles.map((row, rIdx) =>
          rIdx === target.r
            ? row.map((cell, cIdx) => (cIdx === target.c ? { ...cell, fertilized: true } : cell))
            : row
        );
        const draft = { ...st, fertilizers: (st.fertilizers || 0) - 1, [zKeyF]: nextTiles };
        sfx.plant();
        addParticle(target.c * TILE_SIZE + 24, target.r * TILE_SIZE, "🧪 Gübrelendi! (2×)", "#a6f07a");
        setGameState(draft);
        saveGameState(draft);
      }
    },
    [addParticle, checkQuestsOnState, getTargetTile, grantXp, handleBuyParcel, handleSleep, petDog, showToast, travelToZone]
  );
  interactAtRef.current = interactAt;

  // Klavye kontrolleri
  useEffect(() => {
    function onKeyDown(e) {
      if (anyModalOpen) {
        if (e.key === "Escape") {
          setShopOpen(false);
          setQuestsOpen(false);
          setFishingOpen(false);
          setCraftingOpen(false);
          setCollectionOpen(false);
          setMineOpen(false);
          setKitchenOpen(false);
          setFestivalOpen(false);
          setSaveModalOpen(false);
          setMerchantOpen(false);
          setSkillsOpen(false);
          setWorldMapOpen(false);
          setActiveNpcId(null);
        }
        return;
      }
      const k = e.key.toLowerCase();
      keysRef.current[k] = true;

      if (k === " " || k === "e") {
        e.preventDefault();
        interactAt();
      } else if (k === "b") {
        setShopOpen((p) => !p);
      } else if (k === "q") {
        setQuestsOpen((p) => !p);
      } else if (k === "k") {
        setCollectionOpen((p) => !p);
      } else if (k === "m") {
        setWorldMapOpen((p) => !p);
      } else if (k === "h") {
        setGameState((prev) => {
          if (!prev.upgrades?.at || prev.currentZone === "house") return prev;
          const nextRide = !prev.ridingHorse;
          sfx.heart();
          showToast(nextRide ? "🐴 Çiftlik Atına bindin! (2× Hız)" : "🐴 Attan indin.");
          return { ...prev, ridingHorse: nextRide };
        });
      } else if (k >= "1" && k <= "9") {
        const idx = Number(k) - 1;
        setGameState((prev) => {
          const maxLen = buildHotbar(prev).length;
          return idx < maxLen ? { ...prev, selectedSlot: idx } : prev;
        });
      }
    }
    function onKeyUp(e) {
      keysRef.current[e.key.toLowerCase()] = false;
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [anyModalOpen, interactAt]);

  // 60 FPS Oyun Döngüsü (hareket, hayvanlar, köpek, saat, çizim — düşük GC & DPR ≤ 2)
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let clockAcc = 0;
    let clockSync = 0;

    function loop(now) {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = window.innerWidth;
        const h = window.innerHeight;
        const targetW = Math.floor(w * dpr);
        const targetH = Math.floor(h * dpr);
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        const ctx = canvas.getContext("2d");
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const st = stateRef.current;

        // Modal açık değilse hareket ve zamanı güncelle
        if (!anyModalOpen) {
          let dx = 0;
          let dy = 0;
          if (keysRef.current["w"] || keysRef.current["arrowup"]) dy -= 1;
          if (keysRef.current["s"] || keysRef.current["arrowdown"]) dy += 1;
          if (keysRef.current["a"] || keysRef.current["arrowleft"]) dx -= 1;
          if (keysRef.current["d"] || keysRef.current["arrowright"]) dx += 1;

          // Klavye/D-pad basıldıysa dokunarak yürümeyi iptal et; basılmadıysa hedefe yürü
          if (dx !== 0 || dy !== 0) {
            walkTargetRef.current = null;
          } else if (walkTargetRef.current) {
            const tx = walkTargetRef.current.x - st.player.x;
            const ty = walkTargetRef.current.y - st.player.y;
            const dTarget = Math.hypot(tx, ty);
            const hasAction = Boolean(walkTargetRef.current.actionTile);
            const stopDist = hasAction ? TILE_SIZE * 1.45 : 10;
            if (dTarget < stopDist) {
              const pendingTile = walkTargetRef.current.actionTile || null;
              walkTargetRef.current = null;
              if (pendingTile && interactAtRef.current) {
                // Tablette dokunulan yere ulaşınca İşlem tuşuna gerek kalmadan otomatik işlem yap!
                interactAtRef.current(pendingTile);
              }
            } else {
              dx = tx / dTarget;
              dy = ty / dTarget;
            }
          }

          if (dx !== 0 || dy !== 0) {
            const len = Math.hypot(dx, dy);
            dx /= len;
            dy /= len;
            const speed =
              st.ridingHorse && st.currentZone !== "house"
                ? 315
                : st.upgrades.bot
                  ? 230
                  : 170;
            const nx = st.player.x + dx * speed * dt;
            const ny = st.player.y + dy * speed * dt;

            const activeTiles = getActiveTiles(st);
            const canWalk = (px, py) => {
              const r = 11;
              const pts = [
                [px - r, py - r],
                [px + r, py - r],
                [px - r, py + r],
                [px + r, py + r],
              ];
              return pts.every(([cx, cy]) => {
                const col = Math.floor(cx / TILE_SIZE);
                const row = Math.floor(cy / TILE_SIZE);
                if (row < 0 || row >= MAP_ROWS || col < 0 || col >= MAP_COLS) return false;
                return !isTileSolid(activeTiles[row][col]);
              });
            };

            if (canWalk(nx, st.player.y)) st.player.x = nx;
            if (canWalk(st.player.x, ny)) st.player.y = ny;

            // Vadi Geçiş Kapısına basınca otomatik geçiş!
            const stepCol = Math.floor(st.player.x / TILE_SIZE);
            const stepRow = Math.floor(st.player.y / TILE_SIZE);
            const stepTile = activeTiles[stepRow]?.[stepCol];
            if (stepTile?.type === "gate_forest") {
              travelToZone("forest", 27.5, 9.5, "left");
            } else if (stepTile?.type === "gate_beach") {
              travelToZone("beach", 13.5, 1.8, "down");
            } else if (stepTile?.type === "gate_farm_from_forest") {
              travelToZone("farm", 1.8, 9.5, "right");
            } else if (stepTile?.type === "gate_farm_from_beach") {
              travelToZone("farm", 13.5, 17.8, "up");
            } else if (stepTile?.type === "gate_farm_from_house") {
              travelToZone("farm", 5.5, 6.4, "down");
            } else if (stepTile?.type === "gate_farm_from_greenhouse") {
              travelToZone("farm", 3.2, 14.5, "right");
            } else if (stepTile?.type === "gate_mountain") {
              travelToZone("mountain", 12, 17.8, "up");
            } else if (stepTile?.type === "gate_farm_from_mountain") {
              travelToZone("farm", 12.2, 1.8, "down");
            }

            if (Math.abs(dx) > Math.abs(dy)) {
              st.player.dir = dx > 0 ? "right" : "left";
            } else {
              st.player.dir = dy > 0 ? "down" : "up";
            }
            st.player.step = 1;
          } else {
            st.player.step = 0;
          }

          // Hayvanların otlakta gezinmesi
          for (const a of st.animals) {
            a.moveTimer -= dt;
            if (a.moveTimer <= 0) {
              a.moveTimer = 1.4 + Math.random() * 2.5;
              if (Math.random() < 0.55) {
                const ang = Math.random() * Math.PI * 2;
                const spd = a.type === "tavuk" ? 28 : 18;
                a.vx = Math.cos(ang) * spd;
                a.vy = Math.sin(ang) * spd;
              } else {
                a.vx = 0;
                a.vy = 0;
              }
            }
            const anx = a.x + a.vx * dt;
            const any = a.y + a.vy * dt;
            if (anx > 21 * TILE_SIZE && anx < 26.8 * TILE_SIZE) a.x = anx;
            if (any > 4 * TILE_SIZE && any < 9.6 * TILE_SIZE) a.y = any;
          }

          // Köylü NPC'lerin kendi bölgelerinde sakince gezinmesi
          for (const npc of st.npcs || []) {
            const def = NPC_DEFS.find((d) => d.id === npc.id);
            if (!def) continue;
            npc.moveTimer = (npc.moveTimer || 0) - dt;
            if (npc.moveTimer <= 0) {
              npc.moveTimer = 1.8 + Math.random() * 2.8;
              if (Math.random() < 0.45) {
                const ang = Math.random() * Math.PI * 2;
                const spd = 22;
                npc.vx = Math.cos(ang) * spd;
                npc.vy = Math.sin(ang) * spd;
              } else {
                npc.vx = 0;
                npc.vy = 0;
              }
            }
            const nnx = npc.x + (npc.vx || 0) * dt;
            const nny = npc.y + (npc.vy || 0) * dt;
            if (nnx >= def.minX && nnx <= def.maxX) npc.x = nnx;
            if (nny >= def.minY && nny <= def.maxY) npc.y = nny;
          }

          // Çiftlik köpeği Karabaş'ın oyuncuyu nazikçe ama tarla işine engel olmayacak mesafeden takip etmesi
          if (st.pet) {
            const dxp = st.player.x - 56 - st.pet.x;
            const dyp = st.player.y + 18 - st.pet.y;
            const distP = Math.hypot(dxp, dyp);
            if (distP > TILE_SIZE * 2.8) {
              const spd = 115;
              st.pet.vx = (dxp / distP) * spd;
              st.pet.vy = (dyp / distP) * spd;
              const pnx = st.pet.x + st.pet.vx * dt;
              const pny = st.pet.y + st.pet.vy * dt;
              const pc = Math.floor(pnx / TILE_SIZE);
              const pr = Math.floor(pny / TILE_SIZE);
              const activeTilesPet = getActiveTiles(st);
              if (
                pr >= 1 &&
                pr < MAP_ROWS - 1 &&
                pc >= 1 &&
                pc < MAP_COLS - 1 &&
                !isTileSolid(activeTilesPet[pr][pc])
              ) {
                st.pet.x = pnx;
                st.pet.y = pny;
              }
            } else {
              st.pet.vx = 0;
              st.pet.vy = 0;
            }
          }

          // Oyun saati (gerçek 1 saniye = oyun içi 2.5 dakika; React HUD yalnızca 5 dk'da bir güncellenir -> %80 daha az re-render!)
          clockAcc += dt * 2.5;
          if (clockAcc >= 1) {
            const addMin = Math.floor(clockAcc);
            clockAcc -= addMin;
            st.minutes += addMin;
            clockSync += addMin;
            if (st.minutes >= 1440) {
              clockSync = 0;
              handleSleep();
            } else if (clockSync >= 5) {
              const syncedMin = st.minutes;
              clockSync = 0;
              setGameState((prev) => ({ ...prev, minutes: syncedMin }));
            }
          }
        }

        // Parçacıkları yerinde (in-place, 0 çöp bellek) güncelle
        const pts = particlesRef.current;
        for (let i = pts.length - 1; i >= 0; i--) {
          pts[i].y -= 26 * dt;
          pts[i].life -= dt;
          if (pts[i].life <= 0) {
            pts.splice(i, 1);
          }
        }

        const targetTile = getTargetTile(st);
        cameraRef.current = renderWorld(
          ctx,
          w,
          h,
          st,
          targetTile,
          particlesRef.current,
          now / 1000
        );
      }
      rafId = requestAnimationFrame(loop);
    }

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [anyModalOpen, getTargetTile, handleSleep, travelToZone]);

  // Canvas tıklama ile yakın NPC veya karede etkileşim
  function handleCanvasClick(e) {
    if (anyModalOpen) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const wx = e.clientX - rect.left + cameraRef.current.camX;
    const wy = e.clientY - rect.top + cameraRef.current.camY;

    const c = Math.floor(wx / TILE_SIZE);
    const r = Math.floor(wy / TILE_SIZE);
    const pCol = Math.floor(stateRef.current.player.x / TILE_SIZE);
    const pRow = Math.floor(stateRef.current.player.y / TILE_SIZE);

    // Önce dokunulan karede ev, kapı, sandık, tezgâh, yatak, ocak gibi bina/nesne var mı kontrol et
    const activeTilesTap = getActiveTiles(stateRef.current);
    const tappedTile =
      r >= 0 && r < MAP_ROWS && c >= 0 && c < MAP_COLS ? activeTilesTap[r][c] : null;
    const tappedIsStructure =
      tappedTile &&
      (tappedTile.type === "house_door" ||
        tappedTile.type === "house" ||
        tappedTile.type === "greenhouse_door" ||
        tappedTile.type === "shipping_bin" ||
        tappedTile.type === "chest" ||
        tappedTile.type === "bed" ||
        tappedTile.type === "stove" ||
        tappedTile.type === "tv" ||
        String(tappedTile.type || "").includes("shop") ||
        String(tappedTile.type || "").includes("bin") ||
        String(tappedTile.type || "").includes("chest") ||
        String(tappedTile.type || "").includes("door"));

    // Yalnızca bina/sandık dışına ve doğrudan köylünün üstüne dokunulduysa NPC konuşması aç
    const curZone = stateRef.current.currentZone || "farm";
    if (!tappedIsStructure) {
      for (const npc of stateRef.current.npcs || []) {
        const def = NPC_DEFS.find((d) => d.id === npc.id);
        if (!def || (def.zone || "farm") !== curZone) continue;
        if (Math.hypot(wx - npc.x, wy - npc.y) < 22) {
          if (Math.hypot(npc.x - stateRef.current.player.x, npc.y - stateRef.current.player.y) < TILE_SIZE * 2.5) {
            setNpcJustFulfilled(false);
            setActiveNpcId(npc.id);
          } else {
            showToast("Konuşmak için komşunun yanına biraz daha yaklaş!");
          }
          return;
        }
      }
      // Doğrudan Karabaş'a tıklandıysa ve yakınsa sev
      if (
        stateRef.current.pet &&
        Math.hypot(wx - stateRef.current.pet.x, wy - stateRef.current.pet.y) < 24 &&
        Math.hypot(
          stateRef.current.pet.x - stateRef.current.player.x,
          stateRef.current.pet.y - stateRef.current.player.y
        ) <
          TILE_SIZE * 2.6
      ) {
        petDog();
        return;
      }
    }

    // Oyuncunun yüzünü doğrudan dokunduğu kareye çevir (tablette yanlış kareyi çapalamayı/sulamayı önler!)
    const dcx = c - pCol;
    const dcy = r - pRow;
    if (dcx !== 0 || dcy !== 0) {
      stateRef.current.player.dir =
        Math.abs(dcx) >= Math.abs(dcy) ? (dcx > 0 ? "right" : "left") : dcy > 0 ? "down" : "up";
    }

    if (Math.hypot(c - pCol, r - pRow) <= 2.3) {
      walkTargetRef.current = null;
      interactAt({ c, r });
    } else {
      // Tablet & PC konforu: uzak bir kareye dokunulursa karakter oraya yürür ve varınca otomatik işlem yapar!
      walkTargetRef.current = {
        x: c * TILE_SIZE + TILE_SIZE / 2,
        y: r * TILE_SIZE + TILE_SIZE / 2,
        actionTile: { c, r },
      };
    }
  }

  // Pazar işlemleri
  function handleBuySeed(cropId, qty) {
    const def = CROPS[cropId];
    const cost = def.tohumFiyat * qty;
    setGameState((prev) => {
      if (prev.gold < cost) return prev;
      sfx.coin();
      const next = {
        ...prev,
        gold: prev.gold - cost,
        seeds: { ...prev.seeds, [cropId]: (prev.seeds[cropId] || 0) + qty },
      };
      saveGameState(next);
      return next;
    });
    showToast(`+${qty} ${def.tohumAdi} alındı!`);
  }

  function handleSellItem(itemId, qty) {
    setGameState((prev) => {
      const current = prev.produce[itemId] || 0;
      const count = Math.min(current, qty);
      if (count <= 0) return prev;
      const earned = Math.round(
        count *
          getSellPrice(itemId, prev.bonusCropId, isFestivalDay(prev.day), prev.skills) *
          (prev.upgrades?.altin_anit ? 1.15 : 1)
      );
      sfx.coin();
      const draft = {
        ...prev,
        gold: prev.gold + earned,
        produce: { ...prev.produce, [itemId]: current - count },
        stats: { ...prev.stats, totalEarned: prev.stats.totalEarned + earned },
      };
      checkQuestsOnState(draft);
      saveGameState(draft);
      return draft;
    });
  }

  function handleSellAll() {
    setGameState((prev) => {
      let earned = 0;
      const festival = isFestivalDay(prev.day);
      const nextProduce = { ...prev.produce };
      for (const [k, qty] of Object.entries(nextProduce)) {
        if (qty > 0) {
          earned += Math.round(
            qty *
              getSellPrice(k, prev.bonusCropId, festival, prev.skills) *
              (prev.upgrades?.altin_anit ? 1.15 : 1)
          );
          nextProduce[k] = 0;
        }
      }
      if (earned <= 0) return prev;
      sfx.coin();
      const draft = {
        ...prev,
        gold: prev.gold + earned,
        produce: nextProduce,
        stats: { ...prev.stats, totalEarned: prev.stats.totalEarned + earned },
      };
      checkQuestsOnState(draft);
      saveGameState(draft);
      showToast(`Tüm mahsuller satıldı! +${earned} 🪙${festival ? " (🎊 Festival Primi!)" : ""}`);
      return draft;
    });
  }

  function handleEatItem(itemId) {
    const energyGain =
      CROPS[itemId]?.enerji ||
      ANIMAL_PRODUCTS[itemId]?.enerji ||
      FISH_TYPES[itemId]?.enerji ||
      FORAGE_ITEMS[itemId]?.enerji ||
      ARTISAN_RECIPES[itemId]?.enerji ||
      COOKING_RECIPES[itemId]?.enerji ||
      22;
    setGameState((prev) => {
      const cur = prev.produce[itemId] || 0;
      if (cur <= 0) return prev;
      sfx.heart();
      const next = {
        ...prev,
        energy: Math.min(prev.maxEnergy, prev.energy + energyGain),
        produce: { ...prev.produce, [itemId]: cur - 1 },
      };
      saveGameState(next);
      showToast(`Afiyet olsun! +${energyGain} ⚡ Enerji`);
      return next;
    });
  }

  function handleBuyAnimal(typeId) {
    const def = ANIMAL_TYPES[typeId];
    setGameState((prev) => {
      if (prev.gold < def.fiyat || prev.animals.length >= 10) return prev;
      sfx.heart();
      const newAnimal = spawnAnimal(typeId, prev.animals.length);
      const draft = {
        ...prev,
        gold: prev.gold - def.fiyat,
        animals: [...prev.animals, newAnimal],
      };
      checkQuestsOnState(draft);
      saveGameState(draft);
      showToast(`${def.emoji} ${newAnimal.name} otlağına katıldı!`);
      return draft;
    });
  }

  function handleBuySprinkler() {
    setGameState((prev) => {
      if (prev.gold < SPRINKLER_PRICE) return prev;
      sfx.coin();
      const next = {
        ...prev,
        gold: prev.gold - SPRINKLER_PRICE,
        sprinklers: prev.sprinklers + 1,
      };
      saveGameState(next);
      showToast("💦 Otomatik Fıskiye çantana eklendi!");
      return next;
    });
  }

  function handleBuyFertilizer() {
    setGameState((prev) => {
      if (prev.gold < FERTILIZER_PRICE) return prev;
      sfx.coin();
      const next = { ...prev, gold: prev.gold - FERTILIZER_PRICE, fertilizers: (prev.fertilizers || 0) + 1 };
      saveGameState(next);
      showToast("🧪 Bereket Gübresi çantana eklendi!");
      return next;
    });
  }

  function handleBuyBeehive() {
    setGameState((prev) => {
      if (prev.gold < BEEHIVE_PRICE) return prev;
      sfx.coin();
      const next = {
        ...prev,
        gold: prev.gold - BEEHIVE_PRICE,
        beehives: (prev.beehives || 0) + 1,
      };
      saveGameState(next);
      showToast("🐝 Arı Kovanı çantana eklendi! Tarlana yerleştir.");
      return next;
    });
  }

  function handleBuySapling(treeId) {
    const ft = FRUIT_TREES[treeId];
    if (!ft) return;
    setGameState((prev) => {
      if (prev.gold < ft.fiyat) return prev;
      sfx.coin();
      const next = {
        ...prev,
        gold: prev.gold - ft.fiyat,
        saplings: { ...(prev.saplings || {}), [treeId]: (prev.saplings?.[treeId] || 0) + 1 },
      };
      saveGameState(next);
      showToast(`${ft.emoji} ${ft.ad} çantana eklendi! Tarlana dik.`);
      return next;
    });
  }

  function handleBuyLantern() {
    setGameState((prev) => {
      if (prev.gold < LANTERN_PRICE) return prev;
      sfx.coin();
      const next = { ...prev, gold: prev.gold - LANTERN_PRICE, lanterns: (prev.lanterns || 0) + 1 };
      saveGameState(next);
      showToast("🏮 Bahçe Feneri çantana eklendi!");
      return next;
    });
  }

  function handleBuyScarecrow() {
    setGameState((prev) => {
      if (prev.gold < SCARECROW_PRICE) return prev;
      sfx.coin();
      const next = { ...prev, gold: prev.gold - SCARECROW_PRICE, scarecrows: (prev.scarecrows || 0) + 1 };
      saveGameState(next);
      showToast("🌾 Kuş Korkuluğu çantana eklendi!");
      return next;
    });
  }

  function handleMineLoot(mineral) {
    setGameState((prev) => {
      const minerSkill = Boolean(prev.skills?.maden_kasifi);
      const energyCost = minerSkill ? 2 : 3;
      const doubleDrop = mineral && minerSkill && Math.random() < 0.3;
      const qtyAdd = doubleDrop ? 2 : 1;
      const draft = {
        ...prev,
        energy: Math.max(0, prev.energy - energyCost),
        produce: mineral
          ? { ...prev.produce, [mineral.id]: (prev.produce[mineral.id] || 0) + qtyAdd }
          : prev.produce,
        stats: {
          ...prev.stats,
          mined: (prev.stats.mined || 0) + (mineral ? qtyAdd : 0),
        },
      };
      if (mineral) {
        markDiscovered(draft, mineral.id);
        grantXp(draft, mineral.xp, prev.player.x, prev.player.y);
        checkQuestsOnState(draft);
        if (doubleDrop) showToast(`⛏️ Maden Kaşifi: Çift ${mineral.emoji} ${mineral.ad}!`);
      }
      saveGameState(draft);
      return draft;
    });
  }

  function handleReachMineFloor(floor) {
    setGameState((prev) => {
      if (floor <= (prev.maxMineFloor || 1)) return prev;
      const next = { ...prev, maxMineFloor: floor };
      saveGameState(next);
      return next;
    });
  }

  function handleBuyUpgrade(upgradeId) {
    const def = UPGRADES[upgradeId];
    setGameState((prev) => {
      if (prev.upgrades[upgradeId] || prev.gold < def.fiyat) return prev;
      sfx.quest();
      const nextUpgrades = { ...prev.upgrades, [upgradeId]: true };
      const maxEnergy = nextUpgrades.enerji2 ? 160 : 100;
      const maxWater = nextUpgrades.sulama2 ? 20 : 12;
      const next = {
        ...prev,
        gold: prev.gold - def.fiyat,
        upgrades: nextUpgrades,
        maxEnergy,
        energy: upgradeId === "enerji2" ? maxEnergy : prev.energy,
        maxWater,
        water: upgradeId === "sulama2" ? maxWater : prev.water,
      };
      saveGameState(next);
      if (upgradeId === "altin_anit") {
        grantXp(next, 250, prev.player.x, prev.player.y);
        showToast("🏛️ TEBRİKLER! Bereket Vadisi Altın Anıtı dikildi! Artık tüm satışlar kalıcı +%15!");
      } else {
        showToast(`${def.emoji} ${def.ad} aktif edildi!`);
      }
      return next;
    });
  }

  function handleFulfillNpcRequest(npcId) {
    setGameState((prev) => {
      const targetNpc = (prev.npcs || []).find((n) => n.id === npcId);
      if (!targetNpc?.request || targetNpc.request.completed) return prev;
      const { itemId, qty, rewardGold, rewardXp } = targetNpc.request;
      const have = prev.produce[itemId] || 0;
      if (have < qty) return prev;

      const nextNpcs = prev.npcs.map((n) =>
        n.id === npcId
          ? {
              ...n,
              friendship: Math.min(5, (n.friendship || 0) + 1),
              request: { ...n.request, completed: true },
            }
          : n
      );

      const draft = {
        ...prev,
        gold: prev.gold + rewardGold,
        produce: { ...prev.produce, [itemId]: have - qty },
        npcs: nextNpcs,
        stats: {
          ...prev.stats,
          totalEarned: prev.stats.totalEarned + rewardGold,
          requestsFulfilled: (prev.stats.requestsFulfilled || 0) + 1,
        },
      };

      sfx.quest();
      addParticle(targetNpc.x, targetNpc.y - 24, `+${rewardGold} 🪙 ❤️`, "#ffe066");
      grantXp(draft, rewardXp, targetNpc.x, targetNpc.y);
      checkQuestsOnState(draft);
      saveGameState(draft);
      setNpcJustFulfilled(true);
      showToast(`🎁 İstek teslim edildi! +${rewardGold} 🪙 ve +${rewardXp} XP kazandın!`);
      return draft;
    });
  }

  function handleProposePartner(npcId) {
    const def = NPC_DEFS.find((d) => d.id === npcId);
    setGameState((prev) => {
      if (prev.partnerId || prev.gold < 500) return prev;
      sfx.quest();
      const next = { ...prev, gold: prev.gold - 500, partnerId: npcId };
      saveGameState(next);
      showToast(`💍 Tebrikler! ${def?.ad || "Komşun"} artık senin Çiftlik Ortağın! Evine taşındı!`);
      return next;
    });
  }

  function handleGiveNpcGift(npcId, itemId) {
    setGameState((prev) => {
      const have = prev.produce[itemId] || 0;
      if (have <= 0) return prev;
      const targetNpc = (prev.npcs || []).find((n) => n.id === npcId);
      if (!targetNpc) return prev;
      const def = NPC_DEFS.find((d) => d.id === npcId);
      const isFavorite = def?.sevdikleri?.includes(itemId);

      const nextNpcs = prev.npcs.map((n) =>
        n.id === npcId
          ? { ...n, friendship: Math.min(5, (n.friendship || 0) + 1) }
          : n
      );
      const draft = {
        ...prev,
        produce: { ...prev.produce, [itemId]: have - 1 },
        npcs: nextNpcs,
      };
      sfx.heart();
      addParticle(targetNpc.x, targetNpc.y - 24, isFavorite ? "💖 Çok Sevdi!" : "❤️ Teşekkürler!", "#ff6b8b");
      grantXp(draft, isFavorite ? 12 : 6, targetNpc.x, targetNpc.y);
      saveGameState(draft);
      showToast(
        isFavorite
          ? `💖 ${def?.ad} bu hediyeye bayıldı! (+1 ❤️)`
          : `❤️ ${def?.ad} hediyen için teşekkür etti! (+1 ❤️)`
      );
      return draft;
    });
  }

  function handleFishCatch(fish) {
    setGameState((prev) => {
      const quality = rollHarvestQuality(prev);
      const qGold = quality.mult > 0 ? Math.round(fish.satisFiyat * quality.mult) : 0;
      const draft = {
        ...prev,
        gold: prev.gold + qGold,
        energy: Math.max(0, prev.energy - 4),
        produce: {
          ...prev.produce,
          [fish.id]: (prev.produce[fish.id] || 0) + 1,
        },
        stats: {
          ...prev.stats,
          fishCaught: (prev.stats.fishCaught || 0) + 1,
          goldQuality: (prev.stats.goldQuality || 0) + (quality.tier === "gold" ? 1 : 0),
        },
      };
      markDiscovered(draft, fish.id);
      grantXp(draft, fish.xp + quality.xpBonus, prev.player.x, prev.player.y);
      checkQuestsOnState(draft);
      addParticle(
        prev.player.x,
        prev.player.y - 24,
        quality.tier === "gold" ? `🌟 +1 ${fish.emoji} (+${qGold} 🪙)` : `+1 ${fish.emoji} ${fish.ad}`,
        quality.tier === "gold" ? "#ffe042" : "#9be5ff"
      );
      saveGameState(draft);
      return draft;
    });
  }

  function handleFishMiss() {
    setGameState((prev) => {
      const next = { ...prev, energy: Math.max(0, prev.energy - 4) };
      saveGameState(next);
      return next;
    });
  }

  function handleCraft(recipeId) {
    const recipe = ARTISAN_RECIPES[recipeId];
    if (!recipe) return;
    setGameState((prev) => {
      const entries = Object.entries(recipe.gerekli);
      const canCraft = entries.every(([matId, qty]) => (prev.produce[matId] || 0) >= qty);
      if (!canCraft) {
        sfx.error();
        showToast("Yeterli malzemen yok.");
        return prev;
      }
      const nextProduce = { ...prev.produce };
      for (const [matId, qty] of entries) {
        nextProduce[matId] = (nextProduce[matId] || 0) - qty;
      }
      nextProduce[recipe.id] = (nextProduce[recipe.id] || 0) + 1;

      const draft = {
        ...prev,
        produce: nextProduce,
        stats: {
          ...prev.stats,
          crafted: (prev.stats.crafted || 0) + 1,
        },
      };
      sfx.craft();
      markDiscovered(draft, recipe.id);
      grantXp(draft, recipe.xp, prev.player.x, prev.player.y);
      checkQuestsOnState(draft);
      addParticle(prev.player.x, prev.player.y - 24, `+1 ${recipe.emoji} ${recipe.ad}`, "#ffe066");
      saveGameState(draft);
      showToast(`🏭 ${recipe.emoji} ${recipe.ad} üretildi!`);
      return draft;
    });
  }

  function handleCook(recipeId) {
    const recipe = COOKING_RECIPES[recipeId];
    if (!recipe) return;
    setGameState((prev) => {
      const entries = Object.entries(recipe.gerekli);
      if (!entries.every(([matId, qty]) => (prev.produce[matId] || 0) >= qty)) {
        sfx.error();
        showToast("Yemek için yeterli malzemen yok.");
        return prev;
      }
      const nextProduce = { ...prev.produce };
      for (const [matId, qty] of entries) {
        nextProduce[matId] = (nextProduce[matId] || 0) - qty;
      }
      nextProduce[recipe.id] = (nextProduce[recipe.id] || 0) + 1;
      const draft = {
        ...prev,
        produce: nextProduce,
        stats: { ...prev.stats, crafted: (prev.stats.crafted || 0) + 1 },
      };
      sfx.craft();
      markDiscovered(draft, recipe.id);
      grantXp(draft, recipe.xp, prev.player.x, prev.player.y);
      checkQuestsOnState(draft);
      saveGameState(draft);
      showToast(`🍳 ${recipe.emoji} ${recipe.ad} pişti!`);
      return draft;
    });
  }

  function handleBuyDecor(decorId) {
    const d = HOUSE_DECOR[decorId];
    if (!d) return;
    setGameState((prev) => {
      if (prev.houseDecor?.[decorId] || prev.gold < d.fiyat) return prev;
      sfx.quest();
      const next = {
        ...prev,
        gold: prev.gold - d.fiyat,
        houseDecor: { ...(prev.houseDecor || {}), [decorId]: true },
      };
      saveGameState(next);
      showToast(`🛋️ ${d.emoji} ${d.ad} evine yerleştirildi!`);
      return next;
    });
  }

  function handleFinishFestival(res) {
    setGameState((prev) => {
      const draft = {
        ...prev,
        festivalDoneToday: true,
        gold: prev.gold + res.gold,
        trophies: (prev.trophies || 0) + (res.wonTrophy ? 1 : 0),
        stats: { ...prev.stats, totalEarned: prev.stats.totalEarned + res.gold },
      };
      grantXp(draft, res.xp, prev.player.x, prev.player.y);
      checkQuestsOnState(draft);
      saveGameState(draft);
      return draft;
    });
  }

  function handleUnlockSkill(skillId) {
    setGameState((prev) => {
      const skills = prev.skills || {};
      if (skills[skillId]) return prev;
      const unlocked = Object.values(skills).filter(Boolean).length;
      if (getSkillPointsEarned(prev.level) <= unlocked) return prev;
      sfx.quest();
      const next = { ...prev, skills: { ...skills, [skillId]: true } };
      saveGameState(next);
      showToast("⚡ Yeni uzmanlık yeteneği aktif edildi!");
      return next;
    });
  }

  function handleFulfillBoardOrder(orderId) {
    const ord = BOARD_ORDERS.find((o) => o.id === orderId);
    if (!ord) return;
    setGameState((prev) => {
      if ((prev.completedBoardOrders || []).includes(orderId)) return prev;
      const entries = Object.entries(ord.gerekli);
      if (!entries.every(([id, qty]) => (prev.produce[id] || 0) >= qty)) return prev;
      const nextProduce = { ...prev.produce };
      for (const [id, qty] of entries) {
        nextProduce[id] -= qty;
      }
      const draft = {
        ...prev,
        gold: prev.gold + ord.odulGold,
        produce: nextProduce,
        completedBoardOrders: [...(prev.completedBoardOrders || []), orderId],
        stats: { ...prev.stats, totalEarned: prev.stats.totalEarned + ord.odulGold },
      };
      sfx.quest();
      grantXp(draft, ord.odulXp, prev.player.x, prev.player.y);
      checkQuestsOnState(draft);
      saveGameState(draft);
      showToast(`📋 ${ord.baslik} teslim edildi! +${ord.odulGold} 🪙 & +${ord.odulXp} XP!`);
      return draft;
    });
  }

  function handleDonateMuseum(itemId) {
    setGameState((prev) => {
      const donated = prev.museumDonations || [];
      if (donated.includes(itemId) || (prev.produce[itemId] || 0) <= 0) return prev;
      const nextDonated = [...donated, itemId];
      const nextClaimed = [...(prev.museumClaimed || [])];
      const draft = {
        ...prev,
        produce: { ...prev.produce, [itemId]: prev.produce[itemId] - 1 },
        museumDonations: nextDonated,
        museumClaimed: nextClaimed,
      };
      sfx.quest();
      grantXp(draft, 35, prev.player.x, prev.player.y);
      for (const m of MUSEUM_MILESTONES) {
        if (nextDonated.length >= m.count && !nextClaimed.includes(m.count)) {
          nextClaimed.push(m.count);
          draft.gold += m.gold || 0;
          if (m.sprinkler) draft.sprinklers = (draft.sprinklers || 0) + m.sprinkler;
          if (m.beehive) draft.beehives = (draft.beehives || 0) + m.beehive;
          if (m.sapling) {
            draft.saplings = { ...(draft.saplings || {}), [m.sapling]: (draft.saplings?.[m.sapling] || 0) + 1 };
          }
          if (m.xp) grantXp(draft, m.xp, prev.player.x, prev.player.y);
          showToast(`🏛️ Müze Ödülü: ${m.baslik} (${m.odulYazi})!`);
        }
      }
      saveGameState(draft);
      return draft;
    });
  }

  function handleBuyMerchantDeal(dealId) {
    const deal = MERCHANT_DEALS.find((d) => d.id === dealId);
    if (!deal) return;
    setGameState((prev) => {
      if (prev.gold < deal.fiyat) return prev;
      sfx.quest();
      const draft = { ...prev, gold: prev.gold - deal.fiyat };
      if (dealId === "indirim_fiskiye") {
        draft.sprinklers = (prev.sprinklers || 0) + 1;
        showToast("💦 İndirimli Fıskiye çantana eklendi!");
      } else if (dealId === "indirim_elma") {
        draft.saplings = { ...(prev.saplings || {}), elma_agaci: (prev.saplings?.elma_agaci || 0) + 1 };
        showToast("🍎 İndirimli Elma Fidanı çantana eklendi!");
      } else if (dealId === "enerji_iksiri") {
        draft.energy = prev.maxEnergy;
        grantXp(draft, 20, prev.player.x, prev.player.y);
        showToast("🧪 Enerji İksiri içildi! Enerjin %100 doldu (+20 XP)!");
      } else if (dealId === "gizemli_sandik") {
        const pool = [
          { id: "zumrut", emoji: "💎", ad: "Vadi Zümrüdü" },
          { id: "safir", emoji: "💠", ad: "Zirve Safiri" },
          { id: "inci", emoji: "🦪", ad: "Okyanus İncisi" },
          { id: "kavun", emoji: "🍈", ad: "Altın Kavun" },
        ];
        const pick = pool[Math.floor(Math.random() * pool.length)];
        draft.produce = { ...prev.produce, [pick.id]: (prev.produce[pick.id] || 0) + 1 };
        markDiscovered(draft, pick.id);
        grantXp(draft, 25, prev.player.x, prev.player.y);
        showToast(`🎁 Gizemli Sandıktan ${pick.emoji} ${pick.ad} çıktı!`);
      }
      saveGameState(draft);
      return draft;
    });
  }

  function handleToggleMusic() {
    const playing = toggleMusic();
    setMusicOn(playing);
    showToast(playing ? "🎵 Vadi müziği açıldı!" : "🔇 Vadi müziği kapatıldı.");
  }

  function toggleMute() {
    const next = !muted;
    setMuted(next);
    setSoundMuted(next);
  }

  function handleContinueFromTitle(withMusic) {
    setShowStartScreen(false);
    if (withMusic && !isMusicPlaying()) {
      startMusic();
      setMusicOn(true);
    }
    showToast(`🌾 Hoş geldin ${gameState.farmerName || "Çiftçi"}! Bereketli hasatlar!`);
  }

  function handleStartNewFromTitle(farmerName, shirtColor, withMusic) {
    if (hasSave && !window.confirm("Yeni bir çiftlik başlatmak istiyor musun? Mevcut kayıt sıfırlanacak.")) {
      return;
    }
    localStorage.removeItem(SAVE_KEY);
    const fresh = createInitialState(farmerName, shirtColor);
    saveGameState(fresh);
    setGameState(fresh);
    setHasSave(true);
    setShowStartScreen(false);
    if (withMusic && !isMusicPlaying()) {
      startMusic();
      setMusicOn(true);
    }
    showToast(`🌱 ${farmerName} için yeni çiftlik kuruldu!`);
  }

  function resetGame() {
    if (!window.confirm("Yeni bir çiftlik başlatmak istiyor musun? Mevcut kayıt sıfırlanacak.")) return;
    localStorage.removeItem(SAVE_KEY);
    const fresh = createInitialState();
    setGameState(fresh);
    showToast("Yeni çiftlik kuruldu! Bereketli hasatlar!");
  }

  const hotbar = buildHotbar(gameState);
  const season = SEASONS[gameState.seasonIndex] || SEASONS[0];
  const festivalToday = isFestivalDay(gameState.day);
  const weatherIcon =
    gameState.weather === "yagmurlu" ? "🌧️" : gameState.weather === "bulutlu" ? "⛅" : "☀️";
  const maxSoil = getMaxSoilForLevel(gameState.level);
  const currentTilled = useMemo(() => countTilledTiles(gameState.tiles), [gameState.tiles]);
  const xpNeeded = getXpNeededForLevel(gameState.level);
  const activeNpc = activeNpcId ? (gameState.npcs || []).find((n) => n.id === activeNpcId) : null;
  const activeNeighborReqCount = (gameState.npcs || []).filter(
    (n) => n.request && !n.request.completed
  ).length;

  return (
    <div className="game-root">
      <canvas ref={canvasRef} className="game-canvas" onClick={handleCanvasClick} />

      {showStartScreen && (
        <StartScreen
          hasSave={hasSave}
          savedState={gameState}
          onContinue={handleContinueFromTitle}
          onStartNew={handleStartNewFromTitle}
        />
      )}

      {/* Sol Üst HUD */}
      {!showStartScreen && (
      <div className="wood-panel hud-top-left">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontWeight: 800, fontSize: "14px" }}>
          <span>
            {weatherIcon} Gün {gameState.day} • {season.ad}
          </span>
          <span style={{ color: "#8a4212" }}>{formatClock(gameState.minutes)}</span>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            background: "rgba(107, 62, 31, 0.12)",
            borderRadius: "7px",
            padding: "3px 7px",
            fontSize: "11.5px",
            fontWeight: 800,
            color: "#4a2a12",
          }}
        >
          <button
            type="button"
            onClick={() => setWorldMapOpen(true)}
            style={{
              border: "none",
              background: "transparent",
              padding: 0,
              fontWeight: 800,
              fontSize: "11.5px",
              color: "#4a2a12",
              cursor: "pointer",
            }}
            title="Dünya Haritası & Hızlı Seyahat [M]"
          >
            {(ZONES[gameState.currentZone] || ZONES.farm).emoji}{" "}
            {(ZONES[gameState.currentZone] || ZONES.farm).ad} 🗺️
          </button>
          {gameState.currentZone !== "farm" && (
            <button
              type="button"
              onClick={() => travelToZone("farm", 5.5, 6.5, "down")}
              style={{
                border: "none",
                background: "#6b3e1f",
                color: "#fff7df",
                borderRadius: "5px",
                padding: "1px 6px",
                fontSize: "10px",
                fontWeight: 800,
                cursor: "pointer",
              }}
            >
              🏡 Eve Dön
            </button>
          )}
        </div>

        {isMerchantDay(gameState.day) && (
          <button
            type="button"
            onClick={() => setMerchantOpen(true)}
            style={{
              background: "linear-gradient(90deg, #7d3c98, #a569bd)",
              color: "#fff8d6",
              fontWeight: 800,
              fontSize: "11px",
              padding: "4px 8px",
              borderRadius: "8px",
              textAlign: "center",
              border: "1.5px solid #f4d03f",
              cursor: "pointer",
            }}
          >
            🐪 Gezgin Tüccar Vadide! (Tıkla)
          </button>
        )}

        {festivalToday && (
          <button
            type="button"
            onClick={() => setFestivalOpen(true)}
            style={{
              background: "linear-gradient(90deg, #ffe066, #ff9ebb)",
              color: "#5c1a0e",
              fontWeight: 800,
              fontSize: "11px",
              padding: "4px 8px",
              borderRadius: "8px",
              textAlign: "center",
              border: "1.5px solid #a65c14",
              cursor: "pointer",
            }}
          >
            🎊 Bereket Festivali! (+%25) • 🏆 Yarışmaya Katıl
          </button>
        )}

        <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 800, fontSize: "15px", color: "#8a5209" }}>
          <span>🪙 {gameState.gold} Altın</span>
          <span style={{ fontSize: "11.5px", color: "#5e3e22" }}>
            {gameState.dailyLuck === "bereketli" ? "🍀" : gameState.dailyLuck === "sansli" ? "✨" : ""}{" "}
            🔥 {CROPS[gameState.bonusCropId]?.emoji} +%35
          </span>
        </div>

        <div style={{ fontSize: "11.5px", fontWeight: 700, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <button
            type="button"
            onClick={() => setSkillsOpen(true)}
            style={{
              border: "none",
              background:
                getSkillPointsEarned(gameState.level) >
                Object.values(gameState.skills || {}).filter(Boolean).length
                  ? "#f2b705"
                  : "rgba(107,62,31,0.14)",
              color: "#362214",
              borderRadius: "6px",
              padding: "1px 6px",
              fontSize: "11px",
              fontWeight: 800,
              cursor: "pointer",
            }}
            title="Yetenek Ağacı & Uzmanlıklar"
          >
            ⭐ Sv.{gameState.level} • ⚡ Yetenek
            {getSkillPointsEarned(gameState.level) >
            Object.values(gameState.skills || {}).filter(Boolean).length
              ? " (+1!)"
              : ""}
          </button>
          <span>
            {gameState.xp}/{xpNeeded} XP
          </span>
        </div>
        <div className="bar-wrap">
          <div
            className="bar-fill"
            style={{
              width: `${Math.min(100, (gameState.xp / xpNeeded) * 100)}%`,
              background: "linear-gradient(90deg, #f2b705, #ffe066)",
            }}
          />
        </div>

        <div style={{ fontSize: "11.5px", fontWeight: 700, display: "flex", justifyContent: "space-between", gap: "10px", color: currentTilled >= maxSoil ? "#a62424" : "#362214" }}>
          <span>🌱 Toprak</span>
          <span>
            {currentTilled}/{maxSoil} (+{gameState.level * 3} sv.{gameState.level + 1})
          </span>
        </div>

        <div style={{ fontSize: "11.5px", fontWeight: 700, display: "flex", justifyContent: "space-between" }}>
          <span>⚡ Enerji</span>
          <span>
            {gameState.energy}/{gameState.maxEnergy}
          </span>
        </div>
        <div className="bar-wrap">
          <div
            className="bar-fill"
            style={{
              width: `${(gameState.energy / gameState.maxEnergy) * 100}%`,
              background: "linear-gradient(90deg, #5ec25a, #a6e22e)",
            }}
          />
        </div>

        <div style={{ fontSize: "11.5px", fontWeight: 700, display: "flex", justifyContent: "space-between" }}>
          <span>💧 Su Kabı</span>
          <span>
            {gameState.water}/{gameState.maxWater}
          </span>
        </div>
        <div className="bar-wrap">
          <div
            className="bar-fill"
            style={{
              width: `${(gameState.water / gameState.maxWater) * 100}%`,
              background: "linear-gradient(90deg, #2d9cdb, #6dd5fa)",
            }}
          />
        </div>
      </div>
      )}

      {/* Sağ Üst Aksiyon Butonları */}
      {!showStartScreen && (
      <div className="hud-top-right">
        <div className="hud-btn-row">
          <button type="button" onClick={() => setShopOpen(true)} className="farm-btn farm-btn-gold">
            🏪 Pazar [B]
          </button>
          <button type="button" onClick={() => setCraftingOpen(true)} className="farm-btn">
            🏭 Atölye
          </button>
          <button type="button" onClick={() => setMineOpen(true)} className="farm-btn">
            ⛏️ Maden
          </button>
          <button type="button" onClick={() => setCollectionOpen(true)} className="farm-btn">
            📖 Koleksiyon [K]
          </button>
          <button type="button" onClick={() => setQuestsOpen(true)} className="farm-btn">
            📜 Görevler ({gameState.completedQuests.length}/{QUESTS.length})
            {activeNeighborReqCount > 0 ? ` • ❗${activeNeighborReqCount}` : ""}
          </button>
          <button type="button" onClick={() => setMarketBoardOpen(true)} className="farm-btn">
            📊 Borsa & Sipariş
          </button>
          {gameState.upgrades?.at && gameState.currentZone !== "house" && (
            <button
              type="button"
              onClick={() =>
                setGameState((p) => {
                  const r = !p.ridingHorse;
                  sfx.heart();
                  showToast(r ? "🐴 Ata bindin!" : "🐴 Attan indin.");
                  return { ...p, ridingHorse: r };
                })
              }
              className={`farm-btn ${gameState.ridingHorse ? "farm-btn-primary" : ""}`}
            >
              🐴 {gameState.ridingHorse ? "Attan İn" : "Ata Bin [H]"}
            </button>
          )}
          <button type="button" onClick={handleSleep} className="farm-btn farm-btn-primary">
            🌙 Uyu (Yeni Gün)
          </button>
          <button
            type="button"
            onClick={handleToggleMusic}
            className="farm-btn"
            title="Vadi Müziğini Aç/Kapat"
            style={{ opacity: musicOn ? 1 : 0.72 }}
          >
            {musicOn ? "🎵" : "🎶"}
          </button>
          <button type="button" onClick={toggleMute} className="farm-btn" title="Ses Efektleri Aç/Kapat">
            {muted ? "🔇" : "🔊"}
          </button>
          <button type="button" onClick={() => setSaveModalOpen(true)} className="farm-btn" title="PC ↔ Tablet Kayıt Aktarımı">
            💾
          </button>
          <button type="button" onClick={resetGame} className="farm-btn" title="Yeni Çiftlik">
            🔄
          </button>
        </div>

        <div
          className="wood-panel"
          style={{ padding: "5px 10px", fontSize: "11.5px", fontWeight: 700, opacity: 0.92 }}
        >
          WASD: Yürü • Space/E veya Tık: İşlem • 1–9: Alet/Tohum • İskele: Balık 🎣 • Değirmen: Atölye 🏭
        </div>
      </div>
      )}

      {/* Anlık Bildirim */}
      {toast && <div className="wood-panel toast-banner">{toast}</div>}

      {/* Alt Hotbar */}
      {!showStartScreen && (
      <div className="wood-panel hotbar">
        {hotbar.map((slot, idx) => (
          <button
            key={slot.id}
            type="button"
            onClick={() => setGameState((p) => ({ ...p, selectedSlot: idx }))}
            className={`hotbar-slot ${gameState.selectedSlot === idx ? "active" : ""}`}
          >
            <span className="slot-key">{idx + 1}</span>
            <span style={{ fontSize: "21px", lineHeight: 1.1 }}>{slot.emoji}</span>
            <span className="slot-label">{slot.label}</span>
            {slot.count !== undefined && <span className="slot-count">{slot.count}</span>}
          </button>
        ))}
      </div>
      )}

      {/* Mobil & Tablet Dokunmatik Kontroller */}
      {!showStartScreen && (
      <div className="mobile-controls">
        <div className="dpad">
          <span />
          <button
            type="button"
            onPointerDown={(e) => { e.preventDefault(); keysRef.current["w"] = true; }}
            onPointerUp={() => (keysRef.current["w"] = false)}
            onPointerCancel={() => (keysRef.current["w"] = false)}
            onPointerLeave={() => (keysRef.current["w"] = false)}
          >
            ▲
          </button>
          <span />
          <button
            type="button"
            onPointerDown={(e) => { e.preventDefault(); keysRef.current["a"] = true; }}
            onPointerUp={() => (keysRef.current["a"] = false)}
            onPointerCancel={() => (keysRef.current["a"] = false)}
            onPointerLeave={() => (keysRef.current["a"] = false)}
          >
            ◀
          </button>
          <span />
          <button
            type="button"
            onPointerDown={(e) => { e.preventDefault(); keysRef.current["d"] = true; }}
            onPointerUp={() => (keysRef.current["d"] = false)}
            onPointerCancel={() => (keysRef.current["d"] = false)}
            onPointerLeave={() => (keysRef.current["d"] = false)}
          >
            ▶
          </button>
          <span />
          <button
            type="button"
            onPointerDown={(e) => { e.preventDefault(); keysRef.current["s"] = true; }}
            onPointerUp={() => (keysRef.current["s"] = false)}
            onPointerCancel={() => (keysRef.current["s"] = false)}
            onPointerLeave={() => (keysRef.current["s"] = false)}
          >
            ▼
          </button>
          <span />
        </div>
        <div className="action-pad">
          <button type="button" onPointerDown={(e) => { e.preventDefault(); interactAt(); }}>
            İŞLEM
          </button>
        </div>
      </div>
      )}

      {shopOpen && (
        <ShopModal
          state={gameState}
          onClose={() => setShopOpen(false)}
          onBuySeed={handleBuySeed}
          onSellItem={handleSellItem}
          onSellAll={handleSellAll}
          onEatItem={handleEatItem}
          onBuyAnimal={handleBuyAnimal}
          onBuySprinkler={handleBuySprinkler}
          onBuyBeehive={handleBuyBeehive}
          onBuyFertilizer={handleBuyFertilizer}
          onBuySapling={handleBuySapling}
          onBuyLantern={handleBuyLantern}
          onBuyScarecrow={handleBuyScarecrow}
          onBuyUpgrade={handleBuyUpgrade}
          onBuyParcel={handleBuyParcel}
        />
      )}

      {mineOpen && (
        <MineModal
          energy={gameState.energy}
          maxMineFloor={gameState.maxMineFloor}
          onClose={() => setMineOpen(false)}
          onMineLoot={handleMineLoot}
          onReachFloor={handleReachMineFloor}
        />
      )}

      {kitchenOpen && (
        <KitchenModal
          state={gameState}
          onClose={() => setKitchenOpen(false)}
          onCook={handleCook}
          onBuyDecor={handleBuyDecor}
        />
      )}

      {festivalOpen && (
        <FestivalModal
          state={gameState}
          onClose={() => setFestivalOpen(false)}
          onFinishContest={handleFinishFestival}
        />
      )}

      {worldMapOpen && (
        <WorldMapModal
          state={gameState}
          onClose={() => setWorldMapOpen(false)}
          onTravel={travelToZone}
        />
      )}

      {skillsOpen && (
        <SkillsModal
          state={gameState}
          onClose={() => setSkillsOpen(false)}
          onUnlockSkill={handleUnlockSkill}
        />
      )}

      {merchantOpen && (
        <MerchantModal
          state={gameState}
          onClose={() => setMerchantOpen(false)}
          onBuyDeal={handleBuyMerchantDeal}
        />
      )}

      {saveModalOpen && (
        <SaveTransferModal
          state={gameState}
          onClose={() => setSaveModalOpen(false)}
          onImported={(migrated) => {
            setGameState(migrated);
            showToast("💾 Çiftlik kaydı bu cihaza yüklendi!");
          }}
        />
      )}

      {questsOpen && (
        <QuestsModal
          state={gameState}
          onClose={() => setQuestsOpen(false)}
          onFulfillBoardOrder={handleFulfillBoardOrder}
        />
      )}

      {marketBoardOpen && (
        <MarketBoardModal
          state={gameState}
          onClose={() => setMarketBoardOpen(false)}
          onSellMarketItem={(item) => {
            setGameState((prev) => {
              const cur = Number(prev.inventory?.[item.id]) || 0;
              if (cur < 1) return prev;
              const nextInv = { ...prev.inventory, [item.id]: cur - 1 };
              if (nextInv[item.id] <= 0) delete nextInv[item.id];
              return {
                ...prev,
                money: (prev.money || 0) + item.livePrice,
                inventory: nextInv,
              };
            });
            showToast(`📈 ${item.icon} ${item.name} borsada +${item.livePrice} 🪙 fiyata satıldı!`);
          }}
          onDeliverOrder={(ord) => {
            setGameState((prev) => {
              const cur = Number(prev.inventory?.[ord.itemId]) || 0;
              if (cur < ord.qty) return prev;
              const nextInv = { ...prev.inventory, [ord.itemId]: cur - ord.qty };
              if (nextInv[ord.itemId] <= 0) delete nextInv[ord.itemId];
              return {
                ...prev,
                money: (prev.money || 0) + ord.rewardGold,
                xp: (prev.xp || 0) + ord.rewardXp,
                inventory: nextInv,
              };
            });
            showToast(`🚚 ${ord.villager} siparişi teslim edildi: +${ord.rewardGold} 🪙, +${ord.rewardXp} XP!`);
          }}
        />
      )}

      {fishingOpen && (
        <FishingModal
          energy={gameState.energy}
          onClose={() => setFishingOpen(false)}
          onCatch={handleFishCatch}
          onMiss={handleFishMiss}
        />
      )}

      {craftingOpen && (
        <CraftingModal
          state={gameState}
          onClose={() => setCraftingOpen(false)}
          onCraft={handleCraft}
        />
      )}

      {collectionOpen && (
        <CollectionModal
          state={gameState}
          onClose={() => setCollectionOpen(false)}
          onDonateMuseum={handleDonateMuseum}
        />
      )}

      {activeNpc && (
        <NpcDialogueModal
          npc={activeNpc}
          state={gameState}
          justFulfilled={npcJustFulfilled}
          onClose={() => {
            setActiveNpcId(null);
            setNpcJustFulfilled(false);
          }}
          onFulfillRequest={handleFulfillNpcRequest}
          onGiveGift={handleGiveNpcGift}
          onProposePartner={handleProposePartner}
        />
      )}

      {daySummary && <DaySummaryModal summary={daySummary} onContinue={() => setDaySummary(null)} />}
    </div>
  );
}
