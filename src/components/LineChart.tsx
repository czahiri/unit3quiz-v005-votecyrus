import { useMemo, useRef, useState } from 'react'

type Point = { xLabel: string; tooltipLabel: string; y: number }

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n))
}

function formatRate(n: number) {
  return n.toFixed(1)
}

export function LineChart({
  points,
  title,
  subtitle,
}: {
  points: Point[]
  title: string
  subtitle?: string
}) {
  const ref = useRef<HTMLDivElement | null>(null)
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)

  const dims = { w: 980, h: 320, m: { l: 56, r: 22, t: 18, b: 38 } }

  const { yMin, yMax } = useMemo(() => {
    if (points.length === 0) return { yMin: 0, yMax: 1 }
    let min = Number.POSITIVE_INFINITY
    let max = Number.NEGATIVE_INFINITY
    for (const p of points) {
      min = Math.min(min, p.y)
      max = Math.max(max, p.y)
    }
    if (!Number.isFinite(min) || !Number.isFinite(max)) return { yMin: 0, yMax: 1 }
    const pad = Math.max(0.5, (max - min) * 0.08)
    return { yMin: min - pad, yMax: max + pad }
  }, [points])

  const xToSvg = (idx: number) => {
    const innerW = dims.w - dims.m.l - dims.m.r
    if (points.length <= 1) return dims.m.l + innerW / 2
    return dims.m.l + (idx / (points.length - 1)) * innerW
  }

  const yToSvg = (y: number) => {
    const innerH = dims.h - dims.m.t - dims.m.b
    const t = (y - yMin) / (yMax - yMin || 1)
    return dims.h - dims.m.b - t * innerH
  }

  const pathD = useMemo(() => {
    if (points.length === 0) return ''
    return points
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${xToSvg(idx).toFixed(2)} ${yToSvg(p.y).toFixed(2)}`)
      .join(' ')
  }, [points, yMin, yMax])

  const areaD = useMemo(() => {
    if (points.length === 0) return ''
    const firstX = xToSvg(0)
    const lastX = xToSvg(points.length - 1)
    const baseY = dims.h - dims.m.b
    return `${pathD} L ${lastX.toFixed(2)} ${baseY.toFixed(2)} L ${firstX.toFixed(
      2,
    )} ${baseY.toFixed(2)} Z`
  }, [points, pathD])

  const yTicks = useMemo(() => {
    const ticks = 4
    const out: number[] = []
    for (let i = 0; i <= ticks; i++) out.push(yMin + (i / ticks) * (yMax - yMin))
    return out
  }, [yMin, yMax])

  const xTickIdxs = useMemo(() => {
    // show ~8 ticks max
    const maxTicks = 8
    if (points.length <= maxTicks) return points.map((_, i) => i)
    const step = Math.ceil(points.length / maxTicks)
    const idxs: number[] = []
    for (let i = 0; i < points.length; i += step) idxs.push(i)
    if (idxs[idxs.length - 1] !== points.length - 1) idxs.push(points.length - 1)
    return idxs
  }, [points])

  function onMove(clientX: number) {
    if (!ref.current || points.length === 0) return
    const rect = ref.current.getBoundingClientRect()
    const px = clamp((clientX - rect.left) / rect.width, 0, 1)
    const idx = Math.round(px * (points.length - 1))
    setHoverIdx(clamp(idx, 0, points.length - 1))
  }

  const hover = hoverIdx != null ? points[hoverIdx] : null

  return (
    <section className="card chartCard">
      <div className="chartHeader">
        <div>
          <div className="eyebrow">Trend (shown per month)</div>
          <h2 className="h2">{title}</h2>
          {subtitle ? <div className="muted">{subtitle}</div> : null}
        </div>
        {hover ? (
          <div className="tooltipBadge" aria-live="polite">
            <div className="tooltipTop">{hover.tooltipLabel}</div>
            <div className="tooltipVal">{formatRate(hover.y)} deaths / 100k</div>
          </div>
        ) : null}
      </div>

      <div
        ref={ref}
        className="chartWrap"
        onMouseMove={(e) => onMove(e.clientX)}
        onMouseLeave={() => setHoverIdx(null)}
        onTouchStart={(e) => onMove(e.touches[0]?.clientX ?? 0)}
        onTouchMove={(e) => onMove(e.touches[0]?.clientX ?? 0)}
      >
        <svg viewBox={`0 0 ${dims.w} ${dims.h}`} role="img" aria-label={title}>
          <defs>
            <linearGradient id="fillGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="color-mix(in oklab, var(--primary) 22%, transparent)" />
              <stop offset="100%" stopColor="color-mix(in oklab, var(--primary) 0%, transparent)" />
            </linearGradient>
            <linearGradient id="strokeGradient" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="var(--primary)" />
              <stop offset="65%" stopColor="var(--accent)" />
              <stop offset="100%" stopColor="color-mix(in oklab, var(--accent) 65%, black)" />
            </linearGradient>
          </defs>

          {/* Y grid + labels */}
          {yTicks.map((t, i) => {
            const y = yToSvg(t)
            return (
              <g key={i}>
                <line x1={dims.m.l} x2={dims.w - dims.m.r} y1={y} y2={y} className="gridLine" />
                <text x={dims.m.l - 10} y={y + 4} textAnchor="end" className="axisText">
                  {formatRate(t)}
                </text>
              </g>
            )
          })}

          {/* X ticks */}
          {xTickIdxs.map((idx) => {
            const x = xToSvg(idx)
            const y = dims.h - dims.m.b
            return (
              <g key={idx}>
                <line x1={x} x2={x} y1={y} y2={y + 6} className="tickLine" />
                <text x={x} y={y + 22} textAnchor="middle" className="axisText">
                  {points[idx]?.xLabel}
                </text>
              </g>
            )
          })}

          {/* Series */}
          <path d={areaD} fill="url(#fillGradient)" />
          <path d={pathD} fill="none" stroke="url(#strokeGradient)" strokeWidth="3" />

          {hoverIdx != null && points[hoverIdx] ? (
            <g>
              <line
                x1={xToSvg(hoverIdx)}
                x2={xToSvg(hoverIdx)}
                y1={dims.m.t}
                y2={dims.h - dims.m.b}
                className="hoverLine"
              />
              <circle
                cx={xToSvg(hoverIdx)}
                cy={yToSvg(points[hoverIdx].y)}
                r="5"
                fill="#111827"
                stroke="#ffffff"
                strokeWidth="2"
              />
            </g>
          ) : null}
        </svg>
      </div>

      <div className="chartFoot muted">
        Tip: hover (or touch) the chart to see the exact month and value.
      </div>
    </section>
  )
}


