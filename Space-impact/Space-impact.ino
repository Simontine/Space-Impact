#include <Arduino.h>
#include <Arduino_GFX_Library.h>
#include <esp_system.h>
#include <math.h>
#include <stdio.h>

#define RGB565(r, g, b) ((((r) & 0xF8) << 8) | (((g) & 0xFC) << 3) | ((b) >> 3))

static const int PIN_POWER_ON = 15;
static const int PIN_BUTTON_A = 0;
static const int PIN_BUTTON_B = 14;
static const int PIN_BACKLIGHT = 38;
static const uint32_t FRAME_MS = 33;
static const int PLAY_TOP = 26;
static const int PLAY_BOTTOM = 156;
static const int MAX_ENEMIES = 8;
static const int MAX_BULLETS = 10;
static const int MAX_ENEMY_BULLETS = 5;
static const int MAX_PARTICLES = 24;
static const int STAR_COUNT = 32;
static const int SCENERY_COUNT = 11;

Arduino_DataBus *bus = new Arduino_ESP32PAR8Q(
    7, 6, 8, 9, 39, 40, 41, 42, 45, 46, 47, 48);
Arduino_GFX *gfx = new Arduino_ST7789(
    bus, 5, 0, true, 170, 320, 35, 0, 35, 0);

enum GameState : uint8_t {
  READY,
  PLAYING,
  PAUSED,
  GAME_OVER
};

enum Terrain : uint8_t {
  TREES,
  ROCKS,
  ICE,
  CRYSTALS,
  CACTUS,
  VOLCANO
};

struct Level {
  const char *name;
  const char *description;
  Terrain terrain;
  uint16_t sky;
  uint16_t star;
  uint16_t accent;
};

struct Enemy {
  float x;
  float y;
  float speed;
  float phase;
  float fireTimer;
  bool scout;
  bool alive;
};

struct Projectile {
  float x;
  float y;
  float vx;
  float vy;
  bool alive;
};

struct Particle {
  float x;
  float y;
  float vx;
  float vy;
  float life;
  bool alive;
};

struct MovingObject {
  float x;
  float y;
  float speed;
  uint8_t size;
};

struct Scenery {
  float x;
  float y;
  float variant;
};

static const Level LEVELS[] = {
  {"VERDANT FRONTIER", "Clear the patrol drones to open the route.", TREES,
   RGB565(183, 200, 148), RGB565(114, 141, 98), RGB565(102, 132, 83)},
  {"EMBER CANYON", "Fight through the red-rock hostile patrol.", ROCKS,
   RGB565(211, 167, 126), RGB565(152, 107, 80), RGB565(155, 98, 75)},
  {"TITAN GROVE", "Defeat the Moss Titan, guardian of this forest.", TREES,
   RGB565(165, 184, 139), RGB565(97, 123, 80), RGB565(66, 109, 69)},
  {"GLACIAL REACH", "Push through the ice field and destroy every scout.", ICE,
   RGB565(180, 210, 211), RGB565(102, 140, 145), RGB565(92, 157, 161)},
  {"PRISM WASTES", "Shatter the crystal outpost and clear its defenders.", CRYSTALS,
   RGB565(196, 184, 213), RGB565(117, 99, 142), RGB565(121, 101, 160)},
  {"FROST CITADEL", "Take down the Frost Warden before it seals the passage.", ICE,
   RGB565(175, 198, 216), RGB565(92, 120, 144), RGB565(85, 126, 170)},
  {"SUNSCAR DUNES", "Clear the dune raiders and secure this desert route.", CACTUS,
   RGB565(217, 196, 142), RGB565(158, 128, 81), RGB565(128, 124, 67)},
  {"VOLCANIC RIFT", "Survive the volcanic rift and wipe out the enemy fleet.", VOLCANO,
   RGB565(200, 149, 121), RGB565(138, 85, 76), RGB565(166, 76, 56)},
  {"BASALT THRONE", "Defeat the Basalt Behemoth to break the final siege.", ROCKS,
   RGB565(170, 158, 156), RGB565(101, 91, 96), RGB565(98, 77, 76)}
};

