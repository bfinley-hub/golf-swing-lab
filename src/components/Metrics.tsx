import { judgeMetric, REF_LABEL, type SwingMetrics, type View } from '../analysis';
import { METRICS, fmt } from '../lib/format';

const shortSource = (s: string) => {
  const m = s.match(/^([^,']+?)(?:,|\s+&|\s+et al)/);
  const year = s.match(/(19|20)\d\d/);
  return `${m ? m[1].trim() : s.slice(0, 30)}${year ? ` ${year[0]}` : ''}`;
};

export function MetricsPanel({ metrics, view }: { metrics: SwingMetrics; view: View }) {
  const groups = [...new Set(METRICS.map(m => m.group))];
  return (
    <div className="metrics">
      {groups.map(g => (
        <section key={g} className="card">
          <div className="card-title">{g}{g === 'Rotation' ? <span className="badge">2D estimates</span> : null}</div>
          <div className="metric-grid">
            {METRICS.filter(m => m.group === g).map(m => {
              const v = metrics[m.key] as number | null;
              const unsigned = m.key === 'headMaxMovePct';
              // Face-on projection can't see past ~90° of turn, so don't judge values at that ceiling.
              const atCap = metrics.turnMethod === 'projection' && v !== null &&
                ((m.key === 'shoulderTurnTopDeg' && v >= 85) || (m.key === 'xFactorTopDeg' && (metrics.shoulderTurnTopDeg ?? 0) >= 85));
              const j = judgeMetric(m.key, v, view);
              const e = 'entry' in j ? j.entry : undefined;
              const range = e && e.min !== null ? `${e.min}–${e.max}${m.unit === ':1' ? ':1' : m.unit === 's' ? ' s' : m.unit}` : '';
              return (
                <div key={m.key} className="metric">
                  <div className="metric-label">{m.label}</div>
                  <div className="metric-value">{unsigned && v !== null ? `${v.toFixed(0)}%` : fmt(v, m.digits, m.unit)}</div>
                  <div className="metric-hint">{m.hint(view)}</div>
                  {m.estimate && <div className="tag est">2D estimate</div>}
                  {atCap ? (
                    <div className="tag pending">At the 2D limit (~90°), can't compare</div>
                  ) : (
                    <>
                      {j.status === 'pending' && <div className="tag pending">Reference pending</div>}
                      {j.status === 'none' && <div className="tag pending">No reference</div>}
                      {j.status === 'not-applicable' && <div className="tag pending">No reference for this view</div>}
                      {(j.status === 'in-range' || j.status === 'low' || j.status === 'high') && (
                        <div className={`tag ${j.status}`}>
                          {j.status === 'in-range' ? 'Within pro range' : j.status === 'low' ? 'Below pro range' : 'Above pro range'} {range}
                        </div>
                      )}
                    </>
                  )}
                  {e && e.url && (j.status === 'in-range' || j.status === 'low' || j.status === 'high' || atCap) && (
                    <a className="ref" href={e.url} target="_blank" rel="noreferrer">
                      {REF_LABEL[e.refType ?? 'placeholder']}: {shortSource(e.source)}
                    </a>
                  )}
                </div>
              );
            })}
          </div>
          {g === 'Rotation' && metrics.turnMethod === 'none' && (
            <p className="muted small">Turn angles can't be measured from this angle without depth data. Use a face-on clip for rotation.</p>
          )}
          {g === 'Rotation' && metrics.turnMethod !== 'none' && (
            <p className="muted small">Pro ranges come from 3D motion capture in a lab. Your numbers are estimated from one 2D phone camera, so treat comparisons as rough guides.</p>
          )}
        </section>
      ))}
    </div>
  );
}
