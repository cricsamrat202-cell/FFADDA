import { formatCurrency } from './constants';

export interface ResultRowLike {
  ign: string;
  freeFireUid: string;
  kills: number;
  placementRank: number;
  prizeAwarded: number;
}

export function buildResultShareText(
  tournamentTitle: string,
  mode: string,
  rows: ResultRowLike[]
): string {
  const sorted = [...rows].sort((a, b) => a.placementRank - b.placementRank || b.kills - a.kills);
  const lines: string[] = [
    `🏆 *FF ADDA — OFFICIAL MATCH RESULT* 🏆`,
    `🎮 *${tournamentTitle}* (${mode})`,
    `━━━━━━━━━━━━━━━━━━`,
  ];

  sorted.slice(0, 10).forEach((r) => {
    const medal =
      r.placementRank === 1 ? '🥇' : r.placementRank === 2 ? '🥈' : r.placementRank === 3 ? '🥉' : `#${r.placementRank}`;
    lines.push(`${medal} *${r.ign}* · ${r.kills} Kills · ${formatCurrency(r.prizeAwarded)}`);
  });

  const topKiller = [...rows].sort((a, b) => b.kills - a.kills)[0];
  if (topKiller && topKiller.kills > 0) {
    lines.push(`━━━━━━━━━━━━━━━━━━`);
    lines.push(`🔥 *MVP / Top Killer:* ${topKiller.ign} (${topKiller.kills} Kills)`);
  }

  lines.push(`\nPlay next match at: https://ffadda.vercel.app`);
  return lines.join('\n');
}

export function downloadResultPosterPng(
  tournamentTitle: string,
  mode: string,
  rows: ResultRowLike[]
): void {
  const width = 1080;
  const height = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Background gradient
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#09090B');
  bg.addColorStop(0.5, '#161115');
  bg.addColorStop(1, '#09090B');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Accent glow
  const glow = ctx.createRadialGradient(width / 2, 180, 40, width / 2, 180, 520);
  glow.addColorStop(0, 'rgba(255, 107, 0, 0.28)');
  glow.addColorStop(1, 'rgba(255, 107, 0, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, 680);

  // Border frame
  ctx.strokeStyle = 'rgba(255, 107, 0, 0.55)';
  ctx.lineWidth = 4;
  ctx.strokeRect(36, 36, width - 72, height - 72);

  // Header
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FF6B00';
  ctx.font = 'bold 42px sans-serif';
  ctx.fillText('FF ADDA ESPORTS', width / 2, 128);

  ctx.fillStyle = '#A3FF12';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText('OFFICIAL MATCH RESULT', width / 2, 178);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 48px sans-serif';
  const safeTitle = tournamentTitle.length > 34 ? `${tournamentTitle.slice(0, 34)}...` : tournamentTitle;
  ctx.fillText(safeTitle, width / 2, 255);

  ctx.fillStyle = '#A1A1AA';
  ctx.font = '600 26px sans-serif';
  ctx.fillText(mode.toUpperCase(), width / 2, 300);

  // Ranked rows
  const sorted = [...rows].sort((a, b) => a.placementRank - b.placementRank || b.kills - a.kills).slice(0, 8);
  let y = 390;

  // Table header
  ctx.textAlign = 'left';
  ctx.fillStyle = '#71717A';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('RANK', 90, y);
  ctx.fillText('PLAYER', 210, y);
  ctx.textAlign = 'right';
  ctx.fillText('KILLS', 770, y);
  ctx.fillText('PRIZE', 990, y);
  y += 22;

  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(80, y);
  ctx.lineTo(width - 80, y);
  ctx.stroke();
  y += 32;

  sorted.forEach((r) => {
    const isTop3 = r.placementRank <= 3;
    ctx.fillStyle = r.placementRank === 1
      ? 'rgba(255, 107, 0, 0.22)'
      : r.placementRank === 2
        ? 'rgba(163, 255, 12, 0.12)'
        : isTop3
          ? 'rgba(245, 158, 11, 0.14)'
          : 'rgba(24, 24, 31, 0.8)';
    ctx.fillRect(80, y - 34, width - 160, 74);

    ctx.textAlign = 'left';
    ctx.fillStyle = r.placementRank === 1 ? '#FF852B' : r.placementRank === 2 ? '#A3FF12' : '#E4E4E7';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(`#${r.placementRank}`, 102, y + 14);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 30px sans-serif';
    const shortIgn = r.ign.length > 18 ? `${r.ign.slice(0, 18)}…` : r.ign;
    ctx.fillText(shortIgn, 210, y + 13);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#D4D4D8';
    ctx.font = 'bold 30px monospace';
    ctx.fillText(String(r.kills), 770, y + 13);

    ctx.fillStyle = '#A3FF12';
    ctx.font = 'bold 30px monospace';
    ctx.fillText(`₹${Math.round(Number(r.prizeAwarded) || 0)}`, 970, y + 13);

    y += 92;
  });

  // Footer
  const topKiller = [...rows].sort((a, b) => b.kills - a.kills)[0];
  if (topKiller && topKiller.kills > 0) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FF852B';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(`MVP / Top Killer: ${topKiller.ign} (${topKiller.kills} Kills)`, width / 2, 1210);
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#A1A1AA';
  ctx.font = '600 24px sans-serif';
  ctx.fillText('Join Daily Tournaments · ffadda.vercel.app', width / 2, 1272);

  const link = document.createElement('a');
  link.download = `ff-adda-result-${tournamentTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28)}.png`;
  link.href = canvas.toDataURL('image/png');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