static const char *const SHIP_SPRITE[] = {
  "0001000000", "0011100000", "0011111100", "1111111111",
  "0011111100", "0011100000", "0001000000"
};
static const char *const ENEMY_SPRITE[] = {
  "0011001100", "0001111000", "0111111110", "1101101101",
  "1111111111", "0010010010", "0100000100"
};
static const char *const SCOUT_SPRITE[] = {
  "00011000", "01111110", "11111111", "11011011", "01111110", "00100100"
};
static const char *const BOSS_SPRITES[3][8] = {
  {"00001111110000", "00111111111100", "01110111101110", "11111111111111",
   "11101111111011", "00111111111100", "01100111100110", "11000011000011"},
  {"10000011000001", "11000111100011", "01111111111110", "00111111111100",
   "11101111111011", "01111111111110", "00110111101100", "00011001100100"},
  {"0011110000111100", "0111111111111110", "1110111111110111", "1111111111111111",
   "0111111111111110", "0011011111101100", "0111111111111110", "1100110000110011"}
};
static const char *const BOSS_NAMES[] = {
  "MOSS TITAN", "FROST WARDEN", "BASALT BEHEMOTH"
};
static const uint16_t INK = RGB565(40, 60, 37);
static const uint16_t DARK = RGB565(30, 48, 31);
static const uint16_t CREAM = RGB565(233, 234, 215);
static const uint16_t LIME = RGB565(216, 245, 106);
static const uint16_t ORANGE = RGB565(214, 108, 69);

static GameState gameState = READY;
static Enemy enemies[MAX_ENEMIES];
static Projectile bullets[MAX_BULLETS];
static Projectile enemyBullets[MAX_ENEMY_BULLETS];
static Particle particles[MAX_PARTICLES];
static MovingObject stars[STAR_COUNT];
static Scenery scenery[SCENERY_COUNT];
static float playerX = 46;
static float playerY = 91;
static float playerInvulnerable = 0;
static float fireTimer = 0;
static float spawnTimer = 0;
static float bossX = 282;
static float bossY = 90;
static float bossPhase = 0;
static float bossFireTimer = 1.7f;
static float levelBannerTimer = 0;
static uint32_t lastFrame = 0;
static uint32_t lastInputPoll = 0;
static uint32_t bothHeldAt = 0;
static bool buttonA = false;
static bool buttonB = false;
static bool bothWasPressed = false;
static bool bothActionUsed = false;
static int score = 0;
static int lives = 3;
static int sector = 1;
static int levelKills = 0;
static int killTarget = 8;
static int bossHp = 0;
static int bossMaxHp = 0;
static bool hasBoss = false;
static uint8_t bossType = 0;

static float randomUnit() {
  return random(10000) / 10000.0f;
}

static const Level &currentLevel() {
  return LEVELS[(sector - 1) % (sizeof(LEVELS) / sizeof(LEVELS[0]))];
}

static bool isBossSector() {
  return sector % 3 == 0;
}

static void drawSprite(const char *const *sprite, int rows, int cols,
                       int x, int y, int scale, uint16_t color) {
  gfx->startWrite();
  for (int row = 0; row < rows; ++row) {
    for (int col = 0; col < cols; ++col) {
      if (sprite[row][col] == '1') {
        gfx->fillRect(x - cols * scale / 2 + col * scale,
                      y - rows * scale / 2 + row * scale,
                      scale, scale, color);
      }
    }
  }
  gfx->endWrite();
}

static void burst(float x, float y, int count) {
  for (int i = 0; i < MAX_PARTICLES && count > 0; ++i) {
    if (!particles[i].alive) {
      const float angle = randomUnit() * 6.2831853f;
      const float speed = 25.0f + randomUnit() * 75.0f;
      particles[i] = {x, y, cosf(angle) * speed, sinf(angle) * speed,
                       0.25f + randomUnit() * 0.35f, true};
      --count;
    }
  }
}

static void spawnEnemy() {
  for (int i = 0; i < MAX_ENEMIES; ++i) {
    if (!enemies[i].alive) {
      enemies[i] = {322.0f, (float)(PLAY_TOP + 10 + random(PLAY_BOTTOM - PLAY_TOP - 18)),
                    62.0f + randomUnit() * 46.0f + min(sector * 5, 70),
                    randomUnit() * 6.2831853f,
                    1.2f + randomUnit() * 2.2f,
                    random(100) < 35, true};
      return;
    }
  }
}

static void spawnBullet(Projectile *pool, int count, float x, float y,
                        float vx, float vy) {
  for (int i = 0; i < count; ++i) {
    if (!pool[i].alive) {
      pool[i] = {x, y, vx, vy, true};
      return;
    }
  }
}

