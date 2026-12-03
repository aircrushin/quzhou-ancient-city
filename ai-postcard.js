(() => {
  'use strict';
  const tideline = window.Tideline;
  if (!tideline) return;

  const POSTCARD_WIDTH = 1600;
  const POSTCARD_HEIGHT = 1040;

  const POSTCARD_STYLES = {
    'song-xuan': {
      id: 'song-xuan',
      name: '宋韵宣纸',
      subtitle: '宣纸墨韵 · 篆印留白',
      bgTop: '#f6efe0',
      bgBottom: '#eadcc3',
      frameOuter: 'rgba(108, 86, 56, 0.42)',
      frameInner: 'rgba(138, 112, 74, 0.24)',
      photoMat: '#fcf8ef',
      photoBorder: 'rgba(92, 74, 48, 0.36)',
      inkPrimary: '#1f2622',
      inkSecondary: '#47524b',
      inkMuted: '#6d6658',
      accent: '#8f6938',
      accentSoft: 'rgba(143, 105, 56, 0.14)',
      sealFill: '#b83524',
      sealInk: '#fbf5e8',
      cardBg: 'rgba(255, 250, 240, 0.78)',
      cardBorder: 'rgba(138, 112, 74, 0.28)',
      barTrack: 'rgba(112, 92, 62, 0.16)',
      barFillA: '#357a67',
      barFillB: '#b47c37',
      divider: 'rgba(108, 86, 56, 0.24)',
      isDark: false
    },
    'shuiting-gold': {
      id: 'shuiting-gold',
      name: '水亭夜金',
      subtitle: '玄漆描金 · 夜灯映水',
      bgTop: '#0d181d',
      bgBottom: '#16252c',
      frameOuter: 'rgba(222, 184, 108, 0.56)',
      frameInner: 'rgba(116, 230, 195, 0.24)',
      photoMat: '#091115',
      photoBorder: 'rgba(222, 184, 108, 0.48)',
      inkPrimary: '#fbf3de',
      inkSecondary: '#d8dfda',
      inkMuted: '#99b8ae',
      accent: '#e6c173',
      accentSoft: 'rgba(230, 193, 115, 0.16)',
      sealFill: '#c73c2a',
      sealInk: '#fff4df',
      cardBg: 'rgba(10, 22, 27, 0.74)',
      cardBorder: 'rgba(222, 184, 108, 0.34)',
      barTrack: 'rgba(255, 255, 255, 0.12)',
      barFillA: '#6ee6c1',
      barFillB: '#e8c373',
      divider: 'rgba(222, 184, 108, 0.28)',
      isDark: true
    },
    'celadon-film': {
      id: 'celadon-film',
      name: '青瓷胶片',
      subtitle: '龙泉青瓷 · 35mm 画幅',
      bgTop: '#eaf2ee',
      bgBottom: '#d8e6df',
      frameOuter: 'rgba(46, 104, 92, 0.42)',
      frameInner: 'rgba(46, 104, 92, 0.2)',
      photoMat: '#12201e',
      photoBorder: 'rgba(46, 104, 92, 0.4)',
      inkPrimary: '#162c28',
      inkSecondary: '#35534c',
      inkMuted: '#58756e',
      accent: '#287a6b',
      accentSoft: 'rgba(40, 122, 107, 0.13)',
      sealFill: '#b9412e',
      sealInk: '#f4faf7',
      cardBg: 'rgba(246, 252, 249, 0.78)',
      cardBorder: 'rgba(46, 104, 92, 0.26)',
      barTrack: 'rgba(34, 86, 76, 0.14)',
      barFillA: '#2a8f7b',
      barFillB: '#59b59e',
      divider: 'rgba(46, 104, 92, 0.22)',
      isDark: false
    }
  };

  function clampNumber(value, minVal, maxVal) {
    return Math.max(minVal, Math.min(maxVal, value));
  }

  function formatClock(hourValue) {
    const norm = ((Number(hourValue) || 0) % 24 + 24) % 24;
    const hours = Math.floor(norm);
    const mins = Math.floor((norm - hours) * 60);
    return String(hours).padStart(2, '0') + ':' + String(mins).padStart(2, '0');
  }

  function formatCoords(latLng) {
    const lat = Number(latLng?.lat ?? 28.96285);
    const lng = Number(latLng?.lng ?? 118.8668);
    return `${lat.toFixed(4)}°N, ${lng.toFixed(4)}°E`;
  }

  function analyzePixels(sourceCanvas, sceneMeta = {}) {
    const sampleW = 160;
    const sampleH = 90;
    const probe = document.createElement('canvas');
    probe.width = sampleW;
    probe.height = sampleH;
    const probeCtx = probe.getContext('2d', { willReadFrequently: true });
    probeCtx.drawImage(sourceCanvas, 0, 0, sampleW, sampleH);
    const imageData = probeCtx.getImageData(0, 0, sampleW, sampleH).data;

    const pixelCount = sampleW * sampleH;
    const lumaGrid = new Float32Array(pixelCount);
    const histogram = new Uint32Array(256);

    let lumaSum = 0;
    let redSum = 0;
    let blueSum = 0;
    let satSum = 0;
    let highlightClip = 0;
    let shadowClip = 0;

    for (let idx = 0; idx < pixelCount; idx++) {
      const offset = idx * 4;
      const red = imageData[offset];
      const green = imageData[offset + 1];
      const blue = imageData[offset + 2];
      const luma = 0.299 * red + 0.587 * green + 0.114 * blue;
      lumaGrid[idx] = luma;
      histogram[clampNumber(Math.round(luma), 0, 255)]++;
      lumaSum += luma;
      redSum += red;
      blueSum += blue;
      if (luma >= 246) highlightClip++;
      if (luma <= 10) shadowClip++;

      const maxChannel = Math.max(red, green, blue);
      const minChannel = Math.min(red, green, blue);
      if (maxChannel > 0) satSum += (maxChannel - minChannel) / maxChannel;
    }

    const meanLuma = lumaSum / pixelCount;
    let varianceSum = 0;
    for (let idx = 0; idx < pixelCount; idx++) {
      const diff = lumaGrid[idx] - meanLuma;
      varianceSum += diff * diff;
    }
    const contrastStd = Math.sqrt(varianceSum / pixelCount);

    let accum = 0;
    let pct05 = 0;
    let pct95 = 255;
    const lowTarget = pixelCount * 0.05;
    const highTarget = pixelCount * 0.95;
    for (let bin = 0; bin < 256; bin++) {
      accum += histogram[bin];
      if (accum >= lowTarget && pct05 === 0) pct05 = bin;
      if (accum >= highTarget) {
        pct95 = bin;
        break;
      }
    }
    const dynamicRange = Math.max(0, pct95 - pct05);

    const thirdPoints = [
      [sampleW / 3, sampleH / 3],
      [(sampleW * 2) / 3, sampleH / 3],
      [sampleW / 3, (sampleH * 2) / 3],
      [(sampleW * 2) / 3, (sampleH * 2) / 3]
    ];
    const powerRadiusSq = Math.pow(sampleW * 0.18, 2);

    let totalEdgeEnergy = 0;
    let thirdsEdgeEnergy = 0;
    let leftEnergy = 0;
    let rightEnergy = 0;
    let strongEdges = 0;

    for (let row = 1; row < sampleH - 1; row++) {
      for (let col = 1; col < sampleW - 1; col++) {
        const center = row * sampleW + col;
        const gradX =
          -lumaGrid[center - sampleW - 1] + lumaGrid[center - sampleW + 1]
          - 2 * lumaGrid[center - 1] + 2 * lumaGrid[center + 1]
          - lumaGrid[center + sampleW - 1] + lumaGrid[center + sampleW + 1];
        const gradY =
          -lumaGrid[center - sampleW - 1] - 2 * lumaGrid[center - sampleW] - lumaGrid[center - sampleW + 1]
          + lumaGrid[center + sampleW - 1] + 2 * lumaGrid[center + sampleW] + lumaGrid[center + sampleW + 1];
        const mag = Math.hypot(gradX, gradY) * 0.25;
        totalEdgeEnergy += mag;
        if (mag > 18) strongEdges++;
        if (col < sampleW / 2) leftEnergy += mag;
        else rightEnergy += mag;

        let nearThirds = false;
        for (let ptIdx = 0; ptIdx < thirdPoints.length; ptIdx++) {
          const deltaX = col - thirdPoints[ptIdx][0];
          const deltaY = row - thirdPoints[ptIdx][1];
          if (deltaX * deltaX + deltaY * deltaY <= powerRadiusSq) {
            nearThirds = true;
            break;
          }
        }
        if (nearThirds) thirdsEdgeEnergy += mag;
      }
    }

    const interiorPixels = (sampleW - 2) * (sampleH - 2);
    const edgeDensityPct = clampNumber(Math.round((strongEdges / interiorPixels) * 100), 1, 100);
    const thirdsRatioPct = totalEdgeEnergy > 1
      ? clampNumber(Math.round((thirdsEdgeEnergy / totalEdgeEnergy) * 100), 18, 92)
      : 48;
    const balanceRatio = totalEdgeEnergy > 1
      ? 1 - Math.abs(leftEnergy - rightEnergy) / totalEdgeEnergy
      : 0.85;

    const avgSaturationPct = clampNumber(Math.round((satSum / pixelCount) * 100), 0, 100);
    const warmthBalance = clampNumber(Math.round(((redSum - blueSum) / pixelCount) / 1.4), -100, 100);
    const highlightClipPct = Math.round((highlightClip / pixelCount) * 100);
    const shadowClipPct = Math.round((shadowClip / pixelCount) * 100);

    const hourVal = Number(sceneMeta.hour ?? 10.5);
    const isNight = hourVal >= 18.5 || hourVal < 5.8;
    const isDusk = hourVal >= 16.2 && hourVal < 18.5;
    const targetLuma = isNight ? 58 : isDusk ? 98 : 136;
    const exposureFit = Math.max(0, 1 - Math.abs(meanLuma - targetLuma) / 115);
    const contrastFit = clampNumber((contrastStd - 18) / 48, 0, 1);
    const rangeFit = clampNumber((dynamicRange - 65) / 145, 0, 1);
    const clipPenalty = Math.max(0, highlightClipPct - 6) * 0.25 + Math.max(0, shadowClipPct - 28) * 0.14;

    const thirdsFit = clampNumber((thirdsRatioPct - 28) / 38, 0, 1);
    const structureFit = clampNumber(1 - Math.abs(edgeDensityPct - 24) / 34, 0.25, 1);
    const framedBonus = sceneMeta.framedSpot ? 4 : 0;

    const compositionScore = clampNumber(
      Math.round(83 + thirdsFit * 7 + balanceRatio * 4 + structureFit * 3 + framedBonus),
      82, 99
    );
    const lightingScore = clampNumber(
      Math.round(82 + exposureFit * 6 + contrastFit * 5 + rangeFit * 4 + (isNight || isDusk ? 2 : 0) - clipPenalty),
      82, 99
    );

    const satFit = clampNumber(1 - Math.abs(avgSaturationPct - 36) / 44, 0.3, 1);
    const warmthAccent = isNight || isDusk
      ? clampNumber(Math.abs(warmthBalance) / 35, 0.2, 1)
      : clampNumber(1 - Math.abs(warmthBalance) / 70, 0.3, 1);
    const atmosphereBonus =
      (sceneMeta.weatherId === 'after-rain' || sceneMeta.weatherId === 'mist' ? 3 : 0)
      + (sceneMeta.lanternsActive > 0 ? 4 : 0)
      + (sceneMeta.vignetteKind ? 3 : 0);
    const moodScore = clampNumber(
      Math.round(84 + satFit * 6 + warmthAccent * 4 + atmosphereBonus),
      84, 99
    );
    const overallScore = Math.round((compositionScore + lightingScore + moodScore) / 3);

    return {
      meanLuma: Math.round(meanLuma),
      contrastStd: Math.round(contrastStd),
      dynamicRange: Math.round(dynamicRange),
      avgSaturationPct,
      warmthBalance,
      thirdsRatioPct,
      edgeDensityPct,
      balancePct: Math.round(balanceRatio * 100),
      highlightClipPct,
      shadowClipPct,
      compositionScore,
      lightingScore,
      moodScore,
      overallScore
    };
  }

  function wrapMixedText(ctx, rawText, maxWidth, maxLines) {
    const text = String(rawText || '').replace(/\r?\n/g, ' ').trim();
    if (!text) return [];
    const lines = [];
    let current = '';
    for (const char of text) {
      const candidate = current + char;
      if (ctx.measureText(candidate).width > maxWidth && current) {
        lines.push(current);
        current = char === ' ' ? '' : char;
        if (lines.length >= maxLines) break;
      } else {
        current = candidate;
      }
    }
    if (current && lines.length < maxLines) lines.push(current);
    if (lines.length === maxLines && text.length > lines.join('').length) {
      const lastLine = lines[maxLines - 1];
      lines[maxLines - 1] = lastLine.slice(0, Math.max(1, lastLine.length - 1)) + '…';
    }
    return lines;
  }

  function drawRoundedRect(ctx, left, top, width, height, radius) {
    const rad = Math.min(radius, width / 2, height / 2);
    ctx.beginPath();
    ctx.moveTo(left + rad, top);
    ctx.arcTo(left + width, top, left + width, top + height, rad);
    ctx.arcTo(left + width, top + height, left, top + height, rad);
    ctx.arcTo(left, top + height, left, top, rad);
    ctx.arcTo(left, top, left + width, top, rad);
    ctx.closePath();
  }

  function drawCoverImage(ctx, source, destX, destY, destW, destH) {
    const srcW = source.width || 1280;
    const srcH = source.height || 720;
    const srcAspect = srcW / Math.max(1, srcH);
    const destAspect = destW / Math.max(1, destH);
    let cropX = 0;
    let cropY = 0;
    let cropW = srcW;
    let cropH = srcH;
    if (srcAspect > destAspect) {
      cropW = srcH * destAspect;
      cropX = (srcW - cropW) * 0.5;
    } else {
      cropH = srcW / destAspect;
      cropY = (srcH - cropH) * 0.5;
    }
    ctx.drawImage(source, cropX, cropY, cropW, cropH, destX, destY, destW, destH);
  }

  function drawCarvedSeal(ctx, sealText, centerX, centerY, size, theme) {
    const chars = String(sealText || '南孔印记').replace(/\s+/g, '').slice(0, 4).padEnd(4, '印');
    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.rotate(-0.036);

    const half = size * 0.5;
    drawRoundedRect(ctx, -half, -half, size, size, 9);
    ctx.fillStyle = theme.sealFill;
    ctx.fill();

    ctx.strokeStyle = theme.sealInk;
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 2.4;
    drawRoundedRect(ctx, -half + 5.5, -half + 5.5, size - 11, size - 11, 5);
    ctx.stroke();

    ctx.globalAlpha = 0.96;
    ctx.fillStyle = theme.sealInk;
    ctx.font = '800 32px "STKaiti", "KaiTi", "Noto Serif SC", "Songti SC", "Microsoft YaHei UI", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const offset = size * 0.21;
    ctx.fillText(chars[0], -offset, -offset + 1);
    ctx.fillText(chars[1], offset, -offset + 1);
    ctx.fillText(chars[2], -offset, offset + 1);
    ctx.fillText(chars[3], offset, offset + 1);

    ctx.globalAlpha = 0.16;
    ctx.fillStyle = theme.bgTop;
    for (let dot = 0; dot < 18; dot++) {
      const seedA = Math.sin(dot * 19.7 + 1.3) * 10000;
      const seedB = Math.cos(dot * 31.1 + 4.7) * 10000;
      const speckX = ((seedA - Math.floor(seedA)) - 0.5) * (size - 8);
      const speckY = ((seedB - Math.floor(seedB)) - 0.5) * (size - 8);
      ctx.fillRect(speckX, speckY, 2.2, 1.8);
    }
    ctx.restore();
  }

  function drawThemeBackdrop(ctx, theme) {
    const grad = ctx.createLinearGradient(0, 0, POSTCARD_WIDTH, POSTCARD_HEIGHT);
    grad.addColorStop(0, theme.bgTop);
    grad.addColorStop(1, theme.bgBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, POSTCARD_WIDTH, POSTCARD_HEIGHT);

    if (theme.id === 'song-xuan') {
      ctx.save();
      ctx.strokeStyle = 'rgba(130, 104, 68, 0.065)';
      ctx.lineWidth = 1;
      for (let fiber = 0; fiber < 160; fiber++) {
        const seedX = Math.abs(Math.sin(fiber * 12.9898) * 43758.5453) % 1;
        const seedY = Math.abs(Math.sin(fiber * 78.233) * 24634.6345) % 1;
        const startX = seedX * POSTCARD_WIDTH;
        const startY = seedY * POSTCARD_HEIGHT;
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.lineTo(startX + 14 + (fiber % 18), startY + ((fiber % 5) - 2) * 2);
        ctx.stroke();
      }
      const washGrad = ctx.createRadialGradient(1420, 740, 20, 1420, 740, 290);
      washGrad.addColorStop(0, 'rgba(66, 98, 86, 0.09)');
      washGrad.addColorStop(1, 'rgba(66, 98, 86, 0)');
      ctx.fillStyle = washGrad;
      ctx.fillRect(1080, 460, 520, 420);
      ctx.restore();
    } else if (theme.id === 'shuiting-gold') {
      ctx.save();
      const halo = ctx.createRadialGradient(1330, 220, 30, 1330, 220, 440);
      halo.addColorStop(0, 'rgba(232, 188, 102, 0.14)');
      halo.addColorStop(0.55, 'rgba(90, 204, 176, 0.05)');
      halo.addColorStop(1, 'rgba(13, 24, 29, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(980, 0, 620, 860);

      ctx.strokeStyle = 'rgba(230, 193, 115, 0.58)';
      ctx.lineWidth = 2;
      const cornerLen = 28;
      const corners = [
        [24, 24, 1, 1],
        [POSTCARD_WIDTH - 24, 24, -1, 1],
        [24, POSTCARD_HEIGHT - 24, 1, -1],
        [POSTCARD_WIDTH - 24, POSTCARD_HEIGHT - 24, -1, -1]
      ];
      for (const [cx, cy, dirX, dirY] of corners) {
        ctx.beginPath();
        ctx.moveTo(cx, cy + dirY * cornerLen);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx + dirX * cornerLen, cy);
        ctx.stroke();
      }
      ctx.restore();
    } else if (theme.id === 'celadon-film') {
      ctx.save();
      ctx.fillStyle = 'rgba(34, 92, 82, 0.05)';
      for (let gridX = 48; gridX < POSTCARD_WIDTH; gridX += 64) {
        ctx.fillRect(gridX, 0, 1, POSTCARD_HEIGHT);
      }
      ctx.restore();
    }

    ctx.save();
    ctx.strokeStyle = theme.frameOuter;
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, POSTCARD_WIDTH - 48, POSTCARD_HEIGHT - 48);
    ctx.strokeStyle = theme.frameInner;
    ctx.lineWidth = 1;
    ctx.strokeRect(34, 34, POSTCARD_WIDTH - 68, POSTCARD_HEIGHT - 68);
    ctx.restore();
  }

  function renderPostcardCanvas(snapshotCanvas, postcardData, sceneMeta = {}, pixelMetrics = {}, styleId = 'song-xuan') {
    const theme = POSTCARD_STYLES[styleId] || POSTCARD_STYLES['song-xuan'];
    const output = document.createElement('canvas');
    output.width = POSTCARD_WIDTH;
    output.height = POSTCARD_HEIGHT;
    const ctx = output.getContext('2d');

    drawThemeBackdrop(ctx, theme);

    const photoX = 56;
    const photoY = 56;
    const photoW = 1024;
    const photoH = 766;

    ctx.save();
    ctx.shadowColor = theme.isDark ? 'rgba(0, 0, 0, 0.45)' : 'rgba(32, 24, 12, 0.16)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = theme.photoMat;
    ctx.fillRect(photoX - 6, photoY - 6, photoW + 12, photoH + 12);
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.rect(photoX, photoY, photoW, photoH);
    ctx.clip();
    drawCoverImage(ctx, snapshotCanvas, photoX, photoY, photoW, photoH);

    const bottomFade = ctx.createLinearGradient(0, photoY + photoH - 110, 0, photoY + photoH);
    bottomFade.addColorStop(0, 'rgba(6, 12, 16, 0)');
    bottomFade.addColorStop(1, 'rgba(6, 12, 16, 0.52)');
    ctx.fillStyle = bottomFade;
    ctx.fillRect(photoX, photoY + photoH - 110, photoW, 110);

    if (theme.id === 'celadon-film') {
      ctx.fillStyle = 'rgba(14, 28, 26, 0.64)';
      ctx.fillRect(photoX, photoY, photoW, 24);
      ctx.fillRect(photoX, photoY + photoH - 24, photoW, 24);
      ctx.fillStyle = 'rgba(232, 244, 238, 0.55)';
      for (let holeX = photoX + 20; holeX < photoX + photoW - 24; holeX += 46) {
        drawRoundedRect(ctx, holeX, photoY + 6, 18, 11, 3);
        ctx.fill();
        drawRoundedRect(ctx, holeX, photoY + photoH - 17, 18, 11, 3);
        ctx.fill();
      }
    }
    ctx.restore();

    ctx.strokeStyle = theme.photoBorder;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(photoX + 0.5, photoY + 0.5, photoW - 1, photoH - 1);

    const photoStampY = theme.id === 'celadon-film' ? photoY + photoH - 58 : photoY + photoH - 42;
    const timeStr = sceneMeta.timeText || formatClock(sceneMeta.hour);
    const weatherStr = sceneMeta.weatherName || '晴朗';
    const coordStr = formatCoords(sceneMeta.latLng);
    const overlayPillText = `QUZHOU 3D · ${coordStr} · ${timeStr} ${weatherStr}`;
    ctx.save();
    ctx.font = '600 14px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    const pillW = ctx.measureText(overlayPillText).width + 24;
    drawRoundedRect(ctx, photoX + 16, photoStampY, pillW, 28, 5);
    ctx.fillStyle = 'rgba(10, 20, 24, 0.68)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 232, 204, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#eef8f3';
    ctx.textBaseline = 'middle';
    ctx.fillText(overlayPillText, photoX + 28, photoStampY + 14.5);

    if (theme.id === 'celadon-film') {
      const filmTag = 'QZ-CELADON 400 · FRAME 01A';
      const filmW = ctx.measureText(filmTag).width + 20;
      drawRoundedRect(ctx, photoX + photoW - filmW - 14, photoY + 30, filmW, 24, 4);
      ctx.fillStyle = 'rgba(12, 28, 25, 0.64)';
      ctx.fill();
      ctx.fillStyle = '#d6f5ea';
      ctx.textAlign = 'right';
      ctx.fillText(filmTag, photoX + photoW - 24, photoY + 42.5);
    } else if (sceneMeta.framedSpot?.name) {
      const spotTag = `✓ 取景锁定 · ${sceneMeta.framedSpot.name}`;
      ctx.font = '700 14px "Microsoft YaHei UI", sans-serif';
      const spotW = ctx.measureText(spotTag).width + 24;
      drawRoundedRect(ctx, photoX + photoW - spotW - 16, photoY + 16, spotW, 28, 5);
      ctx.fillStyle = 'rgba(14, 34, 32, 0.78)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(116, 230, 195, 0.55)';
      ctx.stroke();
      ctx.fillStyle = '#9cf8da';
      ctx.textAlign = 'left';
      ctx.fillText(spotTag, photoX + photoW - spotW - 4, photoY + 30.5);
    }
    ctx.restore();

    const panelX = 1118;
    const panelW = 426;

    ctx.save();
    ctx.fillStyle = theme.accent;
    ctx.font = '700 15px "Microsoft YaHei UI", "Noto Serif SC", serif';
    ctx.textBaseline = 'top';
    ctx.fillText('南孔圣地 · 衢州有礼', panelX, 62);
    ctx.fillStyle = theme.inkMuted;
    ctx.font = '600 13px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(theme.name + ' · ' + styleId.toUpperCase(), panelX + panelW, 64);
    ctx.textAlign = 'left';

    ctx.strokeStyle = theme.divider;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(panelX, 92);
    ctx.lineTo(panelX + panelW, 92);
    ctx.stroke();

    const rawTitle = String(postcardData?.title || '衢州古城诗画');
    const titleSize = rawTitle.length > 9 ? 32 : 38;
    ctx.fillStyle = theme.inkPrimary;
    ctx.font = `700 ${titleSize}px "Noto Serif SC", "Songti SC", "STSong", "Microsoft YaHei UI", serif`;
    const titleLines = wrapMixedText(ctx, rawTitle, panelW, 2);
    let cursorY = 118;
    for (const line of titleLines) {
      ctx.fillText(line, panelX, cursorY);
      cursorY += titleSize + 12;
    }

    ctx.fillStyle = theme.accent;
    ctx.fillRect(panelX, cursorY + 4, 64, 3.5);
    cursorY += 32;

    const rawPoem = Array.isArray(postcardData?.poem) && postcardData.poem.length
      ? postcardData.poem
      : ['青砖重檐枕衢江，雨后千灯入画廊。', '南孔古城多雅意，三街七巷韵悠长。'];
    ctx.font = '600 22px "Noto Serif SC", "Songti SC", "STSong", "Microsoft YaHei UI", serif';
    const poemWrapped = [];
    for (const verse of rawPoem.slice(0, 4)) {
      const pieces = wrapMixedText(ctx, verse, panelW - 26, 2);
      for (const piece of pieces) poemWrapped.push(piece);
    }
    const poemStartY = cursorY;
    const poemLineH = 38;
    ctx.fillStyle = theme.inkPrimary;
    for (const verseLine of poemWrapped.slice(0, 5)) {
      ctx.fillText(verseLine, panelX + 20, cursorY);
      cursorY += poemLineH;
    }
    ctx.fillStyle = theme.accent;
    ctx.globalAlpha = 0.7;
    ctx.fillRect(panelX, poemStartY + 4, 3.5, Math.max(40, cursorY - poemStartY - 14));
    ctx.globalAlpha = 1;

    cursorY += 20;
    ctx.fillStyle = theme.inkSecondary;
    ctx.font = '500 17px "Microsoft YaHei UI", "PingFang SC", sans-serif';
    const captionLines = wrapMixedText(ctx, postcardData?.caption || '', panelW, 4);
    for (const capLine of captionLines) {
      ctx.fillText(capLine, panelX, cursorY);
      cursorY += 29;
    }

    const metaBlockTop = 678;
    ctx.strokeStyle = theme.divider;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(panelX, metaBlockTop - 16);
    ctx.lineTo(panelX + panelW, metaBlockTop - 16);
    ctx.stroke();

    const placeName = sceneMeta.landmarkName || sceneMeta.district || '衢州古城';
    const districtSub = sceneMeta.district && sceneMeta.district !== placeName ? ` · ${sceneMeta.district}` : '';
    ctx.fillStyle = theme.inkPrimary;
    ctx.font = '700 20px "Microsoft YaHei UI", "Noto Serif SC", serif';
    const placeLines = wrapMixedText(ctx, placeName + districtSub, 304, 2);
    let metaCursorY = metaBlockTop;
    for (const placeLine of placeLines) {
      ctx.fillText(placeLine, panelX, metaCursorY);
      metaCursorY += 27;
    }

    ctx.fillStyle = theme.inkMuted;
    ctx.font = '600 14px "Microsoft YaHei UI", sans-serif';
    ctx.fillText(`${timeStr} · ${weatherStr} · 滤镜 ${sceneMeta.filterName || '原色'}`, panelX, metaCursorY + 6);
    ctx.font = '600 14px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(coordStr, panelX, metaCursorY + 30);
    ctx.fillStyle = theme.accent;
    ctx.font = '600 13px "Microsoft YaHei UI", sans-serif';
    ctx.fillText('实时 3D 实景定格 · AI 识景题诗篆印', panelX, metaCursorY + 56);

    drawCarvedSeal(ctx, postcardData?.seal || '南孔印记', panelX + panelW - 54, metaBlockTop + 54, 96, theme);
    ctx.restore();

    const footerTop = 846;
    ctx.save();
    ctx.strokeStyle = theme.divider;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(56, footerTop);
    ctx.lineTo(POSTCARD_WIDTH - 56, footerTop);
    ctx.stroke();

    const engineLabel = postcardData?.engine === 'multimodal-llm'
      ? `多模态视觉大模型 · ${postcardData.model || 'Vision LLM'}`
      : postcardData?.engine === 'llm-poetic'
        ? `云端诗词模型 · ${postcardData.model || 'LLM'}`
        : '南孔诗画视觉引擎 · Quzhou-Vision-Poet-v1';

    const badgeText = sceneMeta.landmarkBadge || '衢州古城';
    ctx.font = '700 14px "Microsoft YaHei UI", sans-serif';
    const badgeW = ctx.measureText(badgeText).width + 22;
    drawRoundedRect(ctx, 56, footerTop + 18, badgeW, 26, 4);
    ctx.fillStyle = theme.accentSoft;
    ctx.fill();
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = theme.accent;
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, 67, footerTop + 31.5);

    ctx.fillStyle = theme.inkPrimary;
    ctx.font = '700 16px "Microsoft YaHei UI", sans-serif';
    ctx.fillText('AI 美学评图', 56 + badgeW + 14, footerTop + 31.5);

    ctx.fillStyle = theme.inkMuted;
    ctx.font = '600 13px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(engineLabel, 56 + badgeW + 114, footerTop + 31.5);

    ctx.fillStyle = theme.inkSecondary;
    ctx.font = '500 16px "Microsoft YaHei UI", sans-serif';
    ctx.textBaseline = 'top';
    const critiqueLines = wrapMixedText(ctx, postcardData?.critique || '画面构图稳健，光影层次自然丰富。', 1018, 2);
    let critiqueY = footerTop + 56;
    for (const critLine of critiqueLines) {
      ctx.fillText(critLine, 56, critiqueY);
      critiqueY += 25;
    }

    const warmthSign = (pixelMetrics.warmthBalance ?? 0) >= 0 ? '+' : '';
    const telemetryLine =
      `像素测光遥测  Luma ${pixelMetrics.meanLuma ?? 96}  ·  对比度 ${pixelMetrics.contrastStd ?? 48}` +
      `  ·  动态范围 ${pixelMetrics.dynamicRange ?? 160}  ·  三分构图 ${pixelMetrics.thirdsRatioPct ?? 56}%` +
      `  ·  饱和度 ${pixelMetrics.avgSaturationPct ?? 36}%  ·  冷暖色温 ${warmthSign}${pixelMetrics.warmthBalance ?? 0}`;
    ctx.fillStyle = theme.inkMuted;
    ctx.font = '600 13px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(telemetryLine, 56, footerTop + 118);

    const scoreBoxX = 1118;
    const scoreBoxY = footerTop + 16;
    const scoreBoxW = 426;
    const scoreBoxH = 112;
    drawRoundedRect(ctx, scoreBoxX, scoreBoxY, scoreBoxW, scoreBoxH, 8);
    ctx.fillStyle = theme.cardBg;
    ctx.fill();
    ctx.strokeStyle = theme.cardBorder;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    const scores = postcardData?.scores || {
      composition: pixelMetrics.compositionScore || 92,
      lighting: pixelMetrics.lightingScore || 94,
      mood: pixelMetrics.moodScore || 95,
      overall: pixelMetrics.overallScore || 94
    };

    ctx.fillStyle = theme.accent;
    ctx.font = '800 48px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(scores.overall), scoreBoxX + 68, scoreBoxY + 48);
    ctx.fillStyle = theme.inkMuted;
    ctx.font = '700 13px "Microsoft YaHei UI", sans-serif';
    ctx.fillText('综合美学分', scoreBoxX + 68, scoreBoxY + 88);
    ctx.textAlign = 'left';

    const subBars = [
      { label: '构图', val: scores.composition },
      { label: '光影', val: scores.lighting },
      { label: '意境', val: scores.mood }
    ];
    const barStartX = scoreBoxX + 138;
    const barTrackW = 196;
    for (let barIdx = 0; barIdx < subBars.length; barIdx++) {
      const item = subBars[barIdx];
      const rowY = scoreBoxY + 25 + barIdx * 30;
      ctx.fillStyle = theme.inkSecondary;
      ctx.font = '600 14px "Microsoft YaHei UI", sans-serif';
      ctx.fillText(item.label, barStartX, rowY);

      drawRoundedRect(ctx, barStartX + 42, rowY - 5, barTrackW, 10, 5);
      ctx.fillStyle = theme.barTrack;
      ctx.fill();

      const fillGrad = ctx.createLinearGradient(barStartX + 42, 0, barStartX + 42 + barTrackW, 0);
      fillGrad.addColorStop(0, theme.barFillA);
      fillGrad.addColorStop(1, theme.barFillB);
      const fillW = Math.max(12, Math.round((clampNumber(item.val, 0, 100) / 100) * barTrackW));
      drawRoundedRect(ctx, barStartX + 42, rowY - 5, fillW, 10, 5);
      ctx.fillStyle = fillGrad;
      ctx.fill();

      ctx.fillStyle = theme.inkPrimary;
      ctx.font = '700 14px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(String(item.val), scoreBoxX + scoreBoxW - 16, rowY);
      ctx.textAlign = 'left';
    }

    ctx.fillStyle = theme.inkMuted;
    ctx.font = '600 12px "Microsoft YaHei UI", sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText('南孔灵枢 · 2026 衢州古城 3D 空间 AI 文创工坊', POSTCARD_WIDTH - 56, scoreBoxY + scoreBoxH + 10);
    ctx.restore();

    return {
      canvas: output,
      dataUrl: output.toDataURL('image/png'),
      width: POSTCARD_WIDTH,
      height: POSTCARD_HEIGHT,
      styleId: theme.id,
      styleName: theme.name
    };
  }

  function createPostcardStudio(options = {}) {
    const dom = {
      panel: document.getElementById('postcard-panel'),
      scrim: document.getElementById('postcard-scrim'),
      closeBtn: document.getElementById('postcard-close-btn'),
      enginePill: document.getElementById('postcard-engine-pill'),
      dimPill: document.getElementById('postcard-dim-pill'),
      previewImg: document.getElementById('postcard-preview-img'),
      loadingBox: document.getElementById('postcard-loading'),
      styleTabs: [...document.querySelectorAll('[data-postcard-style]')],
      gallery: document.getElementById('postcard-gallery'),
      scoreOverall: document.getElementById('postcard-score-overall'),
      scoreCompVal: document.getElementById('postcard-score-comp-val'),
      scoreCompBar: document.getElementById('postcard-score-comp-bar'),
      scoreLightVal: document.getElementById('postcard-score-light-val'),
      scoreLightBar: document.getElementById('postcard-score-light-bar'),
      scoreMoodVal: document.getElementById('postcard-score-mood-val'),
      scoreMoodBar: document.getElementById('postcard-score-mood-bar'),
      critique: document.getElementById('postcard-critique'),
      telemetry: document.getElementById('postcard-telemetry'),
      locationMeta: document.getElementById('postcard-location-meta'),
      poemTitle: document.getElementById('postcard-poem-title'),
      poemLines: document.getElementById('postcard-poem-lines'),
      sealBadge: document.getElementById('postcard-seal-badge'),
      caption: document.getElementById('postcard-caption'),
      downloadBtn: document.getElementById('postcard-download-btn'),
      regenBtn: document.getElementById('postcard-regen-btn'),
      recaptureBtn: document.getElementById('postcard-recapture-btn'),
      evalBtn: document.getElementById('postcard-eval-btn')
    };

    const gallery = [];
    let activeRecord = null;
    let studioBusy = false;

    function isOpen() {
      return Boolean(dom.panel && !dom.panel.hidden);
    }

    function setStudioBusy(flag, labelText) {
      studioBusy = flag;
      if (dom.loadingBox) {
        dom.loadingBox.hidden = !flag;
        const span = dom.loadingBox.querySelector('span');
        if (span && labelText) span.textContent = labelText;
      }
      if (dom.regenBtn) dom.regenBtn.disabled = flag;
      if (dom.recaptureBtn) dom.recaptureBtn.disabled = flag;
      if (dom.downloadBtn) dom.downloadBtn.disabled = flag || !activeRecord?.rendered?.dataUrl;
    }

    function syncStyleButtons(styleId) {
      for (const btn of dom.styleTabs) {
        btn.setAttribute('aria-pressed', String(btn.dataset.postcardStyle === styleId));
      }
    }

    function renderGalleryStrip() {
      if (!dom.gallery) return;
      dom.gallery.innerHTML = '';
      if (gallery.length <= 1) {
        dom.gallery.hidden = true;
        return;
      }
      dom.gallery.hidden = false;
      for (const entry of gallery) {
        const thumbBtn = document.createElement('button');
        thumbBtn.type = 'button';
        thumbBtn.className = 'postcard-thumb' + (activeRecord && entry.id === activeRecord.id ? ' is-active' : '');
        const img = document.createElement('img');
        img.src = entry.rendered.dataUrl;
        img.alt = entry.postcard.title;
        const tag = document.createElement('span');
        tag.textContent = `${entry.postcard.title.slice(0, 6)} · ${entry.postcard.scores.overall}`;
        thumbBtn.append(img, tag);
        thumbBtn.addEventListener('click', () => {
          activeRecord = entry;
          renderActiveRecord();
        });
        dom.gallery.appendChild(thumbBtn);
      }
    }

    function renderActiveRecord() {
      if (!activeRecord) return;
      const { postcard, sceneMeta, pixelMetrics, rendered, engine, model, latencyMs, styleId } = activeRecord;
      syncStyleButtons(styleId);

      if (dom.previewImg && rendered?.dataUrl) {
        dom.previewImg.src = rendered.dataUrl;
        dom.previewImg.alt = `${postcard.title} - 衢州古城 AI 题诗明信片`;
      }
      if (dom.dimPill) {
        dom.dimPill.textContent = `${rendered?.width || POSTCARD_WIDTH}×${rendered?.height || POSTCARD_HEIGHT} PNG`;
      }
      if (dom.enginePill) {
        const isLiveVision = engine === 'multimodal-llm';
        dom.enginePill.classList.toggle('is-live', isLiveVision);
        dom.enginePill.textContent = isLiveVision
          ? `多模态视觉 · ${model} · ${latencyMs}ms`
          : engine === 'llm-poetic'
            ? `云端诗词 · ${model} · ${latencyMs}ms`
            : `诗画视觉引擎 · ${model || 'Quzhou-Vision-Poet-v1'} · ${latencyMs}ms`;
      }

      const scores = postcard.scores || { composition: 92, lighting: 94, mood: 95, overall: 94 };
      if (dom.scoreOverall) dom.scoreOverall.textContent = String(scores.overall);
      if (dom.scoreCompVal) dom.scoreCompVal.textContent = String(scores.composition);
      if (dom.scoreCompBar) dom.scoreCompBar.style.width = `${scores.composition}%`;
      if (dom.scoreLightVal) dom.scoreLightVal.textContent = String(scores.lighting);
      if (dom.scoreLightBar) dom.scoreLightBar.style.width = `${scores.lighting}%`;
      if (dom.scoreMoodVal) dom.scoreMoodVal.textContent = String(scores.mood);
      if (dom.scoreMoodBar) dom.scoreMoodBar.style.width = `${scores.mood}%`;
      if (dom.critique) dom.critique.textContent = postcard.critique || '';

      if (dom.telemetry) {
        const warmPrefix = (pixelMetrics.warmthBalance ?? 0) >= 0 ? '+' : '';
        const items = [
          ['亮度均值', `Luma ${pixelMetrics.meanLuma}`],
          ['动态对比', `σ ${pixelMetrics.contrastStd} / Δ${pixelMetrics.dynamicRange}`],
          ['三分构图', `${pixelMetrics.thirdsRatioPct}% 焦点`],
          ['色彩色温', `饱和 ${pixelMetrics.avgSaturationPct}% · ${warmPrefix}${pixelMetrics.warmthBalance}`]
        ];
        dom.telemetry.innerHTML = '';
        for (const [label, val] of items) {
          const cell = document.createElement('div');
          cell.className = 'postcard-tele-item';
          const keyEl = document.createElement('span');
          keyEl.textContent = label;
          const valEl = document.createElement('strong');
          valEl.className = 'mono';
          valEl.textContent = val;
          cell.append(keyEl, valEl);
          dom.telemetry.appendChild(cell);
        }
      }

      if (dom.locationMeta) {
        const spotLabel = sceneMeta.framedSpot?.name ? `✓ 命中取景位「${sceneMeta.framedSpot.name}」` : `${sceneMeta.landmarkName || '衢州古城'} · ${sceneMeta.district || ''}`;
        dom.locationMeta.textContent = `${spotLabel} · ${formatCoords(sceneMeta.latLng)} · ${sceneMeta.timeText || formatClock(sceneMeta.hour)} ${sceneMeta.weatherName || ''}`;
      }

      if (dom.poemTitle) dom.poemTitle.textContent = postcard.title;
      if (dom.poemLines) {
        dom.poemLines.textContent = (postcard.poem || []).join('\n');
      }
      if (dom.sealBadge) dom.sealBadge.textContent = postcard.seal || '南孔印记';
      if (dom.caption) dom.caption.textContent = postcard.caption || '';
      if (dom.downloadBtn) dom.downloadBtn.disabled = studioBusy || !rendered?.dataUrl;
      renderGalleryStrip();
    }

    function open() {
      if (!dom.panel) return;
      dom.panel.hidden = false;
      options.onOpen?.();
    }

    function close() {
      if (!dom.panel || dom.panel.hidden) return;
      dom.panel.hidden = true;
      options.onClose?.();
    }

    function openLoading(labelText = '正在定格 3D 实景并执行多模态美学测光与 AI 题诗…') {
      open();
      setStudioBusy(true, labelText);
    }

    function switchStyle(nextStyleId) {
      if (!activeRecord || !POSTCARD_STYLES[nextStyleId]) return null;
      activeRecord.styleId = nextStyleId;
      activeRecord.rendered = renderPostcardCanvas(
        activeRecord.snapshotCanvas,
        { ...activeRecord.postcard, engine: activeRecord.engine, model: activeRecord.model },
        activeRecord.sceneMeta,
        activeRecord.pixelMetrics,
        nextStyleId
      );
      renderActiveRecord();
      options.onStyleChanged?.(activeRecord);
      return activeRecord;
    }

    function presentRecord(record, presentOpts = {}) {
      const existingIdx = gallery.findIndex(item => item.id === record.id);
      if (existingIdx >= 0) gallery[existingIdx] = record;
      else {
        gallery.unshift(record);
        if (gallery.length > 8) gallery.length = 8;
      }
      activeRecord = record;
      setStudioBusy(false);
      renderActiveRecord();
      if (presentOpts.open !== false) open();
      return record;
    }

    function downloadActive() {
      if (!activeRecord?.rendered?.dataUrl) return false;
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const anchor = document.createElement('a');
      anchor.href = activeRecord.rendered.dataUrl;
      anchor.download = `quzhou-ai-postcard-${activeRecord.sceneMeta.landmarkId || 'city'}-${activeRecord.styleId}-${stamp}.png`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      return true;
    }

    dom.scrim?.addEventListener('click', close);
    dom.closeBtn?.addEventListener('click', close);
    for (const styleBtn of dom.styleTabs) {
      styleBtn.addEventListener('click', () => {
        if (!studioBusy) switchStyle(styleBtn.dataset.postcardStyle);
      });
    }
    dom.downloadBtn?.addEventListener('click', downloadActive);
    dom.regenBtn?.addEventListener('click', async () => {
      if (!activeRecord || studioBusy || !options.onRegenerate) return;
      setStudioBusy(true, '正在换体裁重新题诗与篆印…');
      try {
        await options.onRegenerate(activeRecord);
      } finally {
        setStudioBusy(false);
      }
    });
    dom.recaptureBtn?.addEventListener('click', async () => {
      if (studioBusy || !options.onRecapture) return;
      setStudioBusy(true, '正在重新截取当前 3D 实景画面…');
      try {
        await options.onRecapture(activeRecord?.styleId || '');
      } finally {
        setStudioBusy(false);
      }
    });
    dom.evalBtn?.addEventListener('click', () => {
      close();
      options.onOpenEval?.();
    });

    return {
      open,
      close,
      isOpen,
      openLoading,
      setStudioBusy,
      presentRecord,
      switchStyle,
      downloadActive,
      getActiveRecord: () => activeRecord,
      getGallery: () => [...gallery]
    };
  }

  tideline.aiPostcard = {
    POSTCARD_WIDTH,
    POSTCARD_HEIGHT,
    POSTCARD_STYLES,
    analyzePixels,
    renderPostcardCanvas,
    createPostcardStudio
  };
})();
