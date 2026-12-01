import { useEffect, useState } from 'react';
import '../dashboard.css';

const API_URL = import.meta.env.VITE_DASHBOARD_API_URL || 'http://127.0.0.1:8001/api/dashboard';

const PALETTE = [
  '#6366f1',
  '#10b981',
  '#f59e0b',
  '#f43f5e',
  '#3b82f6',
  '#8b5cf6',
  '#06b6d4',
  '#ec4899',
];

const CHART_CONFIG = [
  { key: 'ordersByMonth', title: 'Orders Over Time', type: 'Line', kind: 'line', color: '#6366f1' },
  { key: 'revenueByMonth', title: 'Revenue Over Time', type: 'Area', kind: 'area', color: '#10b981', money: true },
  { key: 'unitsByMonth', title: 'Units vs Orders', type: 'Stacked Area', kind: 'stackedArea', color: '#f59e0b' },
  { key: 'ordersByWeekday', title: 'Orders by Weekday', type: 'Horizontal Bar', kind: 'hbar', color: '#f43f5e' },
  { key: 'productsByUnits', title: 'Top Products (Units)', type: 'Column', kind: 'column', color: '#3b82f6' },
  { key: 'productsByRevenue', title: 'Revenue vs Units', type: 'Scatter', kind: 'scatter', color: '#10b981', money: true },
  { key: 'categoryProducts', title: 'Products by Category', type: 'Pie', kind: 'pie', color: '#6366f1' },
  { key: 'categoryPrices', title: 'Avg Price by Category', type: 'Heatmap', kind: 'heatmap', color: '#f59e0b', money: true },
  { key: 'ratingMix', title: 'Review Rating Mix', type: 'Donut', kind: 'donut', color: '#8b5cf6' },
  { key: 'reviewsByMonth', title: 'Reviews Over Time', type: 'Spline', kind: 'spline', color: '#f43f5e' },
  { key: 'productRatings', title: 'Top Rated Products', type: 'Bubble', kind: 'bubble', color: '#3b82f6', suffix: '★' },
  { key: 'newUsers', title: 'New Customers Growth', type: 'Gauge', kind: 'gauge', color: '#10b981' },
  { key: 'customerOrders', title: 'Orders per Customer', type: 'Lollipop', kind: 'lollipop', color: '#8b5cf6' },
  { key: 'cityAddresses', title: 'Addresses by City', type: 'Polar Area', kind: 'polar', color: '#06b6d4' },
  { key: 'postsByMonth', title: 'Posts Over Time', type: 'Step Line', kind: 'step', color: '#ec4899' },
];

const TIME_SERIES_KINDS = new Set(['line', 'area', 'stackedArea', 'spline', 'step', 'gauge']);

