(() => {
  'use strict';

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const scoreElement = document.getElementById('score');
  const highScoreElement = document.getElementById('high-score');
  const sectorElement = document.getElementById('sector');
  const livesElement = document.getElementById('lives');
  const missionNameElement = document.getElementById('mission-name');
  const missionProgressElement = document.getElementById('mission-progress');
  const missionTypeElement = document.getElementById('mission-type');
  const missionTitleElement = document.getElementById('mission-title');
  const missionCopyElement = document.getElementById('mission-copy');
  const missionFootElement = document.getElementById('mission-foot');
  const overlay = document.getElementById('overlay');
  const overlayKicker = document.getElementById('overlay-kicker');
  const overlayTitle = document.getElementById('overlay-title');
  const overlayMessage = document.getElementById('overlay-message');
  const overlayHint = document.getElementById('overlay-hint');
  const playButton = document.getElementById('play-button');
  const playLabel = document.getElementById('play-label');
  const pauseButton = document.getElementById('pause-button');
  const soundButton = document.getElementById('sound-button');
  const width = canvas.width;
  const height = canvas.height;
  const keys = new Set();
  const sprites = {
    ship: ['0001000000','0011100000','0011111100','1111111111','0011111100','0011100000','0001000000'],
    enemy: ['0011001100','0001111000','0111111110','1101101101','1111111111','0010010010','0100000100'],
    scout: ['00011000','01111110','11111111','11011011','01111110','00100100'],
  };
  const levels = [
    { name: 'Verdant Frontier', terrain: 'tree', sky: '#b7c894', star: '#728d62', accent: '#668453', description: 'Clear the patrol drones to open the route to the next world.' },
    { name: 'Ember Canyon', terrain: 'rock', sky: '#d3a77e', star: '#986b50', accent: '#9b624b', description: 'Fight through the red-rock canyons and clear the hostile patrol.' },
    { name: 'Titan Grove', terrain: 'tree', sky: '#a5b88b', star: '#617b50', accent: '#426d45', description: 'Defeat the Moss Titan, guardian of this ancient forest.' },
    { name: 'Glacial Reach', terrain: 'ice', sky: '#b4d2d3', star: '#668c91', accent: '#5c9da1', description: 'Push through the ice field and destroy every scout.' },
    { name: 'Prism Wastes', terrain: 'crystal', sky: '#c4b8d5', star: '#75638e', accent: '#7965a0', description: 'Shatter the crystal outpost by clearing its defenders.' },
    { name: 'Frost Citadel', terrain: 'ice', sky: '#afc6d8', star: '#5c7890', accent: '#557eaa', description: 'Take down the Frost Warden before it seals the passage.' },
    { name: 'Sunscar Dunes', terrain: 'cactus', sky: '#d9c48e', star: '#9e8051', accent: '#807c43', description: 'Clear the dune raiders and secure this desert route.' },
    { name: 'Volcanic Rift', terrain: 'volcano', sky: '#c89579', star: '#8a554c', accent: '#a64c38', description: 'Survive the volcanic rift and wipe out the enemy fleet.' },
    { name: 'Basalt Throne', terrain: 'rock', sky: '#aa9e9c', star: '#655b60', accent: '#624d4c', description: 'Defeat the Basalt Behemoth to break the final siege.' },
  ];
  const bosses = [
    { name: 'Moss Titan', sprite: ['00001111110000','00111111111100','01110111101110','11111111111111','11101111111011','00111111111100','01100111100110','11000011000011'], color: '#426d45' },
    { name: 'Frost Warden', sprite: ['10000011000001','11000111100011','01111111111110','00111111111100','11101111111011','01111111111110','00110111101100','00011001100100'], color: '#456d91' },
    { name: 'Basalt Behemoth', sprite: ['0011110000111100','0111111111111110','1110111111110111','1111111111111111','0111111111111110','0011011111101100','0111111111111110','1100110000110011'], color: '#644745' },
  ];
  let state = 'ready';
  let score = 0;
  let lives = 3;
  let sector = 1;
  let player;
  let bullets = [];
  let enemyBullets = [];
  let enemies = [];
  let obstacles = [];
  let pickups = [];
  let particles = [];
  let stars = [];
  let scenery = [];
  let boss = null;
  let levelKills = 0;
  let killTarget = 10;
  let spawnTimer = 0;
  let obstacleTimer = 0;
  let fireTimer = 0;
  let levelBannerTimer = 0;
  let levelBannerTitle = '';
  let lastTime = 0;
  let soundEnabled = false;
  let audioContext;
  let highScore = 0;
  let musicGain;
  let musicTimer = null;
  let musicStep = 0;
  let nextMusicNoteTime = 0;
  const musicChords = [
    [48, 55, 60, 64],
    [45, 52, 57, 60],
    [41, 48, 53, 57],
    [43, 50, 55, 59],
  ];
  const musicArpeggio = [0, 2, 1, 3, 2, 1, 2, 3];

  try {
    highScore = Number.parseInt(localStorage.getItem('spaceImpactHighScore') || '0', 10) || 0;
  } catch (_) {
    highScore = 0;
  }

  function getAudioContext() {
    audioContext = audioContext || new (window.AudioContext || window.webkitAudioContext)();
    if (audioContext.state === 'suspended') audioContext.resume();
    return audioContext;
  }

  function tone(frequency, duration, type = 'square', volume = 0.035) {
    if (!soundEnabled) return;
    getAudioContext();
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, audioContext.currentTime);
    gain.gain.setValueAtTime(volume, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + duration);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start();
    oscillator.stop(audioContext.currentTime + duration);
  }

  function playMusicNote(midiNote, startTime, duration, volume, type) {
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(440 * 2 ** ((midiNote - 69) / 12), startTime);
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.exponentialRampToValueAtTime(volume, startTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    oscillator.connect(gain);
    gain.connect(musicGain);
    oscillator.start(startTime);
    oscillator.stop(startTime + duration);
  }

  function scheduleMusic() {
    const stepDuration = 0.25;
    while (nextMusicNoteTime < audioContext.currentTime + 0.12) {
      const chord = musicChords[Math.floor(musicStep / 8) % musicChords.length];
      const note = chord[musicArpeggio[musicStep % musicArpeggio.length]];
      playMusicNote(note + 12, nextMusicNoteTime, 0.2, 0.022, 'triangle');
      if (musicStep % 2 === 0) {
        playMusicNote(chord[0] - 12, nextMusicNoteTime, 0.38, 0.035, 'sine');
      }
      nextMusicNoteTime += stepDuration;
      musicStep = (musicStep + 1) % 32;
    }
  }

  function startMusic() {
    if (!soundEnabled || state !== 'playing' || musicTimer !== null) return;
    getAudioContext();
    if (!musicGain) {
      musicGain = audioContext.createGain();
      musicGain.connect(audioContext.destination);
    }
    musicGain.gain.cancelScheduledValues(audioContext.currentTime);
    musicGain.gain.setValueAtTime(musicGain.gain.value, audioContext.currentTime);
    musicGain.gain.linearRampToValueAtTime(1, audioContext.currentTime + 0.15);
    nextMusicNoteTime = audioContext.currentTime + 0.04;
    scheduleMusic();
    musicTimer = window.setInterval(scheduleMusic, 50);
  }

  function stopMusic() {
    if (musicTimer !== null) {
      window.clearInterval(musicTimer);
      musicTimer = null;
    }
    if (musicGain) {
      musicGain.gain.cancelScheduledValues(audioContext.currentTime);
      musicGain.gain.setTargetAtTime(0, audioContext.currentTime, 0.04);
    }
  }

  function currentLevel() {
    return levels[(sector - 1) % levels.length];
  }

  function reset() {
    score = 0;
    lives = 3;
    spawnTimer = 0.6;
    obstacleTimer = 2.2;
    fireTimer = 0;
    bullets = [];
    enemyBullets = [];
    enemies = [];
    obstacles = [];
    particles = [];
    keys.clear();
    player = { x: 110, y: height / 2, invulnerable: 0, gunLevel: 1, bodyScale: 1 };
    startLevel(1);
    updateHud();
  }

  function startLevel(level) {
    sector = level;
    levelKills = 0;
    killTarget = 8 + Math.floor((sector - 1) / 2);
    spawnTimer = 0.8;
    obstacleTimer = 1.8;
    bullets = [];
    enemyBullets = [];
    enemies = [];
    obstacles = [];
    pickups = [];
    const theme = currentLevel();
    const isBossLevel = sector % 3 === 0;
    const bossHp = 7 + Math.floor(sector / 3);
    boss = isBossLevel
      ? {
          ...bosses[(Math.floor(sector / 3) - 1) % bosses.length],
          x: width + 80,
          y: height / 2,
          hp: bossHp,
          maxHp: bossHp,
          fireTimer: 1.7,
          phase: 0,
        }
      : null;
    scenery = Array.from({ length: 15 }, (_, index) => ({
      x: (index * width / 15) + Math.random() * 35,
      y: 58 + Math.random() * (height - 82),
      size: 0.7 + Math.random() * 0.7,
      variant: Math.random(),
    }));
    levelBannerTitle = boss ? `BOSS: ${boss.name}` : `LEVEL ${String(sector).padStart(2, '0')} · ${theme.name.toUpperCase()}`;
    levelBannerTimer = 2.4;
    updateMissionInfo();
    updateHud();
  }

  function updateMissionInfo() {
    const theme = currentLevel();
    const bossLevel = sector % 3 === 0;
    missionNameElement.textContent = `MISSION ${String(sector).padStart(2, '0')} · ${theme.name.toUpperCase()}`;
    missionTypeElement.textContent = bossLevel ? 'BOSS ENCOUNTER' : 'YOUR MISSION';
    missionTitleElement.textContent = bossLevel ? boss.name.toUpperCase() : theme.name.toUpperCase();
    missionCopyElement.textContent = bossLevel ? `Break through the ${theme.name.toLowerCase()} and defeat the sector boss.` : theme.description;
    missionFootElement.textContent = bossLevel ? 'DEFEAT THE BOSS' : `DESTROY ${killTarget} HOSTILES`;
  }

  function updateHud() {
    scoreElement.textContent = String(score).padStart(6, '0');
    if (score > highScore) {
      highScore = score;
      try {
        localStorage.setItem('spaceImpactHighScore', String(highScore));
      } catch (_) {
        // The game still works when browser storage is unavailable.
      }
    }
    highScoreElement.textContent = `HIGH ${String(highScore).padStart(6, '0')}`;
    sectorElement.textContent = String(sector).padStart(2, '0');
    livesElement.textContent = '♥ '.repeat(lives).trim() || '—';
    livesElement.setAttribute('aria-label', `${lives} ${lives === 1 ? 'shield' : 'shields'}`);
    missionProgressElement.textContent = boss
      ? `BOSS HP ${boss.hp} / ${boss.maxHp}`
      : `${levelKills} / ${killTarget} HOSTILES`;
  }

  function showOverlay(kicker, title, message, button, hint) {
    overlayKicker.textContent = kicker;
    overlayTitle.textContent = title;
    overlayMessage.textContent = message;
    playLabel.textContent = button;
    overlayHint.textContent = hint;
    overlay.classList.remove('hidden');
  }

  function start() {
    if (state === 'paused') {
      state = 'playing';
    } else {
      reset();
      state = 'playing';
    }
    overlay.classList.add('hidden');
    pauseButton.disabled = false;
    pauseButton.setAttribute('aria-label', 'Pause game');
    pauseButton.title = 'Pause game';
    lastTime = 0;
    startMusic();
    tone(520, 0.12);
  }

  function togglePause() {
    if (state === 'playing') {
      state = 'paused';
      stopMusic();
      keys.clear();
      pauseButton.setAttribute('aria-label', 'Resume game');
      pauseButton.title = 'Resume game';
      showOverlay('✦  TRANSMISSION PAUSED  ✦', 'TAKE A BREATHER', 'Your galaxy can wait a moment.', 'RESUME GAME', 'PRESS P OR ENTER TO RESUME');
    } else if (state === 'paused') {
      start();
    }
  }

  function endGame() {
    state = 'gameover';
    stopMusic();
    keys.clear();
    pauseButton.disabled = true;
    updateHud();
    showOverlay('✦  END OF TRANSMISSION  ✦', 'MISSION OVER', `You scored ${score} points. The galaxy thanks you.`, 'PLAY AGAIN', 'PRESS ENTER TO PLAY AGAIN');
    tone(120, 0.4, 'sawtooth');
  }

  function burst(x, y, count) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 25 + Math.random() * 100;
      particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 0.3 + Math.random() * 0.4 });
    }
  }

  function spawnEnemy() {
    const scout = Math.random() < 0.35;
    enemies.push({
      x: width + 35,
      y: 30 + Math.random() * (height - 60),
      speed: 90 + Math.random() * 65 + Math.min(sector * 8, 100),
      phase: Math.random() * Math.PI * 2,
      scout,
      fireTimer: 1.2 + Math.random() * 2.2,
    });
  }

  function spawnObstacle() {
    obstacles.push({
      x: width + 45,
      y: 50 + Math.random() * (height - 100),
      size: 20 + Math.random() * 18,
      speed: 75 + Math.random() * 55 + Math.min(sector * 5, 70),
      phase: Math.random() * Math.PI * 2,
      variant: Math.random(),
    });
  }

  function spawnPickup(x, y) {
    const type = Math.random() < 0.5 ? 'gun' : 'body';
    pickups.push({ x, y, type, vy: -18 + Math.random() * 36, phase: Math.random() * Math.PI * 2 });
  }

  function advanceLevel() {
    score += boss ? 1000 : 250;
    tone(boss ? 760 : 580, 0.2, 'square');
    burst(boss ? boss.x : width / 2, boss ? boss.y : height / 2, boss ? 30 : 14);
    startLevel(sector + 1);
  }

  function update(dt) {
    levelBannerTimer = Math.max(0, levelBannerTimer - dt);
    const dx = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
    const dy = (keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0) - (keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0);
    const length = Math.hypot(dx, dy) || 1;
    player.x = Math.max(25 * player.bodyScale, Math.min(width - 25 * player.bodyScale, player.x + dx / length * 260 * dt));
    player.y = Math.max(20 * player.bodyScale, Math.min(height - 20 * player.bodyScale, player.y + dy / length * 260 * dt));
    player.invulnerable = Math.max(0, player.invulnerable - dt);

    fireTimer -= dt;
    if (keys.has('Space') && fireTimer <= 0) {
      const gunOffsets = player.gunLevel === 1 ? [0]
        : player.gunLevel === 2 ? [-7, 7]
        : player.gunLevel === 3 ? [0, -9, 9]
        : [-12, -4, 4, 12];
      for (const offset of gunOffsets) {
        bullets.push({ x: player.x + 25 * player.bodyScale, y: player.y + offset });
      }
      fireTimer = 0.19;
      tone(650, 0.045, 'square', 0.018);
    }

    if (!boss) {
      spawnTimer -= dt;
      if (spawnTimer <= 0 && levelKills < killTarget) {
        spawnEnemy();
        spawnTimer = Math.max(0.38, 1.15 - sector * 0.035) * (0.75 + Math.random() * 0.5);
      }
    }
    obstacleTimer -= dt;
    if (obstacleTimer <= 0) {
      spawnObstacle();
      obstacleTimer = Math.max(2.0, 4.2 - sector * 0.12) * (0.75 + Math.random() * 0.55);
    }
    for (const bullet of bullets) bullet.x += 560 * dt;
    for (const enemy of enemies) {
      enemy.x -= enemy.speed * dt;
      enemy.phase += dt * 3;
      enemy.y += Math.sin(enemy.phase) * 25 * dt;
      enemy.fireTimer -= dt;
      if (enemy.fireTimer <= 0 && enemy.x < width - 20 && enemy.x > 30) {
        const angle = Math.atan2(player.y - enemy.y, player.x - enemy.x);
        const shotSpeed = 150 + Math.min(sector * 5, 80);
        enemyBullets.push({
          x: enemy.x - (enemy.scout ? 18 : 24),
          y: enemy.y,
          vx: Math.cos(angle) * shotSpeed,
          vy: Math.sin(angle) * shotSpeed,
        });
        enemy.fireTimer = Math.max(1.15, 2.8 - sector * 0.08) + Math.random() * 1.2;
      }
      for (const bullet of bullets) {
        if (!bullet.hit && !enemy.hit && Math.abs(bullet.x - enemy.x) < 25 && Math.abs(bullet.y - enemy.y) < 20) {
          bullet.hit = enemy.hit = true;
          score += enemy.scout ? 150 : 100;
          levelKills++;
          burst(enemy.x, enemy.y, 8);
          if (Math.random() < 0.14) spawnPickup(enemy.x, enemy.y);
          updateHud();
          tone(190, 0.1, 'square', 0.025);
          if (levelKills >= killTarget) {
            advanceLevel();
            return;
          }
        }
      }
      if (!enemy.hit && player.invulnerable <= 0 && Math.abs(player.x - enemy.x) < 30 * player.bodyScale && Math.abs(player.y - enemy.y) < 24 * player.bodyScale) {
        enemy.hit = true;
        lives--;
        player.invulnerable = 1.8;
        burst(player.x, player.y, 14);
        updateHud();
        tone(100, 0.2, 'sawtooth');
        if (lives <= 0) {
          endGame();
          break;
        }
      }
    }

    for (const obstacle of obstacles) {
      obstacle.x -= obstacle.speed * dt;
      obstacle.phase += dt * 1.8;
      for (const bullet of bullets) {
        if (!bullet.hit && !obstacle.hit &&
            Math.abs(bullet.x - obstacle.x) < obstacle.size * 0.75 &&
            Math.abs(bullet.y - obstacle.y) < obstacle.size * 0.75) {
          bullet.hit = obstacle.hit = true;
          score += 75;
          burst(obstacle.x, obstacle.y, 10);
          if (Math.random() < 0.08) spawnPickup(obstacle.x, obstacle.y);
          updateHud();
          tone(150, 0.09, 'square', 0.022);
        }
      }
      if (!obstacle.hit && player.invulnerable <= 0 &&
          Math.abs(player.x - obstacle.x) < obstacle.size * 0.7 + 18 * player.bodyScale &&
          Math.abs(player.y - obstacle.y) < obstacle.size * 0.7 + 18 * player.bodyScale) {
        obstacle.hit = true;
        damagePlayer();
        if (state === 'gameover') break;
      }
    }

    if (boss) {
      boss.phase += dt;
      boss.x = Math.max(width - 130, boss.x - 100 * dt);
      boss.y = height / 2 + Math.sin(boss.phase * 1.4) * 95;
      boss.fireTimer -= dt;
      if (boss.fireTimer <= 0) {
        const angle = Math.atan2(player.y - boss.y, player.x - boss.x);
        enemyBullets.push({ x: boss.x - 38, y: boss.y, vx: Math.cos(angle) * 190, vy: Math.sin(angle) * 190 });
        boss.fireTimer = Math.max(1.25, 1.8 - sector * 0.01);
      }
      for (const bullet of bullets) {
        if (!bullet.hit && Math.abs(bullet.x - boss.x) < 58 && Math.abs(bullet.y - boss.y) < 43) {
          bullet.hit = true;
          boss.hp--;
          burst(bullet.x, bullet.y, 3);
          updateHud();
          if (boss.hp <= 0) {
            spawnPickup(boss.x - 20, boss.y);
            pickups[pickups.length - 1].type = 'gun';
            spawnPickup(boss.x + 20, boss.y);
            pickups[pickups.length - 1].type = 'body';
            advanceLevel();
            return;
          }
        }
      }
      if (player.invulnerable <= 0 && Math.abs(player.x - boss.x) < 55 * player.bodyScale && Math.abs(player.y - boss.y) < 45 * player.bodyScale) {
        damagePlayer();
      }
    }

    for (const pickup of pickups) {
      pickup.x -= 80 * dt;
      pickup.phase += dt * 4;
      pickup.y += (pickup.vy + Math.sin(pickup.phase) * 28) * dt;
      pickup.y = Math.max(24, Math.min(height - 24, pickup.y));
      if (Math.abs(pickup.x - player.x) < 22 * player.bodyScale + 12 &&
          Math.abs(pickup.y - player.y) < 18 * player.bodyScale + 12) {
        pickup.hit = true;
        if (pickup.type === 'gun') {
          if (player.gunLevel < 4) {
            player.gunLevel++;
            tone(820, 0.12, 'square', 0.035);
          } else {
            score += 500;
            updateHud();
          }
        } else {
          if (player.bodyScale < 1.6) {
            player.bodyScale = Math.min(1.6, player.bodyScale + 0.15);
            tone(720, 0.12, 'triangle', 0.035);
          } else {
            score += 500;
            updateHud();
          }
        }
        burst(pickup.x, pickup.y, 12);
      }
    }

    for (const bullet of enemyBullets) {
      bullet.x += bullet.vx * dt;
      bullet.y += bullet.vy * dt;
      if (player.invulnerable <= 0 && Math.abs(bullet.x - player.x) < 16 * player.bodyScale && Math.abs(bullet.y - player.y) < 15 * player.bodyScale) {
        bullet.hit = true;
        damagePlayer();
        if (state === 'gameover') break;
      }
    }
    bullets = bullets.filter(bullet => !bullet.hit && bullet.x < width + 20);
    enemyBullets = enemyBullets.filter(bullet => !bullet.hit && bullet.x > -20 && bullet.x < width + 20 && bullet.y > -20 && bullet.y < height + 20);
    enemies = enemies.filter(enemy => !enemy.hit && enemy.x > -50);
    obstacles = obstacles.filter(obstacle => !obstacle.hit && obstacle.x > -70);
    pickups = pickups.filter(pickup => !pickup.hit && pickup.x > -40);
    for (const particle of particles) {
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.life -= dt;
    }
    particles = particles.filter(particle => particle.life > 0);
    for (const star of stars) {
      star.x -= star.speed * dt;
      if (star.x < 0) star.x += width;
    }
    for (const object of scenery) {
      object.x -= (24 + sector % 5 * 4) * dt;
      if (object.x < -65) {
        object.x = width + Math.random() * 90;
        object.y = 58 + Math.random() * (height - 82);
        object.size = 0.7 + Math.random() * 0.7;
        object.variant = Math.random();
      }
    }
  }

  function damagePlayer() {
    lives--;
    player.invulnerable = 1.8;
    burst(player.x, player.y, 14);
    updateHud();
    tone(100, 0.2, 'sawtooth');
    if (lives <= 0) endGame();
  }

  function drawSprite(sprite, x, y, scale) {
    const spriteWidth = sprite[0].length * scale;
    const spriteHeight = sprite.length * scale;
    sprite.forEach((row, rowIndex) => {
      for (let col = 0; col < row.length; col++) {
        if (row[col] === '1') ctx.fillRect(Math.round(x - spriteWidth / 2 + col * scale), Math.round(y - spriteHeight / 2 + rowIndex * scale), scale, scale);
      }
    });
  }

  function drawObstacle(obstacle, theme) {
    ctx.save();
    ctx.translate(Math.round(obstacle.x), Math.round(obstacle.y));
    ctx.rotate(obstacle.phase * 0.35);
    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    const size = obstacle.size;
    ctx.moveTo(-size * 0.55, -size * 0.22);
    ctx.lineTo(-size * 0.28, -size * 0.68);
    ctx.lineTo(size * 0.28, -size * (0.55 + obstacle.variant * 0.12));
    ctx.lineTo(size * 0.68, -size * 0.12);
    ctx.lineTo(size * 0.48, size * 0.58);
    ctx.lineTo(-size * 0.12, size * 0.72);
    ctx.lineTo(-size * 0.62, size * 0.28);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#334e30';
    ctx.fillRect(-size * 0.18, -size * 0.18, size * 0.18, size * 0.18);
    ctx.restore();
  }

  function drawSceneryObject(object, theme) {
    const { x, y, size, variant } = object;
    ctx.save();
    ctx.globalAlpha = 0.58;
    ctx.translate(Math.round(x), Math.round(y));
    ctx.scale(size, size);
    ctx.fillStyle = theme.accent;
    ctx.strokeStyle = theme.accent;
    if (theme.terrain === 'tree') {
      ctx.fillRect(-3, -1, 6, 23);
      ctx.beginPath();
      ctx.moveTo(0, -31);
      ctx.lineTo(variant > 0.5 ? 19 : 15, 2);
      ctx.lineTo(variant > 0.5 ? -19 : -15, 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(-15, -9, 30, 5);
    } else if (theme.terrain === 'cactus') {
      ctx.fillRect(-4, -17, 8, 38);
      ctx.fillRect(-12, -9, 8, 5);
      ctx.fillRect(-12, -9, 5, 15);
      ctx.fillRect(4, -3, 9, 5);
      ctx.fillRect(8, -14, 5, 16);
    } else if (theme.terrain === 'crystal' || theme.terrain === 'ice') {
      ctx.beginPath();
      ctx.moveTo(-14, 17);
      ctx.lineTo(-8, -9 - variant * 12);
      ctx.lineTo(-2, 1);
      ctx.lineTo(4, -25 - variant * 9);
      ctx.lineTo(12, 17);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(-18, 15, 36, 4);
    } else if (theme.terrain === 'volcano') {
      ctx.beginPath();
      ctx.moveTo(-25, 18);
      ctx.lineTo(-13, -3);
      ctx.lineTo(-5, 4);
      ctx.lineTo(0, -18 - variant * 9);
      ctx.lineTo(8, 2);
      ctx.lineTo(18, -8);
      ctx.lineTo(27, 18);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#d66c45';
      ctx.fillRect(-3, -19 - variant * 9, 7, 4);
    } else {
      ctx.beginPath();
      ctx.moveTo(-23, 16);
      ctx.lineTo(-18, -2);
      ctx.lineTo(-5, -12 - variant * 10);
      ctx.lineTo(5, -8);
      ctx.lineTo(18, -15);
      ctx.lineTo(26, 16);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function draw() {
    const theme = currentLevel();
    ctx.fillStyle = theme.sky;
    ctx.fillRect(0, 0, width, height);
    for (const object of scenery) drawSceneryObject(object, theme);
    ctx.fillStyle = theme.star;
    for (const star of stars) {
      ctx.fillRect(Math.round(star.x), Math.round(star.y), star.size, star.size);
      if (star.size > 2) {
        ctx.fillRect(Math.round(star.x - 3), Math.round(star.y + 1), 9, 1);
        ctx.fillRect(Math.round(star.x + 1), Math.round(star.y - 3), 1, 9);
      }
    }
    ctx.fillStyle = '#334e30';
    if (player && (player.invulnerable <= 0 || Math.floor(player.invulnerable * 10) % 2 === 0)) {
      drawSprite(sprites.ship, player.x, player.y, 5 * player.bodyScale);
      if (state === 'playing') {
        ctx.fillStyle = '#647e51';
        const flameLength = 7 + (Math.floor(performance.now() / 80) % 4);
        ctx.fillRect(player.x - 25 * player.bodyScale - flameLength, player.y - 3 * player.bodyScale, 10, 6 * player.bodyScale);
      }
    }
    for (const pickup of pickups) {
      ctx.save();
      ctx.translate(Math.round(pickup.x), Math.round(pickup.y));
      ctx.fillStyle = pickup.type === 'gun' ? '#d8f56a' : '#d66c45';
      ctx.fillRect(-16, -9, 32, 18);
      ctx.fillStyle = '#334e30';
      ctx.fillRect(-13, -6, 26, 12);
      ctx.fillStyle = pickup.type === 'gun' ? '#d8f56a' : '#d66c45';
      ctx.fillRect(-9, -4, 18, 8);
      ctx.fillStyle = '#334e30';
      ctx.font = 'bold 7px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pickup.type === 'gun' ? 'GUN' : 'BODY', 0, 1);
      ctx.restore();
    }
    ctx.fillStyle = '#334e30';
    for (const enemy of enemies) drawSprite(enemy.scout ? sprites.scout : sprites.enemy, enemy.x, enemy.y, 4);
    for (const obstacle of obstacles) drawObstacle(obstacle, theme);
    if (boss) {
      ctx.fillStyle = boss.color;
      drawSprite(boss.sprite, boss.x, boss.y, 8);
      ctx.fillStyle = '#334e30';
      ctx.fillRect(boss.x - 52, boss.y - 55, 104, 7);
      ctx.fillStyle = '#d66c45';
      ctx.fillRect(boss.x - 50, boss.y - 53, 100 * boss.hp / boss.maxHp, 3);
    }
    for (const bullet of bullets) ctx.fillRect(Math.round(bullet.x), Math.round(bullet.y - 2), 14, 4);
    for (const bullet of enemyBullets) ctx.fillRect(Math.round(bullet.x - 4), Math.round(bullet.y - 4), 8, 8);
    for (const particle of particles) ctx.fillRect(Math.round(particle.x), Math.round(particle.y), 4, 4);
    if (levelBannerTimer > 0) {
      ctx.fillStyle = '#283c25';
      ctx.fillRect(width / 2 - 190, 92, 380, 44);
      ctx.fillStyle = '#e9ead7';
      ctx.font = 'bold 16px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(levelBannerTitle, width / 2, 120);
    }
  }

  function frame(time) {
    const dt = lastTime ? Math.min((time - lastTime) / 1000, 0.05) : 0;
    lastTime = time;
    if (state === 'playing') update(dt);
    draw();
    requestAnimationFrame(frame);
  }

  stars = Array.from({ length: 44 }, () => ({
    x: Math.random() * width,
    y: Math.random() * height,
    size: Math.random() < 0.18 ? 3 : 2,
    speed: 15 + Math.random() * 35,
  }));
  reset();
  playButton.addEventListener('click', start);
  pauseButton.addEventListener('click', togglePause);
  soundButton.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    soundButton.classList.toggle('sound-on', soundEnabled);
    const label = soundEnabled ? 'Turn sound and music off' : 'Turn sound and music on';
    soundButton.setAttribute('aria-label', label);
    soundButton.title = label;
    if (soundEnabled) {
      tone(520, 0.1);
      startMusic();
    } else {
      stopMusic();
    }
  });
  window.addEventListener('keydown', event => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    if (event.repeat && (event.code === 'Enter' || event.code === 'KeyP')) return;
    if (event.code === 'Enter' && state !== 'playing') {
      event.preventDefault();
      start();
    } else if (event.code === 'KeyP') {
      togglePause();
    } else if (state === 'playing') {
      keys.add(event.code);
    }
  });
  window.addEventListener('keyup', event => keys.delete(event.code));
  window.addEventListener('blur', () => {
    keys.clear();
    if (state === 'playing') togglePause();
  });
  document.querySelectorAll('[data-key]').forEach(button => {
    const key = button.dataset.key;
    button.addEventListener('pointerdown', event => {
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      if (state === 'playing') keys.add(key);
    });
    for (const eventName of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(eventName, () => keys.delete(key));
    }
  });
  requestAnimationFrame(frame);
})();
