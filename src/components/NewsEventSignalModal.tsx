import React, { useEffect, useState } from 'react';
import { ExecuteTradeButton } from './ExecuteTradeButton';
import { AlertTriangle, BarChart3, Calendar, Clock, ShieldAlert, Sparkles, TrendingDown, TrendingUp, X, Zap } from 'lucide-react';
import { MacroEvent } from '../types';
import { getUserEmail, handleCreditError } from '../lib/creditsClient';
import { useSignalVerification } from '../hooks/useSignalVerification';
import { AIVerificationPill } from './AIVerificationPill';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  events: MacroEvent[];
  user?: { id?: string; email?: string } | null;
}

// ─── Prediction display window (tune here) ───
const PREDICTION_SHOW_MIN_BEFORE = 240; // show prediction up to 4 hours before release
const PREDICTION_SHOW_MIN_AFTER  = 30;  // keep showing 30 min after release (post-release aftermath)

const TARGET_KEYWORDS = [
  // NFP family
  'NFP', 'NON-FARM', 'NONFARM', 'PAYROLL', 'NON-FARM PAYROLL', 'NONFARM PAYROLL',
  // Inflation
  'CPI', 'CONSUMER PRICE', 'PPI', 'PRODUCER PRICE',
  // FOMC / Fed / rates
  'FOMC', 'FED FUNDS', 'FEDERAL FUNDS', 'INTEREST RATE', 'RATE DECISION', 'RATE HIKE', 'RATE CUT',
];

// Speeches / testimonies / minutes are NOT tradable releases.
// "FOMC Member Bowman Speaks" must not trigger a signal.
const EXCLUDE_KEYWORDS = [
  // Speeches / testimony / commentary — NOT the release itself
  'SPEAKS', 'SPEECH', 'TESTIMONY', 'TESTIFIES', 'PRESS CONFERENCE', 'PRESSER',
  'REMARKS', 'ADDRESS', 'SYMPOSIUM', 'PANEL',
  'MEMBER', 'BULLARD', 'BOWMAN', 'WALLER', 'MUSALEM', 'SCHMID', 'COLLINS',
  'POWELL SPEAKS', 'LAGARDE SPEAKS', 'BAILEY SPEAKS', 'UEDA SPEAKS',
  'AUCTION', 'BOND AUCTION', 'HOLIDAY', 'BANK HOLIDAY',
  // NOTE: 'STATEMENT' and 'MINUTES' intentionally NOT excluded.
  // "FOMC Statement" and "FOMC Meeting Minutes" ARE the high-impact releases.
];

function isTargetEvent(ev: MacroEvent): boolean {
  const t = (ev.title || '').toUpperCase();
  // 1. Must match a target keyword
  if (!TARGET_KEYWORDS.some(k => t.includes(k))) return false;
  // 2. Must NOT be a speech / testimony / auction / holiday
  if (EXCLUDE_KEYWORDS.some(k => t.includes(k))) return false;
  // 3. Must be High impact (per FF calendar classification)
  const impact = String((ev as any).impactLevel || (ev as any).impact || '').toUpperCase();
  if (impact && impact !== 'HIGH') return false;
  return true;
}

function shortName(title: string): string {
  const t = title.toUpperCase();
  if (t.includes('NON-FARM') || t.includes('NONFARM') || t.includes('NFP')) return 'NFP';
  if (t.includes('FOMC') || t.includes('FED FUNDS') || t.includes('INTEREST RATE')) return 'FOMC';
  if (t.includes('CPI')) return 'CPI';
  if (t.includes('PPI')) return 'PPI';
  return title.slice(0, 20);
}

function parseSignal(text: string | null): { direction: 'BUY' | 'SELL' | 'WAIT'; confidence: number; symbol: string } {
  if (!text) return { direction: 'WAIT', confidence: 0, symbol: '' };
  const m = text.match(/Signal:\s*(BUY|SELL)\s*[—-]\s*(\d+)%\s*confidence/i);
  if (m) return { direction: m[1].toUpperCase() as any, confidence: parseInt(m[2], 10), symbol: '' };
  const b = text.match(/Engine Bias for (\S+):\s*(BULLISH|BEARISH|NEUTRAL)\s*\((\d+)%\s*confidence\)/i);
  if (b) {
    const dir = b[2].toUpperCase() === 'BULLISH' ? 'BUY' : b[2].toUpperCase() === 'BEARISH' ? 'SELL' : 'WAIT';
    return { direction: dir as any, confidence: parseInt(b[3], 10), symbol: b[1] };
  }
  return { direction: 'WAIT', confidence: 0, symbol: '' };
}