static void updateHud() {
  char text[24];
  gfx->fillRect(0, 0, 320, 23, DARK);
  gfx->setTextSize(1);
  gfx->setTextColor(CREAM);
  gfx->setCursor(5, 4);
  snprintf(text, sizeof(text), "%06d", score);
  gfx->print(text);
  gfx->setTextColor(LIME);
  gfx->setCursor(134, 4);
  snprintf(text, sizeof(text), "SECTOR %02d", sector);
  gfx->print(text);
  gfx->setTextColor(CREAM);
  gfx->setCursor(266, 4);
  gfx->print(F("SHIELDS"));
  for (int i = 0; i < 3; ++i) {
    gfx->fillCircle(274 + i * 12, 17, 3, i < lives ? LIME : RGB565(76, 86, 66));
  }
  gfx->drawFastHLine(0, 22, 320, currentLevel().accent);
}

static void setupLevel(int newSector) {
  sector = newSector;
  levelKills = 0;
  killTarget = 8 + (sector - 1) / 2;
  spawnTimer = 0.8f;
  bossType = (sector / 3 + 2) % 3;
  hasBoss = isBossSector();
  bossHp = hasBoss ? 7 + sector / 3 : 0;
  bossMaxHp = bossHp;
  bossX = 282;
  bossY = 91;
  bossPhase = 0;
  bossFireTimer = 1.7f;
  levelBannerTimer = 2.2f;
  for (int i = 0; i < MAX_ENEMIES; ++i) enemies[i].alive = false;
  for (int i = 0; i < MAX_BULLETS; ++i) bullets[i].alive = false;
  for (int i = 0; i < MAX_ENEMY_BULLETS; ++i) enemyBullets[i].alive = false;
  for (int i = 0; i < SCENERY_COUNT; ++i) {
    scenery[i] = {(float)random(0, 320),
                  (float)(PLAY_TOP + 12 + random(PLAY_BOTTOM - PLAY_TOP - 22)),
                  randomUnit()};
  }
  updateHud();
}

static void resetGame() {
  score = 0;
  lives = 3;
  playerX = 46;
  playerY = 91;
  playerInvulnerable = 0;
  fireTimer = 0;
  for (int i = 0; i < MAX_PARTICLES; ++i) particles[i].alive = false;
  setupLevel(1);
}

static void startGame() {
  if (gameState == PAUSED) {
    gameState = PLAYING;
  } else {
    resetGame();
    gameState = PLAYING;
  }
  lastFrame = millis();
}

static void advanceLevel() {
  score += hasBoss ? 1000 : 250;
  burst(hasBoss ? bossX : 160, hasBoss ? bossY : 90, hasBoss ? 20 : 12);
  setupLevel(sector + 1);
}

static void damagePlayer() {
  --lives;
  playerInvulnerable = 1.8f;
  burst(playerX, playerY, 14);
  updateHud();
  if (lives <= 0) gameState = GAME_OVER;
}

static void pollButtons() {
  const uint32_t now = millis();
  if (now - lastInputPoll < 8) return;
  lastInputPoll = now;
  static bool rawA = false;
  static bool rawB = false;
  static bool stableA = false;
  static bool stableB = false;
  static uint32_t rawChangedA = 0;
  static uint32_t rawChangedB = 0;
  const bool readingA = digitalRead(PIN_BUTTON_A) == LOW;
  const bool readingB = digitalRead(PIN_BUTTON_B) == LOW;
  if (readingA != rawA) {
    rawA = readingA;
    rawChangedA = now;
  }
  if (readingB != rawB) {
    rawB = readingB;
    rawChangedB = now;
  }
  if (now - rawChangedA >= 25) stableA = rawA;
  if (now - rawChangedB >= 25) stableB = rawB;
  buttonA = stableA;
  buttonB = stableB;
  const bool both = buttonA && buttonB;

  if (both && !bothWasPressed) {
    bothHeldAt = now;
    bothActionUsed = false;
  } else if (both && !bothActionUsed && now - bothHeldAt >= 350) {
    if (gameState == READY || gameState == GAME_OVER) {
      startGame();
    } else if (gameState == PLAYING) {
      gameState = PAUSED;
    } else if (gameState == PAUSED) {
      gameState = PLAYING;
      lastFrame = now;
    }
    bothActionUsed = true;
  }
  bothWasPressed = both;
}

