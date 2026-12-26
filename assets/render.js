/* Jessie Page Builder — mesin render Canvas
 * Koordinat referensi halaman: 2500 x 3125 px (rasio 4:5).
 * Semua posisi diskalakan relatif terhadap ukuran template.
 */
(function (global) {
  'use strict';

  const REF_W = 2500;
  const REF_H = 3125;
  const MIN_ZOOM = 1;
  const MAX_ZOOM = 2.5;
  // Kalibrasi area foto dalam koordinat referensi 2500 x 3125.
  // Diukur dari tepi dalam garis bingkai template (1790 x 2240): x=202, y=377, w=1386, h=719.
  const DEFAULT_PHOTO_FRAME = Object.freeze({ x: 282.12, y: 525.95, w: 1935.75, h: 1003.07 });
  // Area foto mode Full Photo: 4:5, terpusat, tetap. Batas bawah di atas footer template.
  const FULL_PHOTO_FRAME = Object.freeze({ x: 250, y: 203, w: 2000, h: 2500 });
  // Kartu narasi bawah: koordinat referensi 2500 x 3125, di atas footer (footer mulai ~2780).
  const BOTTOM_NARRATION = Object.freeze({
    cardWidth: 1300,
    areaX: 162,
    areaWidth: 2176,
    bottom: 2705,
    topLimit: 150,
    paddingX: 26,
    paddingY: 20,
    radius: 12,
    lineHeight: 1.38,
    colors: Object.freeze({ black: '#17120D', burgundy: '#5A1220' })
  });
  const BOTTOM_NARRATION_FONTS = Object.freeze(['EB Garamond', 'Playfair Display', 'Lora', 'Crimson Pro', 'Cormorant Garamond']);
  const FALLBACK_FONT = 'Georgia, "Times New Roman", serif';

  const FONTS = [
    { name: 'Playfair Display', weights: [500, 600, 700], italic: [500, 600] },
    { name: 'EB Garamond', weights: [400, 600, 700], italic: [400, 600] },
    { name: 'Lora', weights: [400, 600, 700], italic: [400, 600] },
    { name: 'Merriweather', weights: [400, 700], italic: [400] },
    { name: 'Crimson Pro', weights: [400, 600, 700], italic: [400, 600] },
    { name: 'Libre Baskerville', weights: [400, 700], italic: [400] },
    { name: 'Cormorant Garamond', weights: [500, 600, 700], italic: [500, 600] },
    { name: 'Source Serif 4', weights: [400, 600, 700], italic: [400, 600] }
  ];

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function fontString(size, weight, italic, family) {
    return (italic ? 'italic ' : '') + weight + ' ' + size + 'px "' + family + '", ' + FALLBACK_FONT;
  }

  // Muat semua gaya font yang dipakai aplikasi dari Google Fonts.
  function ensureFont(family) {
    if (!family) return Promise.resolve([]);
    if (!global.document || !document.fonts || typeof document.fonts.load !== 'function') {
      return Promise.resolve([]);
    }
    const meta = FONTS.find((f) => f.name === family) || { weights: [400, 600, 700], italic: [400] };
    const specs = [];
    meta.weights.forEach((w) => specs.push(w + ' 32px "' + family + '"'));
    meta.italic.forEach((w) => specs.push('italic ' + w + ' 32px "' + family + '"'));
    specs.push('600 32px "' + family + '"');
    specs.push('700 32px "' + family + '"');

    const loads = specs.map((spec) =>
      Promise.race([
        document.fonts.load(spec, 'Jessie 0123 Aa Bb').catch(() => []),
        new Promise((resolve) => setTimeout(() => resolve([]), 5000))
      ])
    );
    return Promise.all(loads).catch(() => []);
  }

  function resolvePhotoFrame(photoFrame) {
    const f = photoFrame && typeof photoFrame === 'object' ? photoFrame : {};
    const x = Number(f.x), y = Number(f.y), w = Number(f.w), h = Number(f.h);
    return {
      x: Number.isFinite(x) ? x : DEFAULT_PHOTO_FRAME.x,
      y: Number.isFinite(y) ? y : DEFAULT_PHOTO_FRAME.y,
      w: Number.isFinite(w) && w > 0 ? w : DEFAULT_PHOTO_FRAME.w,
      h: Number.isFinite(h) && h > 0 ? h : DEFAULT_PHOTO_FRAME.h
    };
  }

  // Koordinat layout untuk ukuran template W x H.
  // sx = skala horizontal, sy = skala vertikal. Area foto memakai kalibrasi yang diskalakan proporsional.
  function getMetrics(W, H, photoFrame, pageMode, noPhoto) {
    const sx = W / REF_W;
    const sy = H / REF_H;
    const textOnly = noPhoto === true;
    const full = !textOnly && pageMode === 'full';
    const f = resolvePhotoFrame(photoFrame);
    const frame = full
      ? { x: FULL_PHOTO_FRAME.x * sx, y: FULL_PHOTO_FRAME.y * sy, w: FULL_PHOTO_FRAME.w * sx, h: FULL_PHOTO_FRAME.h * sy }
      : { x: f.x * sx, y: f.y * sy, w: f.w * sx, h: f.h * sy };
    // Template tanpa foto: area teks memakai ruang dari bawah header sampai di atas footer.
    const text = textOnly
      ? { x: 275 * sx, y: 490 * sy, w: 1950 * sx, h: 2100 * sy }
      : { x: 275 * sx, y: 1660 * sy, w: 1950 * sx, h: 980 * sy };
    const header = {
      cx: 1250 * sx,
      labelY: 210 * sy,
      titleY: 330 * sy,
      maxW: 1800 * sx
    };
    const pageNumber = {
      x: 2125 * sx,
      y: 2860 * sy,
      w: 150 * sx
    };
    return { W, H, sx, sy, frame, text, header, pageNumber, pageMode: full ? 'full' : 'standard', noPhoto: textOnly };
  }

  // Geometri foto: cover (fill) atau contain (fit) + zoom + offset. Offset disimpan ternormalisasi (-1..1).
  function getPhotoGeometry(photo, view, frame, fillMode) {
    const nw = (photo && photo.width) || 1;
    const nh = (photo && photo.height) || 1;
    const base = fillMode === 'fit'
      ? Math.min(frame.w / nw, frame.h / nh)
      : Math.max(frame.w / nw, frame.h / nh);
    const zoom = clamp(Number(view && view.zoom) || 1, MIN_ZOOM, MAX_ZOOM);
    const scale = base * zoom;
    const drawW = nw * scale;
    const drawH = nh * scale;
    const maxX = Math.max(0, (drawW - frame.w) / 2);
    const maxY = Math.max(0, (drawH - frame.h) / 2);
    const normX = clamp(Number(view && view.offX) || 0, -1, 1);
    const normY = clamp(Number(view && view.offY) || 0, -1, 1);
    const offX = normX * maxX;
    const offY = normY * maxY;
    const cx = frame.x + frame.w / 2 + offX;
    const cy = frame.y + frame.h / 2 + offY;
    return {
      base,
      zoom,
      scale,
      drawW,
      drawH,
      maxX,
      maxY,
      offX,
      offY,
      normX,
      normY,
      drawX: cx - drawW / 2,
      drawY: cy - drawH / 2
    };
  }

  // Bungkus teks per kata. Baris terakhir tiap paragraf ditandai isLast.
  function wrapText(ctx, text, maxWidth, font) {
    ctx.save();
    ctx.font = font;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    const spaceWidth = ctx.measureText(' ').width || 1;
    const normalized = String(text == null ? '' : text).replace(/\r\n?/g, '\n');
    const paragraphs = normalized.split('\n');
    const lines = [];

    for (let p = 0; p < paragraphs.length; p++) {
      const para = paragraphs[p].replace(/[ \t]+/g, ' ').trim();
      if (!para) {
        lines.push({ parts: [], isLast: true });
        continue;
      }

      const tokens = [];
      const words = para.split(' ');
      for (let wi = 0; wi < words.length; wi++) {
        const word = words[wi];
        const wordWidth = ctx.measureText(word).width;
        if (wordWidth <= maxWidth + 0.01) {
          tokens.push({ text: word, width: wordWidth, forceBreak: false });
          continue;
        }
        // Kata yang lebih lebar dari area teks dipecah per karakter.
        let chunk = '';
        const chars = Array.from(word);
        for (let ci = 0; ci < chars.length; ci++) {
          const test = chunk + chars[ci];
          if (chunk && ctx.measureText(test).width > maxWidth + 0.01) {
            tokens.push({ text: chunk, width: ctx.measureText(chunk).width, forceBreak: true });
            chunk = chars[ci];
          } else {
            chunk = test;
          }
        }
        if (chunk) tokens.push({ text: chunk, width: ctx.measureText(chunk).width, forceBreak: false });
      }

      let current = [];
      let currentWidth = 0;

      const finalize = (isLast) => {
        lines.push({ parts: current, isLast });
        current = [];
        currentWidth = 0;
      };

      for (let ti = 0; ti < tokens.length; ti++) {
        const token = tokens[ti];
        if (current.length === 0) {
          current.push({ text: token.text, width: token.width });
          currentWidth = token.width;
        } else if (currentWidth + spaceWidth + token.width <= maxWidth + 0.01) {
          current.push({ text: token.text, width: token.width });
          currentWidth += spaceWidth + token.width;
        } else {
          finalize(false);
          current.push({ text: token.text, width: token.width });
          currentWidth = token.width;
        }
        if (token.forceBreak) finalize(false);
      }

      if (current.length > 0) {
        finalize(true);
      } else if (lines.length > 0) {
        // Paragraf berakhir tepat setelah patahan paksa: baris terakhir paragraf.
        lines[lines.length - 1].isLast = true;
      }
    }

    ctx.restore();
    return { lines, spaceWidth };
  }

  function justifyGap(parts, spaceWidth, maxWidth) {
    if (parts.length < 2) return spaceWidth;
    let sum = 0;
    for (let i = 0; i < parts.length; i++) sum += parts[i].width;
    const natural = sum + spaceWidth * (parts.length - 1);
    return spaceWidth + Math.max(0, maxWidth - natural) / (parts.length - 1);
  }

  // Susun operasi gambar untuk area teks utama dan hitung overflow.
  function layoutPageText(ctx, page, W, H) {
    const m = getMetrics(W, H, null, page.pageMode, page.noPhoto === true);
    const sc = m.sx;
    const st = page.settings || {};
    const align = st.align === 'justify' ? 'justify' : 'left';
    const lineHeight = clamp(Number(st.lineHeight) || 1.55, 1.2, 2);
    const family = st.font || 'EB Garamond';
    const textColor = st.textColor || '#EEE4CD';
    const accent = (page.header && page.header.labelColor) || st.headerLabelColor || '#C9A227';

    const x = m.text.x;
    const maxW = m.text.w;
    const top = m.text.y;
    const ops = [];
    let y = top;

    const narration = String(page.narration == null ? '' : page.narration).trim();
    let hasNarration = false;

    if (narration) {
      const narrationSize = (Number(st.narrationSize) || 42) * sc;
      const narrationLineHeight = narrationSize * lineHeight;
      const narrationFont = fontString(narrationSize, 400, false, family);
      const wrapped = wrapText(ctx, narration, maxW, narrationFont);
      hasNarration = wrapped.lines.length > 0;

      for (let i = 0; i < wrapped.lines.length; i++) {
        const line = wrapped.lines[i];
        const justify = align === 'justify' && !line.isLast && line.parts.length > 1;
        const op = {
          kind: 'line',
          parts: line.parts,
          justify,
          x,
          baselineY: y + narrationLineHeight / 2,
          font: narrationFont,
          color: textColor
        };
        if (justify) op.gap = justifyGap(line.parts, wrapped.spaceWidth, maxW);
        ops.push(op);
        y += narrationLineHeight;
      }
    }

    const rawDialogs = Array.isArray(page.dialogs) ? page.dialogs : [];
    const dialogs = [];
    for (let i = 0; i < rawDialogs.length; i++) {
      const d = rawDialogs[i] || {};
      const name = String(d.name == null ? '' : d.name).trim();
      const body = String(d.text == null ? '' : d.text).trim();
      if (name || body) dialogs.push({ name, text: body });
    }

    if (dialogs.length > 0) {
      const dialogSize = (Number(st.dialogSize) || 36) * sc;
      const dialogLineHeight = dialogSize * lineHeight;
      const nameFont = fontString(dialogSize, 700, false, family);
      const bodyFont = fontString(dialogSize, 400, true, family);

      if (hasNarration && st.separator !== false) {
        y += 25 * sc;
        ops.push({ kind: 'separator', cy: y, x, maxW, color: accent, scale: sc });
        y += 29 * sc;
      } else if (hasNarration) {
        y += 30 * sc;
      }

      for (let di = 0; di < dialogs.length; di++) {
        const dialog = dialogs[di];
        if (di > 0) y += 30 * sc;

        if (dialog.name) {
          const wrappedName = wrapText(ctx, dialog.name, maxW, nameFont);
          for (let li = 0; li < wrappedName.lines.length; li++) {
            const line = wrappedName.lines[li];
            ops.push({
              kind: 'line',
              parts: line.parts,
              justify: false,
              x,
              baselineY: y + dialogLineHeight / 2,
              font: nameFont,
              color: accent
            });
            y += dialogLineHeight;
          }
          if (dialog.text) y += 4 * sc;
        }

        if (dialog.text) {
          const wrappedBody = wrapText(ctx, dialog.text, maxW, bodyFont);
          for (let li = 0; li < wrappedBody.lines.length; li++) {
            const line = wrappedBody.lines[li];
            // Perataan justify hanya untuk narasi; isi dialog selalu rata kiri.
            ops.push({
              kind: 'line',
              parts: line.parts,
              justify: false,
              x,
              baselineY: y + dialogLineHeight / 2,
              font: bodyFont,
              color: textColor
            });
            y += dialogLineHeight;
          }
        }
      }
    }

    const totalHeight = Math.max(0, y - top);
    const overflow = totalHeight > m.text.h + 0.5;
    // Template tanpa foto: blok teks diletakkan di tengah area agar halaman tetap seimbang.
    const centered = m.noPhoto === true && totalHeight > 0 && !overflow;
    const offset = centered ? (m.text.h - totalHeight) / 2 : 0;
    if (offset > 0.5) {
      for (let oi = 0; oi < ops.length; oi++) {
        if (ops[oi].kind === 'line') ops[oi].baselineY += offset;
        else if (ops[oi].kind === 'separator') ops[oi].cy += offset;
      }
    }
    return {
      ops,
      totalHeight,
      overflow,
      startY: top + offset,
      endY: top + offset + totalHeight
    };
  }

  function measureSpaced(ctx, text, spacing) {
    const chars = Array.from(text);
    let width = 0;
    for (let i = 0; i < chars.length; i++) width += ctx.measureText(chars[i]).width;
    return width + spacing * Math.max(0, chars.length - 1);
  }

  function drawHeader(ctx, page, m) {
    const header = page.header || {};
    if (header.show === false) return;

    const st = page.settings || {};
    const family = st.font || 'EB Garamond';
    const maxW = m.header.maxW;

    // Label episode: kapital, letter-spacing lebar, rata tengah.
    const label = String(header.label == null ? '' : header.label).replace(/\s+/g, ' ').trim().toUpperCase();
    if (label) {
      let size = (Number(st.headerLabelSize) || 38) * m.sx;
      let spacing = size * 0.24;
      ctx.font = fontString(size, 600, false, family);
      let width = measureSpaced(ctx, label, spacing);
      if (width > maxW) {
        const factor = maxW / width;
        size = Math.max(4, size * factor);
        spacing = size * 0.24;
        ctx.font = fontString(size, 600, false, family);
        width = measureSpaced(ctx, label, spacing);
      }
      const chars = Array.from(label);
      ctx.fillStyle = header.labelColor || st.headerLabelColor || '#C9A227';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      let x = m.header.cx - width / 2;
      for (let i = 0; i < chars.length; i++) {
        ctx.fillText(chars[i], x, m.header.labelY);
        x += ctx.measureText(chars[i]).width + spacing;
      }
    }

    // Judul episode: lebih besar, bold, rata tengah, mengecil otomatis agar muat satu baris.
    const title = String(header.title == null ? '' : header.title).replace(/\s+/g, ' ').trim();
    if (title) {
      let size = (Number(st.headerTitleSize) || 84) * m.sx;
      ctx.font = fontString(size, 700, false, family);
      let width = ctx.measureText(title).width;
      if (width > maxW) {
        size = Math.max(4, size * (maxW / width) * 0.998);
        ctx.font = fontString(size, 700, false, family);
        width = ctx.measureText(title).width;
        let guard = 0;
        while (width > maxW && guard < 8) {
          size *= (maxW / width) * 0.995;
          ctx.font = fontString(size, 700, false, family);
          width = ctx.measureText(title).width;
          guard++;
        }
      }
      ctx.fillStyle = header.titleColor || st.headerTitleColor || '#EEE4CD';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(title, m.header.cx, m.header.titleY);
    }
  }

  function getPhotoFillMode(page) {
    return page && page.pageMode === 'full' && page.fullPhotoFill === 'fit' ? 'fit' : 'fill';
  }

  function drawPhoto(ctx, page, photoImg, m) {
    const frame = m.frame;
    const photoMeta = page.photo || {};
    const fillMode = getPhotoFillMode(page);
    const geo = getPhotoGeometry(
      { width: photoMeta.width || photoImg.naturalWidth, height: photoMeta.height || photoImg.naturalHeight },
      page.photoView || {},
      frame,
      fillMode
    );
    ctx.save();
    ctx.beginPath();
    ctx.rect(frame.x, frame.y, frame.w, frame.h);
    ctx.clip();
    if (fillMode === 'fit') {
      ctx.fillStyle = page.fullPhotoBg === 'white' ? '#FFFFFF' : '#000000';
      ctx.fillRect(frame.x, frame.y, frame.w, frame.h);
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(photoImg, geo.drawX, geo.drawY, geo.drawW, geo.drawH);
    ctx.restore();
  }

  // ---------- Narasi bawah ----------
  function sanitizeBottomNarration(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const size = Number(r.size);
    return {
      enabled: r.enabled === true,
      text: typeof r.text === 'string' ? r.text : '',
      position: r.position === 'left' || r.position === 'center' ? r.position : 'right',
      font: BOTTOM_NARRATION_FONTS.includes(r.font) ? r.font : 'EB Garamond',
      size: clamp(Math.round(Number.isFinite(size) ? size : 32), 32, 72),
      color: r.color === 'burgundy' ? 'burgundy' : 'black',
      align: r.align === 'justify' ? 'justify' : 'right',
      italic: r.italic === true
    };
  }

  function layoutBottomNarration(ctx, page, m) {
    const bn = sanitizeBottomNarration(page.bottomNarration);
    if (!bn.enabled) return null;
    const text = bn.text.replace(/\r\n?/g, '\n').trim();
    if (!text) return null;
    const sx = m.sx;
    const sy = m.sy;
    // Ukuran font memakai skala ekspor 2000 x 2500, lalu diskalakan proporsional.
    const fontPx = bn.size * (m.W / 2000);
    const cardW = BOTTOM_NARRATION.cardWidth * sx;
    const padX = BOTTOM_NARRATION.paddingX * sx;
    const padY = BOTTOM_NARRATION.paddingY * sy;
    const radius = BOTTOM_NARRATION.radius * sx;
    const areaX = BOTTOM_NARRATION.areaX * sx;
    const areaW = BOTTOM_NARRATION.areaWidth * sx;
    const bottom = BOTTOM_NARRATION.bottom * sy;
    const topLimit = BOTTOM_NARRATION.topLimit * sy;
    const maxTextW = cardW - padX * 2;
    const font = fontString(fontPx, 600, bn.italic, bn.font);
    const wrapped = wrapText(ctx, text, maxTextW, font);
    const lineHeight = fontPx * BOTTOM_NARRATION.lineHeight;
    const textH = wrapped.lines.length * lineHeight;
    const cardH = padY * 2 + textH;
    const top = bottom - cardH;
    const maxCardH = (BOTTOM_NARRATION.bottom - BOTTOM_NARRATION.topLimit) * sy;
    const maxLines = Math.max(1, Math.floor((maxCardH - padY * 2) / lineHeight));
    const lineCount = wrapped.lines.length;
    let x = areaX;
    if (bn.position === 'center') x = areaX + (areaW - cardW) / 2;
    else if (bn.position === 'right') x = areaX + areaW - cardW;
    return {
      bn,
      wrapped,
      font,
      fontPx,
      lineHeight,
      padX,
      padY,
      maxTextW,
      lineCount,
      maxLines,
      card: { x, y: top, w: cardW, h: cardH, r: radius },
      overflow: top < topLimit - 0.5,
      color: BOTTOM_NARRATION.colors[bn.color] || BOTTOM_NARRATION.colors.black
    };
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function drawBottomNarration(ctx, page, m) {
    const layout = layoutBottomNarration(ctx, page, m);
    if (!layout) return { bottomNarrationOverflow: false, bottomNarration: null };
    const c = layout.card;
    const scale = m.sx;
    ctx.save();

    // Bayangan halus agar kartu menyatu dengan halaman.
    ctx.save();
    ctx.shadowColor = 'rgba(20, 8, 10, 0.32)';
    ctx.shadowBlur = 14 * scale;
    ctx.shadowOffsetY = 5 * m.sy;
    roundRectPath(ctx, c.x, c.y, c.w, c.h, c.r);
    const grad = ctx.createLinearGradient(0, c.y, 0, c.y + c.h);
    grad.addColorStop(0, '#F2D078');
    grad.addColorStop(0.5, '#E1AF45');
    grad.addColorStop(1, '#C99A2E');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();

    // Garis tepi marun tipis.
    roundRectPath(ctx, c.x, c.y, c.w, c.h, c.r);
    ctx.strokeStyle = '#5A1220';
    ctx.lineWidth = Math.max(1.5, 2.2 * scale);
    ctx.stroke();

    // Garis dalam tipis agar terasa seperti ornamen cetak.
    const inset = 7 * scale;
    if (c.w > inset * 4 && c.h > inset * 4) {
      roundRectPath(ctx, c.x + inset, c.y + inset, c.w - inset * 2, c.h - inset * 2, Math.max(2, c.r - inset));
      ctx.strokeStyle = 'rgba(90, 18, 32, 0.26)';
      ctx.lineWidth = Math.max(1, 1.1 * scale);
      ctx.stroke();
    }

    const bn = layout.bn;
    ctx.font = layout.font;
    ctx.fillStyle = layout.color;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';
    const textLeft = c.x + layout.padX;
    const textRight = c.x + c.w - layout.padX;
    const spaceWidth = layout.wrapped.spaceWidth;
    for (let i = 0; i < layout.wrapped.lines.length; i++) {
      const line = layout.wrapped.lines[i];
      if (!line.parts || line.parts.length === 0) continue;
      const baselineY = c.y + layout.padY + i * layout.lineHeight + layout.lineHeight / 2;
      const justify = bn.align === 'justify' && !line.isLast && line.parts.length > 1;
      if (justify) {
        const gap = justifyGap(line.parts, spaceWidth, layout.maxTextW);
        let cursor = textLeft;
        ctx.textAlign = 'left';
        for (let pi = 0; pi < line.parts.length; pi++) {
          ctx.fillText(line.parts[pi].text, cursor, baselineY);
          cursor += line.parts[pi].width + gap;
        }
      } else {
        let text = '';
        for (let pi = 0; pi < line.parts.length; pi++) {
          if (pi > 0) text += ' ';
          text += line.parts[pi].text;
        }
        ctx.textAlign = 'right';
        ctx.fillText(text, textRight, baselineY);
      }
    }
    ctx.restore();
    return { bottomNarrationOverflow: layout.overflow, bottomNarration: layout };
  }

  function drawLine(ctx, op) {
    if (!op.parts || op.parts.length === 0) return;
    ctx.font = op.font;
    ctx.fillStyle = op.color;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';

    if (op.justify && op.parts.length > 1) {
      let cursor = op.x;
      for (let i = 0; i < op.parts.length; i++) {
        const part = op.parts[i];
        ctx.fillText(part.text, cursor, op.baselineY);
        cursor += part.width + op.gap;
      }
    } else {
      let text = '';
      for (let i = 0; i < op.parts.length; i++) {
        if (i > 0) text += ' ';
        text += op.parts[i].text;
      }
      ctx.fillText(text, op.x, op.baselineY);
    }
  }

  function drawSeparator(ctx, op) {
    const cx = op.x + op.maxW / 2;
    const cy = op.cy;
    const s = op.scale;
    const inset = op.maxW * 0.25;
    const gap = 24 * s;
    const lineWidth = Math.max(1.4, 2.2 * s);
    const radius = 11 * s;

    ctx.save();
    ctx.strokeStyle = op.color;
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.moveTo(op.x + inset, cy);
    ctx.lineTo(cx - gap, cy);
    ctx.moveTo(cx + gap, cy);
    ctx.lineTo(op.x + op.maxW - inset, cy);
    ctx.stroke();

    ctx.globalAlpha = 1;
    ctx.fillStyle = op.color;
    ctx.beginPath();
    ctx.moveTo(cx, cy - radius);
    ctx.lineTo(cx + radius, cy);
    ctx.lineTo(cx, cy + radius);
    ctx.lineTo(cx - radius, cy);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawPageNumber(ctx, page, m) {
    const raw = page.pageNumber;
    if (raw === '' || raw == null) return;
    const number = String(raw).replace(/\s+/g, ' ').trim();
    if (!number) return;

    const st = page.settings || {};
    const size = (Number(st.pageNumberSize) || 34) * m.sx;
    ctx.font = fontString(size, 600, false, st.font || 'EB Garamond');
    ctx.fillStyle = st.textColor || '#EEE4CD';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(number, m.pageNumber.x + m.pageNumber.w, m.pageNumber.y);
  }

  // Latar sementara saat template belum diunggah. Tidak pernah dipakai untuk ekspor.
  function drawPlaceholderBase(ctx, W, H) {
    const s = W / REF_W;
    const gradient = ctx.createLinearGradient(0, 0, W, H);
    gradient.addColorStop(0, '#241c15');
    gradient.addColorStop(0.55, '#18130f');
    gradient.addColorStop(1, '#100d0a');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, W, H);

    const inset = 64 * s;
    ctx.strokeStyle = 'rgba(201, 162, 39, 0.36)';
    ctx.lineWidth = 2.5 * s;
    ctx.strokeRect(inset, inset, W - inset * 2, H - inset * 2);
    ctx.strokeStyle = 'rgba(238, 228, 205, 0.1)';
    ctx.lineWidth = 1.4 * s;
    ctx.strokeRect(inset + 16 * s, inset + 16 * s, W - (inset + 16 * s) * 2, H - (inset + 16 * s) * 2);

    // Ornamen sudut kecil agar latar terasa seperti halaman buku.
    const corner = 54 * s;
    ctx.strokeStyle = 'rgba(230, 197, 104, 0.55)';
    ctx.lineWidth = 2.4 * s;
    const corners = [
      [inset + 34 * s, inset + 34 * s, 1, 1],
      [W - inset - 34 * s, inset + 34 * s, -1, 1],
      [inset + 34 * s, H - inset - 34 * s, 1, -1],
      [W - inset - 34 * s, H - inset - 34 * s, -1, -1]
    ];
    for (let i = 0; i < corners.length; i++) {
      const c = corners[i];
      ctx.beginPath();
      ctx.moveTo(c[0] + corner * 0.55 * c[2], c[1]);
      ctx.lineTo(c[0], c[1]);
      ctx.lineTo(c[0], c[1] + corner * 0.55 * c[3]);
      ctx.stroke();
    }
  }

  // Gambar satu halaman penuh ke ctx. Penyusun memanggil fungsi ini untuk pratinjau, thumbnail, dan ekspor.
  function renderPage(ctx, page, templateImg, photoImg, W, H, photoFrame) {
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.clearRect(0, 0, W, H);

    if (templateImg) {
      ctx.drawImage(templateImg, 0, 0, W, H);
    } else {
      drawPlaceholderBase(ctx, W, H);
    }

    const noPhoto = page.noPhoto === true;
    const fullPhoto = !noPhoto && page.pageMode === 'full';
    const m = getMetrics(W, H, photoFrame, fullPhoto ? 'full' : 'standard', noPhoto);
    let layout = { ops: [], totalHeight: 0, overflow: false };

    if (!fullPhoto) {
      drawHeader(ctx, page, m);

      if (!noPhoto && page.photo && photoImg) drawPhoto(ctx, page, photoImg, m);

      layout = layoutPageText(ctx, page, W, H);
      if (layout.ops.length > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(m.text.x, m.text.y, m.text.w, m.text.h);
        ctx.clip();
        for (let i = 0; i < layout.ops.length; i++) {
          const op = layout.ops[i];
          if (op.kind === 'line') drawLine(ctx, op);
          else if (op.kind === 'separator') drawSeparator(ctx, op);
        }
        ctx.restore();
      }
    } else if (page.photo && photoImg) {
      drawPhoto(ctx, page, photoImg, m);
    }

    const narrationResult = drawBottomNarration(ctx, page, m);

    drawPageNumber(ctx, page, m);
    ctx.restore();

    return {
      layout,
      overflow: !!layout.overflow,
      totalHeight: layout.totalHeight,
      bottomNarrationOverflow: !!narrationResult.bottomNarrationOverflow,
      bottomNarration: narrationResult.bottomNarration
    };
  }

  global.JessieRender = Object.freeze({
    REF_W,
    REF_H,
    MIN_ZOOM,
    MAX_ZOOM,
    DEFAULT_PHOTO_FRAME,
    FULL_PHOTO_FRAME,
    BOTTOM_NARRATION,
    BOTTOM_NARRATION_FONTS,
    FONTS,
    clamp,
    fontString,
    ensureFont,
    resolvePhotoFrame,
    getMetrics,
    getPhotoGeometry,
    wrapText,
    layoutPageText,
    sanitizeBottomNarration,
    layoutBottomNarration,
    renderPage,
    drawPlaceholderBase
  });
})(typeof window !== 'undefined' ? window : globalThis);