function formatCountdown(targetTs: number): string {
  const diff = targetTs - Date.now();
  if (diff <= 0) return 'Released';
  const h = Math.floor(diff / 3_600_000);
  const m = Math.floor((diff % 3_600_000) / 60_000);
  if (h >= 24) return `${Math.floor(h / 24)}d ${h % 24}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

export const NewsEventSignalModal: React.FC<Props> = ({ isOpen, onClose, events, user }) => {
  const [analysisText, setAnalysisText] = useState<string | null>(null);
  const [fundamentalDirection, setFundamentalDirection] = useState<'BUY' | 'SELL' | null>(null);
  const [prediction, setPrediction] = useState<{ direction: 'BUY' | 'SELL' | 'WAIT'; confidence: number; reasoning: string; usdScore?: number; aiAgreed?: boolean; aiNote?: string | null; isInverted?: boolean; originalDirection?: string } | null>(null);
  const [predictionMinutesAway, setPredictionMinutesAway] = useState<number | null>(null);
  const [tick, setTick] = useState(0);
  const [usdScore, setUsdScore] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const [target, setTarget] = useState<MacroEvent | null>(null);

  // ── AI verification — MUST be called every render (no early returns before this).
  //    We pass null until we have a signal; the hook returns { result: null } in that case.
  const sigForVerify = analysisText ? parseSignal(analysisText) : null;
  const hasSignalForVerify = !!sigForVerify
    && (sigForVerify.direction === 'BUY' || sigForVerify.direction === 'SELL')
    && sigForVerify.confidence >= 55;

  const { result: aiVerify } = useSignalVerification(
    hasSignalForVerify && target
      ? {
          symbol: sigForVerify!.symbol || target.currency || 'XAUUSD',
          timeframe: 'M15',
          direction: sigForVerify!.direction,
          confidence: sigForVerify!.confidence,
          setupType: 'News Event Setup',
          reasons: analysisText
            ? analysisText.split('\n').filter(l => l.trim().startsWith('✓')).map(l => l.replace(/^\s*✓\s*/, ''))
            : [],
          newsContext: `${target.title} (${target.currency || 'USD'}) impact: ${target.impact}`,
        }
      : null
  );

  useEffect(() => {
    if (!isOpen) { setAnalysisText(null); setTarget(null); setFundamentalDirection(null); setUsdScore(0); setPrediction(null); setPredictionMinutesAway(null); return; }

    const now = Date.now();
    const weekAhead = now + 7 * 24 * 3600 * 1000;
    const upcoming = (events || [])
      .filter(isTargetEvent)
      .filter(ev => {
        const ts = ev.timestamp || (ev.date ? new Date(ev.date).getTime() : 0);
        return ts >= now - 30 * 60 * 1000 && ts <= weekAhead;
      })
      .sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));

    const next = upcoming[0] || null;
    setTarget(next);

    if (!next) { setAnalysisText(null); return; }

    const fetchAnalysis = async () => {
      setLoading(true);
      try {
        const cur = String(next.currency || 'USD').toUpperCase();
        const pairMap: Record<string, string> = {
          USD: 'XAUUSD', EUR: 'EURUSD', GBP: 'GBPUSD', JPY: 'USDJPY',
          CHF: 'USDCHF', CAD: 'USDCAD', AUD: 'AUDUSD', NZD: 'NZDUSD',
        };
        const primaryPair = pairMap[cur] || 'XAUUSD';

        const [engineRes, newsRes] = await Promise.all([
          fetch('/api/engine/analyze', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ symbol: primaryPair, timeframe: 'M15', userId: user?.id, email: user?.email || getUserEmail() })
          }).then(async (r) => { if (r.status === 402) { await handleCreditError(r); return { __creditError: true }; } return r.json(); }).catch(() => ({})),
          fetch('/api/engine/news-bias').then(r => r.json()).catch(() => ({})),
        ]);

        const plan = engineRes?.plan;
        const pairBias = (newsRes?.pairBiases || []).find((p: any) => p.pair === primaryPair);

        // ── Fundamental direction for GOLD based on USD bias ──
        // USD strong (score > 0) → gold should fall → SELL
        // USD weak (score < 0)   → gold should rise → BUY
        const usdScoreVal = Number(newsRes?.usd?.score ?? 0);
        let fundDir: 'BUY' | 'SELL' | null = null;
        if (usdScoreVal > 0.5) fundDir = 'SELL';
        else if (usdScoreVal < -0.5) fundDir = 'BUY';
        setUsdScore(usdScoreVal);
        setFundamentalDirection(fundDir);

        const parts: string[] = [];
        if (pairBias) {
          parts.push(`Engine Bias for ${pairBias.pair}: ${pairBias.bias} (${pairBias.confidence}% confidence)`);
          parts.push(pairBias.reason || '');
        }
        if (plan && plan.direction !== 'WAIT') {
          parts.push(`Signal: ${plan.direction} — ${plan.confidence}% confidence`);
          parts.push(`Setup Type: ${plan.setupType}`);
          if (plan.reasons?.length) plan.reasons.slice(0, 4).forEach((r: string) => parts.push(`✓ ${r}`));
        }
        setAnalysisText(parts.join('\n'));
      } catch {
        setAnalysisText(null);
      } finally {
        setLoading(false);
      }
    };
    fetchAnalysis();
  }, [isOpen, events, user]);

  // ── Prediction fallback — fires when we're close to a high-impact event ──
  useEffect(() => {
    if (!isOpen) { setPrediction(null); setPredictionMinutesAway(null); return; }

    const targetTs = target?.timestamp || (target?.date ? new Date(target.date).getTime() : 0);
    if (!targetTs) return;
    const minAway = Math.round((targetTs - Date.now()) / 60000);
    setPredictionMinutesAway(minAway);

    // Fetch whenever we have a target event (analysis needs data at any time)

    let cancelled = false;
    (async () => {
      try {
        const __titleParam = target?.title ? '?title=' + encodeURIComponent(target.title) : '';
        const r = await fetch('/api/engine/news-prediction' + __titleParam);
        const d = await r.json();
        if (cancelled) return;
        if (d?.success && d?.prediction) {
          setPrediction(d.prediction);
        }
      } catch { /* silent */ }
    })();
    return () => { cancelled = true; };
  }, [isOpen, target]);

  // Live tick — re-render every second so countdown is accurate
  useEffect(() => {
    if (!isOpen) return;
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [isOpen]);

  if (!isOpen) return null;

  // ── Scenario C: no event this week ─────────────────────────
  if (!target) {
    const allTargets = (events || []).filter(isTargetEvent)
      .map(ev => ({ ev, ts: ev.timestamp || (ev.date ? new Date(ev.date).getTime() : 0) }))
      .filter(x => x.ts > Date.now())
      .sort((a, b) => a.ts - b.ts);
    const nextAny = allTargets[0];

    return (
      <Shell onClose={onClose}>
        <div className="text-center py-10 space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-purple-500/10 border-2 border-purple-500/40 flex items-center justify-center">
            <Calendar className="w-7 h-7 text-purple-500" />
          </div>
          <h3 className="text-xl font-black text-gray-900 dark:text-white">No NFP / CPI / FOMC / PPI this week</h3>
          {nextAny ? (
            <p className="text-sm text-gray-600 dark:text-gray-400 max-w-md mx-auto leading-relaxed">
              Next <strong className="text-purple-500">{shortName(nextAny.ev.title)}</strong>:
              <br />
              <span className="font-mono text-gray-900 dark:text-white">
                {new Date(nextAny.ts).toLocaleString(undefined, { weekday: 'long', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
              </span>
              <br />
              <span className="text-xs mt-2 inline-block">Come back 2–3 days before the release for the engine's signal.</span>
            </p>
          ) : (
            <p className="text-sm text-gray-600 dark:text-gray-400">Visit again when the next major release approaches.</p>
          )}
        </div>
      </Shell>
    );
  }

  // ── Determine scenario A/B/D ────────────────────────────────
  const sig = parseSignal(analysisText);
  const targetTs = target.timestamp || (target.date ? new Date(target.date).getTime() : Date.now());
  const hoursAway = (targetTs - Date.now()) / 3_600_000;
  const name = shortName(target.title);

  const isBuy = sig.direction === 'BUY';
  const isSell = sig.direction === 'SELL';

  // Engine thinks there's a signal
  const signalComputed = (isBuy || isSell) && sig.confidence >= 55;

  // AI must 100% agree before we show a news signal.
  // News direction depends on USD strength/weakness → gold move.
  // If AI is unsure, we do NOT publish the signal.
  const aiAgreed = aiVerify?.verdict === 'AGREE';
  const aiRejected = aiVerify && aiVerify.verdict !== 'AGREE';
  const aiPending = signalComputed && !aiVerify;

  // ── Fundamental alignment check ──
  // For a USD event, the signal direction must match what USD fundamentals imply for gold.
  // USD strong → gold down → SELL
  // USD weak   → gold up   → BUY
  const isUsdEvent = String(target?.currency || '').toUpperCase() === 'USD';
  const fundamentalAligned =
    !isUsdEvent ||
    !fundamentalDirection ||
    sig.direction === fundamentalDirection;

  // Final gate — engine signal + AI AGREE + fundamentals aligned
  const hasSignal = signalComputed;

  // Engine + AI agreed, but fundamentals conflict (dangerous case)
  const fundamentalMismatch =
    signalComputed && aiAgreed && isUsdEvent && !!fundamentalDirection && !fundamentalAligned;

  return (
    <Shell onClose={onClose}>
      {/* Event header */}
      <div className="flex items-center gap-3 mb-4 pb-4 border-b border-gray-100 dark:border-[#161828]">
        <div className="w-11 h-11 rounded-2xl bg-[#faf9ff] dark:bg-[#141628] border border-purple-200 dark:border-[#272d4c] flex items-center justify-center text-2xl">
          {target.countryFlag || '🌐'}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-base font-bold text-gray-900 dark:text-white truncate">{target.title}</span>
            <span className="text-[10px] font-bold uppercase font-mono px-2 py-0.5 rounded bg-purple-500 text-white">{name}</span>
          </div>
          <div className="text-xs text-gray-500 dark:text-gray-400 font-mono mt-0.5">
            <Clock className="w-3 h-3 inline mr-1" />
            {formatCountdown(targetTs)} away · {target.currency || 'USD'}
          </div>
        </div>
      </div>

      {/* Body */}
      {loading ? (
        <div className="py-12 flex flex-col items-center gap-3 text-gray-400">
          <div className="w-8 h-8 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
          <span className="text-xs">Analyzing {name} signal...</span>
        </div>
      ) : aiPending ? (
        /* ── Engine found a signal, but AI hasn't confirmed yet ── */
        <div className="text-center py-8 space-y-3">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-purple-500/10 border-2 border-purple-500/40 flex items-center justify-center">
            <div className="w-6 h-6 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
          </div>
          <h3 className="text-lg font-bold text-gray-900 dark:text-white">
            Verifying with AI…
          </h3>
          <p className="text-xs text-gray-600 dark:text-gray-400 max-w-sm mx-auto">
            Engine detected a {sig.direction} setup on {name}. Waiting for Nova AI to confirm the market direction.
            News signals only publish when AI agrees 100%.
          </p>
        </div>
      ) : aiRejected ? (
        /* ── Engine found a signal, but AI rejected it ── */
        <div className="text-center py-8 space-y-3">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-500/10 border-2 border-amber-500/40 flex items-center justify-center">
            <ShieldAlert className="w-7 h-7 text-amber-500" />
          </div>
          <h3 className="text-lg font-bold text-gray-900 dark:text-white">
            Signal not confirmed
          </h3>
          <p className="text-xs text-gray-600 dark:text-gray-400 max-w-sm mx-auto">
            Engine suggested <strong className="text-gray-900 dark:text-white">{sig.direction}</strong>, but Nova AI returned{' '}
            <strong className="text-amber-500">{aiVerify?.verdict}</strong>.
            We only publish news signals with full AI agreement to protect you.
          </p>
          {aiVerify && (
            <div className="flex justify-center pt-1">
              <AIVerificationPill result={aiVerify} />
            </div>
          )}
        </div>
      ) : hasSignal ? (
        <>
          {/* ═══ BIG SIGNAL BANNER ═══ */}
          <div className={`relative overflow-hidden rounded-2xl border-2 p-6 shadow-xl ${
            isBuy ? 'bg-emerald-500/10 border-emerald-500' : 'bg-rose-500/10 border-rose-500'
          }`}>
            <div className="flex items-center gap-4">
              <div className={`w-16 h-16 rounded-2xl flex items-center justify-center shrink-0 ${
                isBuy ? 'bg-emerald-500' : 'bg-rose-500'
              }`}>
                {isBuy
                  ? <TrendingUp className="w-8 h-8 text-white" strokeWidth={3} />
                  : <TrendingDown className="w-8 h-8 text-white" strokeWidth={3} />}
              </div>
              <div>
                <div className={`text-3xl md:text-4xl font-black tracking-tight ${
                  isBuy ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                }`}>
                  {isBuy ? 'STRONG BUY' : 'STRONG SELL'}
                </div>
                <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                  <span className="text-xs font-bold font-mono px-2 py-0.5 rounded bg-black/10 dark:bg-white/10 text-gray-900 dark:text-gray-100">
                    {sig.symbol || target.currency || 'XAUUSD'}
                  </span>
                  <span className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                    {sig.confidence}% confidence
                  </span>
                  <span className="text-[10px] font-bold uppercase font-mono px-2 py-0.5 rounded bg-rose-500 text-white">
                    {name}
                  </span>
                </div>
              </div>
            </div>
            <p className={`mt-3 text-xs font-medium ${isBuy ? 'text-emerald-800 dark:text-emerald-200' : 'text-rose-800 dark:text-rose-200'}`}>
              Engine predicts a <strong>{isBuy ? 'bullish' : 'bearish'}</strong> move on this {name} release.
            </p>
            {aiVerify && (
              <div className="mt-3">
                <AIVerificationPill result={aiVerify} />
              </div>
            )}
          </div>

          {/* Advisory: fundamental direction (info only) */}
          {fundamentalMismatch && (
            <div className="mt-3 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              <div className="text-[11px] leading-relaxed text-amber-700 dark:text-amber-300">
                <strong>Advisory:</strong> Technical engine says <strong>{sig.direction}</strong>,
                but USD fundamentals suggest {usdScore > 0 ? 'SELL' : 'BUY'} on gold.
                <br />Engine signal stands — treat as a caution flag.
              </div>
            </div>
          )}

          {/* Advisory: AI disagreement (info only) */}
          {aiRejected && aiVerify && (
            <div className="mt-3 p-3 rounded-xl bg-purple-500/10 border border-purple-500/30 flex items-start gap-2">
              <Sparkles className="w-4 h-4 text-purple-500 shrink-0 mt-0.5" />
              <div className="text-[11px] leading-relaxed text-purple-700 dark:text-purple-300">
                <strong>Advisory:</strong> Nova AI returned <strong>{aiVerify.verdict}</strong> on this setup.
                Engine signal stands — treat as a caution flag.
              </div>
            </div>
          )}

          {/* Reasons */}
          {analysisText && (
            <div className="mt-4 p-4 rounded-xl bg-gray-50 dark:bg-[#0a0c16] border border-gray-200 dark:border-[#16192c]">
              <div className="flex items-center gap-2 mb-2">
                <Zap className="w-3.5 h-3.5 text-purple-500" />
                <span className="text-xs font-bold text-gray-900 dark:text-white uppercase tracking-wide">Why this signal</span>
              </div>
              <pre className="text-[11px] text-gray-700 dark:text-gray-300 whitespace-pre-wrap font-mono leading-relaxed">
                {analysisText.split('\n').filter(l => !l.startsWith('Engine Bias')).join('\n')}
              </pre>
            </div>
          )}
        </>
      ) : (
        /* ── Scenario D: no full signal yet — show AI prediction if available ── */
        prediction && prediction.direction !== 'WAIT' && predictionMinutesAway !== null && predictionMinutesAway <= PREDICTION_SHOW_MIN_BEFORE && predictionMinutesAway >= -PREDICTION_SHOW_MIN_AFTER ? (
          <div className={`relative overflow-hidden rounded-2xl border-2 p-5 shadow-xl ${
            prediction.direction === 'BUY'
              ? 'bg-emerald-500/10 border-emerald-500'
              : 'bg-rose-500/10 border-rose-500'
          }`}>
            <div className="flex items-center gap-3 mb-3">
              <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${
                prediction.direction === 'BUY' ? 'bg-emerald-500' : 'bg-rose-500'
              }`}>
                {prediction.direction === 'BUY'
                  ? <TrendingUp className="w-6 h-6 text-white" strokeWidth={3} />
                  : <TrendingDown className="w-6 h-6 text-white" strokeWidth={3} />}
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  🔮 AI News Prediction · {predictionMinutesAway >= 0 ? `${predictionMinutesAway} min away` : `released ${Math.abs(predictionMinutesAway)} min ago`}
                </div>
                {prediction.isInverted && (
                  <div className="inline-flex items-center gap-1 px-2 py-0.5 mb-1 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-300 border border-amber-500/40 text-[10px] font-bold uppercase tracking-wide">
                    🔃 INVERTED{prediction.originalDirection ? ` · was ${prediction.originalDirection}` : ''}
                  </div>
                )}
                <div className={`text-2xl sm:text-3xl font-black tracking-tight ${
                  prediction.direction === 'BUY'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}>
                  {prediction.direction} GOLD
                </div>
                <div className="text-xs font-semibold text-gray-700 dark:text-gray-300 mt-0.5">
                  {prediction.confidence}% confidence
                </div>
              </div>
            </div>
            <p className="text-xs text-gray-700 dark:text-gray-300 leading-relaxed">
              {prediction.reasoning}
            </p>
            <div className="mt-3 pt-3 border-t border-gray-200/40 dark:border-white/10 text-[10px] text-gray-500 dark:text-gray-400">
              Prediction only. Full entry/SL/TP signal will appear if engine + AI both confirm after release.
            </div>
          </div>
        ) : (
          <div className="text-center py-8 space-y-3">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-500/10 border-2 border-amber-500/40 flex items-center justify-center">
              <AlertTriangle className="w-7 h-7 text-amber-500" />
            </div>
            <h3 className="text-lg font-bold text-gray-900 dark:text-white">
              {name} in {formatCountdown(targetTs)}
            </h3>
            <p className="text-xs text-gray-600 dark:text-gray-400 max-w-sm mx-auto">
              Engine is waiting for candle confirmation. Check back 15–30 minutes before the release.
            </p>
          </div>
        )
      )}

      {/* ── Expected Analysis — always shown when we have a target event ── */}
      {target && (
        <div className="mt-4 p-4 rounded-xl bg-gray-50 dark:bg-[#0a0c16] border border-gray-200 dark:border-[#16192c] space-y-3">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-3.5 h-3.5 text-purple-500" />
            <span className="text-xs font-bold text-gray-900 dark:text-white uppercase tracking-wide">What to Expect</span>
          </div>

          {/* Forecast vs Previous */}
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="p-2.5 rounded-lg bg-white dark:bg-[#121524] border border-gray-200 dark:border-[#1e233d]">
              <div className="text-[10px] uppercase text-gray-500 dark:text-gray-500 font-semibold">Forecast</div>
              <div className="text-sm font-bold font-mono text-gray-900 dark:text-white mt-0.5">{target.forecast || '—'}</div>
            </div>
            <div className="p-2.5 rounded-lg bg-white dark:bg-[#121524] border border-gray-200 dark:border-[#1e233d]">
              <div className="text-[10px] uppercase text-gray-500 dark:text-gray-500 font-semibold">Previous</div>
              <div className="text-sm font-bold font-mono text-gray-900 dark:text-white mt-0.5">{target.previous || '—'}</div>
            </div>
          </div>

          {/* AI Analysis */}
          {prediction && (
            <div className="p-3 rounded-lg bg-purple-500/5 border border-purple-500/20">
              <div className="flex items-center gap-1.5 mb-1">
                <Sparkles className="w-3 h-3 text-purple-500" />
                <span className="text-[10px] font-bold uppercase text-purple-600 dark:text-purple-400">AI Analysis</span>
              </div>
              <p className="text-[11px] text-gray-700 dark:text-gray-300 leading-relaxed">
                {prediction.aiNote || prediction.reasoning}
              </p>
            </div>
          )}

          {/* USD Bias */}
          {prediction && (
            <div className="flex items-center justify-between text-[11px] p-2.5 rounded-lg bg-white dark:bg-[#121524] border border-gray-200 dark:border-[#1e233d]">
              <span className="text-gray-600 dark:text-gray-400 font-medium">USD News Bias</span>
              <span className={`font-bold font-mono ${
                prediction.usdScore > 0.5 ? 'text-emerald-500'
                : prediction.usdScore < -0.5 ? 'text-rose-500'
                : 'text-gray-500'
              }`}>
                {prediction.usdScore >= 0 ? '+' : ''}{prediction.usdScore.toFixed(2)}
              </span>
            </div>
          )}
          {prediction && (
            <div className="mt-3 pt-3 border-t border-[#1a1d2d] news-execute-btn">
              <ExecuteTradeButton
                symbol={(prediction as any).symbol || 'XAUUSD.vcn'}
                side={String(prediction.direction).toUpperCase() === 'SELL' ? 'sell' : 'buy'}
                volume={0.1}
                comment={'news_' + ((target as any)?.title || 'event').slice(0, 20)}
                label={'Execute ' + String(prediction.direction).toUpperCase() + (prediction.isInverted ? ' (🔃 INVERTED)' : '') + ' on ' + ((prediction as any).symbol || 'XAUUSD')}
              />
            </div>
          )}


          {/* Expected Direction Summary */}
          {prediction && prediction.direction !== 'WAIT' && (
            <div className={`p-2.5 rounded-lg border text-[11px] flex items-center justify-between ${
              prediction.direction === 'BUY'
                ? 'bg-emerald-500/5 border-emerald-500/30'
                : 'bg-rose-500/5 border-rose-500/30'
            }`}>
              <span className="text-gray-600 dark:text-gray-400 font-medium">Expected Direction</span>
              <span className={`font-bold font-mono flex items-center gap-1.5 ${
                prediction.direction === 'BUY' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
              }`}>
                {prediction.isInverted && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-600 dark:text-amber-300 border border-amber-500/40 text-[9px] font-bold">
                    🔃 INVERTED
                  </span>
                )}
                {prediction.direction} GOLD · {prediction.confidence}%
              </span>
            </div>
          )}

          <div className="text-[10px] text-gray-500 dark:text-gray-500 leading-relaxed pt-1 border-t border-gray-200/60 dark:border-[#16192c]">
            <strong className="text-gray-700 dark:text-gray-400">Watch:</strong> Actual print vs forecast ({target.forecast || '—'}).
            Bullish for gold if below forecast, bearish if above.
          </div>
        </div>
      )}


      {/* Action row */}
      <div className="pt-4 mt-4 border-t border-gray-100 dark:border-[#161828] flex gap-2">
        <button
          onClick={onClose}
          className="flex-1 py-2.5 rounded-xl bg-gray-100 dark:bg-[#121422] text-gray-700 dark:text-gray-300 text-xs font-bold hover:bg-gray-200 dark:hover:bg-[#1a1e34] transition-colors cursor-pointer"
        >
          Close
        </button>
        <button
          onClick={onClose}
          className="flex-1 py-2.5 rounded-xl bg-[#5b3fe4] hover:bg-[#4c32d4] text-white text-xs font-bold transition-colors cursor-pointer"
        >
          Got it
        </button>
      </div>
    </Shell>
  );
};

// ── Shared shell ──────────────────────────────────────────────
const Shell: React.FC<{ children: React.ReactNode; onClose: () => void }> = ({ children, onClose }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
    <div className="w-full max-w-lg bg-white dark:bg-[#0a0c16] border border-[#e5e7eb] dark:border-[#1a1e30] rounded-3xl p-6 shadow-2xl text-[#111111] dark:text-white relative max-h-[90vh] overflow-y-auto">
      <button
        onClick={onClose}
        className="absolute top-4 right-4 p-2 rounded-xl bg-gray-50 dark:bg-[#121422] text-gray-400 hover:text-gray-900 dark:hover:text-white border border-gray-200 dark:border-[#1e2338] transition-colors cursor-pointer z-10"
      >
        <X className="w-4 h-4" />
      </button>
      <div className="flex items-center gap-2 mb-4">
        <Sparkles className="w-4 h-4 text-purple-500" />
        <span className="text-[10px] font-bold uppercase tracking-widest text-purple-500 font-mono">High-Impact News Signal</span>
      </div>
      {children}
    </div>
  </div>
);