static void updateGame(float dt) {
  levelBannerTimer = max(0.0f, levelBannerTimer - dt);
  const bool up = buttonA && !buttonB;
  const bool down = buttonB && !buttonA;
  if (up) playerY -= 112.0f * dt;
  if (down) playerY += 112.0f * dt;
  playerY = constrain(playerY, PLAY_TOP + 8.0f, PLAY_BOTTOM - 8.0f);
  playerInvulnerable = max(0.0f, playerInvulnerable - dt);

  fireTimer -= dt;
  if (fireTimer <= 0) {
    spawnBullet(bullets, MAX_BULLETS, playerX + 14, playerY, 240, 0);
    fireTimer = 0.19f;
  }

  if (!hasBoss) {
    spawnTimer -= dt;
    if (spawnTimer <= 0 && levelKills < killTarget) {
      spawnEnemy();
      spawnTimer = max(0.42f, 1.1f - sector * 0.025f) * (0.75f + randomUnit() * 0.5f);
    }
  }

  for (int i = 0; i < MAX_BULLETS; ++i) {
    if (!bullets[i].alive) continue;
    bullets[i].x += bullets[i].vx * dt;
    if (bullets[i].x > 325) bullets[i].alive = false;
  }
  for (int i = 0; i < MAX_ENEMIES; ++i) {
    Enemy &enemy = enemies[i];
    if (!enemy.alive) continue;
    enemy.x -= enemy.speed * dt;
    enemy.phase += dt * 3;
    enemy.y += sinf(enemy.phase) * 22 * dt;
    enemy.fireTimer -= dt;
    if (enemy.fireTimer <= 0 && enemy.x < 300 && enemy.x > 30) {
      const float angle = atan2f(playerY - enemy.y, playerX - enemy.x);
      const float shotSpeed = 105.0f + min(sector * 4, 55);
      spawnBullet(enemyBullets, MAX_ENEMY_BULLETS, enemy.x - (enemy.scout ? 11 : 16), enemy.y,
                  cosf(angle) * shotSpeed, sinf(angle) * shotSpeed);
      enemy.fireTimer = max(1.1f, 2.8f - sector * 0.08f) + randomUnit();
    }
    for (int j = 0; j < MAX_BULLETS; ++j) {
      if (bullets[j].alive && fabsf(bullets[j].x - enemy.x) < 15 &&
          fabsf(bullets[j].y - enemy.y) < 12) {
        bullets[j].alive = false;
        enemy.alive = false;
        score += enemy.scout ? 150 : 100;
        ++levelKills;
        burst(enemy.x, enemy.y, 7);
        updateHud();
        if (levelKills >= killTarget) {
          advanceLevel();
          return;
        }
        break;
      }
    }
    if (enemy.alive && playerInvulnerable <= 0 &&
        fabsf(playerX - enemy.x) < 20 && fabsf(playerY - enemy.y) < 17) {
      enemy.alive = false;
      damagePlayer();
      if (gameState == GAME_OVER) return;
    }
    if (enemy.x < -24) enemy.alive = false;
  }

  if (hasBoss) {
    bossPhase += dt;
    bossY = 90 + sinf(bossPhase * 1.4f) * 36;
    bossFireTimer -= dt;
    if (bossFireTimer <= 0) {
      const float angle = atan2f(playerY - bossY, playerX - bossX);
      spawnBullet(enemyBullets, MAX_ENEMY_BULLETS, bossX - 18, bossY,
                  cosf(angle) * 135, sinf(angle) * 135);
      bossFireTimer = max(1.1f, 1.8f - sector * 0.01f);
    }
    for (int i = 0; i < MAX_BULLETS; ++i) {
      if (bullets[i].alive && fabsf(bullets[i].x - bossX) < 28 &&
          fabsf(bullets[i].y - bossY) < 22) {
        bullets[i].alive = false;
        --bossHp;
        burst(bullets[i].x, bullets[i].y, 3);
        updateHud();
        if (bossHp <= 0) {
          advanceLevel();
          return;
        }
      }
    }
    if (playerInvulnerable <= 0 && fabsf(playerX - bossX) < 27 &&
        fabsf(playerY - bossY) < 22) {
      damagePlayer();
      if (gameState == GAME_OVER) return;
    }
  }

  for (int i = 0; i < MAX_ENEMY_BULLETS; ++i) {
    Projectile &bullet = enemyBullets[i];
    if (!bullet.alive) continue;
    bullet.x += bullet.vx * dt;
    bullet.y += bullet.vy * dt;
    if (playerInvulnerable <= 0 && fabsf(bullet.x - playerX) < 11 &&
        fabsf(bullet.y - playerY) < 10) {
      bullet.alive = false;
      damagePlayer();
      if (gameState == GAME_OVER) return;
    } else if (bullet.x < -5 || bullet.x > 325 || bullet.y < PLAY_TOP || bullet.y > PLAY_BOTTOM) {
      bullet.alive = false;
    }
  }
  for (int i = 0; i < MAX_PARTICLES; ++i) {
    Particle &particle = particles[i];
    if (!particle.alive) continue;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.life -= dt;
    if (particle.life <= 0) particle.alive = false;
  }
  for (int i = 0; i < STAR_COUNT; ++i) {
    stars[i].x -= stars[i].speed * dt;
    if (stars[i].x < 0) stars[i].x += 320;
  }
  for (int i = 0; i < SCENERY_COUNT; ++i) {
    scenery[i].x -= (18 + sector % 5 * 4) * dt;
    if (scenery[i].x < -25) {
      scenery[i].x = 320 + random(10, 70);
      scenery[i].y = PLAY_TOP + 12 + random(PLAY_BOTTOM - PLAY_TOP - 22);
      scenery[i].variant = randomUnit();
    }
  }
}

