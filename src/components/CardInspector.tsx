import React from 'react';
import { CardIconType, CardVariant, TimelineSegment, WhiteCardData } from '../types/timeline';

interface CardInspectorProps {
  segment: TimelineSegment;
  onChange: (updated: TimelineSegment) => void;
}

const VARIANTS: Array<{ id: CardVariant; label: string }> = [
  { id: 'red_bar_card', label: 'Red Wipe Bar' },
  { id: 'stat_3d_card', label: '3D Stat Hero' },
  { id: 'icon_card', label: 'Icon + Bar' },
  { id: 'editorial_mix', label: 'Script + Bar' },
];

const ICONS: Array<{ id: CardIconType; label: string }> = [
  { id: 'document_search', label: 'Script / Doc' },
  { id: 'rocket', label: 'Rocket' },
  { id: 'trending_up', label: 'Growth' },
  { id: 'mic', label: 'Mic' },
  { id: 'clock', label: 'Time' },
  { id: 'lightbulb', label: 'Idea' },
  { id: 'fire', label: 'Fire' },
  { id: 'sparkles', label: 'Sparkles' },
];

export const CardInspector: React.FC<CardInspectorProps> = ({ segment, onChange }) => {
  const card: WhiteCardData = segment.cardData || {
    variant: 'red_bar_card',
    showGrid: true,
    highlightText: 'Key Point',
  };

  const updateCard = (patch: Partial<WhiteCardData>) => {
    onChange({
      ...segment,
      cardData: { ...card, ...patch },
    });
  };

  return (
    <div className="space-y-3.5">
      <div>
        <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
          White Card Template
        </label>
        <div className="grid grid-cols-2 gap-1.5">
          {VARIANTS.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => updateCard({ variant: v.id })}
              className={`rounded-lg px-2.5 py-2 text-xs font-medium transition ${
                card.variant === v.id
                  ? 'bg-[#E11D25] text-white'
                  : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>
      </div>

      {card.variant === 'stat_3d_card' && (
        <div>
          <label className="block text-[11px] text-zinc-400 mb-1">
            3D Hero Stat (e.g., 10K, ₹50K, 3X)
          </label>
          <input
            type="text"
            value={card.heroStat || ''}
            onChange={(e) => updateCard({ heroStat: e.target.value })}
            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm font-bold text-[#E11D25]"
          />
        </div>
      )}

      {card.variant === 'editorial_mix' && (
        <div>
          <label className="block text-[11px] text-zinc-400 mb-1">
            Script Accent Word (Cursive)
          </label>
          <input
            type="text"
            value={card.scriptText || ''}
            onChange={(e) => updateCard({ scriptText: e.target.value })}
            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm text-white"
          />
        </div>
      )}

      {card.variant === 'icon_card' && (
        <div>
          <label className="block text-[11px] text-zinc-400 mb-1">Card Icon</label>
          <select
            value={card.icon || 'document_search'}
            onChange={(e) => updateCard({ icon: e.target.value as CardIconType })}
            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs text-white"
          >
            {ICONS.map((ic) => (
              <option key={ic.id} value={ic.id}>
                {ic.label}
              </option>
            ))}
          </select>
        </div>
      )}

      <div>
        <label className="block text-[11px] text-zinc-400 mb-1">Top Label</label>
        <input
          type="text"
          value={card.topText || ''}
          onChange={(e) => updateCard({ topText: e.target.value })}
          placeholder="Optional top text..."
          className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs text-white"
        />
      </div>

      {card.variant !== 'stat_3d_card' && (
        <div>
          <label className="block text-[11px] text-zinc-400 mb-1">
            Red Highlight Bar Text
          </label>
          <input
            type="text"
            value={card.highlightText || ''}
            onChange={(e) => updateCard({ highlightText: e.target.value })}
            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm font-semibold text-white"
          />
        </div>
      )}

      <div>
        <label className="block text-[11px] text-zinc-400 mb-1">Bottom Label</label>
        <input
          type="text"
          value={card.bottomText || ''}
          onChange={(e) => updateCard({ bottomText: e.target.value })}
          placeholder="Optional bottom text..."
          className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs text-white"
        />
      </div>

      <label className="flex items-center justify-between cursor-pointer pt-1">
        <span className="text-xs text-zinc-300">Show 1px Studio Grid (#DCDCDC)</span>
        <input
          type="checkbox"
          checked={card.showGrid}
          onChange={(e) => updateCard({ showGrid: e.target.checked })}
          className="h-4 w-4 accent-[#E11D25]"
        />
      </label>
    </div>
  );
};