function formatVal(value, money = false, suffix = '') {
  const num = Number(value) || 0;
  if (money) {
    return new Intl.NumberFormat('en-PH', {
      style: 'currency',
      currency: 'PHP',
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(num);
  }
  return `${new Intl.NumberFormat('en-PH', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(num)}${suffix}`;
}

function shortLabel(str, max = 7) {
  const s = String(str ?? '');
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

function polarToCartesian(cx, cy, r, angleDeg) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function describeArcSlice(cx, cy, r, startAngle, endAngle) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
}

function describeDonutArc(cx, cy, rOuter, rInner, startAngle, endAngle) {
  const outerStart = polarToCartesian(cx, cy, rOuter, endAngle);
  const outerEnd = polarToCartesian(cx, cy, rOuter, startAngle);
  const innerStart = polarToCartesian(cx, cy, rInner, endAngle);
  const innerEnd = polarToCartesian(cx, cy, rInner, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
  return [
    `M ${outerStart.x} ${outerStart.y}`,
    `A ${rOuter} ${rOuter} 0 ${largeArc} 0 ${outerEnd.x} ${outerEnd.y}`,
    `L ${innerEnd.x} ${innerEnd.y}`,
    `A ${rInner} ${rInner} 0 ${largeArc} 1 ${innerStart.x} ${innerStart.y}`,
    'Z',
  ].join(' ');
}

function GraphRenderer({ chart, data, related, loading, onHover }) {
  if (loading && !data.length) {
    return <div className="graph-empty">Loading API data…</div>;
  }

  const limit = TIME_SERIES_KINDS.has(chart.kind) ? 14 : 8;
  const items = Array.isArray(data) ? data.slice(0, limit) : [];
  if (!items.length || !items.some((d) => Number(d.value) > 0)) {
    return <div className="graph-empty">No records in database</div>;
  }

  const { kind, color, money, suffix } = chart;
  const values = items.map((d) => Number(d.value) || 0);
  const maxVal = Math.max(...values, 1);
  const total = values.reduce((a, b) => a + b, 0);

  // 1. PIE & DONUT (SVG)
  if (kind === 'pie' || kind === 'donut') {
    const cx = 66;
    const cy = 62;
    const r = 50;
    const rIn = 30;
    let angle = 0;
    const slices = items.map((d, i) => {
      const val = Number(d.value) || 0;
      const sweep = Math.max(0.5, (val / total) * 359.9);
      const start = angle;
      const end = angle + sweep;
      angle = end;
      return { ...d, val, start, end, fill: PALETTE[i % PALETTE.length] };
    });

    return (
      <div className="radial-layout">
        <svg className="graph-svg radial-svg" viewBox="0 0 132 124">
          {slices.map((s) => (
            <path
              key={s.label}
              d={kind === 'donut' ? describeDonutArc(cx, cy, r, rIn, s.start, s.end) : describeArcSlice(cx, cy, r, s.start, s.end)}
              fill={s.fill}
              stroke="#fff"
              strokeWidth="1.5"
              className="interactive-el"
              onMouseEnter={() => onHover(`${s.label}: ${formatVal(s.val, money, suffix)}`)}
              onMouseLeave={() => onHover(null)}
            />
          ))}
          {kind === 'donut' && (
            <>
              <text x={cx} y={cy - 1} textAnchor="middle" className="donut-total">{formatVal(total)}</text>
              <text x={cx} y={cy + 12} textAnchor="middle" className="donut-sub">total</text>
            </>
          )}
        </svg>
        <ul className="mini-legend">
          {slices.slice(0, 5).map((s) => (
            <li
              key={s.label}
              onMouseEnter={() => onHover(`${s.label}: ${formatVal(s.val, money, suffix)}`)}
              onMouseLeave={() => onHover(null)}
            >
              <i style={{ background: s.fill }} />
              <span>{shortLabel(s.label, 10)}</span>
              <b>{formatVal(s.val, money, suffix)}</b>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  // 2. POLAR AREA GRAPH (SVG)
  if (kind === 'polar') {
    const cx = 66;
    const cy = 62;
    const maxR = 50;
    const step = 360 / items.length;
    return (
      <div className="radial-layout">
        <svg className="graph-svg radial-svg" viewBox="0 0 132 124">
          {[0.35, 0.68, 1].map((ring) => (
            <circle key={ring} cx={cx} cy={cy} r={maxR * ring} fill="none" stroke="#eef0f6" strokeWidth="1" />
          ))}
          {items.map((d, i) => {
            const val = Number(d.value) || 0;
            const r = Math.max(10, (val / maxVal) * maxR);
            const start = i * step;
            const end = start + step - 2;
            const fill = PALETTE[i % PALETTE.length];
            return (
              <path
                key={d.label}
                d={describeArcSlice(cx, cy, r, start, end)}
                fill={fill}
                fillOpacity="0.82"
                stroke="#fff"
                strokeWidth="1.2"
                className="interactive-el"
                onMouseEnter={() => onHover(`${d.label}: ${formatVal(val, money, suffix)}`)}
                onMouseLeave={() => onHover(null)}
              />
            );
          })}
        </svg>
        <ul className="mini-legend">
          {items.slice(0, 5).map((d, i) => (
            <li
              key={d.label}
              onMouseEnter={() => onHover(`${d.label}: ${formatVal(d.value, money, suffix)}`)}
              onMouseLeave={() => onHover(null)}
            >
              <i style={{ background: PALETTE[i % PALETTE.length] }} />
              <span>{shortLabel(d.label, 10)}</span>
              <b>{formatVal(d.value, money, suffix)}</b>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  // 3. GAUGE + MINI SPARKLINE (SVG)
  if (kind === 'gauge') {
    const latest = values[values.length - 1] || 0;
    const ratio = Math.min(1, Math.max(0.08, latest / maxVal));
    const sweepAngle = -90 + ratio * 180;
    const cx = 130;
    const cy = 84;
    const rOuter = 60;
    const rInner = 44;
    const trackPath = describeDonutArc(cx, cy, rOuter, rInner, -90, 90);
    const fillPath = describeDonutArc(cx, cy, rOuter, rInner, -90, sweepAngle);

    return (
      <svg className="graph-svg" viewBox="0 0 260 124">
        <path d={trackPath} fill="#eef0f6" />
        <path
          d={fillPath}
          fill={color}
          className="interactive-el"
          onMouseEnter={() => onHover(`Latest (${items[items.length - 1].label}): ${formatVal(latest)} · Total: ${formatVal(total)}`)}
          onMouseLeave={() => onHover(null)}
        />
        <text x={cx} y={cy - 10} textAnchor="middle" className="gauge-big">{formatVal(total)}</text>
        <text x={cx} y={cy + 5} textAnchor="middle" className="gauge-sub">
          latest: {formatVal(latest)} ({Math.round(ratio * 100)}% peak)
        </text>
        {items.length > 1 && (
          <polyline
            fill="none"
            stroke={color}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.7"
            points={items
              .map((d, i) => {
                const px = 46 + (i / (items.length - 1)) * 168;
                const py = 114 - ((Number(d.value) || 0) / maxVal) * 16;
                return `${px},${py}`;
              })
              .join(' ')}
          />
        )}
      </svg>
    );
  }

  // 4. HEATMAP TILES (SVG)
  if (kind === 'heatmap') {
    const tiles = items.slice(0, 6);
    const cols = Math.min(3, tiles.length);
    const rows = Math.ceil(tiles.length / cols);
    const W = 260;
    const H = 124;
    const pad = 6;
    const cellW = (W - pad * (cols + 1)) / cols;
    const cellH = (H - pad * (rows + 1)) / rows;
    return (
      <svg className="graph-svg" viewBox={`0 0 ${W} ${H}`}>
        {tiles.map((d, i) => {
          const val = Number(d.value) || 0;
          const intensity = 0.22 + (val / maxVal) * 0.78;
          const col = i % cols;
          const row = Math.floor(i / cols);
          const rx = pad + col * (cellW + pad);
          const ry = pad + row * (cellH + pad);
          const darkText = intensity < 0.55;
          return (
            <g
              key={d.label}
              className="interactive-el"
              onMouseEnter={() => onHover(`${d.label}: ${formatVal(val, money, suffix)}`)}
              onMouseLeave={() => onHover(null)}
            >
              <rect x={rx} y={ry} width={cellW} height={cellH} rx="7" fill={color} fillOpacity={intensity} />
              <text x={rx + cellW / 2} y={ry + cellH / 2 - 4} textAnchor="middle" className={darkText ? 'heat-lbl-dark' : 'heat-lbl-light'}>
                {shortLabel(d.label, 9)}
              </text>
              <text x={rx + cellW / 2} y={ry + cellH / 2 + 11} textAnchor="middle" className={darkText ? 'heat-val-dark' : 'heat-val-light'}>
                {formatVal(val, money, suffix)}
              </text>
            </g>
          );
        })}
      </svg>
    );
  }

  // 5. HORIZONTAL BAR (SVG)
  if (kind === 'hbar') {
    const W = 260;
    const H = 124;
    const left = 36;
    const right = 34;
    const top = 6;
    const rowH = (H - top * 2) / items.length;
    const barH = Math.max(7, rowH - 5);
    const plotW = W - left - right;
    return (
      <svg className="graph-svg" viewBox={`0 0 ${W} ${H}`}>
        {items.map((d, i) => {
          const val = Number(d.value) || 0;
          const yPos = top + i * rowH + (rowH - barH) / 2;
          const bw = Math.max(4, (val / maxVal) * plotW);
          return (
            <g
              key={d.label}
              className="interactive-el"
              onMouseEnter={() => onHover(`${d.label}: ${formatVal(val, money, suffix)}`)}
              onMouseLeave={() => onHover(null)}
            >
              <text x={left - 5} y={yPos + barH / 2 + 3} textAnchor="end" className="svg-axis">
                {shortLabel(d.label, 5)}
              </text>
              <rect x={left} y={yPos} width={plotW} height={barH} rx="3.5" fill="#f1f3f9" />
              <rect x={left} y={yPos} width={bw} height={barH} rx="3.5" fill={color} />
              <text x={left + bw + 4} y={yPos + barH / 2 + 3} className="svg-val">
                {formatVal(val, money, suffix)}
              </text>
            </g>
          );
        })}
      </svg>
    );
  }

  // 6. LOLLIPOP GRAPH (SVG)
  if (kind === 'lollipop') {
    const W = 260;
    const H = 124;
    const left = 54;
    const right = 32;
    const top = 8;
    const rowH = (H - top * 2) / items.length;
    const plotW = W - left - right;
    return (
      <svg className="graph-svg" viewBox={`0 0 ${W} ${H}`}>
        <line x1={left} x2={left} y1={top} y2={H - top} stroke="#e5e7f0" strokeWidth="1" />
        {items.map((d, i) => {
          const val = Number(d.value) || 0;
          const cy = top + i * rowH + rowH / 2;
          const cx = left + (val / maxVal) * plotW;
          return (
            <g
              key={d.label}
              className="interactive-el"
              onMouseEnter={() => onHover(`${d.label}: ${formatVal(val, money, suffix)}`)}
              onMouseLeave={() => onHover(null)}
            >
              <text x={left - 6} y={cy + 3} textAnchor="end" className="svg-axis">
                {shortLabel(d.label, 9)}
              </text>
              <line x1={left} x2={cx} y1={cy} y2={cy} stroke={color} strokeWidth="2" opacity="0.6" />
              <circle cx={cx} cy={cy} r="4" fill={color} stroke="#fff" strokeWidth="1.5" />
              <text x={cx + 7} y={cy + 3} className="svg-val">{formatVal(val, money, suffix)}</text>
            </g>
          );
        })}
      </svg>
    );
  }

  // CARTESIAN GRAPHS: line, area, stackedArea, column, scatter, spline, bubble, step
  const W = 260;
  const H = 124;
  const left = 36;
  const right = 12;
  const top = 12;
  const bottom = 22;
  const plotW = W - left - right;
  const plotH = H - top - bottom;

  const stackedMax =
    kind === 'stackedArea'
      ? Math.max(
          ...items.map((d) => {
            const rel = Number(related.find((r) => r.label === d.label)?.value || 0);
            return (Number(d.value) || 0) + rel;
          }),
          1
        )
      : maxVal;
  const yMax = stackedMax * 1.12;

  const xPos = (i) => (items.length === 1 ? left + plotW / 2 : left + (i / (items.length - 1)) * plotW);
  const yPos = (v) => top + plotH - (v / yMax) * plotH;

  const gradId = `grad-${chart.key}`;

  const baseLinePoints = items.map((d, i) => {
    const val = Number(d.value) || 0;
    const rel = kind === 'stackedArea' ? Number(related.find((r) => r.label === d.label)?.value || 0) : 0;
    return { x: xPos(i), y: yPos(val + rel), baseY: yPos(rel), val, rel, label: d.label };
  });

  const straightPath = baseLinePoints.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');

  const splinePath = baseLinePoints
    .map((p, i, arr) => {
      if (i === 0) return `M ${p.x} ${p.y}`;
      const prev = arr[i - 1];
      const cx1 = (prev.x + p.x) / 2;
      return `C ${cx1} ${prev.y}, ${cx1} ${p.y}, ${p.x} ${p.y}`;
    })
    .join(' ');

  const stepPath = baseLinePoints
    .map((p, i) => (i === 0 ? `M ${p.x} ${p.y}` : `H ${p.x} V ${p.y}`))
    .join(' ');

  const areaPath =
    kind === 'stackedArea'
      ? `${straightPath} ${baseLinePoints
          .slice()
          .reverse()
          .map((p) => `L ${p.x} ${p.baseY}`)
          .join(' ')} Z`
      : `${straightPath} L ${baseLinePoints[baseLinePoints.length - 1].x} ${top + plotH} L ${baseLinePoints[0].x} ${top + plotH} Z`;

  const secondaryAreaPath =
    kind === 'stackedArea'
      ? `${baseLinePoints.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.baseY}`).join(' ')} L ${baseLinePoints[baseLinePoints.length - 1].x} ${top + plotH} L ${baseLinePoints[0].x} ${top + plotH} Z`
      : '';

  const colW = Math.max(10, Math.min(26, (plotW / items.length) * 0.62));
  const colX = (i) => left + ((i + 0.5) / items.length) * plotW;

  const labelStep = items.length > 9 ? 3 : items.length > 6 ? 2 : 1;

  return (
    <svg className="graph-svg" viewBox={`0 0 ${W} ${H}`}>
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.32" />
          <stop offset="100%" stopColor={color} stopOpacity="0.02" />
        </linearGradient>
      </defs>

      {[0, 0.5, 1].map((t) => (
        <g key={t}>
          <line x1={left} x2={W - right} y1={top + plotH * t} y2={top + plotH * t} className="svg-grid" />
          <text x={left - 5} y={top + plotH * t + 3} textAnchor="end" className="svg-axis">
            {formatVal(yMax * (1 - t), money, suffix)}
          </text>
        </g>
      ))}

      {kind === 'line' && (
        <>
          <path d={straightPath} fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          {baseLinePoints.map((p) => (
            <circle
              key={p.label}
              cx={p.x}
              cy={p.y}
              r="3.2"
              fill="#fff"
              stroke={color}
              strokeWidth="2.1"
              className="interactive-el"
              onMouseEnter={() => onHover(`${p.label}: ${formatVal(p.val, money, suffix)}`)}
              onMouseLeave={() => onHover(null)}
            />
          ))}
        </>
      )}

      {(kind === 'area' || kind === 'stackedArea') && (
        <>
          {kind === 'stackedArea' && <path d={secondaryAreaPath} fill="#6366f1" fillOpacity="0.18" />}
          <path d={areaPath} fill={`url(#${gradId})`} />
          <path d={straightPath} fill="none" stroke={color} strokeWidth="2.2" strokeLinejoin="round" />
          {baseLinePoints.map((p) => (
            <circle
              key={p.label}
              cx={p.x}
              cy={p.y}
              r="2.8"
              fill={color}
              className="interactive-el"
              onMouseEnter={() =>
                onHover(
                  kind === 'stackedArea'
                    ? `${p.label}: ${formatVal(p.val)} units / ${formatVal(p.rel)} orders`
                    : `${p.label}: ${formatVal(p.val, money, suffix)}`
                )
              }
              onMouseLeave={() => onHover(null)}
            />
          ))}
        </>
      )}

      {kind === 'spline' && (
        <>
          <path d={`${splinePath} L ${baseLinePoints[baseLinePoints.length - 1].x} ${top + plotH} L ${baseLinePoints[0].x} ${top + plotH} Z`} fill={`url(#${gradId})`} />
          <path d={splinePath} fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" />
          {baseLinePoints.map((p) => (
            <circle
              key={p.label}
              cx={p.x}
              cy={p.y}
              r="2.8"
              fill="#fff"
              stroke={color}
              strokeWidth="2"
              className="interactive-el"
              onMouseEnter={() => onHover(`${p.label}: ${formatVal(p.val, money, suffix)}`)}
              onMouseLeave={() => onHover(null)}
            />
          ))}
        </>
      )}

      {kind === 'step' && (
        <>
          <path d={stepPath} fill="none" stroke={color} strokeWidth="2.2" strokeLinejoin="round" />
          {baseLinePoints.map((p) => (
            <circle
              key={p.label}
              cx={p.x}
              cy={p.y}
              r="3"
              fill={color}
              className="interactive-el"
              onMouseEnter={() => onHover(`${p.label}: ${formatVal(p.val, money, suffix)}`)}
              onMouseLeave={() => onHover(null)}
            />
          ))}
        </>
      )}

      {kind === 'column' &&
        items.map((d, i) => {
          const val = Number(d.value) || 0;
          const bh = Math.max(2, top + plotH - yPos(val));
          return (
            <rect
              key={d.label}
              x={colX(i) - colW / 2}
              y={yPos(val)}
              width={colW}
              height={bh}
              rx="4"
              fill={color}
              className="interactive-el"
              onMouseEnter={() => onHover(`${d.label}: ${formatVal(val, money, suffix)}`)}
              onMouseLeave={() => onHover(null)}
            />
          );
        })}

      {(kind === 'scatter' || kind === 'bubble') &&
        items.map((d, i) => {
          const val = Number(d.value) || 0;
          const matched = related.find((r) => r.label === d.label);
          const xMax = Math.max(...related.map((r) => Number(r.value) || 0), items.length, 1);
          const cx =
            kind === 'scatter' && matched
              ? left + 8 + ((Number(matched.value) || 0) / xMax) * (plotW - 16)
              : colX(i);
          const cy = Math.max(top + 8, Math.min(top + plotH - 8, yPos(val)));
          const r = kind === 'bubble' ? 5 + (val / maxVal) * 7 : 4.8;
          return (
            <circle
              key={d.label}
              cx={cx}
              cy={cy}
              r={r}
              fill={PALETTE[i % PALETTE.length]}
              fillOpacity="0.78"
              stroke="#fff"
              strokeWidth="1.2"
              className="interactive-el"
              onMouseEnter={() => onHover(`${d.label}: ${formatVal(val, money, suffix)}`)}
              onMouseLeave={() => onHover(null)}
            />
          );
        })}

      {items.map((d, i) => {
        if (i % labelStep !== 0 && i !== items.length - 1) return null;
        const lx = kind === 'column' || kind === 'bubble' ? colX(i) : xPos(i);
        return (
          <text key={`lbl-${d.label}-${i}`} x={lx} y={H - 5} textAnchor="middle" className="svg-axis">
            {shortLabel(d.label, 6)}
          </text>
        );
      })}
    </svg>
  );
}

function GraphCard({ chart, data, charts, loading }) {
  const [hovered, setHovered] = useState(null);
  const related =
    chart.key === 'productsByRevenue'
      ? charts.productsByUnits ?? []
      : chart.key === 'unitsByMonth'
        ? charts.ordersByMonth ?? []
        : [];

  return (
    <article className="graph-card">
      <div className="graph-card-head">
        <h2 title={chart.title}>{chart.title}</h2>
        {hovered ? (
          <span className="graph-hover-pill">{hovered}</span>
        ) : (
          <span className="graph-type-badge" style={{ color: chart.color, background: `${chart.color}14` }}>
            {chart.type}
          </span>
        )}
      </div>
      <div className="graph-card-body">
        <GraphRenderer chart={chart} data={data} related={related} loading={loading} onHover={setHovered} />
      </div>
    </article>
  );
}

export default function Dashboard() {
  const [charts, setCharts] = useState({});
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  async function loadDashboard() {
    setRefreshing(true);
    try {
      const response = await fetch(API_URL, { headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error(`HTTP ${response.status} from ${API_URL}`);
      const payload = await response.json();
      setCharts(payload?.charts ?? {});
      setError('');
      setStatus('live');
    } catch (err) {
      setCharts({});
      setError(err.message);
      setStatus('error');
    } finally {
      setRefreshing(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  return (
    <div className="sp-dashboard">
      <header className="sp-topbar">
        <div className="sp-brand">
          <span className="sp-logo">P</span>
          <h1>Analytics Dashboard</h1>
          <span className="sp-count">15 Graphs</span>
          <span className="sp-endpoint" title={API_URL}>GET {API_URL}</span>
        </div>
        <div className="sp-actions">
          <span className={`sp-status ${status}`}>
            <i />
            {status === 'live' ? 'Live API' : status === 'loading' ? 'Connecting…' : 'API Error'}
          </span>
          <button className="sp-refresh" onClick={loadDashboard} disabled={refreshing}>
            {refreshing ? 'Refreshing…' : '↻ Refresh'}
          </button>
        </div>
      </header>

      {error && (
        <div className="sp-error" role="alert">
          <span>Failed to load live API data: {error}</span>
          <button onClick={loadDashboard}>Retry</button>
        </div>
      )}

      <main className="sp-grid" aria-label="15 analytics graphs">
        {CHART_CONFIG.map((chart) => (
          <GraphCard
            key={chart.key}
            chart={chart}
            data={charts[chart.key] ?? []}
            charts={charts}
            loading={status === 'loading'}
          />
        ))}
      </main>
    </div>
  );
}