static void drawScenery(const Scenery &object, Terrain terrain, uint16_t color) {
  const int x = (int)object.x;
  const int y = (int)object.y;
  if (terrain == TREES) {
    gfx->fillRect(x - 2, y - 2, 4, 15, color);
    gfx->fillTriangle(x, y - 19, x + 10, y + 1, x - 10, y + 1, color);
  } else if (terrain == CACTUS) {
    gfx->fillRect(x - 2, y - 12, 4, 25, color);
    gfx->fillRect(x - 8, y - 5, 7, 3, color);
    gfx->fillRect(x - 8, y - 5, 3, 10, color);
    gfx->fillRect(x + 2, y + 1, 7, 3, color);
    gfx->fillRect(x + 6, y - 7, 3, 10, color);
  } else if (terrain == ICE || terrain == CRYSTALS) {
    gfx->fillTriangle(x, y - 18 - (int)(object.variant * 8), x + 8, y + 9,
                      x - 8, y + 9, color);
    gfx->fillRect(x - 11, y + 8, 22, 3, color);
  } else if (terrain == VOLCANO) {
    gfx->fillTriangle(x - 14, y + 10, x, y - 14 - (int)(object.variant * 6),
                      x + 14, y + 10, color);
    gfx->fillRect(x - 2, y - 13, 5, 3, ORANGE);
  } else {
    gfx->fillTriangle(x - 13, y + 9, x, y - 11 - (int)(object.variant * 6),
                      x + 13, y + 9, color);
  }
}

static void drawGame() {
  const Level &level = currentLevel();
  gfx->fillScreen(level.sky);
  for (int i = 0; i < SCENERY_COUNT; ++i) {
    drawScenery(scenery[i], level.terrain, level.accent);
  }
  for (int i = 0; i < STAR_COUNT; ++i) {
    const int x = (int)stars[i].x;
    const int y = (int)stars[i].y;
    gfx->drawPixel(x, y, level.star);
    if (stars[i].size > 2) gfx->drawFastHLine(x - 2, y, 5, level.star);
  }
  for (int i = 0; i < MAX_ENEMIES; ++i) {
    if (!enemies[i].alive) continue;
    if (enemies[i].scout) drawSprite(SCOUT_SPRITE, 6, 8, enemies[i].x, enemies[i].y, 2, INK);
    else drawSprite(ENEMY_SPRITE, 7, 10, enemies[i].x, enemies[i].y, 2, INK);
  }
  if (hasBoss) {
    drawSprite(BOSS_SPRITES[bossType], 8, bossType == 2 ? 16 : 14,
               bossX, bossY, 3, level.accent);
    gfx->fillRect((int)bossX - 25, (int)bossY - 26, 50, 4, INK);
    gfx->fillRect((int)bossX - 24, (int)bossY - 25,
                  max(0, 48 * bossHp / bossMaxHp), 2, ORANGE);
  }
  for (int i = 0; i < MAX_BULLETS; ++i) {
    if (bullets[i].alive) {
      gfx->fillRect((int)bullets[i].x, (int)bullets[i].y - 1, 8, 3, INK);
    }
  }
  for (int i = 0; i < MAX_ENEMY_BULLETS; ++i) {
    if (enemyBullets[i].alive) {
      gfx->fillCircle((int)enemyBullets[i].x, (int)enemyBullets[i].y, 3, ORANGE);
    }
  }
  for (int i = 0; i < MAX_PARTICLES; ++i) {
    if (particles[i].alive) {
      gfx->fillRect((int)particles[i].x, (int)particles[i].y, 2, 2, INK);
    }
  }
  if (playerInvulnerable <= 0 || ((int)(playerInvulnerable * 10) % 2 == 0)) {
    drawSprite(SHIP_SPRITE, 7, 10, playerX, playerY, 2, INK);
  }
  gfx->fillRect(0, 159, 320, 11, DARK);
  gfx->setTextColor(CREAM);
  gfx->setTextSize(1);
  gfx->setCursor(5, 161);
  if (hasBoss) {
    gfx->print(BOSS_NAMES[bossType]);
    gfx->setCursor(243, 161);
    gfx->print(F("BOSS HP "));
    gfx->print(bossHp);
  } else {
    gfx->print(level.name);
    gfx->setCursor(239, 161);
    gfx->print(levelKills);
    gfx->print('/');
    gfx->print(killTarget);
    gfx->print(F(" HOSTILES"));
  }
  updateHud();
  if (levelBannerTimer > 0) {
    gfx->fillRect(64, 69, 192, 29, DARK);
    gfx->drawRect(64, 69, 192, 29, level.accent);
    gfx->setTextColor(CREAM);
    gfx->setTextSize(1);
    gfx->setCursor(76, 80);
    if (hasBoss) {
      gfx->print(F("BOSS: "));
      gfx->print(BOSS_NAMES[bossType]);
    } else {
      gfx->print(F("SECTOR "));
      gfx->print(sector);
      gfx->print(F(" - "));
      gfx->print(level.name);
    }
  }
}

static void drawOverlay(const char *title, const char *message,
                        const char *prompt) {
  gfx->fillRect(35, 43, 250, 83, DARK);
  gfx->drawRect(35, 43, 250, 83, LIME);
  gfx->setTextColor(LIME);
  gfx->setTextSize(2);
  gfx->setCursor(57, 54);
  gfx->print(title);
  gfx->setTextColor(CREAM);
  gfx->setTextSize(1);
  gfx->setCursor(51, 79);
  gfx->print(message);
  gfx->setCursor(48, 98);
  gfx->print(prompt);
}

static void renderFrame() {
  gfx->startWrite();
  drawGame();
  if (gameState == READY) {
    drawOverlay("SPACE IMPACT", "BOOT: UP   BTN2: DOWN   AUTO-FIRE", "HOLD BOTH BUTTONS TO START");
  } else if (gameState == PAUSED) {
    drawOverlay("PAUSED", "Hold both buttons to resume.", "A: UP     B: DOWN");
  } else if (gameState == GAME_OVER) {
    char message[32];
    snprintf(message, sizeof(message), "MISSION OVER - SCORE %d", score);
    drawOverlay("GAME OVER", message, "HOLD BOTH BUTTONS TO RETRY");
  }
  gfx->endWrite();
}

void setup() {
  Serial.begin(115200);
  pinMode(PIN_POWER_ON, OUTPUT);
  digitalWrite(PIN_POWER_ON, HIGH);
  pinMode(PIN_BACKLIGHT, OUTPUT);
  digitalWrite(PIN_BACKLIGHT, HIGH);
  pinMode(PIN_BUTTON_A, INPUT_PULLUP);
  pinMode(PIN_BUTTON_B, INPUT_PULLUP);

  if (!gfx->begin()) {
    Serial.println(F("Display initialization failed."));
    while (true) delay(1000);
  }
  gfx->setRotation(1);
  randomSeed(esp_random());
  for (int i = 0; i < STAR_COUNT; ++i) {
    stars[i] = {(float)random(0, 320), (float)random(PLAY_TOP, PLAY_BOTTOM),
                12.0f + randomUnit() * 30.0f,
                (uint8_t)(random(100) < 20 ? 3 : 1)};
  }
  resetGame();
}

void loop() {
  pollButtons();
  const uint32_t now = millis();
  if (now - lastFrame < FRAME_MS) return;
  float dt = lastFrame == 0 ? 0.033f : (now - lastFrame) / 1000.0f;
  lastFrame = now;
  dt = min(dt, 0.05f);
  if (gameState == PLAYING) updateGame(dt);
  static GameState lastRenderedState = (GameState)255;
  if (gameState == PLAYING || lastRenderedState != gameState) {
    renderFrame();
    lastRenderedState = gameState;
  }
}